// ===== ЕЖЕДНЕВНЫЕ ЗАДАНИЯ =====
// Конфигурация блоков заданий
const DAILY_TASKS_CONFIG = {
    // Блок 1: Упражнения (физические)
    exercise: {
        items: [
            { id: 'exercise_1', name: 'Приседания', baseValue: 15, unit: 'раз', icon: 'fa-solid fa-dumbbell' },
            { id: 'exercise_2', name: 'Отжимания', baseValue: 10, unit: 'раз', icon: 'fa-solid fa-dumbbell' },
            { id: 'exercise_3', name: 'Подтягивания', baseValue: 5, unit: 'раз', icon: 'fa-solid fa-dumbbell' },
            { id: 'exercise_4', name: 'Скручивания', baseValue: 20, unit: 'раз', icon: 'fa-solid fa-dumbbell' },
            {
                id: 'exercise_5',
                name: 'Выпады',
                baseValue: 10,
                unit: 'на каждую ногу',
                icon: 'fa-solid fa-dumbbell'
            },
            { id: 'exercise_6', name: 'Бёрпи', baseValue: 8, unit: 'раз', icon: 'fa-solid fa-dumbbell' },
            { id: 'exercise_7', name: 'Планка', baseValue: 30, unit: 'сек', icon: 'fa-solid fa-dumbbell' }
        ],
        maxPerDay: null
    },
    // Блок 2: Друзья
    friends: {
        items: [
            {
                id: 'friends_1',
                name: 'Дружный',
                description: 'Выполнить совместную тренировку',
                icon: 'fa-solid fa-user-group'
            },
            {
                id: 'friends_2',
                name: 'Дружелюбный',
                description: 'Посмотреть профиль друга',
                icon: 'fa-solid fa-user-group'
            },
            {
                id: 'friends_3',
                name: 'Общительный',
                description: 'Добавить друга в друзья',
                icon: 'fa-solid fa-user-plus'
            }
        ],
        maxPerDay: 1
    },
    // Блок 3: Статистика
    stats: {
        exercises: {
            items: [
                { id: 'stats_ex_1', name: 'Спортсмен', target: 15, icon: 'fa-solid fa-chart-bar' },
                { id: 'stats_ex_2', name: 'Спортсмен', target: 20, icon: 'fa-solid fa-chart-bar' },
                { id: 'stats_ex_3', name: 'Спортсмен', target: 25, icon: 'fa-solid fa-chart-bar' },
                { id: 'stats_ex_4', name: 'Спортсмен', target: 30, icon: 'fa-solid fa-chart-bar' }
            ],
            maxPerDay: 1
        },
        time: {
            items: [
                { id: 'stats_time_1', name: 'Атлет', target: 30, icon: 'fa-solid fa-stopwatch' },
                { id: 'stats_time_2', name: 'Атлет', target: 45, icon: 'fa-solid fa-stopwatch' },
                { id: 'stats_time_3', name: 'Атлет', target: 60, icon: 'fa-solid fa-stopwatch' }
            ],
            maxPerDay: 1
        }
    },
    // Блок 4: Умная статистика
    smartStats: {
        items: [
            {
                id: 'smart_1',
                name: 'Упражнения на {category}',
                description: 'Выполнить {count} упражнений на {category}',
                icon: 'fa-solid fa-trophy'
            },
            {
                id: 'smart_2',
                name: 'Тренировка {category}',
                description: 'Выполнить тренировку {category}',
                icon: 'fa-solid fa-trophy'
            }
        ],
        maxPerDay: 1
    }
};

// Ключи для localStorage
const DAILY_TASKS_KEY = 'sportapp_daily_tasks';
const DAILY_DATE_KEY = 'sportapp_daily_date';

// ===== ФУНКЦИИ ДЛЯ ЕЖЕДНЕВНЫХ ЗАДАНИЙ =====

// Получить уровень пользователя
function getUserLevel() {
    const xp = parseFloat(localStorage.getItem('userXp')) || 0;
    const level = getCurrentLevel(xp);
    return level.id || 1;
}

// Рассчитать целевое значение для упражнения
function calculateExerciseTarget(baseValue, userLevel) {
    const result = (baseValue * (1 + userLevel)) / 2;
    return Math.ceil(result);
}

// Получить категорию с наименьшим количеством тренировок
function getLeastTrainedCategory(statsData) {
    if (!statsData || !statsData.categoryCounts) {
        const categories = [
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
        ];
        return categories[Math.floor(Math.random() * categories.length)];
    }

    // ★★★ НАХОДИМ МИНИМАЛЬНОЕ ЗНАЧЕНИЕ ★★★
    let minCount = Infinity;
    for (const [category, count] of Object.entries(statsData.categoryCounts)) {
        if (count < minCount) {
            minCount = count;
        }
    }

    // ★★★ СОБИРАЕМ ВСЕ КАТЕГОРИИ С МИНИМАЛЬНЫМ ЗНАЧЕНИЕМ ★★★
    const minCategories = [];
    for (const [category, count] of Object.entries(statsData.categoryCounts)) {
        if (count === minCount) {
            minCategories.push(category);
        }
    }

    // ★★★ ДОБАВЛЯЕМ КАТЕГОРИИ, КОТОРЫХ НЕТ В СТАТИСТИКЕ (ТОЖЕ 0) ★★★
    const allCategories = [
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
    ];
    for (const cat of allCategories) {
        if (!statsData.categoryCounts[cat]) {
            minCategories.push(cat);
        }
    }

    // ★★★ ВЫБИРАЕМ СЛУЧАЙНУЮ ИЗ ВСЕХ С МИНИМАЛЬНЫМ ЗНАЧЕНИЕМ ★★★
    const randomIndex = Math.floor(Math.random() * minCategories.length);
    const result = minCategories[randomIndex];

    return result || 'Ноги';
}

// Получить категорию с наименьшим количеством упражнений
function getLeastExercisedCategory(statsData) {
    if (!statsData || !statsData.exerciseCounts) {
        const categories = [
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
        ];
        return categories[Math.floor(Math.random() * categories.length)];
    }

    // ★★★ НАХОДИМ МИНИМАЛЬНОЕ ЗНАЧЕНИЕ ★★★
    let minCount = Infinity;
    for (const [category, count] of Object.entries(statsData.exerciseCounts)) {
        if (count < minCount) {
            minCount = count;
        }
    }

    // ★★★ СОБИРАЕМ ВСЕ КАТЕГОРИИ С МИНИМАЛЬНЫМ ЗНАЧЕНИЕМ ★★★
    const minCategories = [];
    for (const [category, count] of Object.entries(statsData.exerciseCounts)) {
        if (count === minCount) {
            minCategories.push(category);
        }
    }

    // ★★★ ДОБАВЛЯЕМ КАТЕГОРИИ, КОТОРЫХ НЕТ В СТАТИСТИКЕ (ТОЖЕ 0) ★★★
    const allCategories = [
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
    ];
    for (const cat of allCategories) {
        if (!statsData.exerciseCounts[cat]) {
            minCategories.push(cat);
        }
    }

    // ★★★ ВЫБИРАЕМ СЛУЧАЙНУЮ ИЗ ВСЕХ С МИНИМАЛЬНЫМ ЗНАЧЕНИЕМ ★★★
    const randomIndex = Math.floor(Math.random() * minCategories.length);
    const result = minCategories[randomIndex];

    return result || 'Руки';
}

function collectAvailableTasks(userLevel, statsData) {
    const tasks = [];
    const userLevelNum = userLevel || 1;

    // 1. Блок Упражнения — берём иконки из конфига
    DAILY_TASKS_CONFIG.exercise.items.forEach((item) => {
        const target = calculateExerciseTarget(item.baseValue, userLevelNum);
        tasks.push({
            id: item.id,
            type: 'exercise',
            block: 'exercise',
            name: item.name,
            description: `${target} ${item.unit}`,
            target: target,
            icon: item.icon, // ← БЕРЁМ ИЗ КОНФИГА
            completed: false,
            baseValue: item.baseValue,
            unit: item.unit
        });
    });

    // 2. Блок Друзья — берём иконки из конфига
    DAILY_TASKS_CONFIG.friends.items.forEach((item) => {
        tasks.push({
            id: item.id,
            type: 'friends',
            block: 'friends',
            name: item.name,
            description: item.description,
            target: null,
            icon: item.icon, // ← БЕРЁМ ИЗ КОНФИГА
            completed: false
        });
    });

    // 3. Блок Статистика - Упражнения — берём иконки из конфига
    const statsExercises = DAILY_TASKS_CONFIG.stats.exercises.items;
    const randomExercise = statsExercises[Math.floor(Math.random() * statsExercises.length)];
    tasks.push({
        id: randomExercise.id,
        type: 'stats_exercise',
        block: 'stats_exercise',
        name: randomExercise.name,
        description: `Выполнить ${randomExercise.target} упражнений`,
        target: randomExercise.target,
        icon: randomExercise.icon, // ← БЕРЁМ ИЗ КОНФИГА
        completed: false
    });

    // 4. Блок Статистика - Время — берём иконки из конфига
    const statsTime = DAILY_TASKS_CONFIG.stats.time.items;
    const randomTime = statsTime[Math.floor(Math.random() * statsTime.length)];
    tasks.push({
        id: randomTime.id,
        type: 'stats_time',
        block: 'stats_time',
        name: randomTime.name,
        description: `Тренироваться ${randomTime.target} минут`,
        target: randomTime.target,
        icon: randomTime.icon, // ← БЕРЁМ ИЗ КОНФИГА
        completed: false
    });

    // 5. Блок Умная статистика — берём иконки из конфига
    const smartTasks = [];

    const leastExercisedCategory = getLeastExercisedCategory(statsData);
    const exerciseCounts = [5, 10, 15];
    const randomCount = exerciseCounts[Math.floor(Math.random() * exerciseCounts.length)];
    smartTasks.push({
        id: 'smart_exercise_' + Date.now(),
        type: 'smart_exercise',
        block: 'smart_stats',
        name: `${randomCount} упражнений на ${leastExercisedCategory}`,
        description: `Выполнить ${randomCount} упражнений на ${leastExercisedCategory}`,
        target: randomCount,
        category: leastExercisedCategory,
        icon: DAILY_TASKS_CONFIG.smartStats.items[0].icon,
        completed: false
    });

    const leastTrainedCategory = getLeastTrainedCategory(statsData);
    smartTasks.push({
        id: 'smart_workout_' + Date.now(),
        type: 'smart_workout',
        block: 'smart_stats',
        name: `Тренировка ${leastTrainedCategory}`,
        description: `Выполнить тренировку ${leastTrainedCategory}`,
        target: null,
        category: leastTrainedCategory,
        icon: DAILY_TASKS_CONFIG.smartStats.items[1].icon,
        completed: false
    });

    const randomSmart = smartTasks[Math.floor(Math.random() * smartTasks.length)];
    tasks.push(randomSmart);

    return tasks;
}

// Выбрать финальный набор заданий
function selectDailyTasks(tasks) {
    const count = 3;
    const selected = [];
    const usedBlocks = {
        friends: false,
        smart_stats: false,
        stats_exercise: false,
        stats_time: false,
        exercise: 0
    };

    const maxExercise = 1;

    // Перемешиваем задания
    const shuffled = [...tasks].sort(() => Math.random() - 0.5);

    for (const task of shuffled) {
        // Проверяем ограничения по блокам
        if (task.block === 'friends' && usedBlocks.friends) continue;
        if (task.block === 'smart_stats' && usedBlocks.smart_stats) continue;
        if (task.block === 'stats_exercise' && usedBlocks.stats_exercise) continue;
        if (task.block === 'stats_time' && usedBlocks.stats_time) continue;

        // ★★★ ПРОВЕРКА ДЛЯ УПРАЖНЕНИЙ ★★★
        if (task.block === 'exercise' && usedBlocks.exercise >= maxExercise) continue;

        selected.push(task);

        // Отмечаем использованные блоки
        if (task.block === 'friends') usedBlocks.friends = true;
        if (task.block === 'smart_stats') usedBlocks.smart_stats = true;
        if (task.block === 'stats_exercise') usedBlocks.stats_exercise = true;
        if (task.block === 'stats_time') usedBlocks.stats_time = true;
        if (task.block === 'exercise') usedBlocks.exercise++; // ★★★ УВЕЛИЧИВАЕМ СЧЁТЧИК ★★★

        if (selected.length >= count) break;
    }

    // Если не хватило заданий - добираем из оставшихся
    if (selected.length < count) {
        for (const task of shuffled) {
            if (!selected.includes(task)) {
                // Проверяем ограничения и для добирания
                if (task.block === 'exercise' && usedBlocks.exercise >= maxExercise) continue;
                if (task.block === 'friends' && usedBlocks.friends) continue;
                if (task.block === 'smart_stats' && usedBlocks.smart_stats) continue;
                if (task.block === 'stats_exercise' && usedBlocks.stats_exercise) continue;
                if (task.block === 'stats_time' && usedBlocks.stats_time) continue;

                selected.push(task);
                if (task.block === 'exercise') usedBlocks.exercise++;
                if (selected.length >= count) break;
            }
        }
    }

    return selected;
}

// Генерировать ежедневные задания
async function generateDailyTasks() {
    try {
        // Получаем уровень пользователя
        const user = await getFirebaseUser();
        let userLevel = 1;
        let statsData = null;

        if (user) {
            const profileResult = await getUserProfile(user.uid);
            if (profileResult.success) {
                const xp = profileResult.data.totalXp || 0;
                userLevel = getCurrentLevel(xp).id || 1;
            }

            // Получаем статистику для умной статистики
            const workoutsResult = await getUserWorkoutsFromFirestore(user.uid);
            if (workoutsResult.success) {
                statsData = {
                    categoryCounts: {},
                    exerciseCounts: {}
                };

                const workouts = workoutsResult.data.filter((w) => getWorkoutIcon(w) !== 'charging');
                workouts.forEach((w) => {
                    const icon = getWorkoutIcon(w);
                    const category = getCategoryByIcon(icon);
                    if (category && category !== 'Зарядка') {
                        statsData.categoryCounts[category] = (statsData.categoryCounts[category] || 0) + 1;
                    }
                    (w.exercises || []).forEach((ex) => {
                        if (ex.completed) {
                            const exIcon = ex.icon || getExerciseIcon(ex.name);
                            const exCategory = getCategoryByIcon(exIcon);
                            if (exCategory && exCategory !== 'Зарядка') {
                                statsData.exerciseCounts[exCategory] =
                                    (statsData.exerciseCounts[exCategory] || 0) + 1;
                            }
                        }
                    });
                });
            }
        }

        // Собираем все доступные задания
        const allTasks = collectAvailableTasks(userLevel, statsData);

        // Выбираем финальный набор (всегда 3 задания)
        const selectedTasks = selectDailyTasks(allTasks);

        // Сохраняем
        dailyTasksList = selectedTasks.map((task) => ({
            ...task,
            completed: false
        }));

        // Создаём объект для быстрого доступа к статусу
        dailyTasksCompleted = {};
        dailyTasksList.forEach((task) => {
            dailyTasksCompleted[task.id] = false;
        });

        const today = new Date().toISOString().split('T')[0];
        dailyTasksDate = today;

        // Сохраняем в localStorage
        saveDailyTasksToStorage();

        // Обновляем UI
        renderDailyTasks();
    } catch (error) {
        console.error('❌ Ошибка генерации ежедневных заданий:', error);
    }
}

function saveDailyTasksToStorage() {
    const data = {
        tasks: dailyTasksList,
        completed: dailyTasksCompleted,
        date: dailyTasksDate
    };

    // 1. Локально
    localStorage.setItem(DAILY_TASKS_KEY, JSON.stringify(data));
    localStorage.setItem(DAILY_DATE_KEY, dailyTasksDate);

    // 2. В Firestore
    const uid = firebase.auth().currentUser?.uid;
    if (!uid) return;
    const db = firebase.firestore(),
        self = db.collection('users').doc(uid);
    const copy = JSON.parse(JSON.stringify(data));
    db.runTransaction(async (tx) => {
        const previous = friendTaskData((await tx.get(self)).data()?.dailyTasks);
        if (previous.date > copy.date || firebase.auth().currentUser?.uid !== uid) return;
        if (previous.date !== copy.date || !previous.tasks?.length) {
            tx.update(self, { dailyTasks: copy });
            return;
        }
        const completed = { ...previous.completed };
        for (const task of copy.tasks) if (task.completed) completed[task.id] = true;
        const merged = previous.tasks.map((t) => ({ ...t, completed: !!(t.completed || completed[t.id]) }));
        tx.update(self, { dailyTasks: { ...previous, completed, tasks: merged } });
    }).catch((error) => {
        if (firebase.auth().currentUser?.uid !== uid) return;
        if (error.code !== 'unavailable' && navigator.onLine) {
            console.warn('Не удалось сохранить ежедневные задания', error);
            return;
        }
        // Transactions need a connection. Queue offline progress without overwriting other flags.
        const flags = Object.fromEntries(Object.entries(copy.completed).filter(([, done]) => done));
        const pending = Object.keys(flags).length ? { completed: flags } : copy;
        const write =
            pending === copy
                ? self.update({ dailyTasks: copy })
                : self.set({ dailyTasks: pending }, { merge: true });
        write.catch((e) => console.warn('Не удалось поставить задания в очередь', e));
    });
}

async function loadDailyTasksFromStorage() {
    const data = await syncLoadFromFirestore('dailyTasks');

    if (data) {
        let parsed = data;
        if (typeof data === 'string') {
            try {
                parsed = JSON.parse(data);
            } catch (e) {
                return false;
            }
        }

        dailyTasksList = parsed.tasks || [];
        dailyTasksCompleted = parsed.completed || {};
        dailyTasksDate = parsed.date || '';

        dailyTasksList.forEach((task) => {
            if (dailyTasksCompleted[task.id] !== undefined) {
                task.completed = dailyTasksCompleted[task.id];
            }
        });

        return true;
    }
    return false;
}

async function initDailyTasks() {
    // ★★★ СНАЧАЛА ЗАГРУЖАЕМ ЗНАЧКИ ИЗ FIRESTORE ★★★
    await loadMonthlyBadgesFromFirestore();

    const loaded = await loadDailyTasksFromStorage();
    if (!loaded || dailyTasksDate !== new Date().toISOString().slice(0, 10) || !dailyTasksList.length) {
        await generateDailyTasks();
    } else {
        localStorage.setItem(DAILY_DATE_KEY, dailyTasksDate);
        localStorage.setItem(
            DAILY_TASKS_KEY,
            JSON.stringify({ tasks: dailyTasksList, completed: dailyTasksCompleted, date: dailyTasksDate })
        );
        renderDailyTasks();
    }

    if (typeof refreshAutoCarousel === 'function') {
        refreshAutoCarousel();
    }
}

// Рендерить ежедневные задания в интерфейсе
function renderDailyTasks() {
    const container = document.getElementById('dailyTasksContainer');
    if (!container) {
        console.warn('⚠️ Контейнер dailyTasksContainer не найден');
        return;
    }

    if (!dailyTasksList || dailyTasksList.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="box-shadow: none;">
                <span class="empty-icon">📋</span>
                <h3 class="empty-title">Нет заданий</h3>
                <p class="empty-text">Задания не сгенерированы</p>
            </div>
        `;
        return;
    }

    // ★★★ ПРОВЕРЯЕМ, ВСЕ ЛИ ЗАДАНИЯ ВЫПОЛНЕНЫ ★★★
    const allCompleted = dailyTasksList.every((t) => t.completed);

    let html = '';
    dailyTasksList.forEach((task) => {
        const isCompleted = task.completed || false;
        const iconClass = isCompleted ? 'fa-regular fa-square-check' : 'fa-regular fa-square';
        const iconColor = isCompleted ? 'var(--accent)' : 'var(--light-grey)';

        let displayName = task.name;
        let displayDesc = task.description;

        // ★★★ ЛОГИКА КЛИКА ★★★
        let clickHandler = '';
        let cursorStyle = 'cursor: default;';

        if (!isCompleted) {
            // Не выполнено → обычная подсказка
            clickHandler = `onclick="openDailyTaskHelpModal(${htmlArgument(task.id)})"`;
            cursorStyle = 'cursor: pointer;';
        } else if (allCompleted) {
            // Всё выполнено → показываем таймер до следующих
            clickHandler = `onclick="openAllTasksDoneModal()"`;
            cursorStyle = 'cursor: pointer;';
        }
        // Иначе (выполнено, но не всё) — не кликабельно

        if (task.type === 'exercise') {
            displayName = task.name;
            displayDesc = `Выполнить ${task.target} ${task.unit}`;
        } else if (task.type === 'smart_exercise') {
            const template = DAILY_TASKS_CONFIG.smartStats.items[0];
            if (template) {
                displayName = template.name.replace('{category}', task.category);
                displayDesc = template.description
                    .replace('{count}', task.target)
                    .replace('{category}', task.category);
            }
        } else if (task.type === 'smart_workout') {
            const template = DAILY_TASKS_CONFIG.smartStats.items[1];
            if (template) {
                displayName = template.name.replace('{category}', task.category);
                displayDesc = template.description.replace('{category}', task.category);
            }
        } else if (task.type === 'friends') {
            const configItem = DAILY_TASKS_CONFIG.friends.items.find((item) => item.id === task.id);
            if (configItem) {
                displayName = configItem.name;
                displayDesc = configItem.description;
            }
        } else if (task.type === 'stats_exercise') {
            const configItem = DAILY_TASKS_CONFIG.stats.exercises.items.find((item) => item.id === task.id);
            if (configItem) {
                displayName = configItem.name;
                displayDesc = `Выполнить ${task.target} упражнений`;
            }
        } else if (task.type === 'stats_time') {
            const configItem = DAILY_TASKS_CONFIG.stats.time.items.find((item) => item.id === task.id);
            if (configItem) {
                displayName = configItem.name;
                displayDesc = `Тренироваться ${task.target} минут`;
            }
        }

        html += `
            <div class="settings-item" style="${escapeHtml(cursorStyle)}" ${clickHandler} data-task-id="${escapeHtml(task.id)}">
                <div class="settings-icon"><i class="${escapeHtml(task.icon || 'fa-solid fa-tasks')}"></i></div>
                <div class="settings-info">
                    <div class="settings-title">${escapeHtml(displayName)}</div>
                    <div class="settings-desc">${escapeHtml(displayDesc)}</div>
                </div>
                <div class="settings-action task-checkbox" style="pointer-events: none; cursor: default;">
                    <i class="${escapeHtml(iconClass)}" id="dailyTaskStatus_${escapeHtml(task.id)}" style="color: ${escapeHtml(iconColor)};"></i>
                </div>
            </div>
        `;
    });

    container.innerHTML = html;

    if (typeof refreshAutoCarousel === 'function') {
        refreshAutoCarousel();
    }
}

// =================== ВСЕ ЕЖЕДНЕВНЫЕ ЗАДАНИЯ ВЫПОЛНЕНЫ ===================
let _allTasksDoneTimer = null;

function openAllTasksDoneModal() {
    // Удаляем старую, если есть
    const old = document.getElementById('allTasksDoneModal');
    if (old) old.remove();
    if (_allTasksDoneTimer) {
        clearInterval(_allTasksDoneTimer);
        _allTasksDoneTimer = null;
    }

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'allTasksDoneModal';
    overlay.innerHTML = `
        <div class="modal-content" style="max-width: 400px;">
            <div class="modal-title">Все задания выполнены!</div>

            <div style="text-align:center; font-size: 3.5rem; color: var(--accent); margin: 0.3rem 0 0.5rem 0;">
                <i class="fa-solid fa-trophy"></i>
            </div>

            <p class="modal-text" style="margin-bottom: 0.3rem;">
                Отличная работа! Вы выполнили все задания на сегодня.
            </p>
            <p class="modal-text" style="margin-bottom: 0.8rem;">
                Следующие задания появятся через
            </p>

            <div id="allTasksDoneTimer" style="
                font-size: 2rem;
                font-weight: 700;
                color: var(--accent);
                font-variant-numeric: tabular-nums;
                letter-spacing: 0.05em;
                margin-bottom: 1rem;
            ">00:00:00</div>

            <button class="btn btn-primary" id="allTasksDoneCloseBtn">Понятно</button>
        </div>
    `;
    document.body.appendChild(overlay);
    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.classList.add('modal-overlay-visible');

    document.getElementById('allTasksDoneCloseBtn').addEventListener('click', function () {
        if (_allTasksDoneTimer) {
            clearInterval(_allTasksDoneTimer);
            _allTasksDoneTimer = null;
        }
        closeModal('allTasksDoneModal');
    });

    // Первый рендер + обновление каждую секунду
    updateAllTasksDoneTimer();
    _allTasksDoneTimer = setInterval(updateAllTasksDoneTimer, 1000);
}

function updateAllTasksDoneTimer() {
    const el = document.getElementById('allTasksDoneTimer');
    if (!el) {
        if (_allTasksDoneTimer) {
            clearInterval(_allTasksDoneTimer);
            _allTasksDoneTimer = null;
        }
        return;
    }

    const now = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const diff = tomorrow - now;

    const hours = String(Math.floor(diff / (1000 * 60 * 60))).padStart(2, '0');
    const minutes = String(Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))).padStart(2, '0');
    const seconds = String(Math.floor((diff % (1000 * 60)) / 1000)).padStart(2, '0');

    el.textContent = `${hours}:${minutes}:${seconds}`;
}

window.openAllTasksDoneModal = openAllTasksDoneModal;

// Начисление XP за ежедневное задание
async function addDailyTaskXp() {
    const user = await getFirebaseUser();
    if (!user) {
        console.warn('⚠️ Пользователь не найден');
        return;
    }

    try {
        const profileResult = await getUserProfile(user.uid);

        if (profileResult.success) {
            const currentXp = profileResult.data.totalXp || 0;
            const newXp = currentXp + 10;

            await updateUserProfile(user.uid, { totalXp: newXp });
            if (typeof refreshAutoCarousel === 'function') refreshAutoCarousel(); // ★

            // ★★★ ЖДЁМ 1 СЕКУНДУ, ПОКА FIRESTORE ОБНОВИТСЯ ★★★
            await new Promise((resolve) => setTimeout(resolve, 1000));

            // ★★★ ПОЛУЧАЕМ СВЕЖИЕ ДАННЫЕ ★★★
            const freshProfile = await firebase.firestore().collection('users').doc(user.uid).get();

            if (freshProfile.exists) {
                const data = freshProfile.data();
                const xp = data.totalXp || 0;

                const currentLevel = getCurrentLevel(xp);
                const progress = getXpProgress(xp);
                const nextLevel = getNextLevel(xp);
                const xpRounded = Math.round(xp);
                let progressText = nextLevel ? `${xpRounded}/${nextLevel.minXp} XP` : `${xpRounded}+ XP`;

                document.getElementById('levelLvl').textContent = currentLevel.id + ' LVL';
                document.getElementById('levelTitle').textContent = currentLevel.name;
                document.getElementById('levelProgressText').textContent = progressText;
                window._lastProfileXp = xpRounded;
                document.getElementById('levelFill').style.width = progress + '%';
            }
        } else {
            console.error('❌ Не удалось получить профиль');
        }
    } catch (error) {
        console.error('❌ Ошибка начисления XP:', error);
    }
}

// ===== ТРИГГЕРЫ ДЛЯ ВЫПОЛНЕНИЯ ЗАДАНИЙ =====
async function completeDailyTaskIfExists(taskId) {
    if (!dailyTasksList || dailyTasksList.length === 0) return false;

    var task = dailyTasksList.find(function (t) {
        return t.id === taskId;
    });
    if (!task || task.completed) return false;

    task.completed = true;
    dailyTasksCompleted[task.id] = true;
    saveDailyTasksToStorage();
    renderDailyTasks();

    // ★★★ НАЧИСЛЯЕМ БАЛЛ ЗА МЕСЯЦ (ЕСЛИ ВСЕ 3 ВЫПОЛНЕНЫ) ★★★
    await addMonthlyPointIfAllDone();

    await addDailyTaskXp();

    showToast('✅ Ежедневное задание выполнено!');

    var allCompleted = dailyTasksList.every(function (t) {
        return t.completed;
    });
    if (allCompleted) {
        showNotification('🎉', 'Все ежедневные задания выполнены! Отличная работа!', null, true, function () {
            window.navigateTo('profile');
            TabManager.profile('my');
            setTimeout(function () {
                loadProfile();
            }, 300);
        });
    }

    // ★★★ ОБНОВЛЯЕМ КАРУСЕЛЬ ★★★
    if (typeof refreshAutoCarousel === 'function') {
        refreshAutoCarousel();
    }

    return true;
}

function checkDailyTasksAfterWorkout(workoutData) {
    // ★★★ ЕСЛИ ПЕРВЫЕ ЗАДАНИЯ НЕ ВЫПОЛНЕНЫ — ЕЖЕДНЕВНЫЕ НЕ АКТИВНЫ ★★★
    if (!checkAllTasksCompleted()) {
        return;
    }

    if (!dailyTasksList || dailyTasksList.length === 0) return;

    // ★★★ СЧИТАЕМ ВЫПОЛНЕННЫЕ УПРАЖНЕНИЯ ★★★
    const completedExercises =
        workoutData.exercises?.filter(function (e) {
            return e.completed;
        }).length || 0;

    // ★★★ СЧИТАЕМ ДЛИТЕЛЬНОСТЬ В МИНУТАХ ★★★
    const durationMinutes = Math.floor((workoutData.durationSeconds || 0) / 60);

    // ★★★ СЧИТАЕМ УПРАЖНЕНИЯ ПО КАТЕГОРИЯМ (для smart_exercise) ★★★
    const categoryCounts = {};
    workoutData.exercises?.forEach(function (e) {
        if (e.completed) {
            const icon = e.icon || getExerciseIcon(e.name);
            const category = getCategoryByIcon(icon);
            if (category && category !== 'Зарядка') {
                if (!categoryCounts[category]) {
                    categoryCounts[category] = 0;
                }
                categoryCounts[category]++;
            }
        }
    });

    // ★★★ СЧИТАЕМ ПОВТОРЕНИЯ ПО ФИЗИЧЕСКИМ УПРАЖНЕНИЯМ ★★★
    const exerciseRepsData = {};
    workoutData.exercises?.forEach(function (e) {
        if (e.completed) {
            // ★ Ищем подходящую запись в конфиге
            const configItem = DAILY_TASKS_CONFIG.exercise.items.find(function (item) {
                return e.name.toLowerCase().includes(item.name.toLowerCase());
            });

            if (!configItem) return; // нет совпадения — пропускаем

            const sets = parseInt(e.sets) || 0;
            const repsStr = String(e.reps || '');
            let repsValue = 0;

            if (repsStr.includes('сек') || repsStr.includes('с') || repsStr.includes('Секунд')) {
                repsValue = parseFloat(repsStr.replace(/[^0-9.]/g, '')) || 0;
            } else {
                repsValue = parseFloat(repsStr) || 0;
            }

            const totalReps = sets * repsValue;

            // ★★★ СОХРАНЯЕМ ПОД ИМЕНЕМ ИЗ КОНФИГА (а не из тренировки) ★★★
            if (!exerciseRepsData[configItem.name]) {
                exerciseRepsData[configItem.name] = 0;
            }
            exerciseRepsData[configItem.name] += totalReps;
        }
    });

    // ★★★ ОБНОВЛЯЕМ ДНЕВНОЙ ПРОГРЕСС ★★★
    const dailyProgress = updateDailyProgress(
        completedExercises,
        durationMinutes,
        categoryCounts,
        exerciseRepsData
    );

    // ★★★ ПРОВЕРЯЕМ ЗАДАНИЯ ★★★
    dailyTasksList.forEach(function (task) {
        if (task.completed) return;

        // ★★★ ФИЗИЧЕСКИЕ УПРАЖНЕНИЯ (СУММАРНО ЗА ДЕНЬ) ★★★
        if (task.type === 'exercise') {
            const totalReps = dailyProgress.exerciseReps[task.name] || 0;

            if (totalReps >= task.target) {
                completeDailyTaskIfExists(task.id);
            }
        }

        // Статистика - упражнения (суммарно за день)
        if (task.type === 'stats_exercise') {
            if (dailyProgress.exercises >= task.target) {
                completeDailyTaskIfExists(task.id);
            }
        }

        // Статистика - время (суммарно за день)
        if (task.type === 'stats_time') {
            if (dailyProgress.minutes >= task.target) {
                completeDailyTaskIfExists(task.id);
            }
        }

        // Умная статистика - упражнения на категорию (суммарно за день)
        if (task.type === 'smart_exercise') {
            const categoryProgress = dailyProgress.categories[task.category] || 0;

            if (categoryProgress >= task.target) {
                completeDailyTaskIfExists(task.id);
            }
        }

        // Умная статистика - тренировка категории (за 1 тренировку)
        if (task.type === 'smart_workout') {
            if (workoutData.category?.toLowerCase().includes(task.category?.toLowerCase())) {
                completeDailyTaskIfExists(task.id);
            }
        }
    });
}

function checkDailyTasksAfterCoopWorkout(workoutData) {
    // ★★★ ЕСЛИ ПЕРВЫЕ ЗАДАНИЯ НЕ ВЫПОЛНЕНЫ — ЕЖЕДНЕВНЫЕ НЕ АКТИВНЫ ★★★
    if (!checkAllTasksCompleted()) {
        return;
    }

    if (!dailyTasksList || dailyTasksList.length === 0) return;

    // ★★★ СЧИТАЕМ ВЫПОЛНЕННЫЕ УПРАЖНЕНИЯ ★★★
    const completedExercises =
        workoutData.exercises?.filter(function (e) {
            return e.completed;
        }).length || 0;

    // ★★★ СЧИТАЕМ ДЛИТЕЛЬНОСТЬ В МИНУТАХ ★★★
    const durationMinutes = Math.floor((workoutData.durationSeconds || 0) / 60);

    // ★★★ СЧИТАЕМ УПРАЖНЕНИЯ ПО КАТЕГОРИЯМ ★★★
    const categoryCounts = {};
    workoutData.exercises?.forEach(function (e) {
        if (e.completed) {
            const icon = e.icon || getExerciseIcon(e.name);
            const category = getCategoryByIcon(icon);
            if (category && category !== 'Зарядка') {
                if (!categoryCounts[category]) {
                    categoryCounts[category] = 0;
                }
                categoryCounts[category]++;
            }
        }
    });

    // ★★★ СЧИТАЕМ ПОВТОРЕНИЯ ПО ФИЗИЧЕСКИМ УПРАЖНЕНИЯМ ★★★
    const exerciseRepsData = {};
    workoutData.exercises?.forEach(function (e) {
        if (e.completed) {
            // ★ Ищем подходящую запись в конфиге
            const configItem = DAILY_TASKS_CONFIG.exercise.items.find(function (item) {
                return e.name.toLowerCase().includes(item.name.toLowerCase());
            });

            if (!configItem) return; // нет совпадения — пропускаем

            const sets = parseInt(e.sets) || 0;
            const repsStr = String(e.reps || '');
            let repsValue = 0;

            if (repsStr.includes('сек') || repsStr.includes('с') || repsStr.includes('Секунд')) {
                repsValue = parseFloat(repsStr.replace(/[^0-9.]/g, '')) || 0;
            } else {
                repsValue = parseFloat(repsStr) || 0;
            }

            const totalReps = sets * repsValue;

            // ★★★ СОХРАНЯЕМ ПОД ИМЕНЕМ ИЗ КОНФИГА (а не из тренировки) ★★★
            if (!exerciseRepsData[configItem.name]) {
                exerciseRepsData[configItem.name] = 0;
            }
            exerciseRepsData[configItem.name] += totalReps;
        }
    });

    // ★★★ ОБНОВЛЯЕМ ДНЕВНОЙ ПРОГРЕСС ★★★
    const dailyProgress = updateDailyProgress(
        completedExercises,
        durationMinutes,
        categoryCounts,
        exerciseRepsData
    );

    // ★★★ ПРОВЕРЯЕМ ЗАДАНИЯ ★★★
    dailyTasksList.forEach(function (task) {
        if (task.completed) return;

        // friends_1 — совместная тренировка
        if (task.id === 'friends_1' || task.name.includes('Совместная тренировка')) {
            completeDailyTaskIfExists(task.id);
        }

        // ★★★ ФИЗИЧЕСКИЕ УПРАЖНЕНИЯ (СУММАРНО ЗА ДЕНЬ) ★★★
        if (task.type === 'exercise') {
            const totalReps = dailyProgress.exerciseReps[task.name] || 0;

            if (totalReps >= task.target) {
                completeDailyTaskIfExists(task.id);
            }
        }

        // Статистика - упражнения (суммарно за день)
        if (task.type === 'stats_exercise') {
            if (dailyProgress.exercises >= task.target) {
                completeDailyTaskIfExists(task.id);
            }
        }

        // Статистика - время (суммарно за день)
        if (task.type === 'stats_time') {
            if (dailyProgress.minutes >= task.target) {
                completeDailyTaskIfExists(task.id);
            }
        }

        // Умная статистика - упражнения на категорию (суммарно за день)
        if (task.type === 'smart_exercise') {
            const categoryProgress = dailyProgress.categories[task.category] || 0;

            if (categoryProgress >= task.target) {
                completeDailyTaskIfExists(task.id);
            }
        }

        // Умная статистика - тренировка категории (за 1 тренировку)
        if (task.type === 'smart_workout') {
            if (workoutData.category?.toLowerCase().includes(task.category?.toLowerCase())) {
                completeDailyTaskIfExists(task.id);
            }
        }
    });
}

// Триггер: открытие профиля друга
function checkDailyTasksAfterFriendProfile(friendId) {
    // ★★★ ЕСЛИ ПЕРВЫЕ ЗАДАНИЯ НЕ ВЫПОЛНЕНЫ — ЕЖЕДНЕВНЫЕ НЕ АКТИВНЫ ★★★
    if (!checkAllTasksCompleted()) {
        return;
    }

    if (!dailyTasksList || dailyTasksList.length === 0) return;

    dailyTasksList.forEach(function (task) {
        if (task.completed) return;

        if (task.id === 'friends_2' || task.name.includes('Профиль друга')) {
            completeDailyTaskIfExists(task.id);
        }
    });
}
