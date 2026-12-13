// ===================ДРУЗЬЯ ===================
async function getFriendshipStatus(targetUserId) {
    const user = await getFirebaseUser();
    if (!user) return 'none';
    const userDoc = await firebase.firestore().collection('users').doc(user.uid).get();
    const friends = userDoc.data()?.friends || [];
    if (friends.includes(targetUserId)) return 'friends';
    const sentSnapshot = await firebase
        .firestore()
        .collection('friendRequests')
        .where('from', '==', user.uid)
        .where('to', '==', targetUserId)
        .where('status', '==', 'pending')
        .get();
    if (!sentSnapshot.empty) return 'pending_sent';
    const receivedSnapshot = await firebase
        .firestore()
        .collection('friendRequests')
        .where('from', '==', targetUserId)
        .where('to', '==', user.uid)
        .where('status', '==', 'pending')
        .get();
    if (!receivedSnapshot.empty) return 'pending_received';
    return 'none';
}
async function searchUsers(query, cursor) {
    const user = firebase.auth().currentUser;
    const db = firebase.firestore();
    const page = await queryPage(
        db
            .collection('users')
            .where('displayName', '>=', query)
            .where('displayName', '<=', query + '\uf8ff')
            .orderBy('displayName'),
        cursor,
        10
    );
    const docs = page.rows.filter((d) => d.id !== user.uid);
    const ids = docs.map((d) => d.id);
    if (!ids.length) return { ...page, rows: [] };
    const requests = db.collection('friendRequests').where('status', '==', 'pending');
    const [me, sent, received] = await Promise.all([
        db.collection('users').doc(user.uid).get(),
        requests.where('from', '==', user.uid).where('to', 'in', ids).get(),
        requests.where('to', '==', user.uid).where('from', 'in', ids).get()
    ]);
    const friends = new Set(me.data()?.friends || []);
    const outgoing = new Set(sent.docs.map((d) => d.data().to));
    const incoming = new Set(received.docs.map((d) => d.data().from));
    return {
        ...page,
        rows: docs.map((d) => ({
            ...d.data(),
            id: d.id,
            friendshipStatus: friends.has(d.id)
                ? 'friends'
                : outgoing.has(d.id)
                  ? 'pending_sent'
                  : incoming.has(d.id)
                    ? 'pending_received'
                    : 'none'
        }))
    };
}

async function sendFriendRequest(toUserId) {
    const user = await getFirebaseUser();
    if (!user) return { success: false, error: 'Не авторизован' };
    const status = await getFriendshipStatus(toUserId);
    if (status !== 'none') return { success: false, error: 'Заявка уже отправлена или вы уже друзья' };
    try {
        // The sender must own an array before the recipient can append under Firestore rules.
        const db = firebase.firestore();
        const self = db.collection('users').doc(user.uid);
        const request = db.collection('friendRequests').doc();
        await db.runTransaction(async (tx) => {
            const profile = await tx.get(self);
            if (!Array.isArray(profile.data()?.friends)) tx.update(self, { friends: [] });
            tx.set(request, {
                from: user.uid,
                to: toUserId,
                status: 'pending',
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });
        });
        return { success: true };
    } catch (error) {
        console.error('Ошибка отправки заявки:', error);
        return { success: false, error: error.message };
    }
}

async function getFriendRequests(fromId, cursor) {
    const uid = firebase.auth().currentUser.uid;
    let query = firebase
        .firestore()
        .collection('friendRequests')
        .where('to', '==', uid)
        .where('status', '==', 'pending');
    if (fromId) query = query.where('from', '==', fromId);
    const page = await queryPage(query, cursor, fromId ? 1 : 10);
    const rows = page.rows.map((d) => ({ ...d.data(), id: d.id }));
    const profiles = await getProfilesBatch([...new Set(rows.map((r) => r.from))]);
    for (const r of rows) r.fromUser = profiles[r.from];
    return { ...page, rows, success: true, data: rows };
}

function friendTaskData(value) {
    if (typeof value === 'string') {
        try {
            value = JSON.parse(value);
        } catch {
            return {};
        }
    }
    return value && typeof value === 'object' ? value : {};
}

// Only the account owner updates their tasks. Read progress inside the transaction
// so concurrent tabs cannot award the same task twice.
function friendTaskChanges(profile, today, fresh) {
    const first = friendTaskData(profile.firstTasks);
    const daily = friendTaskData(profile.dailyTasks);
    const updates = {};
    if (!first[4]) {
        updates.firstTasks = { ...first, 4: true };
    } else if (
        fresh &&
        [1, 2, 3, 4, 5].every((i) => first[i] === true) &&
        daily.date === today &&
        Array.isArray(daily.tasks) &&
        !daily.completed?.friends_3 &&
        daily.tasks.some((t) => t.id === 'friends_3' && !t.completed)
    ) {
        updates.dailyTasks = {
            ...daily,
            completed: { ...daily.completed, friends_3: true },
            tasks: daily.tasks.map((t) => (t.id === 'friends_3' ? { ...t, completed: true } : t))
        };
    }
    // Existing friendships may already have earned XP with the previous client.
    if (fresh && (updates.firstTasks || updates.dailyTasks))
        updates.totalXp = firebase.firestore.FieldValue.increment(10);
    return updates;
}

async function acceptFriendRequest(requestId, fromUserId) {
    const user = await getFirebaseUser();
    if (!user || user.uid === fromUserId) return { success: false };
    const db = firebase.firestore(),
        fv = firebase.firestore.FieldValue;
    const request = db.collection('friendRequests').doc(requestId);
    const self = db.collection('users').doc(user.uid);
    const sender = db.collection('users').doc(fromUserId);
    const notice = db.collection('notifications').doc();
    try {
        const receiptRequired = await hasPrivacyRules();
        const name = await db.runTransaction(async (tx) => {
            const data = (await tx.get(request)).data();
            if (data?.status !== 'pending' || data.from !== fromUserId || data.to !== user.uid) return null;
            const me = (await tx.get(self)).data();
            const other = (await tx.get(sender)).data();
            if (!other || !me) throw Error('Profile missing');
            const fresh = !me.friends?.includes(fromUserId) && !other.friends?.includes(user.uid);
            const senderTasks = friendTaskData(other.firstTasks);
            const senderGoal = !senderTasks[4]
                ? 'first'
                : [1, 2, 3, 4, 5].every((i) => senderTasks[i] === true)
                  ? 'daily'
                  : 'none';
            tx.update(request, {
                status: 'accepted',
                acceptedAt: fv.serverTimestamp(),
                newFriend: fresh,
                senderGoal
            });
            tx.update(self, {
                friends: fv.arrayUnion(fromUserId),
                ...friendTaskChanges(me, new Date().toISOString().slice(0, 10), fresh)
            });
            // Legacy requests without a friends array are completed by the sender's listener.
            if (Array.isArray(other.friends) && !other.friends.includes(user.uid)) {
                const addition = { friends: fv.arrayUnion(user.uid) };
                if (receiptRequired) addition.friendReceipt = requestId;
                tx.update(sender, addition);
            }
            const fromName = me.displayName || 'Пользователь';
            tx.set(notice, {
                to: fromUserId,
                from: user.uid,
                fromName,
                requestId,
                type: 'friend_accepted',
                message: fromName + ' принял(а) вашу заявку в друзья!',
                createdAt: fv.serverTimestamp(),
                read: false
            });
            return other.displayName || 'Пользователь';
        });
        if (!name) return { success: false, error: 'Заявка уже обработана' };
        if (firebase.auth().currentUser?.uid === user.uid)
            showNotification('👥', 'У вас новый друг — ' + name + '!', null);
        return { success: true };
    } catch (error) {
        console.error('Ошибка принятия заявки:', error.code);
        showToast('❌ Не удалось принять заявку');
        return { success: false, error: error.message };
    }
}

function listenFriendProgress(uid) {
    const db = firebase.firestore(),
        self = db.collection('users').doc(uid);
    let stopped = false,
        previous = null;
    const current = () => !stopped && firebase.auth().currentUser?.uid === uid;
    const report = (e) => console.warn('Синхронизация друзей:', e.code || e.message);
    const profileOff = self.onSnapshot(
        { includeMetadataChanges: true },
        (snap) => {
            if (!current() || !snap.exists || snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
            const p = snap.data(),
                ids = Array.isArray(p.friends) ? p.friends : [];
            const changed =
                previous && (ids.length !== previous.length || ids.some((id) => !previous.includes(id)));
            const initial = previous === null;
            previous = ids;
            Cache.setProfile(uid, p);
            if (changed || (initial && activeProfileTab === 'friends')) {
                renderFriendsInProfile().catch(report);
                for (const row of document.querySelectorAll('.friend-result-item[data-friend-id]')) {
                    const btn = row.querySelector('button');
                    if (btn && ids.includes(row.dataset.friendId)) {
                        btn.disabled = true;
                        btn.textContent = 'В друзьях';
                    }
                }
                const actions = document.getElementById('friendProfileActions');
                if (actions?.dataset.mode === 'invite' && ids.includes(actions.dataset.friendId))
                    renderFriendProfileActions('invite', actions.dataset.friendId, 'friends');
            }
            const first = friendTaskData(p.firstTasks);
            const daily = friendTaskData(p.dailyTasks);
            let refresh = false;
            if (first[4] && !tasks[4]) {
                tasks[4] = true;
                localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
                updateTasksUI();
                if (checkAllTasksCompleted()) showDailyTasks();
                showToast('✅ Задание «Новые знакомства» выполнено!');
                refresh = true;
            }
            const item = dailyTasksList.find((t) => t.id === 'friends_3');
            if (daily.date === dailyTasksDate && daily.completed?.friends_3 && item && !item.completed) {
                item.completed = dailyTasksCompleted.friends_3 = true;
                localStorage.setItem(DAILY_TASKS_KEY, JSON.stringify(daily));
                renderDailyTasks();
                addMonthlyPointIfAllDone().catch(report);
                refreshAutoCarousel();
                showToast('✅ Задание «Общительный» выполнено!');
                refresh = true;
            }
            if (refresh) loadProfile().catch(report);
        },
        report
    );
    // Reconcile on the sender's own client even if another tab already read the notification.
    let firstSync = true;
    const sentOff = db
        .collection('friendRequests')
        .where('from', '==', uid)
        .onSnapshot(
            { includeMetadataChanges: true },
            (snap) => {
                if (!current()) return;
                if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) {
                    firstSync = true;
                    return;
                }
                const initial = firstSync;
                firstSync = false;
                const entries = initial
                    ? snap.docs
                    : snap
                          .docChanges()
                          .filter((c) => c.type !== 'removed')
                          .map((c) => c.doc);
                const accepted = entries
                    .map((doc) => doc.data())
                    .filter((r) => r.from === uid && r.status === 'accepted' && r.acceptedAt?.toDate);
                if (!initial && !accepted.length) return;
                db.runTransaction(async (tx) => {
                    const p = (await tx.get(self)).data();
                    if (!current() || !p) return;
                    const ids = new Set(Array.isArray(p.friends) ? p.friends : []);
                    const updates = {};
                    if (!Array.isArray(p.friends)) {
                        for (const r of accepted) {
                            const other = (await tx.get(db.collection('users').doc(r.to))).data();
                            if (other?.friends?.includes(uid)) ids.add(r.to);
                        }
                        if (ids.size) updates.friends = [...ids];
                    }
                    if (!ids.size || !current()) return;
                    const today = new Date().toISOString().slice(0, 10);
                    const goal = friendTaskData(p.firstTasks)[4] ? 'daily' : 'first';
                    const eligible = accepted.some(
                        (r) =>
                            ids.has(r.to) &&
                            r.newFriend &&
                            r.senderGoal === goal &&
                            (goal === 'first' || r.acceptedAt.toDate().toISOString().slice(0, 10) === today)
                    );
                    Object.assign(updates, friendTaskChanges(p, today, eligible));
                    if (Object.keys(updates).length) tx.update(self, updates);
                }).catch(report);
            },
            report
        );
    return () => {
        stopped = true;
        profileOff();
        sentOff();
    };
}

function setupFriendAcceptedListener(user) {
    // ★ Сначала отписываемся от старого слушателя
    if (window._friendAcceptedListener) {
        window._friendAcceptedListener();
        window._friendAcceptedListener = null;
    }

    // ★ Если пользователя нет — слушать нечего
    if (!user) return;

    const stopProgress = listenFriendProgress(user.uid);
    const stopNotices = firebase
        .firestore()
        .collection('notifications')
        .where('to', '==', user.uid)
        .where('type', '==', 'friend_accepted')
        .where('read', '==', false)
        .onSnapshot(async (snapshot) => {
            for (const change of snapshot.docChanges()) {
                if (change.type === 'added') {
                    const data = change.doc.data();

                    const notificationId = 'friend_accepted_' + change.doc.id;
                    if (isNotificationSeen(notificationId)) continue;

                    showNotification(
                        '👥',
                        data.message || `${data.fromName} принял(а) вашу заявку в друзья!`,
                        null
                    );

                    await firebase
                        .firestore()
                        .collection('notifications')
                        .doc(change.doc.id)
                        .update({ read: true });

                    markNotificationSeen(notificationId);
                }
            }
        });
    window._friendAcceptedListener = () => {
        stopProgress();
        stopNotices();
    };
}

async function rejectFriendRequest(requestId) {
    try {
        const requestDoc = await firebase.firestore().collection('friendRequests').doc(requestId).get();
        const requestData = requestDoc.data();
        let senderName = 'Пользователь';

        if (requestData && requestData.from) {
            const senderProfile = await getUserProfile(requestData.from);
            if (senderProfile.success) {
                senderName = senderProfile.data.displayName || 'Пользователь';
            }
        }

        const deleted = await firebase.firestore().runTransaction(async (tx) => {
            const latest = (await tx.get(requestDoc.ref)).data();
            if (latest?.status !== 'pending' || latest.to !== firebase.auth().currentUser?.uid) return false;
            tx.delete(requestDoc.ref);
            return true;
        });
        if (!deleted) return { success: false, error: 'Заявка уже обработана' };

        const shownRequests = JSON.parse(localStorage.getItem('shownFriendRequests') || '[]');
        const updated = shownRequests.filter((id) => id !== requestId);
        localStorage.setItem('shownFriendRequests', JSON.stringify(updated));

        await renderFriendsInProfile();

        showToast(`❌ Заявка от ${senderName} отклонена`);

        return { success: true };
    } catch (error) {
        console.error('Ошибка отклонения заявки:', error);
        showToast('❌ Ошибка при отклонении заявки');
        return { success: false, error: error.message };
    }
}

async function getFriendsList() {
    const user = await getFirebaseUser();
    if (!user) return { success: false, error: 'Не авторизован' };

    try {
        const userDoc = await firebase.firestore().collection('users').doc(user.uid).get();
        const friendIds = userDoc.data()?.friends || [];

        if (friendIds.length === 0) return { success: true, data: [] };

        // ★ Один batch вместо цикла
        const profilesMap = await getProfilesBatch(friendIds);

        const friends = [];
        for (const id of friendIds) {
            if (profilesMap[id]) friends.push({ id, ...profilesMap[id] });
        }
        return { success: true, data: friends };
    } catch (error) {
        console.error('Ошибка получения друзей:', error);
        return { success: false, error: error.message };
    }
}

// =================== РЕНДЕР ДРУЗЕЙ В ПРОФИЛЕ (ИСПРАВЛЕННЫЙ) ===================
async function renderFriendsInProfile() {
    const renderToken = (renderFriendsInProfile.latest = {});
    const owner = firebase.auth().currentUser?.uid;
    const searchBtn = document.getElementById('searchFriendBtn') || document.getElementById('searchBtn');
    const searchInput = document.getElementById('searchInput');
    const resultsDiv = document.getElementById('searchResults');
    const requestsDiv = document.getElementById('friendRequests');
    const friendsDiv = document.getElementById('friendsList');

    // ★★★ ПОИСК ДРУЗЕЙ ★★★
    if (searchBtn) {
        searchBtn.onclick = async () => {
            const query = searchInput.value.trim();
            stopPages(resultsDiv);
            if (!query) {
                resultsDiv.innerHTML =
                    '<p style="color:var(--slate);font-size:0.9rem;text-align:center;padding:1rem;">Введите имя для поиска</p>';
                return;
            }
            const seen = new Set();
            return showPages(
                resultsDiv,
                (cursor) => searchUsers(query, cursor),
                (rows) =>
                    uniqueRows(rows, seen)
                        .map((u) => {
                            const initial = (u.displayName || 'П')[0].toUpperCase();
                            const level = getCurrentLevel(u.totalXp || 0).id;
                            const xp = Math.round(u.totalXp || 0);
                            let buttonHtml = '';
                            if (u.friendshipStatus === 'none') {
                                buttonHtml = `<button class="btn btn-secondary btn-sm" onclick="addFriend(${htmlArgument(u.id)}, this)">Добавить</button>`;
                            } else if (u.friendshipStatus === 'pending_sent') {
                                buttonHtml = `<button class="btn btn-secondary btn-sm" disabled style="opacity:0.6;">Ждем ответа</button>`;
                            } else if (u.friendshipStatus === 'pending_received') {
                                buttonHtml = `<button class="btn btn-secondary btn-sm" disabled style="opacity:0.6;">Входящая заявка</button>`;
                            } else if (u.friendshipStatus === 'friends') {
                                buttonHtml = `<button class="btn btn-secondary btn-sm" disabled style="opacity:0.6;">В друзьях</button>`;
                            }
                            return `<div class="friend-result-item" data-friend-id="${escapeHtml(u.id)}">
                    <div class="friend-avatar">${escapeHtml(initial)}</div>
                    <div class="friend-result-info">
                        <strong>${escapeHtml(u.displayName || 'Пользователь')}</strong>
                        <span>Уровень ${escapeHtml(level)} · ${escapeHtml(xp)} XP</span>
                    </div>
                    ${buttonHtml}
                </div>`;
                        })
                        .join(''),
                '<p class="modal-text">Пользователи не найдены</p>',
                '<p role="status" class="modal-text">Загрузка пользователей...</p>'
            );
        };

        if (searchInput) {
            searchInput.oninput = () => {
                stopPages(resultsDiv);
                resultsDiv.textContent = searchInput.value.trim() ? '' : 'Введите имя для поиска';
            };
            searchInput.onkeydown = (e) => {
                if (e.key === 'Enter' && !e.isComposing && !e.repeat) {
                    e.preventDefault();
                    searchBtn.click();
                }
            };
        }
    }

    // ★★★ ЗАГРУЖАЕМ ЗАЯВКИ ★★★
    if (!owner) return;
    const seenRequests = new Set();
    if (requestsDiv)
        showPages(
            requestsDiv,
            (c) => getFriendRequests(null, c),
            (rows) => {
                const requests = { data: uniqueRows(rows, seenRequests) };

                const shownRequests = JSON.parse(localStorage.getItem('shownFriendRequests') || '[]');
                const newRequests = requests.data.filter((r) => !shownRequests.includes(r.id));

                newRequests.forEach((r) => {
                    const fromUser = r.fromUser || {};
                    const name = fromUser.displayName || 'Пользователь';
                    showNotification('📧', `У вас новая заявка в друзья от ${name}`, null, true, function () {
                        TabManager.profile('friends');
                        window.navigateTo('profile');
                        setTimeout(() => renderFriendsInProfile(), 300);
                    });
                });

                const updatedShown = [...shownRequests, ...newRequests.map((r) => r.id)];
                localStorage.setItem('shownFriendRequests', JSON.stringify(updatedShown));

                let requestsHtml = requests.data
                    .map((r) => {
                        const fromUser = r.fromUser || {};
                        const initial = (fromUser.displayName || 'П')[0].toUpperCase();
                        const level = getCurrentLevel(fromUser.totalXp || 0).id;
                        const xp = Math.round(fromUser.totalXp || 0);
                        return `<div class="friend-request-item" onclick="openFriendRequestProfile(${htmlArgument(r.id)},${htmlArgument(r.from)})" style="cursor:pointer;">
                <div class="friend-avatar">${escapeHtml(initial)}</div>
                <div class="friend-result-info">
                    <strong>${escapeHtml(fromUser.displayName || 'Пользователь')}</strong>
                    <span>Уровень ${escapeHtml(level)} · ${escapeHtml(xp)} XP</span>
                </div>
                <button class="item-action"><i class="fa-solid fa-chevron-right"></i></button>
            </div>`;
                    })
                    .join('');
                return requestsHtml;
            },
            `
    <div class="empty-state">
        <span class="empty-icon">📧</span>
        <h3 class="empty-title">Нет заявок</h3>
        <p class="empty-text">Здесь будут отображаться входящие заявки.</p>
        <button class="btn btn-primary" onclick="focusFriendSearch()">
            <i class="fa-solid fa-magnifying-glass"></i> Найти друзей
        </button>
    </div>`
        );
    const me = await firebase.firestore().collection('users').doc(owner).get();
    if (renderFriendsInProfile.latest !== renderToken || owner !== firebase.auth().currentUser?.uid) return;
    const ids = [...new Set(me.data()?.friends || [])];
    if (friendsDiv)
        showPages(
            friendsDiv,
            async (start = 0) => {
                const chunk = ids.slice(start, start + 15);
                const profiles = await getProfilesBatch(chunk);
                return {
                    rows: chunk.filter((id) => profiles[id]).map((id) => ({ ...profiles[id], id })),
                    cursor: start + 15,
                    more: start + 15 < ids.length
                };
            },
            (rows) =>
                rows
                    .map((f) => {
                        const initial = (f.displayName || 'П')[0].toUpperCase();
                        const level = getCurrentLevel(f.totalXp || 0).id;
                        const xp = Math.round(f.totalXp || 0); // ← ИСПРАВЛЕНО: используем f.totalXp
                        return `<div class="friend-item" onclick="openFriendProfile(${htmlArgument(f.id)})" style="cursor:pointer;">
        <div class="friend-avatar">${escapeHtml(initial)}</div>
        <div class="friend-info">
            <strong>${escapeHtml(f.displayName || 'Пользователь')}</strong>
            <span>Уровень ${escapeHtml(level)} · ${escapeHtml(xp)} XP</span>
        </div>
        <button class="item-action"><i class="fa-solid fa-chevron-right"></i></button>
    </div>`;
                    })
                    .join(''),
            `
    <div class="empty-state">
        <span class="empty-icon">👥</span>
        <h3 class="empty-title">Нет друзей</h3>
        <p class="empty-text">Добавьте друзей, чтобы соревноваться!</p>
        <button class="btn btn-primary" onclick="focusFriendSearch()">
            <i class="fa-solid fa-magnifying-glass"></i> Найти друзей
        </button>
    </div>`
        );
    renderFriendsHistory(ids);
}

// ===================ОТКРЫТИЕ ПРОФИЛЯ ЗАЯВКИ ===================
async function openFriendRequestProfile(requestId, fromUserId) {
    try {
        const result = await getUserProfile(fromUserId);
        if (!result.success) {
            showToast('❌ Не удалось загрузить данные пользователя');
            return;
        }

        const userData = result.data;

        const achievements = userData.achievements || {};
        updateAchievementsUI('friendRequestAchievements', achievements);

        const visible = getAchievementsVisibility();
        const container = document.getElementById('friendRequestAchievements');
        if (container) {
            container.classList.toggle('hidden', !visible);
        }

        let workouts = [];
        let totalSeconds = 0;
        let totalExercises = 0;

        try {
            const workoutsResult = await getUserWorkoutsFromFirestore(fromUserId);
            if (workoutsResult.success) {
                workouts = workoutsResult.data.filter((w) => !(w.title || '').includes('Зарядка'));
                totalSeconds = workouts.reduce((sum, w) => sum + (w.durationSeconds || 0), 0);
                totalExercises = workouts.reduce((sum, w) => {
                    const completed = w.exercises?.filter((e) => e.completed === true).length || 0;
                    return sum + completed;
                }, 0);
            }
        } catch (error) {
            console.warn('⚠️ Ошибка загрузки тренировок друга:', error);
        }

        const name = userData.displayName || 'Пользователь';
        document.getElementById('friendRequestName').textContent = name;
        document.getElementById('friendRequestEmail').textContent = '';
        document.getElementById('friendRequestAvatar').textContent = name[0].toUpperCase();

        const xp = userData.totalXp || 0;
        const currentLevel = getCurrentLevel(xp);
        const progress = getXpProgress(xp);
        const nextLevel = getNextLevel(xp);

        // ★★★ ОКРУГЛЯЕМ XP ДО ЦЕЛОГО ★★★
        const xpRounded = Math.round(xp);
        const progressText = nextLevel ? `${xpRounded}/${nextLevel.minXp} XP` : `${xpRounded}+ XP`;

        document.getElementById('friendRequestLevelLvl').textContent = currentLevel.id + ' LVL';
        document.getElementById('friendRequestLevelTitle').textContent = currentLevel.name;
        document.getElementById('friendRequestLevelProgressText').textContent = progressText;
        document.getElementById('friendRequestLevelFill').style.width = progress + '%';

        document.getElementById('friendRequestTotalWorkouts').textContent = workouts.length;
        document.getElementById('friendRequestTotalMinutes').textContent = Math.floor(totalSeconds / 60);
        document.getElementById('friendRequestTotalExercises').textContent = totalExercises;

        document.getElementById('friendRequestAcceptBtn').dataset.requestId = requestId;
        document.getElementById('friendRequestAcceptBtn').dataset.userId = fromUserId;
        document.getElementById('friendRequestRejectBtn').dataset.requestId = requestId;

        openModal('friendRequestProfileModal');

        checkDailyTasksAfterFriendProfile(fromUserId);
    } catch (error) {
        console.error('Ошибка загрузки профиля:', error);
        showToast('❌ Ошибка загрузки профиля');
    }
}

// ===================ОБРАБОТЧИКИ КНОПОК ЗАЯВКИ ===================
document.getElementById('friendRequestAcceptBtn')?.addEventListener('click', async function () {
    const requestId = this.dataset.requestId;
    const userId = this.dataset.userId;
    if (!requestId || !userId) {
        showToast('❌ Ошибка: данные не найдены');
        return;
    }

    const result = await acceptFriendRequest(requestId, userId);
    if (result.success) {
        closeModal('friendRequestProfileModal');
        showToast('✅ Заявка принята!');
    } else {
        showToast('❌ Ошибка при принятии заявки');
    }
});

document.getElementById('friendRequestRejectBtn')?.addEventListener('click', async function () {
    const requestId = this.dataset.requestId;
    if (!requestId) {
        showToast('❌ Ошибка: данные не найдены');
        return;
    }

    const result = await rejectFriendRequest(requestId);
    if (result.success) {
        closeModal('friendRequestProfileModal');
        showToast('❌ Заявка отклонена');
    } else {
        showToast('❌ Ошибка при отклонении заявки');
    }
});

// ===================ДРУЗЬЯ - ГЛОБАЛЬНЫЕ КНОПКИ ===================
window.addFriend = async function (userId, btnElement) {
    if (btnElement) {
        btnElement.textContent = 'Отправка...';
        btnElement.disabled = true;
        btnElement.style.opacity = '0.6';
    }
    const result = await sendFriendRequest(userId);
    if (!result.success) {
        if (btnElement) {
            btnElement.textContent = 'Добавить';
            btnElement.disabled = false;
            btnElement.style.opacity = '1';
        }
        console.error('Ошибка:', result.error);
        const resultsDiv = document.getElementById('searchResults');
        resultsDiv.innerHTML += `<p style="color:#EF4444;font-size:0.8rem;">${escapeHtml(result.error)}</p>`;
        return;
    }
    if (btnElement) {
        btnElement.textContent = 'Ждем ответа';
        btnElement.disabled = true;
        btnElement.style.opacity = '0.6';
    }
    await renderFriendsInProfile();
};

window.acceptFriend = async function (requestId, fromUserId) {
    const result = await acceptFriendRequest(requestId, fromUserId);
    if (!result.success) console.error('Ошибка принятия:', result.error);
};

window.rejectFriend = async function (requestId) {
    const result = await rejectFriendRequest(requestId);
    if (result.success) await renderFriendsInProfile();
    else console.error('Ошибка отклонения:', result.error);
};

window.removeFriend = async function (friendId) {
    showConfirmModal(
        'Удалить друга?',
        'Вы больше не будете видеть его в списке друзей.',
        async function () {
            const user = await getFirebaseUser();
            if (!user) {
                showToast('❌ Пользователь не авторизован');
                return;
            }
            try {
                const friendProfile = await getUserProfile(friendId);
                const friendName = friendProfile.success ? friendProfile.data.displayName : 'Пользователь';

                const userDoc = await firebase.firestore().collection('users').doc(user.uid).get();
                const currentFriends = userDoc.data()?.friends || [];
                const updatedFriends = currentFriends.filter((id) => id !== friendId);
                await firebase.firestore().collection('users').doc(user.uid).update({ friends: updatedFriends });

                const friendDoc = await firebase.firestore().collection('users').doc(friendId).get();
                const friendFriends = friendDoc.data()?.friends || [];
                const updatedFriendFriends = friendFriends.filter((id) => id !== user.uid);
                await firebase
                    .firestore()
                    .collection('users')
                    .doc(friendId)
                    .update({ friends: updatedFriendFriends });

                const shownFriendNotifications = JSON.parse(
                    localStorage.getItem('shownFriendNotifications') || '[]'
                );
                const updatedShown = shownFriendNotifications.filter((id) => id !== friendId);
                localStorage.setItem('shownFriendNotifications', JSON.stringify(updatedShown));

                const prevFriends = JSON.parse(localStorage.getItem('prevFriendsList') || '[]');
                const updatedPrev = prevFriends.filter((f) => f.id !== friendId);
                localStorage.setItem('prevFriendsList', JSON.stringify(updatedPrev));

                await renderFriendsInProfile();
                showToast(`✅ ${friendName} удалён из друзей`);
                await updateAchievementsAfterWorkout();
            } catch (error) {
                console.error('Ошибка удаления друга:', error);
                showToast('❌ Ошибка при удалении друга');
            }
        },
        'Удалить'
    );
};

// ===================ПРОФИЛЬ ДРУГА ===================
let currentFriendId = null;
let currentFriendData = null;

async function openFriendProfile(friendId) {
    currentFriendId = friendId;

    try {
        const result = await getUserProfile(friendId);
        if (!result.success) {
            showToast('❌ Не удалось загрузить данные друга');
            return;
        }

        currentFriendData = result.data;

        // Заполняем аватар, имя, email
        const name = currentFriendData.displayName || 'Пользователь';
        document.getElementById('friendProfileAvatar').textContent = name[0].toUpperCase();
        document.getElementById('friendProfileName').textContent = name;
        // email других пользователей не показываем — приватность
        document.getElementById('friendProfileEmail').textContent = '';

        // Уровень
        const xp = currentFriendData.totalXp || 0;
        const currentLevel = getCurrentLevel(xp);
        const progress = getXpProgress(xp);
        const nextLevel = getNextLevel(xp);
        const xpRounded = Math.round(xp);
        const progressText = nextLevel ? `${xpRounded}/${nextLevel.minXp} XP` : `${xpRounded}+ XP`;

        document.getElementById('friendLevelLvl').textContent = currentLevel.id + ' LVL';
        document.getElementById('friendLevelTitle').textContent = currentLevel.name;
        document.getElementById('friendLevelProgressText').textContent = progressText;
        document.getElementById('friendLevelFill').style.width = progress + '%';

        // Достижения
        const achievements = currentFriendData.achievements || {};
        updateAchievementsUI('friendAchievements', achievements);
        const visible = getAchievementsVisibility();
        const achContainer = document.getElementById('friendAchievements');
        if (achContainer) achContainer.classList.toggle('hidden', !visible);

        // Статистика
        let workouts = [];
        let totalSeconds = 0;
        let totalExercises = 0;

        try {
            const workoutsResult = await getUserWorkoutsFromFirestore(friendId);
            if (workoutsResult.success) {
                workouts = workoutsResult.data.filter((w) => !(w.title || '').includes('Зарядка'));
                totalSeconds = workouts.reduce((sum, w) => sum + (w.durationSeconds || 0), 0);
                totalExercises = workouts.reduce((sum, w) => {
                    const completed = w.exercises?.filter((e) => e.completed === true).length || 0;
                    return sum + completed;
                }, 0);
            }
        } catch (error) {
            console.warn('⚠️ Ошибка загрузки тренировок друга:', error);
        }

        document.getElementById('friendTotalWorkouts').textContent = workouts.length;
        document.getElementById('friendTotalMinutes').textContent = Math.floor(totalSeconds / 60);
        document.getElementById('friendTotalExercises').textContent = totalExercises;

        // ★★★ РЕНДЕРИМ КНОПКИ ДЛЯ ПРОСМОТРА ДРУГА ★★★
        renderFriendProfileActions('friend');

        openModal('friendProfileModal');

        checkDailyTasksAfterFriendProfile(friendId);
    } catch (error) {
        console.error('Ошибка загрузки профиля друга:', error);
        showToast('❌ Ошибка загрузки профиля друга');
    }
}

async function removeFriendFromList(friendId) {
    const user = await getFirebaseUser();
    if (!user) {
        showToast('❌ Пользователь не авторизован');
        return false;
    }

    try {
        const friendProfile = await getUserProfile(friendId);
        const friendName = friendProfile.success ? friendProfile.data.displayName : 'Пользователь';

        // ★★★ ПРОВЕРЯЕМ, ЕСТЬ ЛИ ДРУГ В СПИСКЕ ★★★
        const userDoc = await firebase.firestore().collection('users').doc(user.uid).get();
        const currentFriends = userDoc.data()?.friends || [];

        if (!currentFriends.includes(friendId)) {
            showToast('⚠️ Этот пользователь уже не в друзьях');
            return false;
        }

        const updatedFriends = currentFriends.filter((id) => id !== friendId);
        await firebase.firestore().collection('users').doc(user.uid).update({ friends: updatedFriends });

        const friendDoc = await firebase.firestore().collection('users').doc(friendId).get();
        const friendFriends = friendDoc.data()?.friends || [];
        const updatedFriendFriends = friendFriends.filter((id) => id !== user.uid);
        await firebase.firestore().collection('users').doc(friendId).update({ friends: updatedFriendFriends });

        const shownFriendNotifications = JSON.parse(localStorage.getItem('shownFriendNotifications') || '[]');
        const updatedShown = shownFriendNotifications.filter((id) => id !== friendId);
        localStorage.setItem('shownFriendNotifications', JSON.stringify(updatedShown));

        const prevFriends = JSON.parse(localStorage.getItem('prevFriendsList') || '[]');
        const updatedPrev = prevFriends.filter((f) => f.id !== friendId);
        localStorage.setItem('prevFriendsList', JSON.stringify(updatedPrev));

        return { success: true, friendName: friendName };
    } catch (error) {
        console.error('Ошибка удаления друга:', error);

        // ★★★ ЕСЛИ ДРУГ УЖЕ УДАЛЁН ★★★
        if (error.code === 'not-found') {
            showToast('⚠️ Этот пользователь уже не в друзьях');
            await renderFriendsInProfile();
            return false;
        }

        showToast('❌ Ошибка при удалении друга');
        return false;
    }
}
