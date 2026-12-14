// ===================ДЕФОЛТНЫЕ ЛЕЙАУТЫ ===================
function getDefaultStatsLayout() {
    return {
        statsSummary: ['minutes', 'workouts', 'exercises'],
        statsBlocksContainer: [
            'muscle-map',
            'muscles',
            'categories',
            'calendar',
            'weekly-load',
            'body-progress',
            'history',
            'monthly-badges',
            'world-leaderboard',
            'friends-leaderboard'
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
        catalogGridPremium: ['Кроссфит', 'Мужская сила', 'Женское счастье', 'ГТО'],
        myWorkoutsList: []
    };
}

function saveStatsLayout(layout) {
    localStorage.setItem('statsLayout', JSON.stringify(layout));
}

function saveWorkoutsLayout(layout) {
    localStorage.setItem('workoutsLayout', JSON.stringify(layout));
}

function applySavedWorkoutsOrder() {
    const layout = JSON.parse(localStorage.getItem('workoutsLayout'));
    if (!layout) return;

    const blocksContainer = document.getElementById('workoutsBlocksContainer');
    if (blocksContainer && layout.workoutsBlocksContainer) {
        const blockMap = {};
        blocksContainer.querySelectorAll('.section-block').forEach((b) => {
            const id = b.dataset.blockId;
            if (id) blockMap[id] = b;
        });
        layout.workoutsBlocksContainer.forEach((id) => {
            if (blockMap[id]) blocksContainer.appendChild(blockMap[id]);
        });
    }

    const containers = [
        { id: 'catalogGridStrength', dataAttr: 'category' },
        { id: 'catalogGridFitness', dataAttr: 'category' },
        { id: 'catalogGridPremium', dataAttr: 'category' },
        { id: 'myWorkoutsList', dataAttr: 'workoutId' }
    ];
    containers.forEach(({ id, dataAttr }) => {
        const list = document.getElementById(id);
        if (!list) return;
        const items = layout[id] || [];
        if (items.length === 0) return;
        const childMap = {};
        list.querySelectorAll('.item-card').forEach((el) => {
            const key = el.dataset[dataAttr];
            if (key) childMap[key] = el;
        });
        items.forEach((key) => {
            if (childMap[key]) list.appendChild(childMap[key]);
        });
    });
}

function applySavedStatsOrder() {
    const layout = JSON.parse(localStorage.getItem('statsLayout'));
    if (!layout) return;

    // ★ Миграция: если body-progress ещё нет в layout — добавим его
    if (layout.statsBlocksContainer && !layout.statsBlocksContainer.includes('body-progress')) {
        const historyIdx = layout.statsBlocksContainer.indexOf('history');
        if (historyIdx !== -1) {
            // Вставляем сразу после 'history'
            layout.statsBlocksContainer.splice(historyIdx + 1, 0, 'body-progress');
        } else {
            // Fallback — в конец
            layout.statsBlocksContainer.push('body-progress');
        }
        // Сохраняем обновлённый layout обратно
        localStorage.setItem('statsLayout', JSON.stringify(layout));
        saveLayoutToFirestore('statsLayout', layout);
    }

    const summary = document.getElementById('statsSummary');
    if (summary && layout.statsSummary) {
        const childMap = {};
        summary.querySelectorAll('.stat-card').forEach((el) => {
            const id = el.dataset.statId;
            if (id) childMap[id] = el;
        });
        layout.statsSummary.forEach((id) => {
            if (childMap[id]) summary.appendChild(childMap[id]);
        });
    }

    const blocksContainer = document.getElementById('statsBlocksContainer');
    if (blocksContainer && layout.statsBlocksContainer) {
        const blockMap = {};
        blocksContainer.querySelectorAll('.section-block').forEach((b) => {
            const id = b.dataset.blockId;
            if (id) blockMap[id] = b;
        });
        layout.statsBlocksContainer.forEach((id) => {
            if (blockMap[id]) blocksContainer.appendChild(blockMap[id]);
        });
    }

    const lists = [
        { id: 'exerciseMuscleStats', dataAttr: 'muscleName' },
        { id: 'categoriesStats', dataAttr: 'categoryName' }
    ];
    lists.forEach(({ id, dataAttr }) => {
        const list = document.getElementById(id);
        if (!list) return;
        const items = layout[id] || [];
        if (items.length === 0) return;
        const childMap = {};
        list.querySelectorAll('.stat-item').forEach((el) => {
            const name = el.querySelector('.stat-name')?.textContent;
            if (name) childMap[name] = el;
        });
        items.forEach((name) => {
            if (childMap[name]) list.appendChild(childMap[name]);
        });
    });
}

function applySavedWorldStatsOrder() {
    const layout = JSON.parse(localStorage.getItem('worldStatsLayout'));
    if (!layout) return;

    const container = document.getElementById('worldStatsBlocksContainer');
    if (!container) return;

    const items = layout['worldStatsBlocksContainer'] || [];
    if (items.length === 0) return;

    const childMap = {};
    container.querySelectorAll('.section-block').forEach((el) => {
        const id = el.dataset.blockId;
        if (id) childMap[id] = el;
    });

    items.forEach((id) => {
        if (childMap[id]) {
            container.appendChild(childMap[id]);
        }
    });
}

// ===================УНИВЕРСАЛЬНАЯ СИСТЕМА РЕДАКТИРОВАНИЯ СТРАНИЦ ===================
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
        const saved = localStorage.getItem(this.storageKey);
        if (saved) {
            try {
                const layout = JSON.parse(saved);
                this.applyLayout(layout);
                return;
            } catch (e) {}
        }
        this.applyLayout(this.defaultLayout);
    }

    applyLayout(layout) {
        this.containers.forEach((container) => {
            const element = document.getElementById(container.id);
            if (!element) return;

            const items = layout[container.id] || [];
            if (items.length === 0) return;

            const childMap = {};
            Array.from(element.children).forEach((child) => {
                const id = child.dataset[container.dataAttr];
                if (id) childMap[id] = child;
            });

            items.forEach((id) => {
                if (childMap[id]) {
                    element.appendChild(childMap[id]);
                }
            });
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
        this.backupLayout = this.getCurrentLayout();

        this.containers.forEach((container) => {
            const element = document.getElementById(container.id);
            if (element) element.classList.add('editing');
        });

        this.editBtn.style.display = 'none';
        this.actionsContainer.style.display = 'flex';

        this.blockNavigation();

        // ★ Сначала рендерим (показываем мусорки), потом Sortable
        if (typeof this.onEnable === 'function') this.onEnable();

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
                // 1. Удаляем сохранённый лейаут
                localStorage.removeItem(this.storageKey);

                // 2. Отключаем режим редактирования
                this.disableEdit(false);

                // 3. Применяем дефолтный лейаут
                this.applyLayout(this.defaultLayout);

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
        const doc = await firebase.firestore().collection('users').doc(user.uid).get();
        const layouts = doc.exists ? doc.data().layouts || {} : {};
        layouts[layoutKey] = layout;

        await firebase.firestore().collection('users').doc(user.uid).set(
            {
                layouts: layouts
            },
            { merge: true }
        );
    } catch (error) {
        console.error('❌ Ошибка сохранения раскладки:', error);
    }
}

async function loadLayoutsFromFirestore() {
    const user = await getFirebaseUser();
    if (!user) return;

    try {
        const doc = await firebase.firestore().collection('users').doc(user.uid).get();
        if (!doc.exists) return;
        const layouts = doc.data().layouts || {};

        // Применяем к localStorage
        for (const key in layouts) {
            localStorage.setItem(key, JSON.stringify(layouts[key]));
        }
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
    defaultLayout: {
        statsSummary: ['minutes', 'workouts', 'exercises'],
        statsBlocksContainer: [
            'muscle-map',
            'muscles',
            'categories',
            'calendar',
            'weekly-load',
            'body-progress',
            'history',
            'monthly-badges',
            'world-leaderboard',
            'friends-leaderboard'
        ],
        exerciseMuscleStats: ['Руки', 'Плечи', 'Пресс', 'Грудь', 'Спина', 'Ноги', 'Ягодицы'],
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
    }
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
    onSave: (layout) => {
        const freeIds = layout.freeProgramsList || [];
        const premiumIds = layout.premiumProgramsList || [];
        const order = [...freeIds, ...premiumIds];

        const byId = {};
        PRESET_PROGRAMS.forEach((p) => (byId[p.id] = p));

        const reordered = order.map((id) => byId[id]).filter(Boolean);
        PRESET_PROGRAMS.forEach((p) => {
            if (!order.includes(p.id)) reordered.push(p);
        });

        // Переставляем PRESET_PROGRAMS in-place
        PRESET_PROGRAMS.length = 0;
        PRESET_PROGRAMS.push(...reordered);
    }
});

document.getElementById('resetWorkoutsBtn')?.addEventListener('click', function () {
    showConfirmModal(
        'Сбросить порядок?',
        'Вернуть стандартный порядок элементов на странице тренировок?',
        function () {
            const defaultLayout = getDefaultWorkoutsLayout();
            saveWorkoutsLayout(defaultLayout);
            applySavedWorkoutsOrder();
            if (window.workoutsEditor) {
                window.workoutsEditor.destroySortables();
                window.workoutsEditor.initSortables();
            }
            showToast('🔄 Порядок сброшен к стандартному');
        },
        'Сбросить'
    );
});

document.getElementById('resetStatsBtn')?.addEventListener('click', function () {
    showConfirmModal(
        'Сбросить порядок?',
        'Вернуть стандартный порядок элементов на странице статистики?',
        function () {
            const defaultLayout = getDefaultStatsLayout();
            saveStatsLayout(defaultLayout);
            applySavedStatsOrder();
            if (window.statsEditor) {
                window.statsEditor.destroySortables();
                window.statsEditor.initSortables();
            }
            showToast('🔄 Порядок сброшен к стандартному');
        },
        'Сбросить'
    );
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
