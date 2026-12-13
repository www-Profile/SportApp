// ===================НАВИГАЦИЯ ===================
window.navigateTo = function (page, params) {
    if (!FirstRun.ready || !firebase.auth().currentUser?.emailVerified) return;
    const activeTrainingPage = document.getElementById('page-training-session');
    if (
        page !== 'training-session' &&
        activeTrainingPage &&
        activeTrainingPage.classList.contains('page-active') &&
        !currentSessionId &&
        sessionExercises.length
    ) {
        savePersonalTrainingSession();
        if (sessionTimerInterval) {
            clearInterval(sessionTimerInterval);
            sessionTimerInterval = null;
        }
        if (restTimerInterval) {
            clearInterval(restTimerInterval);
            restTimerInterval = null;
        }
        if (exerciseTimerInterval) {
            clearInterval(exerciseTimerInterval);
            exerciseTimerInterval = null;
        }
    }
    // Проверки на блокировки
    if (isEditingWorkout) {
        const allowedPages = ['exercise-list', 'workout-edit', 'workout-detail'];
        if (allowedPages.includes(page)) {
        } else {
            showToast('⚠️ Сначала завершите редактирование тренировки');
            return;
        }
    }
    if (isEditingProfile) {
        showToast('⚠️ Сначала завершите редактирование профиля');
        return;
    }
    const modalIds = ['exerciseModal', 'createExerciseModal', 'quickEditModal', 'exerciseUniversalModal'];
    for (const id of modalIds) {
        const modal = document.getElementById(id);
        if (modal && modal.style.display === 'flex') {
            showToast('⚠️ Сначала закройте модальное окно');
            return;
        }
    }
    if (window.statsEditor && window.statsEditor.isEditing) {
        showToast('⚠️ Сначала завершите редактирование страницы статистики');
        return;
    }
    if (window.workoutsEditor && window.workoutsEditor.isEditing) {
        showToast('⚠️ Сначала завершите редактирование страницы тренировок');
        return;
    }

    document.querySelectorAll('.page').forEach((p) => {
        p.classList.remove('page-active');
        p.style.display = '';
    });

    // ★★★ СБРОС АНИМАЦИИ HERO ПЕРЕД СМЕНОЙ СТРАНИЦЫ ★★★
    const heroEl = document.getElementById('page-hero');
    if (heroEl) heroEl.classList.remove('loading-animate');
    // ★★★ /СБРОС ★★★

    const target = document.getElementById('page-' + page);
    if (target) {
        target.classList.add('page-active');
    }

    // ★★★ БЛОКИРОВКА СКРОЛЛА НА СТРАНИЦАХ СЕССИИ ★★★
    if (page === 'training-session' || page === 'task-session') {
        document.body.classList.add('no-scroll');
        document.documentElement.classList.add('no-scroll');
    } else {
        document.body.classList.remove('no-scroll');
        document.documentElement.classList.remove('no-scroll');
    }

    // ★ Маппинг вложенных страниц на разделы меню
    const NAV_SECTION_MAP = {
        feed: 'feed', // ← ДОБАВИТЬ
        workouts: 'workouts',
        programs: 'workouts',
        'program-detail': 'workouts',
        'workout-detail': 'workouts',
        'level-select': 'workouts',
        'workout-edit': 'workouts',
        'exercise-list': 'workouts',
        'training-session': 'workouts',
        'training-waiting': 'workouts',
        finish: 'workouts',
        'coop-finish': 'workouts',
        'coop-waiting': 'workouts',
        'task-session': 'workouts',
        stats: 'stats',
        profile: 'profile'
    };

    const activeSection = NAV_SECTION_MAP[page] || page;

    document.querySelectorAll('.nav-item').forEach((btn) => {
        btn.classList.toggle('nav-item-active', btn.dataset.page === activeSection);
    });

    // ★★★ FEED NAV ITEM: иконка → «+», когда мы на ленте ★★★
    const feedNavItem = document.querySelector('.nav-item[data-page="feed"]');
    if (feedNavItem) {
        const icon = feedNavItem.querySelector('i');
        if (icon) {
            if (page === 'feed') {
                icon.className = 'fa-solid fa-plus';
                feedNavItem.dataset.isCreatePost = 'true';
            } else {
                icon.className = 'fa-regular fa-images';
                delete feedNavItem.dataset.isCreatePost;
            }
        }
    }

    // ===== ВЫЗОВЫ СТРАНИЦ =====
    if (page === 'feed') {
        if (typeof window._resetFeedSearchScroll === 'function') {
            window._resetFeedSearchScroll();
        }
        loadFeed();
    }

    if (page === 'profile') {
        loadProfile();
        setTimeout(() => TabManager.profile(TabManager.state.profile), 300);
    }
    if (page === 'level-select' && params) {
        // ★★★ СБРАСЫВАЕМ ПОДЗАГОЛОВОК ДО ВЫЗОВА ★★★
        const subtitleEl = document.getElementById('levelSelectSubtitle');
        if (subtitleEl) subtitleEl.textContent = 'Уровни тренировки';
        loadLevelSelect(params.category, params);
    }
    if (page === 'workout-detail' && params) {
        loadWorkoutDetail(
            params.category,
            params.level,
            params.isCustom,
            params.id,
            params.parentCategory,
            params.isPremium,
            params.gtoGender
        );
    }
    if (page === 'workout-edit' && params) {
        loadEditPage(params.category, params.isCustom, params.id, params.level, params.exercises);
    }
    if (page === 'workouts') {
        TabManager.workouts(TabManager.state.workouts);
        renderMyWorkouts();
        if (typeof refreshAutoCarousel === 'function') refreshAutoCarousel(); // ★
    }
    if (page === 'exercise-list') renderExerciseListPage();
    if (page === 'programs') {
        renderProgramsPage();
    }
    if (page === 'stats') {
        const currentTab = TabManager.state.stats || 'personal';
        TabManager.stats(currentTab);
        updateStats(currentTab); // ← ЕДИНЫЙ ВЫЗОВ
    }

    if (page === 'training-session' || page === 'finish' || page === 'training-waiting' || page === 'coop-finish') {
        document.getElementById('bottomNav').style.display = 'none';
    } else {
        document.getElementById('bottomNav').style.display = 'block';
    }
    // ★★★ ДОБАВЬ ЭТО ★★★
    setTimeout(() => {
        tryOpenPendingInvite();
    }, 500);
};

document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', function () {
        const page = this.dataset.page;
        if (!page) return;

        // ★★★ На ленте «feed»-иконка стала «+» — открываем модалку поста ★★★
        if (page === 'feed' && this.dataset.isCreatePost === 'true') {
            if (typeof tryOpenCreatePostModal === 'function') {
                tryOpenCreatePostModal();
            }
            return;
        }

        window.navigateTo(page);
    });
});

// ===================УНИВЕРСАЛЬНЫЕ ФУНКЦИИ ДЛЯ МОДАЛОК ===================
function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;

    // Убираем класс "закрытия" (на случай повторного открытия)
    modal.classList.remove('modal-overlay-closing');

    // Показываем
    modal.style.display = 'flex';
    void modal.offsetWidth;

    // Запускаем анимацию появления
    modal.classList.add('modal-overlay-visible');
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;

    modal.querySelectorAll('input[type="password"]').forEach((input) => {
        input.value = '';
    });
    // Убираем класс появления — фон начнёт гаснуть
    modal.classList.remove('modal-overlay-visible');

    // Добавляем класс закрытия — контент уедет вверх
    modal.classList.add('modal-overlay-closing');

    // Через время анимации прячем полностью
    setTimeout(() => {
        modal.style.display = 'none';
        modal.classList.remove('modal-overlay-closing');
        if (['editEmailModal', 'emailVerificationModal', 'editPasswordModal', 'confirmModal'].includes(modalId))
            modal.remove();
    }, 600);
}

// =================== ОЧЕРЕДЬ МОДАЛОК (АНТИ-ЛАГ) ===================
const _modalQueue = [];
let _activeModalId = null;
let _closingModalId = null;

const _rawOpenModal = openModal;
const _rawCloseModal = closeModal;

function _tryShowNextModal() {
    if (_activeModalId !== null || _closingModalId !== null) return;
    if (_modalQueue.length === 0) return;

    // На всякий случай проверяем DOM — нет ли «посторонней» модалки,
    // открытой напрямую (без openModal)
    const busy = document.querySelector(
        '.modal-overlay.modal-overlay-visible, .modal-overlay.modal-overlay-closing'
    );
    if (busy) return;

    const next = _modalQueue.shift();
    _activeModalId = next;
    _rawOpenModal(next);
}

window.openModal = function (modalId) {
    // ★★★ ЗАЩИТА: если _activeModalId совпадает, но модалка реально закрыта —
    // значит кто-то закрыл её в обход closeModal. Сбрасываем состояние.
    if (_activeModalId === modalId) {
        const el = document.getElementById(modalId);
        const isReallyOpen = el && el.classList.contains('modal-overlay-visible');
        if (isReallyOpen) return; // действительно открыта — игнор
        _activeModalId = null; // залипла — сбрасываем
        _closingModalId = null;
    }

    if (_activeModalId !== null || _closingModalId !== null || _modalQueue.length > 0) {
        if (!_modalQueue.includes(modalId)) _modalQueue.push(modalId);
        return;
    }

    const busy = document.querySelector(
        '.modal-overlay.modal-overlay-visible, .modal-overlay.modal-overlay-closing'
    );
    if (busy && busy.id !== modalId) {
        if (!_modalQueue.includes(modalId)) _modalQueue.push(modalId);
        return;
    }

    _activeModalId = modalId;
    _rawOpenModal(modalId);
};

window.closeModal = function (modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;

    const wasActive = _activeModalId === modalId;
    _rawCloseModal(modalId);

    if (wasActive) {
        _activeModalId = null;
        _closingModalId = modalId;
        setTimeout(() => {
            if (_closingModalId === modalId) _closingModalId = null;
            _tryShowNextModal();

            // ★★★ ПРОВЕРЯЕМ ВЫЗОВЫ ПОСЛЕ ЗАКРЫТИЯ МОДАЛКИ ★★★
            if (window.Challenges) {
                setTimeout(() => {
                    Challenges.checkIncoming();
                    Challenges._tryShowNextResult();
                }, 300);
            }
        }, 650);
    } else {
        const idx = _modalQueue.indexOf(modalId);
        if (idx !== -1) _modalQueue.splice(idx, 1);
        setTimeout(() => {
            _tryShowNextModal();

            // ★★★ ПРОВЕРЯЕМ ВЫЗОВЫ ★★★
            if (window.Challenges) {
                setTimeout(() => {
                    Challenges.checkIncoming();
                    Challenges._tryShowNextResult();
                }, 300);
            }
        }, 650);
    }
};

// ===================ГЛОБАЛЬНАЯ ФУНКЦИЯ ДЛЯ ПЕРЕКЛЮЧЕНИЯ ВКЛАДОК СТАТИСТИКИ ===================
window.switchStatsTab = function (tab) {
    // ★★★ ЕСЛИ ИДЁТ ТУТОРИАЛ — НЕ ВЫПОЛНЯЕМ ЗАДАНИЕ ★★★
    if (!tutorialActive) {
        if (!tasks[2]) {
            tasks[2] = true;
            saveTasks();
            updateTasksUI();
            showToast('✅ Задание "Статистика" выполнено!');
            addTaskXp();
        }
    } else {
    }

    // Переключаем UI
    applyStatsTab(tab);

    // Обновляем данные
    updateStats(tab);
};

// ===================ТОСТ ===================
// =================== ОЧЕРЕДЬ ТОСТОВ ===================
const TOAST_QUEUE_MAX = 5; // максимум в очереди
const TOAST_PAUSE_BETWEEN_MS = 120; // пауза между тостами

let toastQueue = [];
let isToastShowing = false;

/**
 * Показать тост. Если сейчас показывается другой — встаём в очередь.
 */
function formatToastMessage(message) {
    const raw = String(message ?? '')
        .trim()
        .replace(/\s+/g, ' ');
    if (!raw) return '💪';
    const leadingEmoji = raw.match(/^\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?/u);
    if (leadingEmoji) return raw;
    return `💪 ${raw}`;
}

function showToast(message, duration = 3000) {
    message = formatToastMessage(message);
    // ★★★ НЕ ПОКАЗЫВАЕМ ТОСТЫ НА ЭКРАНАХ АВТОРИЗАЦИИ ★★★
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

    // ★★★ ЗАЩИТА ОТ СПАМА: ограничиваем размер очереди ★★★
    if (toastQueue.length >= TOAST_QUEUE_MAX) {
        console.warn('⚠️ Очередь тостов переполнена, сообщение отброшено:', message);
        return;
    }

    toastQueue.push({ message, duration });
    processToastQueue();
}

/**
 * Взять следующий тост из очереди и показать его.
 * Если что-то уже показывается или очередь пуста — ничего не делаем.
 */
function processToastQueue() {
    if (isToastShowing) return;
    if (toastQueue.length === 0) return;

    isToastShowing = true;
    const { message, duration } = toastQueue.shift();

    const toast = document.createElement('div');
    toast.id = 'toast';
    toast.textContent = message;
    document.body.appendChild(toast);

    // ★★★ ДВОЙНОЙ rAF — браузер успеет отрисовать стартовое состояние ★★★
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            toast.classList.add('show');
        });
    });

    // ★★★ АВТО-СКРЫТИЕ ★★★
    const hideTimeout = setTimeout(() => {
        hideToast(toast);
    }, duration);

    toast._hideTimeout = hideTimeout;
}

/**
 * Плавно скрыть конкретный тост и запустить следующий из очереди.
 */
function hideToast(toastEl) {
    // ★★★ ЗАЩИТА: если элемента уже нет в DOM — просто продолжаем очередь ★★★
    if (!toastEl || !toastEl.parentNode) {
        isToastShowing = false;
        setTimeout(processToastQueue, TOAST_PAUSE_BETWEEN_MS);
        return;
    }

    // очищаем таймер авто-скрытия, если он ещё висит
    clearTimeout(toastEl._hideTimeout);

    // запускаем анимацию исчезновения
    toastEl.classList.remove('show');
    toastEl.classList.add('hiding');

    setTimeout(() => {
        if (toastEl.parentNode) toastEl.remove();

        // ★★★ ТЕКУЩИЙ ТОСТ ЗАВЕРШЁН — ОБРАБАТЫВАЕМ СЛЕДУЮЩИЙ ★★★
        isToastShowing = false;
        setTimeout(processToastQueue, TOAST_PAUSE_BETWEEN_MS);
    }, 280);
}

// =================== ОЧЕРЕДЬ МОДАЛОК ===================
const modalQueue = [];
let isModalQueueProcessing = false;

/**
 * Добавить модалку в очередь.
 */
function enqueueModal(item) {
    modalQueue.push(item);
    processModalQueue();
}

/**
 * Обработать очередь: показывает модалки по одной.
 */
function processModalQueue() {
    if (isModalQueueProcessing) return;
    if (modalQueue.length === 0) return;

    // Не показываем модалки во время тренировки
    const sessionPage = document.getElementById('page-training-session');
    const taskSessionPage = document.getElementById('page-task-session');
    const isTraining =
        (sessionPage && sessionPage.classList.contains('page-active')) ||
        (taskSessionPage && taskSessionPage.classList.contains('page-active'));
    if (isTraining) {
        return;
    }

    // Не показываем на экранах hero/loading/login/register
    const forbidden = [
        'page-hero',
        'page-loading',
        'page-login',
        'page-login-password',
        'page-register',
        'page-register-email',
        'page-register-password',
        'page-register-verify'
    ];
    for (const id of forbidden) {
        const el = document.getElementById(id);
        if (el && el.classList.contains('page-active')) {
            return;
        }
    }

    const openModalOverlay = document.querySelector(
        '.modal-overlay[style*="display: flex"], .modal-overlay[style*="display:flex"]'
    );
    if (openModalOverlay) {
        return;
    }

    isModalQueueProcessing = true;
    const item = modalQueue.shift();

    if (item.type === 'premium') {
        const finishPremiumOffer = () => {
            isModalQueueProcessing = false;
            processModalQueue();
        };

        window
            .openPremiumSlideshow()
            .then(() => {
                const timeout = setTimeout(finishPremiumOffer, 30000);

                watchModalClose('premiumModal', () => {
                    clearTimeout(timeout);
                    finishPremiumOffer();
                });
            })
            .catch((error) => {
                console.error('Ошибка показа предложения PREMIUM:', error);
                finishPremiumOffer();
            });
    } else {
        console.warn('⚠️ Неизвестный тип модалки в очереди:', item.type);
        isModalQueueProcessing = false;
    }
}

/**
 * Следит за закрытием модалки.
 */
function watchModalClose(modalId, callback) {
    const modal = document.getElementById(modalId);
    if (!modal) {
        callback();
        return;
    }

    // Если модалка уже закрыта — сразу вызываем
    if (modal.style.display === 'none' || modal.style.display === '') {
        callback();
        return;
    }

    const observer = new MutationObserver(() => {
        if (modal.style.display === 'none' || modal.style.display === '') {
            observer.disconnect();
            callback();
        }
    });
    observer.observe(modal, { attributes: true, attributeFilter: ['style'] });
}

// =================== APPLE LIQUID GLASS TAB BAR ===================
(function initAppleTabBar() {
    const nav = document.getElementById('bottomNav');
    const bubble = document.getElementById('navBubble');
    if (!nav || !bubble) return;

    const items = Array.from(nav.querySelectorAll('.nav-item'));
    if (items.length === 0) return;

    const PADDING = 5;
    const DRAG_THRESHOLD = 4;

    let isDragging = false;
    let wasDragging = false;
    let pointerId = null;
    let dragStartX = 0;
    let suppressNextClick = false;
    let initialRenderDone = false;
    let continuousIndex = Math.max(
        0,
        items.findIndex((i) => i.classList.contains('nav-item-active'))
    );

    /* -------- ГЕОМЕТРИЯ -------- */

    function getCenters() {
        const navRect = nav.getBoundingClientRect();
        return items.map((item) => {
            const r = item.getBoundingClientRect();
            return r.left + r.width / 2 - navRect.left;
        });
    }

    function getTabWidth() {
        return items[0].getBoundingClientRect().width;
    }

    /* -------- РЕНДЕР ПУЗЫРЯ -------- */

    function renderBubble() {
        const navRect = nav.getBoundingClientRect();
        if (navRect.width === 0) return;

        const centers = getCenters();
        const tabWidth = getTabWidth();
        const n = items.length;

        const idx = Math.max(0, Math.min(n - 1, continuousIndex));
        const floor = Math.floor(idx);
        const ceil = Math.min(n - 1, Math.ceil(idx));

        let width, center;

        if (floor === ceil) {
            width = tabWidth;
            center = centers[floor];
        } else {
            const gap = centers[ceil] - centers[floor];
            const fraction = idx - floor;
            center = centers[floor] + gap * fraction;
            width = tabWidth + gap * Math.pow(Math.sin(Math.PI * fraction), 1.5) * 0.7;
        }

        const maxWidth = navRect.width - PADDING * 2;
        if (width > maxWidth) width = maxWidth;

        let tx = center - width / 2;
        const minTx = PADDING;
        const maxTx = navRect.width - width - PADDING;
        if (tx < minTx) tx = minTx;
        if (tx > maxTx) tx = maxTx;

        // ★★★ МЕНЯЕМ ТОЛЬКО transform И width — CSS сам всё анимирует ★★★
        bubble.style.width = width + 'px';
        bubble.style.transform = `translateX(${tx}px)`;

        // ★★★ ПОДСВЕТКА ИКОНКИ ПОД ПУЗЫРЬКОМ ★★★
        highlightIconUnderBubble(continuousIndex);
    }

    /**
     * Подсвечивает иконку, которая находится ближе всего к центру пузырька.
     * Все остальные иконки — в обычном (сером) состоянии.
     */
    function highlightIconUnderBubble(index) {
        // Округляем индекс — получаем номер иконки, над которой сейчас пузырёк
        const activeIdx = Math.round(index);

        items.forEach((item, i) => {
            const icon = item.querySelector('i');
            if (!icon) return;

            if (i === activeIdx) {
                icon.classList.add('icon-under-bubble');
            } else {
                icon.classList.remove('icon-under-bubble');
            }
        });
    }

    /* -------- X → ИНДЕКС -------- */

    function clientXToIndex(clientX) {
        const centers = getCenters();
        const navRect = nav.getBoundingClientRect();
        const x = clientX - navRect.left;
        const n = centers.length;

        if (x <= centers[0]) return 0;
        if (x >= centers[n - 1]) return n - 1;

        for (let i = 0; i < n - 1; i++) {
            if (x >= centers[i] && x <= centers[i + 1]) {
                const t = (x - centers[i]) / (centers[i + 1] - centers[i]);
                return i + t;
            }
        }
        return 0;
    }

    /* -------- POINTER EVENTS -------- */

    function onPointerDown(e) {
        if (e.button !== undefined && e.button !== 0) return;

        isDragging = true;
        wasDragging = false;
        pointerId = e.pointerId;
        dragStartX = e.clientX;

        document.addEventListener('pointermove', onPointerMove);
        document.addEventListener('pointerup', onPointerUp);
        document.addEventListener('pointercancel', onPointerUp);
    }

    function onPointerMove(e) {
        if (!isDragging || e.pointerId !== pointerId) return;

        if (!wasDragging) {
            if (Math.abs(e.clientX - dragStartX) < DRAG_THRESHOLD) return;
            wasDragging = true;
            nav.classList.add('dragging');
            try {
                nav.setPointerCapture(e.pointerId);
            } catch (_) {}
        }

        continuousIndex = clientXToIndex(e.clientX);
        renderBubble();
    }

    function onPointerUp(e) {
        if (!isDragging || e.pointerId !== pointerId) return;
        isDragging = false;
        pointerId = null;
        nav.classList.remove('dragging');

        document.removeEventListener('pointermove', onPointerMove);
        document.removeEventListener('pointerup', onPointerUp);
        document.removeEventListener('pointercancel', onPointerUp);

        if (wasDragging) {
            const targetIndex = Math.max(0, Math.min(items.length - 1, Math.round(continuousIndex)));
            continuousIndex = targetIndex;
            renderBubble();

            suppressNextClick = true;
            setTimeout(() => {
                suppressNextClick = false;
            }, 100);

            const targetItem = items[targetIndex];
            if (targetItem && targetItem.dataset.page && typeof window.navigateTo === 'function') {
                window.navigateTo(targetItem.dataset.page);
            }
        }
    }

    nav.addEventListener(
        'click',
        function (e) {
            if (suppressNextClick) {
                suppressNextClick = false;
                e.stopImmediatePropagation();
                e.preventDefault();
            }
        },
        true
    );

    nav.addEventListener('pointerdown', onPointerDown);

    /* -------- СИНХРОНИЗАЦИЯ С АКТИВНОЙ ВКЛАДКОЙ -------- */
    let lastActiveIndex = items.findIndex((i) => i.classList.contains('nav-item-active'));

    // ★★★ ОБЩАЯ ФУНКЦИЯ СИНХРОНИЗАЦИИ ПУЗЫРЬКА С АКТИВНОЙ ИКОНКОЙ ★★★
    function syncBubbleToActive(force = false) {
        // Не мешаем пользователю, пока он тянет пальцем
        if (isDragging || wasDragging) return;

        const activeIdx = items.findIndex((i) => i.classList.contains('nav-item-active'));
        if (activeIdx < 0) return;

        // Если уже на месте — ничего не делаем
        if (!force && activeIdx === lastActiveIndex && Math.abs(continuousIndex - activeIdx) < 0.01) {
            return;
        }

        lastActiveIndex = activeIdx;
        continuousIndex = activeIdx;
        renderBubble();
    }

    // MutationObserver — основной механизм
    const classObserver = new MutationObserver(() => {
        syncBubbleToActive();
    });

    items.forEach((item) => {
        classObserver.observe(item, { attributes: true, attributeFilter: ['class'] });
    });

    // ★★★ СТРАХОВКА №1: после клика по иконке — форсим синхронизацию ★★★
    // Ловит случай, когда MutationObserver не сработал (класс не изменился,
    // т.к. он уже был активным, но визуально пузырёк не там).
    nav.addEventListener('click', function (e) {
        const navItem = e.target.closest('.nav-item');
        if (!navItem) return;
        if (suppressNextClick) return;

        setTimeout(() => syncBubbleToActive(true), 30);
    });

    // ★★★ СТРАХОВКА №2: оборачиваем navigateTo ★★★
    // Любой программный переход (после логина, сохранения тренировки,
    // из туториала и т.д.) — гарантированно синхронизирует пузырёк.
    if (typeof window.navigateTo === 'function' && !window._navigateToWrapped) {
        const originalNavigateTo = window.navigateTo;
        window.navigateTo = function (page, params) {
            const result = originalNavigateTo.apply(this, arguments);
            syncBubbleToActive(true);
            requestAnimationFrame(() => syncBubbleToActive(true));
            return result;
        };
        window._navigateToWrapped = true;
    }

    /* -------- ПЕРВИЧНЫЙ РЕНДЕР -------- */
    function tryInitialRender() {
        if (initialRenderDone) return;
        if (nav.offsetWidth === 0) return;

        initialRenderDone = true;
        bubble.style.transition = 'none';
        renderBubble();
        void bubble.offsetWidth;
        requestAnimationFrame(() => {
            bubble.style.transition = '';
        });
    }

    const styleObserver = new MutationObserver(() => {
        if (nav.style.display !== 'none') tryInitialRender();
    });
    styleObserver.observe(nav, { attributes: true, attributeFilter: ['style'] });

    if (nav.style.display !== 'none') {
        requestAnimationFrame(tryInitialRender);
    }

    window.addEventListener('resize', renderBubble);
    // Ручной вызов из консоли / других мест, если понадобится
    window.refreshNavBubble = syncBubbleToActive;
})();

// =================== AUTO-HIDE BOTTOM NAV ON SCROLL ===================
(function initAutoHideNav() {
    const nav = document.getElementById('bottomNav');
    if (!nav) return;

    const HIDE_THRESHOLD = 10; // минимальный сдвиг (px), чтобы реагировать
    const TOP_ZONE = 80; // в верхней зоне не скрываем
    let lastScrollY = window.scrollY || window.pageYOffset;
    let ticking = false;
    let isHidden = false;

    function updateNav() {
        const currentY = window.scrollY || window.pageYOffset;
        const delta = currentY - lastScrollY;

        const fab = document.querySelector('.feed-fab');

        if (delta < -HIDE_THRESHOLD || currentY < TOP_ZONE) {
            if (isHidden) {
                nav.classList.remove('bottom-nav-hidden');
                if (fab) fab.classList.remove('nav-hidden');
                isHidden = false;
            }
        } else if (delta > HIDE_THRESHOLD && currentY > TOP_ZONE) {
            if (!isHidden) {
                nav.classList.add('bottom-nav-hidden');
                if (fab) fab.classList.add('nav-hidden');
                isHidden = true;
            }
        }

        lastScrollY = currentY;
        ticking = false;
    }

    window.addEventListener(
        'scroll',
        () => {
            if (!ticking) {
                requestAnimationFrame(updateNav);
                ticking = true;
            }
        },
        { passive: true }
    );
})();

// =================== АВТО-СКРЫТИЕ ПОИСКА В ЛЕНТЕ ===================
(function initFeedSearchAutoHide() {
    const search = document.getElementById('feedSearchPanel');
    if (!search) return;

    const HIDE_THRESHOLD = 8;
    const TOP_ZONE = 60;
    let lastScrollY = 0;
    let ticking = false;
    let isHidden = false;

    function update() {
        const feedPage = document.getElementById('page-feed');
        if (!feedPage || !feedPage.classList.contains('page-active')) {
            ticking = false;
            return;
        }

        const currentY = window.scrollY || window.pageYOffset;
        const delta = currentY - lastScrollY;

        if (currentY < TOP_ZONE) {
            if (isHidden) {
                search.classList.remove('search-hidden');
                isHidden = false;
            }
        } else if (delta > HIDE_THRESHOLD) {
            if (!isHidden) {
                search.classList.add('search-hidden');
                isHidden = true;
            }
        } else if (delta < -HIDE_THRESHOLD) {
            if (isHidden) {
                search.classList.remove('search-hidden');
                isHidden = false;
            }
        }

        lastScrollY = currentY;
        ticking = false;
    }

    window.addEventListener(
        'scroll',
        () => {
            if (!ticking) {
                requestAnimationFrame(update);
                ticking = true;
            }
        },
        { passive: true }
    );

    // ★ Сброс при входе на ленту
    window._resetFeedSearchScroll = function () {
        lastScrollY = window.scrollY || window.pageYOffset;
        if (isHidden) {
            search.classList.remove('search-hidden');
            isHidden = false;
        }
    };
})();

// =================== HAPTIC FEEDBACK ===================
(function initHaptics() {
    // Проверяем поддержку вибрации один раз
    const canVibrate = 'vibrate' in navigator;
    if (!canVibrate) {
        return;
    }

    function vibrateTap() {
        try {
            navigator.vibrate(10);
        } catch (e) {}
    }

    // Один глобальный обработчик на все клики по вкладкам
    document.addEventListener(
        'click',
        (e) => {
            const el = e.target.closest('.nav-item, .tab-btn, .profile-tab-btn');
            if (el) vibrateTap();
        },
        { passive: true }
    );
})();

window.goToWorkoutsFromEmpty = function () {
    TabManager.workouts('ready');
    window.navigateTo('workouts');
};

window.focusFriendSearch = function () {
    // Убеждаемся, что мы на вкладке друзей
    TabManager.profile('friends');
    window.navigateTo('profile');

    setTimeout(() => {
        const input = document.getElementById('searchInput');
        if (input) {
            input.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setTimeout(() => input.focus(), 350);
        }
    }, 300);
};
