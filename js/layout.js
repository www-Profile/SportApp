// ===================ДЕФОЛТНЫЕ ЛЕЙАУТЫ ===================
function getDefaultStatsLayout() {
    return {
        statsSummary: ['minutes', 'workouts', 'exercises'],
        statsBlocksContainer: [
            'muscles',
            'categories',
            'calendar',
            'weekly-load',
            'muscle-map',
            'body-progress',
            'history',
            'monthly-badges'
        ],
        exerciseMuscleStats: ['Руки', 'Плечи', 'Пресс', 'Грудь', 'Спина', 'Ноги', 'Ягодицы'],
        categoriesStats: [
            'Руки',
            'Плечи',
            'Пресс',
            'Грудь',
            'Спина',
            'Ноги',
            'Ягодицы',
            'Кардио',
            'Гибкость',
            'Всё тело'
        ],
        globalStatsContainer: ['minutes', 'workouts', 'exercises'], // ★ ДОБАВИЛИ
        worldStatsBlocksContainer: ['community-achievements', 'world-leaderboard', 'friends-leaderboard']
    };
}

function getDefaultWorkoutsLayout() {
    return {
        workoutsBlocksContainer: ['strength', 'fitness', 'premium'],
        catalogGridStrength: ['Руки', 'Плечи', 'Пресс', 'Грудь', 'Спина', 'Ноги', 'Всё тело'],
        catalogGridFitness: ['Зарядка', 'Растяжка', 'Растяжка позвоночника', 'Кардио', 'Пилатес'],
        catalogGridPremium: ['Кроссфит', 'ГТО', 'Мужская сила', 'Женское счастье'],
        myWorkoutsList: []
    };
}

function readLayout(key) {
    try {
        const layout = JSON.parse(localStorage.getItem(key)) || {};
        if (key === 'statsLayout') {
            const defaults = getDefaultStatsLayout();
            const blocks = layout.statsBlocksContainer;
            if (Array.isArray(blocks)) {
                const order = [...new Set(blocks)].filter(id => defaults.statsBlocksContainer.includes(id));
                if (!order.includes('weekly-load')) order.push('weekly-load');
                if (!order.includes('muscle-map') || (!layout.mapOrderSaved && order[0] === 'muscle-map')) {
                    if (order[0] === 'muscle-map') order.shift();
                    order.splice(order.indexOf('weekly-load') + 1, 0, 'muscle-map');
                }
                layout.statsBlocksContainer = order.concat(defaults.statsBlocksContainer.filter(id => !order.includes(id)));
            }
            if (!layout.worldStatsBlocksContainer) {
                const legacy = JSON.parse(localStorage.getItem('worldStatsLayout'));
                if (legacy?.worldStatsBlocksContainer) layout.worldStatsBlocksContainer = legacy.worldStatsBlocksContainer;
            }
        }
        return layout;
    } catch { return {}; }
}

function applySavedWorkoutsOrder() {
    if (!window.workoutsEditor?.isEditing) window.workoutsEditor?.loadLayout();
}

function applySavedStatsOrder() {
    if (!window.statsEditor?.isEditing) window.statsEditor?.loadLayout();
}

function applySavedWorldStatsOrder() {
    applySavedStatsOrder();
}

class PageEditor {
    constructor(config) {
        this.pageId = config.pageId;
        this.storageKey = config.storageKey;
        this.defaultLayout = config.defaultLayout || {};
        this.containers = config.containers || [];
        this.isEditing = false;
        this.sortableInstances = [];
        this.backupLayout = null;
        this.blockedClickHandler = null;

        this.onEnable = config.onEnable || null;
        this.onDisable = config.onDisable || null;
        this.onSave = config.onSave || null;

        this.editBtn = document.getElementById(config.editBtnId);
        this.saveBtn = document.getElementById(config.saveBtnId);
        this.cancelBtn = document.getElementById(config.cancelBtnId);
        this.resetBtn = document.getElementById(config.resetBtnId);
        this.actionsContainer = document.getElementById(config.actionsId);

        this.init();
    }

    init() {
        this.loadLayout();
        this.bindEvents();
    }

    bindEvents() {
        if (this.editBtn) this.editBtn.addEventListener('click', () => this.enableEdit());
        if (this.saveBtn) this.saveBtn.addEventListener('click', () => this.save());
        if (this.cancelBtn) this.cancelBtn.addEventListener('click', () => this.cancel());
        if (this.resetBtn) this.resetBtn.addEventListener('click', () => this.reset());
    }

    loadLayout() {
        this.applyLayout({ ...this.defaultLayout, ...readLayout(this.storageKey) });
    }

    applyLayout(layout) {
        this.containers.forEach(({ id, dataAttr }) => {
            const element = document.getElementById(id);
            const items = layout[id];
            if (!element || !Array.isArray(items) || !items.length) return;
            const children = [...element.children].filter(child => child.dataset[dataAttr]);
            const rank = new Map(items.map((item, index) => [String(item), index]));
            const position = child => rank.get(child.dataset[dataAttr]) ?? Infinity;
            const ordered = children.slice().sort((a, b) => position(a) - position(b));
            if (ordered.every((child, i) => child === children[i])) return;
            const slots = children.map(child => {
                const slot = document.createComment('order');
                child.replaceWith(slot);
                return slot;
            });
            slots.forEach((slot, i) => slot.replaceWith(ordered[i]));
        });
    }

    getCurrentLayout() {
        const layout = {};
        this.containers.forEach((container) => {
            const element = document.getElementById(container.id);
            if (!element) return;

            const items = [];
            Array.from(element.children).forEach((child) => {
                const id = child.dataset[container.dataAttr];
                if (id) items.push(id);
            });
            layout[container.id] = items;
        });
        return layout;
    }

    enableEdit() {
        this.isEditing = true;

        this.containers.forEach((container) => {
            const element = document.getElementById(container.id);
            if (element) element.classList.add('editing');
        });

        this.editBtn.style.display = 'none';
        this.actionsContainer.style.display = 'flex';

        this.blockNavigation();

        // ★ Сначала рендерим (показываем мусорки), потом Sortable
        if (typeof this.onEnable === 'function') this.onEnable();
        this.backupLayout = this.getCurrentLayout();

        this.initSortables();

        showToast('✏️ Режим редактирования включен');
    }

    // ★★★ НОВЫЙ МЕТОД ДЛЯ ПРЕДОТВРАЩЕНИЯ СКРОЛЛА ★★★
    _preventScroll(e) {
        // Разрешаем скролл только если пользователь не перетаскивает
        if (!e.target.closest('.sortable-chosen') && !e.target.closest('.sortable-ghost')) {
            return;
        }
        e.preventDefault();
    }

    disableEdit(save = false) {
        this.isEditing = false;

        // ★★★ ВОССТАНАВЛИВАЕМ СКРОЛЛ ★★★
        document.body.style.overflow = '';
        document.body.style.position = '';
        document.body.style.width = '';

        this.containers.forEach((container) => {
            const element = document.getElementById(container.id);
            if (element) {
                element.classList.remove('editing');
            }
        });

        this.editBtn.style.display = 'block';
        this.actionsContainer.style.display = 'none';

        this.unblockNavigation();
        this.destroySortables();

        if (!save && this.backupLayout) {
            this.applyLayout(this.backupLayout);
            this.backupLayout = null;
            showToast('↩️ Изменения отменены');
        }

        // ★ Скрываем мусорки, возвращаем стрелки
        if (typeof this.onDisable === 'function') this.onDisable();
    }

    save() {
        const layout = this.getCurrentLayout();
        const previous = readLayout(this.storageKey);
        for (const key of Object.keys(layout)) {
            if (!layout[key].length && previous[key]?.length) layout[key] = previous[key];
        }
        if (this.storageKey === 'statsLayout') layout.mapOrderSaved = true;
        localStorage.setItem(this.storageKey, JSON.stringify(layout));
        saveLayoutToFirestore(this.storageKey, layout);

        // ★ Сохраняем реальный порядок в массив программ
        if (typeof this.onSave === 'function') this.onSave(layout);

        this.backupLayout = null;
        this.disableEdit(true);
        showToast('✅ Изменения применены');
    }

    cancel() {
        this.disableEdit(false);
    }

    reset() {
        showConfirmModal(
            'Сбросить порядок?',
            'Вернуть стандартный порядок элементов?',
            () => {
                const layout = this.defaultLayout;
                localStorage.setItem(this.storageKey, JSON.stringify(layout));
                if (this.storageKey === 'statsLayout') localStorage.removeItem('worldStatsLayout');
                saveLayoutToFirestore(this.storageKey, layout);
                this.backupLayout = null;
                this.disableEdit(true);
                this.applyLayout(layout);
                showToast('🔄 Порядок сброшен к стандартному');
            },
            'Сбросить'
        );
    }

    blockNavigation() {
        document.addEventListener(
            'click',
            (this.blockedClickHandler = (e) => {
                // ВСЕГДА пропускаем клики по модальным окнам и их элементам
                if (
                    e.target.closest('.modal-overlay') ||
                    e.target.closest('.modal-content') ||
                    e.target.closest('#confirmModal')
                ) {
                    return;
                }

                // Разрешаем удаление личной тренировки в режиме редактирования
                if (e.target.closest('.workout-delete')) {
                    return;
                }

                // ★★★ ПРОПУСКАЕМ ВСЕ КНОПКИ РЕДАКТИРОВАНИЯ ★★★
                if (
                    e.target.closest('#editStatsBtn') ||
                    e.target.closest('#editWorkoutsBtn') ||
                    e.target.closest('#editMyProgramsBtn') ||
                    e.target.closest('#editReadyProgramsBtn') || // ★
                    e.target.closest('#statsEditActions') ||
                    e.target.closest('#workoutsEditActions') ||
                    e.target.closest('#myProgramsEditActions') ||
                    e.target.closest('#readyProgramsEditActions') || // ★
                    e.target.closest('#saveStatsBtn') ||
                    e.target.closest('#saveWorkoutsBtn') ||
                    e.target.closest('#saveMyProgramsBtn') ||
                    e.target.closest('#saveReadyProgramsBtn') || // ★
                    e.target.closest('#cancelStatsBtn') ||
                    e.target.closest('#cancelWorkoutsBtn') ||
                    e.target.closest('#cancelMyProgramsBtn') ||
                    e.target.closest('#cancelReadyProgramsBtn') || // ★
                    e.target.closest('#resetStatsBtn') ||
                    e.target.closest('#resetWorkoutsBtn') ||
                    e.target.closest('#resetReadyProgramsBtn')
                ) {
                    // ★
                    return;
                }

                // Разрешаем перетаскивание
                if (
                    e.target.closest('.section-drag') ||
                    e.target.closest('.sortable-ghost') ||
                    e.target.closest('.sortable-chosen')
                ) {
                    return;
                }

                // Блокируем навигацию и клики по элементам
                if (
                    e.target.closest('.nav-item') ||
                    e.target.closest('.tab-btn') ||
                    e.target.closest('.item-card') ||
                    e.target.closest('.btn-primary') ||
                    e.target.closest('.btn-secondary') ||
                    e.target.closest('.btn-danger') ||
                    e.target.closest('.custom-workout .btn-primary') ||
                    e.target.closest('.friend-delete-btn') ||
                    e.target.closest('.workout-delete') ||
                    e.target.closest('#editProfileBtn') ||
                    e.target.closest('.settings-item')
                ) {
                    e.preventDefault();
                    e.stopPropagation();
                    showToast('⚠️ Сначала завершите редактирование страницы');
                    return false;
                }
            }),
            true
        );
    }

    unblockNavigation() {
        if (this.blockedClickHandler) {
            document.removeEventListener('click', this.blockedClickHandler, true);
            this.blockedClickHandler = null;
        }
    }

    initSortables() {
        this.containers.forEach((container) => {
            const element = document.getElementById(container.id);
            if (!element) return;

            let handle = container.handle !== undefined ? container.handle : '.section-drag';
            let filter = container.filter || null;

            if (
                ['catalogGridStrength', 'catalogGridFitness', 'catalogGridPremium', 'myWorkoutsList'].includes(
                    container.id
                )
            ) {
                filter = '.workout-delete, .workout-delete *';
                handle = null;
            }

            if (container.id === 'statsSummary') {
                handle = '.stat-card';
            }
            if (container.id === 'exerciseMuscleStats' || container.id === 'categoriesStats') {
                handle = '.stat-item';
            }

            const s = new Sortable(element, {
                animation: 150,
                handle: handle,
                ghostClass: 'sortable-ghost',
                chosenClass: 'sortable-chosen',
                forceFallback: true,
                filter: filter,
                preventOnFilter: false,
                delay: 300,
                delayOnTouchOnly: true,
                touchStartThreshold: 10,
                scroll: true,
                scrollSensitivity: 50,
                scrollSpeed: 15,
                bubbleScroll: true
            });
            this.sortableInstances.push(s);
        });
    }

    destroySortables() {
        this.sortableInstances.forEach((s) => s.destroy());
        this.sortableInstances = [];
    }
}

async function saveLayoutToFirestore(layoutKey, layout) {
    const user = await getFirebaseUser();
    if (!user) return;

    try {
        await firebase.firestore().collection('users').doc(user.uid).update({
            ['layouts.' + layoutKey]: layout
        });
    } catch (error) {
        console.error('❌ Ошибка сохранения раскладки:', error);
    }
}

async function loadLayoutsFromFirestore() {
    const user = await getFirebaseUser();
    if (!user) return;

    try {
        const keys = ['statsLayout', 'workoutsLayout', 'myProgramsLayout', 'readyProgramsLayout', 'worldStatsLayout'];
        const before = new Map(keys.map(key => [key, localStorage.getItem(key)]));
        const doc = await firebase.firestore().collection('users').doc(user.uid).get();
        if (!doc.exists) return;
        if (firebase.auth().currentUser?.uid !== user.uid) return;
        const layouts = doc.data().layouts || {};

        // Применяем к localStorage
        for (const key of keys) {
            if (!layouts[key] || before.get(key) !== localStorage.getItem(key)) continue;
            localStorage.setItem(key, JSON.stringify(layouts[key]));
        }
        if (!window.readyProgramsEditor?.isEditing) window.readyProgramsEditor?.loadLayout();
    } catch (error) {
        console.error('❌ Ошибка загрузки раскладок:', error);
    }
}

// ===================ЕДИНЫЙ РЕДАКТОР СТАТИСТИКИ ===================
window.statsEditor = new PageEditor({
    pageId: 'page-stats',
    storageKey: 'statsLayout',
    editBtnId: 'editStatsBtn',
    saveBtnId: 'saveStatsBtn',
    cancelBtnId: 'cancelStatsBtn',
    resetBtnId: 'resetStatsBtn',
    actionsId: 'statsEditActions',
    containers: [
        // Личная статистика
        { id: 'statsSummary', dataAttr: 'statId', handle: '.stat-card' },
        { id: 'statsBlocksContainer', dataAttr: 'blockId', handle: '.section-drag' },
        { id: 'exerciseMuscleStats', dataAttr: 'muscleName', handle: '.stat-item' },
        { id: 'categoriesStats', dataAttr: 'categoryName', handle: '.stat-item' },
        // Мировая статистика
        { id: 'globalStatsContainer', dataAttr: 'statId', handle: '.stat-card' }, // ★ ДОБАВИЛИ
        { id: 'worldStatsBlocksContainer', dataAttr: 'blockId', handle: '.section-drag' }
    ],
    defaultLayout: getDefaultStatsLayout()
});
// ===================ЕДИНЫЙ РЕДАКТОР тренировок ===================
window.workoutsEditor = new PageEditor({
    pageId: 'page-workouts',
    storageKey: 'workoutsLayout',
    editBtnId: 'editWorkoutsBtn',
    saveBtnId: 'saveWorkoutsBtn',
    cancelBtnId: 'cancelWorkoutsBtn',
    resetBtnId: 'resetWorkoutsBtn',
    actionsId: 'workoutsEditActions',
    containers: [
        { id: 'workoutsBlocksContainer', dataAttr: 'blockId', handle: '.section-drag' },
        { id: 'catalogGridStrength', dataAttr: 'category' },
        { id: 'catalogGridFitness', dataAttr: 'category' },
        { id: 'catalogGridPremium', dataAttr: 'category' },
        { id: 'myWorkoutsList', dataAttr: 'workoutId', filter: '.workout-delete' }
    ],
    defaultLayout: getDefaultWorkoutsLayout(),
    onEnable: () => {
        renderMyWorkouts();
    },
    onDisable: () => {
        renderMyWorkouts();
    }
});

// =================== РЕДАКТОР «МОИ ПРОГРАММЫ» ===================
window.myProgramsEditor = new PageEditor({
    pageId: 'page-programs',
    storageKey: 'myProgramsLayout',
    editBtnId: 'editMyProgramsBtn',
    saveBtnId: 'saveMyProgramsBtn',
    cancelBtnId: 'cancelMyProgramsBtn',
    actionsId: 'myProgramsEditActions',
    containers: [{ id: 'myProgramsList', dataAttr: 'programId', filter: '.program-delete', handle: null }],
    defaultLayout: { myProgramsList: [] },
    onEnable: () => {
        // Сохраняем исходный список до начала редактирования
        _myProgramsEditBackup = JSON.parse(JSON.stringify(getMyPrograms()));

        renderMyPrograms();
    },

    onDisable: () => {
        // Если резервная копия осталась - значит нажали «Отмена»
        if (_myProgramsEditBackup) {
            saveMyPrograms(_myProgramsEditBackup);
            _myProgramsEditBackup = null;
        }

        renderMyPrograms();
    },

    onSave: (layout) => {
        const order = layout.myProgramsList || [];
        const list = getMyPrograms();
        const byId = {};

        list.forEach((p) => (byId[p.id] = p));

        const reordered = order.map((id) => byId[id]).filter(Boolean);

        list.forEach((p) => {
            if (!order.includes(p.id)) {
                reordered.push(p);
            }
        });

        saveMyPrograms(reordered);

        // Удаление теперь окончательно сохранено
        _myProgramsEditBackup = null;
    }
});

// =================== РЕДАКТОР «ГОТОВЫЕ ПРОГРАММЫ» ===================
window.readyProgramsEditor = new PageEditor({
    pageId: 'page-programs',
    storageKey: 'readyProgramsLayout',
    editBtnId: 'editReadyProgramsBtn',
    saveBtnId: 'saveReadyProgramsBtn',
    cancelBtnId: 'cancelReadyProgramsBtn',
    resetBtnId: 'resetReadyProgramsBtn',
    actionsId: 'readyProgramsEditActions',
    containers: [
        // ★ Сортируем только блоки внутри обёртки
        { id: 'programsReadyBlocks', dataAttr: 'blockId', handle: '.section-drag' },
        // ★ Сортируем карточки внутри каждого блока
        { id: 'freeProgramsList', dataAttr: 'programId', handle: null },
        { id: 'premiumProgramsList', dataAttr: 'programId', handle: null }
    ],
    defaultLayout: {
        programsReadyBlocks: ['programs-free', 'programs-premium'], // ★ ключ = id обёртки
        freeProgramsList: [],
        premiumProgramsList: []
    },
    onEnable: () => renderReadyPrograms(),
    onDisable: () => renderReadyPrograms(),
});

// ===================АККОРДЕОН ===================
function initAccordion() {
    document.querySelectorAll('.section-block').forEach((block) => {
        const header = block.querySelector('.section-header');
        if (!header) return;

        const body = block.querySelector(':scope > .section-body');
        if (body) {
            const fold = document.createElement('div');
            const inner = document.createElement('div');
            fold.className = 'section-fold';
            inner.className = 'section-fold-inner';
            body.before(fold);
            fold.append(inner);
            inner.append(body);
        }

        if (header._accordionHandler) {
            header.removeEventListener('click', header._accordionHandler);
        }

        const handler = function (e) {
            if (e.target.closest('.section-drag')) return;
            block.classList.toggle('open');
        };

        header._accordionHandler = handler;
        header.addEventListener('click', handler);
    });
}

// ===================ОТКРЫТИЕ ВСЕХ БЛОКОВ ДЛЯ НОВЫХ ПОЛЬЗОВАТЕЛЕЙ ===================
function initProfileBlocks() {
    const isNewUser = localStorage.getItem('profileBlocksInitialized') !== 'true';
    if (isNewUser) {
        setTimeout(() => {
            const blocks = document.querySelectorAll('.section-block');
            blocks.forEach((block) => block.classList.add('open'));
            localStorage.setItem('profileBlocksInitialized', 'true');
            saveBlocksState();
        }, 500);
    } else {
        setTimeout(loadBlocksState, 500);
    }
}

// ===================СОХРАНЕНИЕ СОСТОЯНИЯ БЛОКОВ ===================
function saveBlocksState() {
    const blocks = document.querySelectorAll('.section-block');
    const state = {};
    blocks.forEach((block, index) => {
        const id = block.dataset.blockId || index;
        state[id] = block.classList.contains('open');
    });
    localStorage.setItem('blocksState', JSON.stringify(state));

    // ★★★ В FIRESTORE ★★★
    syncSaveToFirestore('blocksState', state);
}

async function loadBlocksState() {
    const saved = await syncLoadWithFallback('blocksState', 'blocksState', null);
    if (!saved) return;

    try {
        const state = typeof saved === 'string' ? JSON.parse(saved) : saved;
        const blocks = document.querySelectorAll('.section-block');
        blocks.forEach((block, index) => {
            const id = block.dataset.blockId || index;
            if (id === 'muscle-map' && state[id] === false) {
                block.classList.remove('open');
            } else if (state[id] === true) {
                block.classList.add('open');
            }
        });
    } catch (e) {}
}

window.addEventListener('load', function () {
    setTimeout(loadBlocksState, 500);
});
