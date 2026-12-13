// =================== ИСТОРИЯ ДРУЗЕЙ ===================

// Переменные для фильтра
let selectedFriendForHistory = 'all';
let tempSelectedFriendForHistory = 'all';

/*** Получить историю тренировок всех друзей (с учётом их настроек видимости)*/
function formatRelativeDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const targetDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const diffDays = Math.floor((today - targetDate) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'сегодня';
    if (diffDays === 1) return 'вчера';
    if (diffDays <= 7) return `${diffDays} ${declOfNum(diffDays, ['день', 'дня', 'дней'])} назад`;

    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}.${month}.${year}`;
}

/**
 * Обновить отображение выбранного друга в кнопке
 */
function updateSelectedFriendName() {
    const nameEl = document.getElementById('selectedFriendName');
    if (!nameEl) return;

    if (selectedFriendForHistory === 'all') {
        nameEl.textContent = 'Все';
        return;
    }

    getFriendsList().then((result) => {
        if (result.success) {
            const friend = result.data.find((f) => f.id === selectedFriendForHistory);
            if (friend) {
                nameEl.textContent = friend.displayName || 'Пользователь';
            } else {
                nameEl.textContent = 'Все';
                selectedFriendForHistory = 'all';
            }
        }
    });
}

/**
 * Открыть модалку выбора друга для истории
 */
function openFriendHistoryFilterModal() {
    const oldModal = document.getElementById('friendHistoryFilterModal');
    if (oldModal) oldModal.remove();

    tempSelectedFriendForHistory = selectedFriendForHistory;

    getFriendsList().then((result) => {
        const friends = result.success ? result.data : [];

        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        overlay.id = 'friendHistoryFilterModal';
        overlay.innerHTML = `
            <div class="modal-content" style="max-width: 400px;">
                <div class="modal-title">Выберите друга</div>
                <div class="scroll-wrapper" style="max-height: 300px; overflow-y: auto; margin-bottom: 0.5rem;">
                    <!-- Блок "Все" -->
                    <div class="friend-itemMOD" data-friend-id="all" onclick="selectFriendHistoryFilter('all')">
                        <div class="friend-avatar" style="background: var(--accent-light); color: var(--accent);">
                            <i class="fa-solid fa-users" style="font-size: 1rem;"></i>
                        </div>
                        <div class="friend-info">
                            <strong>Все</strong>
                            <span>Показать всех друзей</span>
                        </div>
                        <button class="item-action"><i class="fa-solid fa-chevron-right"></i></button>
                    </div>

                    <!-- Реальные друзья -->
                    ${friends
                        .map((f) => {
                            const level = getCurrentLevel(f.totalXp || 0).id;
                            const xp = Math.round(f.totalXp || 0);
                            return `
                            <div class="friend-itemMOD" data-friend-id="${escapeHtml(f.id)}" onclick="selectFriendHistoryFilter(${htmlArgument(f.id)})">
                                <div class="friend-avatar">${escapeHtml((f.displayName || 'П')[0].toUpperCase())}</div>
                                <div class="friend-info">
                                    <strong>${escapeHtml(f.displayName || 'Пользователь')}</strong>
                                    <span>Уровень ${escapeHtml(level)} · ${escapeHtml(xp)} XP</span>
                                </div>
                                <button class="item-action"><i class="fa-solid fa-chevron-right"></i></button>
                            </div>
                        `;
                        })
                        .join('')}
                </div>
                <div style="display: flex; gap: 0.5rem;">
                    <button class="btn btn-secondary" onclick="closeFriendHistoryFilterModal()" style="flex: 1;">Отмена</button>
                    <button class="btn btn-primary" id="applyFriendFilterBtn" style="flex: 1;">Применить</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);
        overlay.style.display = 'flex';
        void overlay.offsetWidth;
        overlay.classList.add('modal-overlay-visible');

        document.getElementById('applyFriendFilterBtn').addEventListener('click', function () {
            applyFriendHistoryFilter();
        });
    });
}

function closeFriendHistoryFilterModal() {
    closeModal('friendHistoryFilterModal');
}

function selectFriendHistoryFilter(friendId) {
    tempSelectedFriendForHistory = friendId;

    document.querySelectorAll('#friendHistoryFilterModal .friend-itemMOD').forEach((el) => {
        const isSelected = el.dataset.friendId === friendId;
        el.classList.toggle('selected', isSelected);
    });
}

function applyFriendHistoryFilter() {
    selectedFriendForHistory = tempSelectedFriendForHistory;
    closeFriendHistoryFilterModal();
    updateSelectedFriendName();
    renderFriendsHistory();
}

let historyJob = null,
    historyOwner = null,
    historyMarkup = null;
function renderFriendsHistory(ids) {
    const container = document.getElementById('friendsHistoryContainer');
    const owner = firebase.auth().currentUser?.uid;
    if (!container || !owner) return;
    historyOwner = owner;
    if (!isFriendsHistoryVisible()) {
        historyJob?.disconnect();
        historyJob = historyMarkup = null;
        stopPages(container);
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">🔒</span>
                <h3 class="empty-title">История скрыта</h3>
                <p class="empty-text">Вы скрыли историю друзей. Включите в настройках, чтобы видеть.</p>
            </div>
        `;
        return;
    }
    const selected = selectedFriendForHistory;
    const friends = ids || Cache.getProfile(owner)?.friends;
    const key = JSON.stringify([owner, selected, friends]);
    if (historyMarkup?.key === key && Date.now() - historyMarkup.at < 60000) return;
    historyJob?.disconnect();
    stopPages(container);
    const ticket = (historyMarkup = { key, at: Date.now() });
    const valid = () => historyMarkup === ticket && owner === firebase.auth().currentUser?.uid;
    const start = () => {
        if (!valid()) return;
        historyJob?.disconnect();
        historyJob = null;
        let sources;
        const seen = new Set();
        async function read() {
            if (!sources) {
                const all =
                    friends ||
                    (await firebase.firestore().collection('users').doc(owner).get()).data()?.friends ||
                    [];
                const ids = [...new Set(all)].filter((id) => selected === 'all' || id === selected);
                const profiles = await getProfilesBatch(ids);
                if (!valid()) throw Error('Список изменился');
                const visible = ids.filter(
                    (id) => profiles[id]?.friends?.includes(owner) && profiles[id].friendsHistoryVisible !== false
                );
                sources = [];
                for (let i = 0; i < visible.length; i += 10) {
                    const group = visible.slice(i, i + 10);
                    for (const [collection, field] of [
                        ['workouts', 'date'],
                        ['userEvents', 'timestamp']
                    ]) {
                        const query = firebase.firestore().collection(collection).where('userId', 'in', group);
                        sources.push({ query, field, profiles, items: [], more: true });
                    }
                }
            }
            // Merge chronological streams. Keep unconsumed heads for the next page.
            for (const source of sources) {
                if (!source.more || source.items.length) continue;
                if (!valid()) throw Error('Список изменился');
                const { query, field, profiles } = source;
                let page;
                try {
                    page = await queryPage(query.orderBy(field, 'desc'), source.cursor, 12);
                } catch (e) {
                    if (e.code !== 'failed-precondition' || source.cursor) throw e;
                    // Legacy databases without the composite index must sort this group locally.
                    const rows = [];
                    await scanPages(query, (d) => rows.push(d), 40);
                    page = { rows, more: false };
                }
                const workout = field === 'date';
                for (const doc of page.rows) {
                    const d = doc.data(),
                        name = profiles[d.userId]?.displayName || 'Пользователь';
                    const id = field + ':' + doc.id;
                    if (seen.has(id)) continue;
                    seen.add(id);
                    if (workout && (!getWorkoutIcon(d) || getWorkoutIcon(d) === 'charging')) continue;
                    if (!workout && !['level_up', 'achievement_unlocked'].includes(d.type)) continue;
                    source.items.push({
                        friendId: d.userId,
                        friendName: name,
                        friendAvatar: name[0].toUpperCase(),
                        type: workout ? 'workout' : d.type,
                        data: workout ? d : d.data || {},
                        timestamp: workout ? new Date(d.date).getTime() / 1000 : d.timestamp?.seconds || 0
                    });
                }
                source.items.sort((a, b) => b.timestamp - a.timestamp);
                source.cursor = page.cursor;
                source.more = page.more;
            }
            const rows = [];
            while (rows.length < 12 && !sources.some((s) => s.more && !s.items.length)) {
                let latest;
                for (const s of sources)
                    if (s.items.length && (!latest || s.items[0].timestamp > latest.items[0].timestamp)) latest = s;
                if (!latest) break;
                rows.push(latest.items.shift());
            }
            return { rows, more: sources.some((s) => s.more || s.items.length) };
        }
        showPages(
            container,
            read,
            (allItems) => {
                let html = '';
                let currentFriend = '';

                allItems.forEach((item) => {
                    // Если это новый пользователь — закрываем старую группу и открываем новую
                    if (currentFriend !== item.friendId) {
                        // Закрываем предыдущую группу и контейнер событий
                        if (currentFriend !== '') {
                            html += `</div></div>`; // Закрываем events и group
                        }

                        currentFriend = item.friendId;

                        // Открываем новую группу
                        html += `<div class="friend-history-group">`;

                        // Аватар + имя
                        html += `
            <div class="friend-history-header">
                <div class="friend-history-avatar">${escapeHtml(item.friendAvatar)}</div>
                <span class="friend-history-name">${escapeHtml(item.friendName)}</span>
            </div>
        `;

                        // Открываем контейнер событий
                        html += `<div class="friend-history-events">`;
                    }

                    const relativeDate = formatRelativeDateFromTimestamp(item.timestamp);

                    if (item.type === 'workout') {
                        // Тренировка
                        const w = item.data;
                        const totalEx = w.exercises?.length || 0;
                        const completedEx = w.exercises?.filter((e) => e.completed === true).length || 0;
                        const xpEarned = w.xpEarned || 0;
                        const minutes = Math.floor((w.durationSeconds || 0) / 60);

                        html += `
            <div class="history-item">
                <div class="history-item-header">
                    <strong class="history-item-title" style="font-size:0.75rem;">${escapeHtml(w.title || 'Тренировка')}</strong>
                    <span class="history-item-date" style="font-size:0.65rem;">${escapeHtml(relativeDate)}</span>
                </div>
                <div class="history-item-details" style="font-size:0.65rem;">
                    ${escapeHtml(minutes)} мин · ${escapeHtml(completedEx)}/${escapeHtml(totalEx)} ${escapeHtml(declOfNum(totalEx, ['упражнение', 'упражнения', 'упражнений']))} · ${escapeHtml(xpEarned.toFixed(1))} XP
                </div>
            </div>
        `;
                    } else if (item.type === 'level_up') {
                        // Новый уровень
                        const level = item.data.level || '?';
                        const levelName = item.data.levelName || '';
                        html += `
            <div class="history-item" style="border-left-color: var(--gold);">
                <div class="history-item-header">
                    <strong class="history-item-title" style="font-size:0.75rem;">Новый уровень</strong>
                    <span class="history-item-date" style="font-size:0.65rem;">${escapeHtml(relativeDate)}</span>
                </div>
                <div class="history-item-details" style="font-size:0.65rem;">
                    Достиг ${escapeHtml(level)} уровня - "${escapeHtml(levelName)}"
                </div>
            </div>
        `;
                    } else if (item.type === 'achievement_unlocked') {
                        // Новое достижение
                        const achName = item.data.achievementName || 'Достижение';
                        html += `
            <div class="history-item" style="border-left-color: var(--gold);">
                <div class="history-item-header">
                    <strong class="history-item-title" style="font-size:0.75rem;">Новое достижение</strong>
                    <span class="history-item-date" style="font-size:0.65rem;">${escapeHtml(relativeDate)}</span>
                </div>
                <div class="history-item-details" style="font-size:0.65rem;">
                    Получил достижение - "${escapeHtml(achName)}"
                </div>
            </div>
        `;
                    }
                });

                // Закрываем последнюю группу после цикла
                if (currentFriend !== '') {
                    html += `</div></div>`; // Закрываем events и group
                }

                return html;
            },
            '<div class="empty-state"><span class="empty-icon">📋</span><h3 class="empty-title">Нет активности</h3></div>',
            Skeleton.historyRowList(3)
        );
    };
    if (!('IntersectionObserver' in window)) return start();
    historyJob = new IntersectionObserver(
        (entries) => {
            if (entries.some((e) => e.isIntersecting)) start();
        },
        { rootMargin: '180px' }
    );
    historyJob.observe(container);
}

function refreshFriendsHistory() {
    const friendsTab = document.getElementById('profileTab-friends');
    if (friendsTab && friendsTab.classList.contains('profile-tab-content-active')) {
        renderFriendsHistory();
    }
}

function formatRelativeDateFromTimestamp(timestamp) {
    if (!timestamp) return 'недавно';
    const date = new Date(timestamp * 1000);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const targetDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const diffDays = Math.floor((today - targetDate) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'сегодня';
    if (diffDays === 1) return 'вчера';
    if (diffDays <= 7) return `${diffDays} ${declOfNum(diffDays, ['день', 'дня', 'дней'])} назад`;

    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return `${day}.${month}`;
}

// =================== ИСТОРИЯ ДРУЗЕЙ - ВИДИМОСТЬ ===================

const FRIENDS_HISTORY_VISIBILITY_KEY = 'friendsHistoryVisible';

/**
 * Получить настройку видимости истории друзей
 */
function isFriendsHistoryVisible() {
    return localStorage.getItem(FRIENDS_HISTORY_VISIBILITY_KEY) !== 'false';
}

function updateFriendsHistoryStatusUI(visible) {
    const statusEl = document.getElementById('friendsHistoryStatus');
    if (statusEl) {
        statusEl.textContent = visible ? 'Показана' : 'Скрыта';
    }

    // ★★★ УБИРАЕМ СКРЫТИЕ БЛОКА ★★★
    // Блок всегда виден, но внутри будет показываться разный контент
    const block = document.getElementById('friends-history-block');
    if (block) {
        block.style.display = 'block'; // Всегда показываем блок
    }

    // Обновляем контент внутри блока
    renderFriendsHistory();
}

function toggleFriendsHistoryVisibility() {
    const current = isFriendsHistoryVisible();
    const newState = !current;

    showConfirmModal(
        newState ? 'Показать историю друзей?' : 'Скрыть историю друзей?',
        newState
            ? 'Ваша история тренировок снова будет видна друзьям, и вы будете видеть их историю.'
            : 'Ваша история тренировок будет скрыта от друзей, и вы не будете видеть их историю.',
        async function () {
            localStorage.setItem(FRIENDS_HISTORY_VISIBILITY_KEY, String(newState));
            updateFriendsHistoryStatusUI(newState);

            const user = await getFirebaseUser();
            if (user) {
                await updateUserProfile(user.uid, {
                    friendsHistoryVisible: newState
                });
            }

            // ★★★ ПРОСТО ОБНОВЛЯЕМ КОНТЕНТ, БЛОК НЕ СКРЫВАЕТСЯ ★★★
            renderFriendsHistory();

            showToast(`✅ История друзей ${newState ? 'показана' : 'скрыта'}`);
        },
        newState ? 'Показать' : 'Скрыть'
    );
}

/**
 * Загрузить настройку видимости из профиля пользователя
 */
async function loadFriendsHistoryVisibilityFromProfile() {
    const user = await getFirebaseUser();
    if (!user) return;

    try {
        const profileResult = await getUserProfile(user.uid);
        if (profileResult.success && profileResult.data.friendsHistoryVisible !== undefined) {
            const visible = profileResult.data.friendsHistoryVisible;
            localStorage.setItem(FRIENDS_HISTORY_VISIBILITY_KEY, String(visible));
            updateFriendsHistoryStatusUI(visible);
        } else {
            // Если в профиле нет настройки, используем localStorage
            const visible = isFriendsHistoryVisible();
            updateFriendsHistoryStatusUI(visible);
        }
    } catch (error) {
        console.warn('Ошибка загрузки настройки видимости истории:', error);
        const visible = isFriendsHistoryVisible();
        updateFriendsHistoryStatusUI(visible);
    }
}

// =================== СОХРАНЕНИЕ СОБЫТИЙ В FIRESTORE ===================

/**
 * Сохранить событие в Firestore
 */
async function saveUserEvent(userId, type, data) {
    try {
        await firebase.firestore().collection('userEvents').add({
            userId: userId,
            type: type,
            data: data,
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
    } catch (error) {
        console.error('❌ Ошибка сохранения события:', error);
    }
}
