// ===================УВЕДОМЛЕНИЕ О РЕЙТИНГЕ ===================
function checkRankNotification(currentRank, type) {
    const key = type === 'world' ? LAST_WORLD_RANK_KEY : LAST_FRIENDS_RANK_KEY;
    const lastRank = parseInt(localStorage.getItem(key) || '0');

    // Проверяем, улучшился ли рейтинг
    if (currentRank < lastRank || lastRank === 0) {
        const rankText = currentRank <= 3 ? '🥇' : currentRank <= 10 ? '⭐' : '📈';
        const rankName = type === 'world' ? 'мировом' : 'дружеском';

        const id = `${type}_rank_${currentRank}_${Date.now()}`;
        if (!isNotificationSeen(id)) {
            // ★★★ ДЛЯ ОБОИХ ТИПОВ ОТКРЫВАЕМ СТАТИСТИКУ ★★★
            const okAction = function () {
                // Переключаемся на вкладку "world" в статистике
                switchStatsTab('world');
                window.navigateTo('stats');
                setTimeout(() => {
                    loadWorldLeaderboard();
                    loadFriendsLeaderboard();
                }, 300);
            };

            showNotification(
                rankText,
                `В ${rankName} рейтинге вы на ${currentRank}-м месте!`,
                null,
                true, // autoClose
                okAction
            );
            markNotificationSeen(id);
        }
    }

    localStorage.setItem(key, String(currentRank));
}

// ===================МИРОВОЙ РЕЙТИНГ ===================
async function loadWorldLeaderboard() {
    const container = document.getElementById('worldLeaderboard');
    if (!container) return;
    const uid = firebase.auth().currentUser?.uid;
    if (!uid) return;
    const seen = new Set();
    const query = firebase.firestore().collection('users').orderBy('totalXp', 'desc');
    return showPages(
        container,
        async (cursor) => {
            const page = await queryPage(query, cursor, 15);
            return { ...page, rows: uniqueRows(page.rows, seen).map((d) => ({ ...d.data(), id: d.id })) };
        },
        (users, start) => {
            const visible = getAchievementsVisibility();
            return users
                .map((userData, index) => {
                    const position = start + index + 1;
                    if (userData.id === uid) checkRankNotification(position, 'world');
                    const achievements = userData.achievements || {};
                    const isCurrentUser = userData.id === uid;
                    const level = getCurrentLevel(userData.totalXp || 0).id;

                    // ★★★ ОКРУГЛЯЕМ XP ДО ЦЕЛОГО ★★★
                    const xpRounded = Math.round(userData.totalXp || 0);

                    let infoHtml = '';
                    if (visible) {
                        const achievementIcons = [
                            { id: 'friendly', icon: 'fa-solid fa-user-group' },
                            { id: 'marathoner', icon: 'fa-solid fa-dumbbell' },
                            { id: 'fitnessMaster', icon: 'fa-solid fa-heart-pulse' },
                            { id: 'unstoppable', icon: 'fa-solid fa-fire' },
                            { id: 'ironEndurance', icon: 'fa-solid fa-stopwatch' },
                            { id: 'masterOfStyles', icon: 'fa-solid fa-award' },
                            { id: 'vip', icon: 'fa-solid fa-crown' }
                        ];
                        infoHtml = achievementIcons
                            .map((a) => {
                                const unlocked = achievements[a.id] === true;
                                return `<span class="achievement-icon-top ${escapeHtml(unlocked ? 'unlocked' : 'locked')}"><i class="${escapeHtml(a.icon)}"></i></span>`;
                            })
                            .join('');
                    } else {
                        infoHtml = `<span style="font-size:0.6rem; color:var(--slate);">Уровень ${escapeHtml(level)}</span>`;
                    }

                    return `<div class="item-card ${escapeHtml(isCurrentUser ? 'current-user' : '')}">
                <div class="item-icon" style="width:40px;height:40px;min-width:40px;background:var(--accent-light);border-radius:10px;display:flex;align-items:center;justify-content:center;">
                    <span style="font-size:1rem;font-weight:700;color:var(--accent);">${escapeHtml(position)}</span>
                </div>
                <div class="item-info">
                    <h3 class="item-title">${escapeHtml(userData.displayName || 'Пользователь')}</h3>
                    <p class="item-desc">${infoHtml}</p>
                </div>
                <div class="item-xp">${escapeHtml(xpRounded)} XP</div>
            </div>`;
                })
                .join('');
        },
        '<p class="modal-text">Пока нет пользователей</p>',
        Skeleton.itemCardList(4)
    );
}

// ===================РЕЙТИНГ ДРУЗЕЙ ===================
async function loadFriendsLeaderboard() {
    const container = document.getElementById('friendsLeaderboard');
    if (!container) {
        console.warn('Контейнер friendsLeaderboard не найден');
        return;
    }

    container.innerHTML = Skeleton.itemCardList(3);

    try {
        const user = await getFirebaseUser();
        if (!user) {
            container.innerHTML =
                '<div style="text-align:center;color:var(--slate);padding:2rem 0;">Авторизуйтесь, чтобы увидеть рейтинг друзей</div>';
            return;
        }

        const friendsResult = await getFriendsList();
        if (!friendsResult.success) {
            container.innerHTML =
                '<div style="text-align:center;color:var(--slate);padding:2rem 0;">Ошибка загрузки друзей</div>';
            return;
        }

        const friends = friendsResult.data || [];

        const userProfileResult = await getUserProfile(user.uid);
        if (!userProfileResult.success) {
            container.innerHTML =
                '<div style="text-align:center;color:var(--slate);padding:2rem 0;">Ошибка загрузки друзей</div>';
            return;
        }

        let allUsers = [{ id: user.uid, ...userProfileResult.data, isCurrentUser: true }];

        friends.forEach((friend) => {
            allUsers.push({ ...friend, isCurrentUser: false });
        });

        allUsers.sort((a, b) => (b.totalXp || 0) - (a.totalXp || 0));

        const currentRank = allUsers.findIndex((u) => u.id === user.uid) + 1;
        if (currentRank > 0) {
            checkRankNotification(currentRank, 'friends');
        }

        const visible = getAchievementsVisibility();

        const friendRankRow = (userData, index) => {
            const position = index + 1;
            const isCurrentUser = userData.isCurrentUser;
            const name = userData.displayName || 'Пользователь';
            const achievements = userData.achievements || {};
            const level = getCurrentLevel(userData.totalXp || 0).id;

            // ★★★ ОКРУГЛЯЕМ XP ДО ЦЕЛОГО ★★★
            const xpRounded = Math.round(userData.totalXp || 0);

            let infoHtml = '';
            if (visible) {
                const achievementIcons = [
                    { id: 'friendly', icon: 'fa-solid fa-user-group' },
                    { id: 'marathoner', icon: 'fa-solid fa-dumbbell' },
                    { id: 'fitnessMaster', icon: 'fa-solid fa-heart-pulse' },
                    { id: 'unstoppable', icon: 'fa-solid fa-fire' },
                    { id: 'ironEndurance', icon: 'fa-solid fa-stopwatch' },
                    { id: 'masterOfStyles', icon: 'fa-solid fa-award' },
                    { id: 'vip', icon: 'fa-solid fa-crown' }
                ];
                infoHtml = achievementIcons
                    .map((a) => {
                        const unlocked = achievements[a.id] === true;
                        return `<span class="achievement-icon-top ${escapeHtml(unlocked ? 'unlocked' : 'locked')}"><i class="${escapeHtml(a.icon)}"></i></span>`;
                    })
                    .join('');
            } else {
                infoHtml = `<span style="font-size:0.6rem; color:var(--slate);">Уровень ${escapeHtml(level)}</span>`;
            }

            return `<div class="item-card ${escapeHtml(isCurrentUser ? 'current-user' : '')}">
                <div class="item-icon" style="width:40px;height:40px;min-width:40px;background:var(--accent-light);border-radius:10px;display:flex;align-items:center;justify-content:center;">
                    <span style="font-size:1rem;font-weight:700;color:var(--accent);">${escapeHtml(position)}</span>
                </div>
                <div class="item-info">
                    <h3 class="item-title">${escapeHtml(name)}</h3>
                    <p class="item-desc">${infoHtml}</p>
                </div>
                <div class="item-xp">${escapeHtml(xpRounded)} XP</div>
            </div>`;
        };
        if (friends.length) return localPages(container, allUsers, 15, friendRankRow);
        let html = friendRankRow(allUsers[0], 0);
        if (friends.length === 0) {
            html += `
        <div class="empty-state">
            <span class="empty-icon">👥</span>
            <h3 class="empty-title">Нет друзей</h3>
            <p class="empty-text">Добавьте друзей, чтобы соревноваться!</p>
            <button class="btn btn-primary" onclick="focusFriendSearch()">
                <i class="fa-solid fa-magnifying-glass"></i> Найти друзей
            </button>
        </div>`;
        }

        container.innerHTML = html;
    } catch (error) {
        console.error('Ошибка загрузки рейтинга друзей:', error);
        container.innerHTML = `<div style="text-align:center;color:#EF4444;padding:2rem 0;">Ошибка загрузки. Проверьте интернет.</div>`;
    }
}

// =================== ГЛОБАЛЬНЫЕ АГРЕГАТЫ ===================
async function loadGlobalStats(force = false) {
    const container = document.getElementById('globalStatsContainer');
    if (!container) return;

    const ids = ['globalTotalMinutes', 'globalTotalWorkouts', 'globalTotalExercises'];

    let data = Cache.getAggregate('globalStats');

    if (!data || force) {
        try {
            const globalQuery = firebase.firestore().collection('workouts');

            let totalWorkouts = 0,
                totalMinutes = 0,
                totalExercises = 0;

            await scanPages(globalQuery, (doc) => {
                const d = doc.data();
                const icon = d.icon || null;
                if (!icon || icon === 'charging' || d.isSingle === true) return;

                totalWorkouts++;
                totalMinutes += Math.floor((d.durationSeconds || 0) / 60);
                if (Array.isArray(d.exercises)) {
                    totalExercises += d.exercises.filter((e) => e.completed === true).length;
                }
            });

            data = { totalWorkouts, totalMinutes, totalExercises };
            Cache.setAggregate('globalStats', data);
        } catch (error) {
            console.error('loadGlobalStats:', error);
            ids.forEach((id) => {
                const el = document.getElementById(id);
                if (el) el.textContent = '—';
            });
            return;
        }
    }

    const minutesEl = document.getElementById('globalTotalMinutes');
    const workoutsEl = document.getElementById('globalTotalWorkouts');
    const exercisesEl = document.getElementById('globalTotalExercises');
    if (minutesEl) minutesEl.textContent = formatBigNumber(data.totalMinutes);
    if (workoutsEl) workoutsEl.textContent = formatBigNumber(data.totalWorkouts);
    if (exercisesEl) exercisesEl.textContent = formatBigNumber(data.totalExercises);
}

// Форматирование больших чисел: 1234 → 1 234, 12345 → 12,3K, 1234567 → 1,2M
function formatBigNumber(num) {
    if (num === undefined || num === null || isNaN(num)) return '0';
    const n = Number(num);
    if (n < 1000) return String(n);
    if (n < 10000) return n.toLocaleString('ru-RU');
    if (n < 1000000) return (n / 1000).toFixed(1).replace('.', ',') + 'K';
    return (n / 1000000).toFixed(1).replace('.', ',') + 'M';
}

// =================== ПЛАШКА: ПОЛЬЗОВАТЕЛИ ===================
const userCounts = new Map();
async function countProfiles(field, since) {
    const user = firebase.auth().currentUser;
    if (!user) throw Error('Нет авторизации');
    const key = user.uid + ':' + (field || 'all');
    if (userCounts.has(key)) return userCounts.get(key);
    const job = (async () => {
        const project = firebase.app().options.projectId;
        const structuredQuery = { from: [{ collectionId: 'users' }] };
        if (field)
            structuredQuery.where = {
                fieldFilter: {
                    field: { fieldPath: field },
                    op: since ? 'GREATER_THAN_OR_EQUAL' : 'EQUAL',
                    value: since ? { timestampValue: since.toISOString() } : { booleanValue: true }
                }
            };
        const response = await fetch(
            'https://firestore.googleapis.com/v1/projects/' +
                project +
                '/databases/(default)/documents:runAggregationQuery',
            {
                method: 'POST',
                headers: {
                    Authorization: 'Bearer ' + (await user.getIdToken()),
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    structuredAggregationQuery: { structuredQuery, aggregations: [{ alias: 'total', count: {} }] }
                })
            }
        );
        if (!response.ok) throw Error('Firestore count ' + response.status);
        const result = (await response.json()).find((r) => r.result)?.result?.aggregateFields?.total?.integerValue;
        if (result == null) throw Error('Нет результата подсчёта');
        return Number(result);
    })();
    userCounts.set(key, job);
    try {
        return await job;
    } finally {
        userCounts.delete(key);
    }
}
async function loadGlobalUsersCount(force = false) {
    const el = document.getElementById('globalTotalUsers');
    if (!el) return;

    let total = Cache.getAggregate('usersCount');

    if (!total || force) {
        try {
            total = await countProfiles();
            Cache.setAggregate('usersCount', total);
        } catch (e) {
            el.textContent = '—';
            return;
        }
    }

    el.textContent = formatBigNumber(total);
    const labelEl = document.getElementById('globalTotalUsersLabel');
    if (labelEl) labelEl.textContent = declOfNum(total, ['человек', 'человека', 'человек']);
}

async function updatePremiumCounter(force = false) {
    try {
        const user = await getFirebaseUser();
        if (!user) return 0;

        let premiumCount = Cache.getAggregate('premiumCount');

        if (premiumCount === null || premiumCount === undefined || force) {
            premiumCount = await countProfiles('premium');
            Cache.setAggregate('premiumCount', premiumCount);
        }

        document.querySelectorAll('#premiumCounter').forEach((el) => {
            el.textContent = `PREMIUM оформили: ${premiumCount} ${declOfNum(premiumCount, ['пользователь', 'пользователя', 'пользователей'])}`;
        });

        return premiumCount;
    } catch (error) {
        console.error('updatePremiumCounter:', error);
        return 0;
    }
}

// =================== ПЛАШКА: ОНЛАЙН СЕЙЧАС ===================
async function loadOnlineUsersCount() {
    const el = document.getElementById('globalOnlineUsers');
    const labelEl = document.getElementById('globalOnlineUsersLabel');
    if (!el) return;
    el.textContent = '...';

    try {
        const user = await getFirebaseUser();
        if (!user) {
            el.textContent = '—';
            return;
        }

        const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000);

        const count = await countProfiles('lastSeenAt', fifteenMinAgo);
        el.textContent = formatBigNumber(count);

        if (labelEl) {
            labelEl.textContent = declOfNum(count, ['человек', 'человека', 'человек']);
        }
    } catch (error) {
        console.error('❌ Ошибка загрузки онлайн-пользователей:', error);
        el.textContent = '—';
    }
}

// =================== ДОСТИЖЕНИЯ СООБЩЕСТВА ===================
async function loadCommunityAchievements() {
    const container = document.getElementById('communityAchievementsContainer');
    if (!container) return;

    const achievementsMap = {
        friendly: 'communityPercFriendly',
        marathoner: 'communityPercMarathoner',
        fitnessMaster: 'communityPercFitnessMaster',
        unstoppable: 'communityPercUnstoppable',
        ironEndurance: 'communityPercIronEndurance',
        masterOfStyles: 'communityPercMasterOfStyles',
        vip: 'communityPercVip'
    };

    try {
        const user = await getFirebaseUser();
        if (!user) return;

        // ★ КЭШ на 10 минут
        let data = Cache.getAggregate('communityAchievements:' + user.uid);

        if (!data) {
            const totalUsers = Cache.getAggregate('usersCount') ?? (await countProfiles());
            const counts = {};
            const profile = await getUserProfile(user.uid);
            const myAchievements = profile.data?.achievements || {};
            await Promise.all(
                Object.keys(achievementsMap).map(async (key) => {
                    counts[key] = await countProfiles('achievements.' + key);
                })
            );
            data = { counts, totalUsers, myAchievements };
            Cache.setAggregate('communityAchievements:' + user.uid, data);
        }

        // ★ Рендер
        for (const [key, count] of Object.entries(data.counts)) {
            const percent = data.totalUsers > 0 ? Math.round((count / data.totalUsers) * 100) : 0;
            const el = document.getElementById(achievementsMap[key]);
            if (el) el.textContent = percent + '%';

            const tile = el?.closest('.community-achievement-tile');
            const icon = tile?.querySelector('.community-achievement-icon');
            if (icon) {
                const hasIt = data.myAchievements[key] === true;
                icon.classList.toggle('unlocked', hasIt);
                icon.classList.toggle('locked', !hasIt);
            }
        }
    } catch (error) {
        console.error('❌ loadCommunityAchievements:', error);
    }
}
