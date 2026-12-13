// ===================СИСТЕМА УВЕДОМЛЕНИЙ ===================
const NOTIFICATIONS_KEY = 'notificationsSeen';
const LAST_VISIT_KEY = 'lastVisitDate';
const LAST_WORLD_RANK_KEY = 'lastWorldRank';
const LAST_FRIENDS_RANK_KEY = 'lastFriendsRank';

let notificationQueue = [];
let isNotificationShowing = false;
const shownThisSession = new Set();

const notificationContainer = document.getElementById('notificationContainer');
const notificationCard = document.getElementById('notificationCard');
const notificationIcon = document.getElementById('notificationIcon');
const notificationText = document.getElementById('notificationText');
const notificationOkBtn = document.getElementById('notificationOkBtn');

notificationContainer.style.display = 'block';

function showNotification(icon, text, actionCallback, autoClose = true, okAction = null) {
    // ★★★ НЕ ПОКАЗЫВАЕМ УВЕДОМЛЕНИЯ НА ЭКРАНАХ АВТОРИЗАЦИИ ★★★
    const forbiddenPages = [
        'page-hero',
        'page-loading',
        'page-login',
        'page-login-password',
        'page-register',
        'page-register-email',
        'page-register-password',
        'page-register-verify'
    ];
    for (const id of forbiddenPages) {
        const el = document.getElementById(id);
        if (el && el.classList.contains('page-active')) {
            return;
        }
    }

    // ★★★ ЗВУК SMS ДЛЯ ЛЮБОГО УВЕДОМЛЕНИЯ ★★★
    soundSms.currentTime = 0;
    soundSms.play().catch(() => {});

    const isInvite = text.includes('приглашает') || text.includes('пригласил');
    const isFriendRequest = text.includes('заявка в друзья');
    const isFriendAccepted = text.includes('новый друг');

    // ★★★ ЕСЛИ ЭТО УВЕДОМЛЕНИЕ ОТ ДРУГОГО ПОЛЬЗОВАТЕЛЯ — ПОКАЗЫВАЕМ ВСЕГДА ★★★
    if (isInvite || isFriendRequest || isFriendAccepted) {
        const uniqueId = 'user_action_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        notificationQueue.push({
            icon,
            text,
            actionCallback,
            id: uniqueId,
            isInvite: true,
            isFriendRequest: isFriendRequest,
            isFriendAccepted: isFriendAccepted,
            autoClose: true, // ← ИЗМЕНЕНО: теперь авто-скрытие работает
            autoCloseDelay: 5000, // ← 5 СЕКУНД
            okAction: okAction,
            forceShow: true
        });
        if (!isNotificationShowing) {
            processNotificationQueue();
        }
        return;
    }

    // ★★★ ОБЫЧНЫЕ УВЕДОМЛЕНИЯ (СИСТЕМНЫЕ) — ПРОВЕРЯЕМ НА ПОВТОР ★★★
    const notificationId = text + icon;
    const seen = JSON.parse(localStorage.getItem(NOTIFICATIONS_KEY) || '[]');
    if (seen.includes(notificationId)) {
        return;
    }

    notificationQueue.push({
        icon,
        text,
        actionCallback,
        id: notificationId,
        autoClose: autoClose,
        okAction: okAction,
        forceShow: false
    });
    if (!isNotificationShowing) {
        processNotificationQueue();
    }
}

function processNotificationQueue() {
    if (notificationQueue.length === 0 || isNotificationShowing) {
        return;
    }

    isNotificationShowing = true;
    const notification = notificationQueue.shift();

    notificationIcon.textContent = notification.icon;
    notificationText.textContent = notification.text;

    const okBtn = document.getElementById('notificationOkBtn');

    if (notification.actionCallback) {
        okBtn.textContent = 'Принять';
        okBtn.onclick = function (e) {
            if (notification.actionCallback) {
                try {
                    notification.actionCallback();
                } catch (error) {
                    console.error('❌ Ошибка в actionCallback:', error);
                }
            }
            hideNotification();

            if (!notification.forceShow && !notification.isInvite && notification.id) {
                markNotificationSeen(notification.id);
            }
        };

        // ★★★ АВТО-ЗАКРЫТИЕ — 5 СЕКУНД ★★★
        if (notification.autoClose !== false) {
            const delay = notification.autoCloseDelay || 5000;

            setTimeout(() => {
                if (isNotificationShowing) {
                    hideNotification();

                    if (!notification.forceShow && !notification.isInvite && notification.id) {
                        markNotificationSeen(notification.id);
                    }
                }
            }, delay);
        }
    } else {
        okBtn.textContent = 'ОК';
        okBtn.onclick = function () {
            if (notification.okAction) {
                try {
                    notification.okAction();
                } catch (error) {
                    console.error('❌ Ошибка в okAction:', error);
                }
            }

            hideNotification();

            if (notification.isFriendRequest && notification.requestId) {
                const shownRequests = JSON.parse(localStorage.getItem('shownFriendRequests') || '[]');
                if (!shownRequests.includes(notification.requestId)) {
                    shownRequests.push(notification.requestId);
                    localStorage.setItem('shownFriendRequests', JSON.stringify(shownRequests));
                }
                shownThisSession.delete(notification.requestId);
            }

            if (!notification.forceShow && !notification.isInvite && notification.id) {
                markNotificationSeen(notification.id);
            }
        };

        // ★★★ АВТО-ЗАКРЫТИЕ — 5 СЕКУНД ★★★
        if (notification.autoClose !== false) {
            const delay = notification.autoCloseDelay || 5000;

            setTimeout(() => {
                if (isNotificationShowing) {
                    hideNotification();

                    if (notification.isFriendRequest && notification.requestId) {
                        const shownRequests = JSON.parse(localStorage.getItem('shownFriendRequests') || '[]');
                        if (!shownRequests.includes(notification.requestId)) {
                            shownRequests.push(notification.requestId);
                            localStorage.setItem('shownFriendRequests', JSON.stringify(shownRequests));
                        }
                        shownThisSession.delete(notification.requestId);
                    }

                    if (!notification.forceShow && !notification.isInvite && notification.id) {
                        markNotificationSeen(notification.id);
                    }
                }
            }, delay);
        }
    }

    notificationCard.classList.remove('show');
    notificationCard.style.transform = 'translateY(-120px)';
    notificationCard.style.opacity = '0';

    setTimeout(() => {
        notificationCard.classList.add('show');
        notificationCard.style.transform = '';
        notificationCard.style.opacity = '';

        // ★★★ АВТО-ЗАКРЫТИЕ ДЛЯ "ОК" — 5 СЕКУНД ★★★
        if (!notification.actionCallback && notification.autoClose !== false) {
            setTimeout(() => {
                if (isNotificationShowing) {
                    hideNotification();

                    if (!notification.forceShow && !notification.isInvite && notification.id) {
                        markNotificationSeen(notification.id);
                    }
                }
            }, 5000); // ← 5 СЕКУНД
        }
    }, 100);
}

function hideNotification() {
    notificationCard.classList.remove('show');
    isNotificationShowing = false;
    notificationOkBtn.onclick = null;

    setTimeout(() => {
        if (notificationQueue.length > 0) {
            processNotificationQueue();
        }
    }, 400);
}

function showFriendRequestNotification(icon, text, requestId) {
    const shownRequests = JSON.parse(localStorage.getItem('shownFriendRequests') || '[]');
    if (shownRequests.includes(requestId) || shownThisSession.has(requestId)) {
        return;
    }

    shownThisSession.add(requestId);

    notificationQueue.push({
        icon,
        text,
        actionCallback: null,
        okAction: function () {
            TabManager.profile('friends');
            window.navigateTo('profile');
            setTimeout(() => renderFriendsInProfile(), 300);
        },
        id: null,
        isFriendRequest: true,
        requestId: requestId,
        autoClose: true
    });

    if (!isNotificationShowing) {
        processNotificationQueue();
    }
}

function markNotificationSeen(id) {
    const seen = JSON.parse(localStorage.getItem(NOTIFICATIONS_KEY) || '[]');
    if (!seen.includes(id)) {
        seen.push(id);
        localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(seen));
    }
}

function isNotificationSeen(id) {
    const seen = JSON.parse(localStorage.getItem(NOTIFICATIONS_KEY) || '[]');
    return seen.includes(id);
}

function clearSeenNotifications() {
    localStorage.removeItem(NOTIFICATIONS_KEY);
    localStorage.removeItem('shownFriendRequests');
}

// ===================ОБНОВЛЕНИЕ ТОЛЬКО СТРАНИЦ С УВЕДОМЛЕНИЯМИ ===================
let _lastRefreshND = 0;
const REFRESH_ND_COOLDOWN = 30_000;

function refreshNotificationData(force = false) {
    const now = Date.now();
    if (!force && now - _lastRefreshND < REFRESH_ND_COOLDOWN) return;
    _lastRefreshND = now;

    // ★ Критично (для UI, что видно сразу)
    loadProfile();

    // ★ Второстепенно — после отрисовки
    const deferred = () => {
        renderFriendsInProfile();
        loadWorldLeaderboard();
        loadFriendsLeaderboard();
    };

    if ('requestIdleCallback' in window) {
        requestIdleCallback(deferred, { timeout: 2500 });
    } else {
        setTimeout(deferred, 300);
    }
}

// =================== ЕДИНЫЙ ОБРАБОТЧИК ВСЕХ КЛИКОВ ===================
document.addEventListener('click', function (e) {
    // 1. Сохранение состояния блоков (аккордеон)
    const header = e.target.closest('.section-header');
    if (header) {
        const block = header.closest('.section-block');
        if (block) {
            setTimeout(saveBlocksState, 100);
        }
    }

    // 2. Клик по навигации (нижнее меню)
    const navItem = e.target.closest('.nav-item');
    if (navItem) {
        setTimeout(refreshNotificationData, 300);
        return;
    }

    // 3. Клик по ЛЮБОЙ вкладке (статистика, тренировки, профиль)
    const tabBtn = e.target.closest('.tab-btn, .profile-tab-btn');
    if (tabBtn) {
        const tab = tabBtn.dataset.tab;
        if (!tab) return;

        const page = tabBtn.closest('.page');
        if (!page) return;

        // ★★★ ПЕРЕКЛЮЧАЕМ ВКЛАДКИ ★★★
        if (page.id === 'page-workouts') {
            TabManager.workouts(tab);
        } else if (page.id === 'page-stats') {
            switchStatsTab(tab); // ← ИСПОЛЬЗУЕМ switchStatsTab ВМЕСТО TabManager.stats
        } else if (page.id === 'page-profile') {
            TabManager.profile(tab);
            if (tab === 'friends') {
                // The tab already loads the list, requests and history.
                loadWorldLeaderboard();
                loadFriendsLeaderboard();
                return;
            }
        }

        // ★★★ ОБНОВЛЯЕМ УВЕДОМЛЕНИЯ ★★★
        setTimeout(refreshNotificationData, 300);
        return;
    }

    // 4. Кнопка "Завершить тренировку"
    const finishBtn = e.target.closest('#finishDoneBtn');
    if (finishBtn) {
        setTimeout(refreshNotificationData, 1000);
        return;
    }
});
