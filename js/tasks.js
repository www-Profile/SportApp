// app.js - в самом начале, после объявления констант
const DAILY_PROGRESS_KEY = 'sportapp_daily_progress';

function updateDailyModalIcons() {
    for (let i = 1; i <= 3; i++) {
        const icon = document.getElementById('modalDailyIcon' + i);
        if (icon) {
            if (dailyTasks[i]) {
                icon.className = 'fa-regular fa-square-check';
            } else {
                icon.className = 'fa-regular fa-square';
            }
        }
    }
}

// ===== ПЕРВЫЕ ЗАДАНИЯ =====
const tasks = {
    1: false, // Первый шаг
    2: false, // Статистика
    3: false, // Индивидуальность
    4: false, // Новые знакомства
    5: false // Оформление
};

// Ключ для localStorage
const TASKS_STORAGE_KEY = 'sportapp_tasks';

async function loadTasks() {
    const user = firebase.auth().currentUser;
    if (!user) return;
    const first = friendTaskData(await syncLoadFromFirestore('firstTasks'));
    if (firebase.auth().currentUser?.uid !== user.uid) return;
    for (const key of Object.keys(tasks)) tasks[key] = first[key] === true;
    localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));

    // Логика отображения
    if (checkAllTasksCompleted()) {
        showDailyTasks();
        hideTasks();
    } else {
        showTasks();
        hideDailyTasks();
    }

    updateTasksUI();
}

// app.js
function hideTasks() {
    const tasksBlock = document.getElementById('tasks-block');
    if (tasksBlock) {
        tasksBlock.style.display = 'none';
    }
}

function hideDailyTasks() {
    const dailyTasksBlock = document.getElementById('daily-tasks-block');
    if (dailyTasksBlock) {
        dailyTasksBlock.style.display = 'none';
    }
}

function showTasks() {
    const tasksBlock = document.getElementById('tasks-block');
    const dailyTasksBlock = document.getElementById('daily-tasks-block');

    if (tasksBlock) {
        tasksBlock.style.display = 'block';
        tasksBlock.classList.add('open');
    }

    if (dailyTasksBlock) {
        dailyTasksBlock.style.display = 'none';
    }

    saveBlocksState();
}

function showDailyTasks() {
    const tasksBlock = document.getElementById('tasks-block');
    const dailyTasksBlock = document.getElementById('daily-tasks-block');

    if (tasksBlock) {
        tasksBlock.style.display = 'none';
    }

    if (dailyTasksBlock) {
        dailyTasksBlock.style.display = 'block';
        dailyTasksBlock.classList.add('open');
    }

    renderDailyTasks();
    saveBlocksState();
}

function saveTasks() {
    // 1. Локально (быстро)
    localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));

    // 2. В Firestore (асинхронно)
    const uid = firebase.auth().currentUser?.uid;
    if (!uid) return;
    const completed = Object.fromEntries(Object.entries(tasks).filter(([, done]) => done));
    if (Object.keys(completed).length)
        firebase
            .firestore()
            .collection('users')
            .doc(uid)
            .set({ firstTasks: completed }, { merge: true })
            .catch((error) => console.warn('Задания не сохранены', error));
}

function toggleTask(taskId) {
    // ★★★ ПРОВЕРЯЕМ, НЕ ВЫПОЛНЕНО ЛИ УЖЕ ЗАДАНИЕ ★★★
    if (tasks[taskId]) {
        showToast('ℹ️ Задание уже выполнено');
        return;
    }

    // ★★★ ОТКРЫВАЕМ МОДАЛКУ С ПОДСКАЗКОЙ ★★★
    openTaskHelpModal(taskId);
}

// Обновить интерфейс ежедневных заданий
function updateDailyUI() {
    for (let i = 1; i <= 3; i++) {
        const icon = document.getElementById('dailyTaskIcon' + i);
        if (icon) {
            if (dailyTasks[i]) {
                icon.className = 'fa-regular fa-square-check';
                icon.style.color = 'var(--accent)';
            } else {
                icon.className = 'fa-regular fa-square';
                icon.style.color = 'var(--light-grey)';
            }
        }
    }
}

function updateTasksUI() {
    for (let i = 1; i <= 5; i++) {
        const icon = document.getElementById('taskIcon' + i);
        if (icon) {
            if (tasks[i]) {
                icon.className = 'fa-regular fa-square-check';
                icon.style.color = '';
            } else {
                icon.className = 'fa-regular fa-square';
                icon.style.color = '';
            }
        }
    }

    // ★★★ ОБНОВЛЯЕМ КАРУСЕЛЬ ★★★
    if (typeof refreshAutoCarousel === 'function') {
        refreshAutoCarousel();
    }
}

// Начисление XP за задание
async function addTaskXp() {
    const user = await getFirebaseUser();
    if (!user) return;

    try {
        const profileResult = await getUserProfile(user.uid);
        if (profileResult.success) {
            const currentXp = profileResult.data.totalXp || 0;
            await updateUserProfile(user.uid, { totalXp: currentXp + 10 });
        }
    } catch (error) {
        console.error('Ошибка начисления XP:', error);
    }

    // ★★★ ПРОВЕРЯЕМ, ВСЕ ЛИ ЗАДАНИЯ ВЫПОЛНЕНЫ ★★★
    if (checkAllTasksCompleted()) {
        // Все первые задания выполнены → показываем ЕЖЕДНЕВНЫЕ
        showDailyTasks();
        hideTasks();

        // ★★★ ПОКАЗЫВАЕМ УВЕДОМЛЕНИЕ ★★★
        showNotification('🎉', 'Теперь вам доступны ежедневные задания!', null, true, function () {
            window.navigateTo('profile');
            TabManager.profile('my');
            setTimeout(function () {
                showDailyTasks();
            }, 300);
        });
    }
}

// Проверка всех заданий (для отладки)
function checkAllTasksCompleted() {
    return Object.values(tasks).every(function (v) {
        return v === true;
    });
}

function openDailyTaskHelpModal(taskId) {
    const task = dailyTasksList.find((t) => t.id === taskId);
    if (!task) {
        showToast('⚠️ Задание не найдено');
        return;
    }

    // Проверяем, не выполнено ли уже
    if (task.completed) {
        showToast('ℹ️ Задание уже выполнено');
        return;
    }

    // ДЛЯ БЛОКА EXERCISE - ОСОБАЯ ЛОГИКА
    if (task.block === 'exercise') {
        // Заполняем модалку для упражнения
        document.getElementById('dailyTaskHelpTitle').textContent = task.name;
        document.getElementById('dailyTaskHelpIcon').innerHTML =
            `<i class="${escapeHtml(task.icon || 'fa-solid fa-dumbbell')}" style="color: var(--accent);"></i>`;
        document.getElementById('dailyTaskHelpText').textContent =
            `Для прохождения задания "${task.name}" нужно выполнить упражнение ${task.name} ${task.target} ${task.unit}.`;

        document.getElementById('dailyTaskHelpActionBtn').onclick = function () {
            closeModal('dailyTaskHelpModal');
            startTaskSession(taskId);
        };

        openModal('dailyTaskHelpModal');
        return;
    }

    // ДЛЯ ЗАДАНИЙ ИЗ БЛОКА FRIENDS
    if (task.block === 'friends') {
        let title = task.name;
        let icon = task.icon || 'fa-solid fa-user-group';
        let text = '';
        let action = null;

        if (task.id === 'friends_1') {
            text =
                'Для прохождения задания "Дружный" нужно выбрать любую тренировку, нажать на кнопку "Совместная", выбрать друга и выполнить совместную тренировку.';
            action = function () {
                closeModal('dailyTaskHelpModal');
                TabManager.workouts('ready');
                window.navigateTo('workouts');
            };
        } else if (task.id === 'friends_2') {
            text =
                'Для прохождения задания "Дружелюбный" нужно перейти на страницу друзей и открыть профиль любого друга.';
            action = function () {
                closeModal('dailyTaskHelpModal');
                TabManager.profile('friends');
                window.navigateTo('profile');
                setTimeout(() => renderFriendsInProfile(), 300);
            };
        } else if (task.id === 'friends_3') {
            text =
                'Для прохождения задания "Общительный" нужно перейти на страницу друзей и добавить друга в друзья.';
            action = function () {
                closeModal('dailyTaskHelpModal');
                TabManager.profile('friends');
                window.navigateTo('profile');
                setTimeout(() => renderFriendsInProfile(), 300);
            };
        }

        document.getElementById('dailyTaskHelpTitle').textContent = title;
        document.getElementById('dailyTaskHelpIcon').innerHTML =
            `<i class="${escapeHtml(icon)}" style="color: var(--accent);"></i>`;
        document.getElementById('dailyTaskHelpText').textContent = text;
        document.getElementById('dailyTaskHelpActionBtn').onclick = action;

        openModal('dailyTaskHelpModal');
        return;
    }

    // ДЛЯ ЗАДАНИЙ ИЗ БЛОКА STATS_EXERCISE
    if (task.block === 'stats_exercise') {
        document.getElementById('dailyTaskHelpTitle').textContent = 'Спортсмен';
        document.getElementById('dailyTaskHelpIcon').innerHTML =
            `<i class="fa-solid fa-chart-bar" style="color: var(--accent);"></i>`;
        document.getElementById('dailyTaskHelpText').textContent =
            `Для прохождения задания "Спортсмен" нужно выполнить ${task.target} упражнений.`;
        document.getElementById('dailyTaskHelpActionBtn').onclick = function () {
            closeModal('dailyTaskHelpModal');
            TabManager.workouts('ready');
            window.navigateTo('workouts');
        };

        openModal('dailyTaskHelpModal');
        return;
    }

    // ДЛЯ ЗАДАНИЙ ИЗ БЛОКА STATS_TIME
    if (task.block === 'stats_time') {
        document.getElementById('dailyTaskHelpTitle').textContent = 'Атлет';
        document.getElementById('dailyTaskHelpIcon').innerHTML =
            `<i class="fa-solid fa-stopwatch" style="color: var(--accent);"></i>`;
        document.getElementById('dailyTaskHelpText').textContent =
            `Для прохождения задания "Атлет" нужно тренироваться ${task.target} минут.`;
        document.getElementById('dailyTaskHelpActionBtn').onclick = function () {
            closeModal('dailyTaskHelpModal');
            TabManager.workouts('ready');
            window.navigateTo('workouts');
        };

        openModal('dailyTaskHelpModal');
        return;
    }

    // ДЛЯ ЗАДАНИЙ ИЗ БЛОКА SMART_STATS
    if (task.block === 'smart_stats') {
        if (task.type === 'smart_exercise') {
            document.getElementById('dailyTaskHelpTitle').textContent = `Упражнения на ${task.category}`;
            document.getElementById('dailyTaskHelpIcon').innerHTML =
                `<i class="fa-solid fa-trophy" style="color: var(--accent);"></i>`;
            document.getElementById('dailyTaskHelpText').textContent =
                `Для прохождения задания "Упражнения на ${task.category}" нужно выполнить ${task.target} упражнений, которые относятся к группе мышц "${task.category}".`;
            document.getElementById('dailyTaskHelpActionBtn').onclick = function () {
                closeModal('dailyTaskHelpModal');
                const categoryMap = {
                    Руки: 'Руки',
                    Плечи: 'Плечи',
                    Пресс: 'Пресс',
                    Грудь: 'Грудь',
                    Спина: 'Спина',
                    Ноги: 'Ноги',
                    Ягодицы: 'Ягодицы',
                    Кардио: 'Кардио',
                    Гибкость: 'Растяжка',
                    'Всё тело': 'Всё тело'
                };
                const category = categoryMap[task.category] || task.category;
                window.navigateTo('level-select', { category: category });
            };
        } else if (task.type === 'smart_workout') {
            document.getElementById('dailyTaskHelpTitle').textContent = `Тренировка ${task.category}`;
            document.getElementById('dailyTaskHelpIcon').innerHTML =
                `<i class="fa-solid fa-trophy" style="color: var(--accent);"></i>`;
            document.getElementById('dailyTaskHelpText').textContent =
                `Для прохождения задания "Тренировка ${task.category}" нужно выполнить любую готовую тренировку из категории "${task.category}".`;
            document.getElementById('dailyTaskHelpActionBtn').onclick = function () {
                closeModal('dailyTaskHelpModal');
                const categoryMap = {
                    Руки: 'Руки',
                    Плечи: 'Плечи',
                    Пресс: 'Пресс',
                    Грудь: 'Грудь',
                    Спина: 'Спина',
                    Ноги: 'Ноги',
                    Ягодицы: 'Ягодицы',
                    Кардио: 'Кардио',
                    Гибкость: 'Растяжка',
                    'Всё тело': 'Всё тело'
                };
                const category = categoryMap[task.category] || task.category;
                window.navigateTo('level-select', { category: category });
            };
        }

        openModal('dailyTaskHelpModal');
        return;
    }
}

// =================== ФУНКЦИЯ START TASK SESSION ===================
function startTaskSession(taskId) {
    const task = dailyTasksList.find((t) => t.id === taskId);
    if (!task) {
        showToast('⚠️ Задание не найдено');
        return;
    }

    const isSeconds = task.unit === 'сек' || task.unit === 'seconds' || task.unit === 'секунд';
    const target = task.target;

    const exercise = {
        name: task.name,
        sets: 1,
        reps: isSeconds ? target + ' секунд' : target,
        weight: 0,
        icon: null
    };

    // Сбрасываем таймеры
    if (taskExerciseTimerInterval) {
        clearInterval(taskExerciseTimerInterval);
        taskExerciseTimerInterval = null;
    }
    taskSessionSeconds = 0;
    if (taskTimerInterval) {
        clearInterval(taskTimerInterval);
        taskTimerInterval = null;
    }

    taskSessionData = {
        taskId: taskId,
        task: task,
        exercise: exercise,
        target: target,
        isSeconds: isSeconds,
        startTime: Date.now(),
        elapsedSeconds: 0,
        remainingSeconds: isSeconds ? target : 0,
        isActive: true
    };

    // Обновляем UI
    const nameEl = document.getElementById('taskExerciseName');
    const detailsEl = document.getElementById('taskExerciseDetails');

    if (nameEl) nameEl.textContent = task.name;
    renderExerciseGallery(exercise || task, 'taskExerciseGallery', 0, isSeconds);
    if (detailsEl) {
        const detailsText = isSeconds ? `${target} секунд` : `${target} повторений`;
        detailsEl.textContent = detailsText;
    }

    // УПРАВЛЕНИЕ ТАЙМЕРОМ И КНОПКОЙ
    const timerWrapper = document.getElementById('taskExerciseTimerWrapper');
    const finishBtn = document.getElementById('taskFinishBtn');

    if (isSeconds) {
        // ДЛЯ СЕКУНД — ПОКАЗЫВАЕМ ТАЙМЕР, КНОПКА ПОКАЗЫВАЕТ СТАРТ
        if (timerWrapper) timerWrapper.style.display = 'flex';
        if (finishBtn) {
            finishBtn.textContent = 'СТАРТ';
            finishBtn.style.background = 'var(--accent)';
            finishBtn.disabled = false;
        }
        updateTaskExerciseTimerDisplay();
    } else {
        // ДЛЯ ПОВТОРЕНИЙ — СКРЫВАЕМ ТАЙМЕР, КНОПКА ПОКАЗЫВАЕТ ФИНИШ
        if (timerWrapper) timerWrapper.style.display = 'none';
        if (finishBtn) {
            finishBtn.textContent = 'ФИНИШ';
            finishBtn.style.background = 'var(--accent)';
            finishBtn.disabled = false;
        }
    }

    renderTaskProgress();
    document.querySelectorAll('.page').forEach((p) => p.classList.remove('page-active'));
    document.getElementById('page-task-session').classList.add('page-active');
    document.getElementById('bottomNav').style.display = 'none';

    startTaskTimer();
}

// =================== ФУНКЦИЯ ОБНОВЛЕНИЯ ТАЙМЕРА УПРАЖНЕНИЯ ===================
function updateTaskExerciseTimerDisplay() {
    const display = document.getElementById('taskExerciseTimer');
    if (!display) return;

    if (!taskSessionData) {
        display.textContent = '00:00';
        return;
    }

    if (taskSessionData.isSeconds) {
        const rem = Math.max(0, taskSessionData.remainingSeconds);
        const mins = String(Math.floor(rem / 60)).padStart(2, '0');
        const secs = String(rem % 60).padStart(2, '0');
        display.textContent = `${mins}:${secs}`;
    } else {
        const elapsed = taskSessionData.elapsedSeconds || 0;
        const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
        const secs = String(elapsed % 60).padStart(2, '0');
        display.textContent = `${mins}:${secs}`;
    }
}

function openTaskResultModal(sessionData, actualSeconds) {
    const oldModal = document.getElementById('taskResultModal');
    if (oldModal) oldModal.remove();

    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.id = 'taskResultModal';
    modal.innerHTML = `
        <div class="modal-content" style="max-width:420px; width:95%;">
            <div class="modal-title" style="text-align:center;">${escapeHtml(sessionData.exercise.name)}</div>
            <p class="modal-text" style="margin: 0.5rem 0 1.5rem 0; text-align:center;">
                Сколько повторений вы выполнили?
            </p>
            <div style="display:flex; align-items:center; justify-content:center; gap:1.5rem; margin-bottom:1.5rem;">
                <button class="btn btn-secondary" id="taskResultDec" style="width:40px; height:40px; border-radius:10px; font-size:1.5rem; padding:0; display:flex; align-items:center; justify-content:center;">−</button>
                <span id="taskResultValue" style="font-size:2.5rem; font-weight:700; min-width:4rem; text-align:center; color:var(--accent);">${escapeHtml(sessionData.target)}</span>
                <button class="btn btn-secondary" id="taskResultInc" style="width:40px; height:40px; border-radius:10px; font-size:1.5rem; padding:0; display:flex; align-items:center; justify-content:center;">+</button>
            </div>
            <div style="display:flex; gap:0.5rem;">
                <button class="btn btn-secondary" id="taskResultCancel" style="flex:1;">Отмена</button>
                <button class="btn btn-primary" id="taskResultConfirm" style="flex:1;">Продолжить</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    void modal.offsetWidth;
    modal.classList.add('modal-overlay-visible');

    let currentValue = sessionData.target;
    const minValue = 0;
    const maxValue = 999;

    document.getElementById('taskResultDec').addEventListener('click', function (e) {
        e.stopPropagation();
        currentValue = Math.max(minValue, currentValue - 1);
        document.getElementById('taskResultValue').textContent = currentValue;
    });

    document.getElementById('taskResultInc').addEventListener('click', function (e) {
        e.stopPropagation();
        currentValue = Math.min(maxValue, currentValue + 1);
        document.getElementById('taskResultValue').textContent = currentValue;
    });

    document.getElementById('taskResultCancel').addEventListener('click', function () {
        closeModal('taskResultModal');
        if (taskSessionData) {
            taskSessionData.isActive = true;
            startTaskTimer();
        }
        const finishBtn = document.getElementById('taskFinishBtn');
        if (finishBtn) {
            finishBtn.textContent = 'ФИНИШ';
            finishBtn.style.background = 'var(--accent)';
            finishBtn.disabled = false;
        }
    });

    document.getElementById('taskResultConfirm').addEventListener('click', async function () {
        const entered = currentValue;
        const target = sessionData.target;
        const taskId = sessionData.taskId;
        const exercise = sessionData.exercise;
        const exerciseName = exercise.name;

        closeModal('taskResultModal');

        if (taskSessionData) {
            taskSessionData.isActive = false;
            if (taskSessionData.timerInterval) {
                clearInterval(taskSessionData.timerInterval);
                taskSessionData.timerInterval = null;
            }
            taskSessionData = null;
        }
        stopTaskTimer();
        if (taskExerciseTimerInterval) {
            clearInterval(taskExerciseTimerInterval);
            taskExerciseTimerInterval = null;
        }

        const tempExercise = {
            name: exercise.name,
            sets: 1,
            reps: entered,
            weight: 0,
            icon: exercise.icon || null
        };

        let durationSeconds = actualSeconds || 0;

        // ★★★ 1. НАЧИСЛЯЕМ XP ★★★
        const xpForExercise = calculateExerciseXP(tempExercise, 1);
        await addSingleExerciseToStats(tempExercise, durationSeconds, xpForExercise);

        // ★★★ 2. ОБНОВЛЯЕМ ДНЕВНОЙ ПРОГРЕСС (СУММИРУЕМ) ★★★
        const dailyProgress = updateDailyProgressForExercise(exerciseName, entered);

        // ★★★ 3. ПРОВЕРЯЕМ, ВЫПОЛНЕНО ЛИ ЗАДАНИЕ ★★★
        if (dailyProgress.exerciseReps[exerciseName] >= target) {
            await completeDailyTaskIfExists(taskId);
            showToast('✅ Задание "' + exerciseName + '" выполнено!');
        } else {
            const remaining = target - dailyProgress.exerciseReps[exerciseName];
            showToast(
                '📊 Выполнено ' +
                    dailyProgress.exerciseReps[exerciseName] +
                    ' из ' +
                    target +
                    '. Осталось ' +
                    remaining
            );
        }

        TabManager.profile('my');
        window.navigateTo('profile');
        document.getElementById('bottomNav').style.display = 'block';
    });
}

// Функция добавления одного упражнения в статистику (без тренировки)
async function addSingleExerciseToStats(exercise, durationSeconds, xpEarned) {
    const user = await getFirebaseUser();
    if (!user) return;

    // Получаем текущий профиль
    const profileResult = await getUserProfile(user.uid);
    if (profileResult.success) {
        const currentXp = profileResult.data.totalXp || 0;
        await updateUserProfile(user.uid, { totalXp: currentXp + xpEarned });
        if (typeof refreshAutoCarousel === 'function') refreshAutoCarousel(); // ★
    }

    // Добавляем упражнение как отдельную запись в workout
    const workoutData = {
        title: 'Одиночное упражнение: ' + exercise.name,
        date: new Date().toISOString(),
        durationSeconds: durationSeconds,
        exercises: [{ ...exercise, completed: true }],
        xpEarned: xpEarned,
        category: 'Одиночное',
        icon: exercise.icon,
        isSingle: true
    };

    const result = await saveWorkoutToFirestore(user.uid, workoutData);
    if (!result.success) {
        addPendingWorkout(workoutData);
    }
}

function openTaskHelpModal(taskId) {
    const isCompleted = tasks[taskId] === true;

    const configs = {
        1: {
            title: 'Первый шаг',
            icon: 'fa-solid fa-dumbbell',
            text: 'Для прохождения задания "Первый шаг" нужно перейти на страницу тренировок и выполнить любую тренировку.',
            completedText: 'Задание "Первый шаг" выполнено!',
            action: function () {
                closeModal('taskHelpModal');
                TabManager.workouts('ready');
                window.navigateTo('workouts');
            }
        },
        2: {
            title: 'Статистика',
            icon: 'fa-solid fa-chart-bar',
            text: 'Для прохождения задания "Статистика" нужно перейти на страницу статистики и посмотреть свои результаты.',
            completedText: 'Задание "Статистика" выполнено!',
            action: function () {
                closeModal('taskHelpModal');
                TabManager.stats('personal');
                window.navigateTo('stats');
            }
        },
        3: {
            title: 'Индивидуальность',
            icon: 'fa-solid fa-drafting-compass',
            text: 'Для прохождения задания "Индивидуальность" нужно перейти на страницу личных тренировок и создать свою собственную тренировку.',
            completedText: 'Задание "Индивидуальность" выполнено!',
            action: function () {
                closeModal('taskHelpModal');
                TabManager.workouts('my');
                window.navigateTo('workouts');
            }
        },
        4: {
            title: 'Новые знакомства',
            icon: 'fa-solid fa-user-plus',
            text: 'Для прохождения задания "Новые знакомства" нужно перейти на страницу друзей и добавить друга в друзья.',
            completedText: 'Задание "Новые знакомства" выполнено!',
            action: function () {
                closeModal('taskHelpModal');
                TabManager.profile('friends');
                window.navigateTo('profile');
                setTimeout(() => renderFriendsInProfile(), 300);
            }
        },
        5: {
            title: 'Оформление',
            icon: 'fa-solid fa-palette',
            text: 'Для прохождения задания "Оформление" нужно изменить акцентный цвет приложения в дополнительных настройках.',
            completedText: 'Задание "Оформление" выполнено!',
            action: function () {
                closeModal('taskHelpModal');
                TabManager.profile('my');
                window.navigateTo('profile');
                setTimeout(() => {
                    const settingsBlock = document.getElementById('settings-block-main');
                    if (settingsBlock) {
                        settingsBlock.classList.add('open');
                        saveBlocksState();
                    }
                }, 300);
            }
        }
    };

    const config = configs[taskId];
    if (!config) {
        console.warn('⚠️ Задание с id ' + taskId + ' не найдено');
        return;
    }

    const titleEl = document.getElementById('taskHelpTitle');
    const iconEl = document.getElementById('taskHelpIcon');
    const textEl = document.getElementById('taskHelpText');
    const actionBtn = document.getElementById('taskHelpActionBtn');
    const cancelBtn = document.getElementById('taskHelpCancelBtn');

    if (!titleEl || !iconEl || !textEl) {
        console.error('❌ Элементы модалки не найдены!');
        showToast('⚠️ Ошибка отображения подсказки');
        return;
    }

    titleEl.textContent = config.title;
    iconEl.innerHTML = `<i class="${escapeHtml(config.icon)}" style="color: var(--accent);"></i>`;

    if (isCompleted) {
        textEl.textContent = config.completedText;
        if (actionBtn) actionBtn.style.display = 'none';
        if (cancelBtn) {
            cancelBtn.textContent = 'Понятно';
            cancelBtn.className = 'btn btn-primary';
            cancelBtn.onclick = function () {
                closeModal('taskHelpModal');
            };
        }
    } else {
        textEl.textContent = config.text;
        if (actionBtn) {
            actionBtn.style.display = 'block';
            actionBtn.onclick = config.action;
        }
        if (cancelBtn) {
            cancelBtn.textContent = 'Отмена';
            cancelBtn.className = 'btn btn-secondary';
            cancelBtn.onclick = function () {
                closeModal('taskHelpModal');
            };
        }
    }

    openModal('taskHelpModal');
}

document.getElementById('taskQuitBtn')?.addEventListener('click', function () {
    if (!taskSessionData) {
        showToast('❌ Задание не выполнено');
        return;
    }

    stopTaskTimer();
    if (taskExerciseTimerInterval) {
        clearInterval(taskExerciseTimerInterval);
        taskExerciseTimerInterval = null;
    }
    taskSessionData.isActive = false;

    showToast('❌ Задание не выполнено');

    taskSessionData = null;
    taskSessionSeconds = 0;

    TabManager.profile('my');
    window.navigateTo('profile');
    document.getElementById('bottomNav').style.display = 'block';
});

// Отладка - переопределяем openTaskResultModal
const originalOpenTaskResultModal = window.openTaskResultModal;
window.openTaskResultModal = function (...args) {
    console.trace('🔴 Вызвана openTaskResultModal!');

    // Проверяем, откуда вызвана
    if (taskSessionData && taskSessionData.isSeconds) {
        console.warn('⚠️ openTaskResultModal вызвана для временного упражнения! Это ошибка!');
        return;
    }
    originalOpenTaskResultModal(...args);
};

// =================== ОБРАБОТЧИК КНОПКИ taskFinishBtn (ПОЛНОСТЬЮ ИСПРАВЛЕННЫЙ) ===================
document.getElementById('taskFinishBtn')?.addEventListener('click', function () {
    const btn = this;

    // ★★★ ПРОВЕРЯЕМ, ЕСТЬ ЛИ ДАННЫЕ СЕССИИ ★★★
    if (!taskSessionData) {
        console.warn('⚠️ Нет данных сессии');
        return;
    }

    // ★★★ ДЛЯ УПРАЖНЕНИЙ НА ПОВТОРЕНИЯ — КНОПКА ФИНИШ → ОТКРЫВАЕМ МОДАЛКУ ★★★
    if (!taskSessionData.isSeconds) {
        // Останавливаем основной таймер
        stopTaskTimer();

        let actualSeconds = taskSessionData.elapsedSeconds || 0;
        openTaskResultModal(taskSessionData, actualSeconds);
        return;
    }

    // ★★★ ДЛЯ УПРАЖНЕНИЙ СО ВРЕМЕНЕМ — СТАРТ/СТОП (МОДАЛКА НЕ ОТКРЫВАЕТСЯ) ★★★
    if (taskSessionData.isSeconds) {
        if (btn.textContent === 'СТАРТ') {
            // ЗАПУСКАЕМ ТАЙМЕР
            btn.textContent = 'СТОП';
            btn.style.background = 'var(--danger)';

            // Если время обнулилось - сбрасываем
            if (taskSessionData.remainingSeconds <= 0) {
                taskSessionData.remainingSeconds = taskSessionData.target;
            }

            if (taskExerciseTimerInterval) {
                clearInterval(taskExerciseTimerInterval);
            }
            taskExerciseTimerInterval = setInterval(() => {
                if (!taskSessionData || !taskSessionData.isActive) return;

                taskSessionData.remainingSeconds = Math.max(0, taskSessionData.remainingSeconds - 1);
                updateTaskExerciseTimerDisplay();

                // ЕСЛИ ВРЕМЯ ВЫШЛО — АВТОМАТИЧЕСКИ ЗАВЕРШАЕМ
                if (taskSessionData.remainingSeconds <= 0) {
                    clearInterval(taskExerciseTimerInterval);
                    taskExerciseTimerInterval = null;
                    btn.textContent = 'СТАРТ';
                    btn.style.background = 'var(--accent)';

                    // АВТОМАТИЧЕСКИ ВЫПОЛНЯЕМ ЗАДАНИЕ (БЕЗ МОДАЛКИ)
                    (async function () {
                        const taskId = taskSessionData.taskId;
                        const exercise = taskSessionData.exercise;
                        const exerciseName = exercise.name;
                        const target = taskSessionData.target;

                        const tempExercise = {
                            name: exercise.name,
                            sets: 1,
                            reps: exercise.reps,
                            weight: 0,
                            icon: exercise.icon || null
                        };

                        const xpForExercise = calculateExerciseXP(tempExercise, 1);
                        await addSingleExerciseToStats(tempExercise, taskSessionData.target, xpForExercise);

                        // ★★★ ОБНОВЛЯЕМ ДНЕВНОЙ ПРОГРЕСС ★★★
                        const dailyProgress = updateDailyProgressForExercise(exerciseName, target);

                        // ★★★ ПРОВЕРЯЕМ, ВЫПОЛНЕНО ЛИ ЗАДАНИЕ ★★★
                        if (dailyProgress.exerciseReps[exerciseName] >= target) {
                            await completeDailyTaskIfExists(taskId);
                            showToast('✅ Задание "' + exerciseName + '" выполнено!');
                        } else {
                            const remaining = target - dailyProgress.exerciseReps[exerciseName];
                            showToast('❌ Задание не выполнено.');
                        }

                        stopTaskTimer();
                        taskSessionData.isActive = false;
                        taskSessionData = null;
                        taskSessionSeconds = 0;

                        TabManager.profile('my');
                        window.navigateTo('profile');
                        document.getElementById('bottomNav').style.display = 'block';
                    })();
                }
            }, 1000);
        } else if (btn.textContent === 'СТОП') {
            // ОСТАНАВЛИВАЕМ ТАЙМЕР
            btn.textContent = 'СТАРТ';
            btn.style.background = 'var(--accent)';
            if (taskExerciseTimerInterval) {
                clearInterval(taskExerciseTimerInterval);
                taskExerciseTimerInterval = null;
            }
        }
        // ★★★ ВАЖНО: ЗДЕСЬ НЕТ ВЫЗОВА openTaskResultModal ★★★
        return;
    }
});

function renderTaskProgress() {
    const container = document.getElementById('taskSessionProgress');
    if (!container) return;
    container.innerHTML = '';
    const dash = document.createElement('div');
    dash.className = 'progress-dash progress-dash-active';
    container.appendChild(dash);
}

function startTaskTimer() {
    if (taskTimerInterval) {
        clearInterval(taskTimerInterval);
        taskTimerInterval = null;
    }
    taskTimerInterval = setInterval(() => {
        taskSessionSeconds++;
        updateTaskTimerDisplay2();

        // ДЛЯ ПОВТОРЕНИЙ — ОБНОВЛЯЕМ elapsedSeconds
        if (taskSessionData && !taskSessionData.isSeconds) {
            taskSessionData.elapsedSeconds = taskSessionSeconds;
            updateTaskExerciseTimerDisplay();
        }
    }, 1000);
}

function updateTaskTimerDisplay2() {
    const timer = document.getElementById('taskSessionTimer');
    if (!timer) return;
    const mins = String(Math.floor(taskSessionSeconds / 60)).padStart(2, '0');
    const secs = String(taskSessionSeconds % 60).padStart(2, '0');
    timer.textContent = `${mins}:${secs}`;
}

function stopTaskTimer() {
    if (taskTimerInterval) {
        clearInterval(taskTimerInterval);
        taskTimerInterval = null;
    }
}

// =================== ОБРАБОТЧИК КНОПКИ СТАРТ/СТОП ===================
document.getElementById('taskStartStopBtn')?.addEventListener('click', function () {
    const btn = this;

    if (btn.textContent === 'СТАРТ') {
        btn.textContent = 'СТОП';
        btn.style.background = 'var(--danger)';

        if (taskSessionData && taskSessionData.isSeconds && taskSessionData.remainingSeconds <= 0) {
            taskSessionData.remainingSeconds = taskSessionData.target;
        }
        if (taskSessionData && !taskSessionData.isSeconds) {
            taskSessionData.startTime = Date.now();
        }

        if (taskExerciseTimerInterval) {
            clearInterval(taskExerciseTimerInterval);
        }
        taskExerciseTimerInterval = setInterval(() => {
            if (!taskSessionData || !taskSessionData.isActive) return;

            if (taskSessionData.isSeconds) {
                taskSessionData.remainingSeconds = Math.max(0, taskSessionData.remainingSeconds - 1);
                updateTaskExerciseTimerDisplay();

                // ★★★ ЕСЛИ ВРЕМЯ ВЫШЛО ★★★
                if (taskSessionData.remainingSeconds <= 0) {
                    clearInterval(taskExerciseTimerInterval);
                    taskExerciseTimerInterval = null;
                    btn.textContent = 'СТАРТ';
                    btn.style.background = 'var(--accent)';

                    // ★★★ ВЫПОЛНЯЕМ ЗАДАНИЕ (АСИНХРОННО) ★★★
                    (async function () {
                        const taskId = taskSessionData.taskId;
                        const exercise = taskSessionData.exercise;

                        // 1. Сначала сохраняем упражнение и ждём
                        const tempExercise = {
                            name: exercise.name,
                            sets: 1,
                            reps: exercise.reps,
                            weight: 0,
                            icon: exercise.icon || null
                        };

                        const xpForExercise = calculateExerciseXP(tempExercise, 1);
                        await addSingleExerciseToStats(tempExercise, taskSessionData.target, xpForExercise);

                        // 2. Теперь начисляем XP за задание (+10) и ЖДЁМ
                        await completeDailyTaskIfExists(taskId);

                        // Останавливаем основной таймер
                        stopTaskTimer();

                        // Очищаем данные
                        taskSessionData.isActive = false;
                        taskSessionData = null;
                        taskSessionSeconds = 0;

                        // Переход на профиль
                        TabManager.profile('my');
                        window.navigateTo('profile');
                        document.getElementById('bottomNav').style.display = 'block';
                    })();
                }
            } else {
                taskSessionData.elapsedSeconds = Math.floor((Date.now() - taskSessionData.startTime) / 1000);
                updateTaskExerciseTimerDisplay();
            }
        }, 1000);
    } else {
        btn.textContent = 'СТАРТ';
        btn.style.background = 'var(--accent)';
        if (taskExerciseTimerInterval) {
            clearInterval(taskExerciseTimerInterval);
            taskExerciseTimerInterval = null;
        }
    }
});

// app.js - обновляем getDailyProgress()
function getDailyProgress() {
    const today = new Date().toISOString().split('T')[0];
    const saved = localStorage.getItem(DAILY_PROGRESS_KEY);

    if (saved) {
        try {
            const data = JSON.parse(saved);
            if (data.date !== today) {
                const newData = {
                    date: today,
                    exercises: 0,
                    minutes: 0,
                    categories: {},
                    exerciseReps: {} // ★★★ ДОБАВЛЯЕМ ДЛЯ ФИЗИЧЕСКИХ УПРАЖНЕНИЙ ★★★
                };
                localStorage.setItem(DAILY_PROGRESS_KEY, JSON.stringify(newData));
                return newData;
            }
            if (!data.categories) {
                data.categories = {};
            }
            if (!data.exerciseReps) {
                data.exerciseReps = {}; // ★★★ ДОБАВЛЯЕМ ★★★
            }
            return data;
        } catch (e) {
            console.warn('Ошибка загрузки дневного прогресса:', e);
        }
    }

    const newData = {
        date: today,
        exercises: 0,
        minutes: 0,
        categories: {},
        exerciseReps: {} // ★★★ ДОБАВЛЯЕМ ★★★
    };
    localStorage.setItem(DAILY_PROGRESS_KEY, JSON.stringify(newData));
    return newData;
}

// app.js - обновляем updateDailyProgress()
function updateDailyProgress(exercisesCompleted, durationMinutes, exercisesWithCategories, exerciseRepsData) {
    const progress = getDailyProgress();
    progress.exercises += exercisesCompleted;
    progress.minutes += durationMinutes;

    // Обновляем прогресс по категориям (для smart_exercise)
    if (exercisesWithCategories) {
        for (const [category, count] of Object.entries(exercisesWithCategories)) {
            if (!progress.categories[category]) {
                progress.categories[category] = 0;
            }
            progress.categories[category] += count;
        }
    }

    // ★★★ ОБНОВЛЯЕМ ПРОГРЕСС ПО ФИЗИЧЕСКИМ УПРАЖНЕНИЯМ ★★★
    if (exerciseRepsData) {
        for (const [exerciseName, reps] of Object.entries(exerciseRepsData)) {
            if (!progress.exerciseReps[exerciseName]) {
                progress.exerciseReps[exerciseName] = 0;
            }
            progress.exerciseReps[exerciseName] += reps;
        }
    }

    localStorage.setItem(DAILY_PROGRESS_KEY, JSON.stringify(progress));
    return progress;
}

// Получить прогресс по конкретной категории за день
function getDailyCategoryProgress(category) {
    const progress = getDailyProgress();
    return progress.categories[category] || 0;
}

// Сбросить дневной прогресс (принудительно)
function resetDailyProgress() {
    const today = new Date().toISOString().split('T')[0];
    const newData = { date: today, exercises: 0, minutes: 0 };
    localStorage.setItem(DAILY_PROGRESS_KEY, JSON.stringify(newData));
    return newData;
}

// app.js - добавить новую функцию

function updateDailyProgressForExercise(exerciseName, totalReps) {
    const today = new Date().toISOString().split('T')[0];
    let progress = getDailyProgress();

    // Проверяем, не изменилась ли дата
    if (progress.date !== today) {
        progress = { date: today, exercises: 0, minutes: 0, categories: {}, exerciseReps: {} };
    }

    // Добавляем повторения
    if (!progress.exerciseReps[exerciseName]) {
        progress.exerciseReps[exerciseName] = 0;
    }
    progress.exerciseReps[exerciseName] += totalReps;

    // Добавляем общее количество упражнений (для stats_exercise)
    progress.exercises += 1;

    localStorage.setItem(DAILY_PROGRESS_KEY, JSON.stringify(progress));
    return progress;
}
