// =================== КАРУСЕЛЬ И ПРОГРАММЫ ===================
function shuffleArray(arr) {
    const result = [...arr];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

// ─── Готовые программы ───
const PRESET_PROGRAMS = [
    {
        id: 'abs_30',
        title: 'Стальной пресс',
        subtitle: 'за месяц',
        icon: 'press',
        image: 'images/program-abs-30.png',
        emoji: '🔥',
        category: 'Пресс',
        durationDays: 30,
        workoutsPerWeek: 4,
        difficulty: 'Средний',
        isPremium: true,
        description:
            '4 тренировки в неделю: верхний и нижний пресс, косые мышцы, стабилизация корпуса, короткое кардио и растяжка.'
    },
    {
        id: 'cut_60',
        title: 'Сушка тела',
        subtitle: 'за 2 месяца',
        icon: 'cardio',
        image: 'images/program-cut-60.png',
        emoji: '💧',
        category: 'Кардио',
        durationDays: 60,
        workoutsPerWeek: 5,
        difficulty: 'Средний',
        isPremium: true,
        description:
            '5 тренировок в неделю: кардио, силовые на всё тело и интервальные комплексы. Снижение жировой массы зависит также от питания и общего энергобаланса.'
    },
    {
        id: 'back_30',
        title: 'Широкая спина',
        subtitle: 'за месяц',
        icon: 'back',
        image: 'images/program-back-30.png',
        emoji: '🦾',
        category: 'Спина',
        durationDays: 30,
        workoutsPerWeek: 3,
        difficulty: 'Средний',
        isPremium: true,
        description:
            '3 тренировки в неделю на широчайшие, середину спины и задние дельты. Тяги с гантелями, упражнения для разгибателей спины и корпуса. Нужны гантели и коврик.'
    },
    {
        id: 'arms_30',
        title: 'Мощные руки',
        subtitle: 'за месяц',
        icon: 'bodybuilding',
        image: 'images/program-arms-30.png',
        emoji: '💪',
        category: 'Руки',
        durationDays: 30,
        workoutsPerWeek: 3,
        difficulty: 'Средний',
        isPremium: true,
        description:
            '3 тренировки в неделю на бицепс, трицепс и плечевой пояс. Постепенно усложняются сгибания, разгибания и жимовые движения. Нужны гантели.'
    },

    // ★★★ НОВЫЕ ПРОГРАММЫ ★★★
    {
        id: 'fullbody_90',
        title: 'Всё тело',
        subtitle: 'за 3 месяца',
        icon: 'WholeBody',
        image: 'images/program-fullbody-90.png',
        emoji: '🏋️',
        category: 'Всё тело',
        durationDays: 90,
        workoutsPerWeek: 3,
        weekPattern: [true, false, true, false, true, false, false],
        difficulty: 'Средний',
        isPremium: false,
        description:
            'Бесплатная программа на 90 дней - три тренировки в неделю. Грудь, плечи и трицепс; ноги, ягодицы и пресс; спина, бицепс и корпус. Каждую неделю постепенно растут повторения и время удержания, каждые две недели добавляются подходы. Нужны гантели и коврик.'
    },
    {
        id: 'legs_30',
        title: 'Сильные ноги',
        subtitle: 'за месяц',
        icon: 'legs',
        image: 'images/program-legs-30.png',
        emoji: '🦵',
        category: 'Ноги',
        durationDays: 30,
        workoutsPerWeek: 3,
        difficulty: 'Средний',
        isPremium: true,
        description:
            '3 тренировки в неделю на квадрицепсы, заднюю поверхность бедра, ягодицы и икры. Приседания, выпады, тяговые движения и ягодичные упражнения. Нужны гантели и коврик.'
    },
    {
        id: 'endurance_60',
        title: 'Выносливость',
        subtitle: 'за 2 месяца',
        icon: 'cardio',
        image: 'images/program-endurance-60.png',
        emoji: '🏃',
        category: 'Кардио',
        durationDays: 60,
        workoutsPerWeek: 4,
        difficulty: 'Средний',
        isPremium: true,
        description:
            '4 тренировки в неделю: аэробная работа, силовая выносливость, интервалы и восстановительное кардио. Нагрузка постепенно растёт, а восстановительные дни остаются в расписании.'
    },
    {
        id: 'flexibility_60',
        title: 'Гибкое тело',
        subtitle: 'за 2 месяца',
        icon: 'stretching',
        image: 'images/program-flexibility-60.png',
        emoji: '🧘',
        category: 'Гибкость',
        durationDays: 60,
        workoutsPerWeek: 5,
        difficulty: 'Низкий',
        isPremium: true,
        description:
            '5 занятий в неделю на мобильность спины, плеч, бёдер и тазобедренных суставов. Начинаем с мягкой амплитуды и постепенно увеличиваем время удержания. Без резкой боли и форсирования шпагата.'
    }
];

// ─── Расписание: массив паттернов ───
const WEEK_PATTERNS = {
    2: ['workout', 'rest', 'rest', 'workout', 'rest', 'rest', 'rest'],
    3: ['workout', 'rest', 'workout', 'rest', 'workout', 'rest', 'rest'],
    4: ['workout', 'rest', 'workout', 'rest', 'workout', 'rest', 'workout'],
    5: ['workout', 'workout', 'rest', 'workout', 'workout', 'workout', 'rest'],
    6: ['workout', 'workout', 'workout', 'rest', 'workout', 'workout', 'workout']
};

// =================== КОНСТРУКТОР ЛИЧНЫХ ПРОГРАММ ===================

let _newProgramDayAssignments = {};

function getProgramWorkoutOptions() {
    const options = [];
    const seen = new Set();

    // Готовые тренировки
    if (typeof exercisesData !== 'undefined') {
        Object.entries(exercisesData).forEach(([parent, categories]) => {
            if (!categories || typeof categories !== 'object') return;

            Object.entries(categories).forEach(([category, categoryData]) => {
                if (!categoryData || typeof categoryData !== 'object') return;

                // Определяем Premium по реальной структуре каталога
                const isPremiumCategory =
                    parent === 'PREMIUM' || parent === 'Особые' || categoryData._premium === true;

                // Без Premium скрываем все премиум-категории
                if (isPremiumCategory && !hasPremium()) return;

                Object.keys(categoryData).forEach((level) => {
                    if (!/^\d+\s*LVL$/i.test(level)) return;

                    const key = `${parent}|${category}|${level}`;
                    if (seen.has(key)) return;

                    const exercises = getExercisesForEdit(category, level, false);

                    if (!Array.isArray(exercises) || !exercises.length) return;

                    seen.add(key);

                    options.push({
                        source: 'ready',
                        parent,
                        category,
                        level,
                        title: `${category} - ${level}`,
                        count: exercises.length
                    });
                });
            });
        });
    }

    // Личные тренировки
    if (typeof getMyWorkouts === 'function') {
        getMyWorkouts().forEach((workout) => {
            if (!workout._id || !workout.exercises?.length) return;

            options.push({
                source: 'personal',
                workoutId: workout._id,
                title: workout.title,
                icon: workout.icon || null,
                count: workout.exercises.length
            });
        });
    }

    return options;
}

function renderProgramScheduleBuilder() {
    const container = document.getElementById('newProgramSchedule');
    const duration = parseInt(document.getElementById('newProgramDuration').value);

    if (!container || !duration) return;

    const options = getProgramWorkoutOptions();

    // Удаляем назначения дней, которые вышли за новую длительность
    Object.keys(_newProgramDayAssignments).forEach((day) => {
        if (Number(day) > duration) {
            delete _newProgramDayAssignments[day];
        }
    });

    const readyOptions = options.filter((o) => o.source === 'ready');
    const personalOptions = options.filter((o) => o.source === 'personal');

    const optionsHtml = `
        <option value="">Отдых</option>

        ${
            readyOptions.length
                ? `
            <optgroup label="Готовые тренировки">
                ${readyOptions
                    .map((o) => {
                        const value = encodeURIComponent(JSON.stringify(o));
                        return `
                        <option value="${escapeHtml(value)}">
                            ${escapeHtml(o.title)} · ${escapeHtml(o.count)} упр.
                        </option>`;
                    })
                    .join('')}
            </optgroup>
        `
                : ''
        }

        ${
            personalOptions.length
                ? `
            <optgroup label="Мои тренировки">
                ${personalOptions
                    .map((o) => {
                        const value = encodeURIComponent(JSON.stringify(o));
                        return `
                        <option value="${escapeHtml(value)}">
                            ${escapeHtml(o.title)} · ${escapeHtml(o.count)} упр.
                        </option>`;
                    })
                    .join('')}
            </optgroup>
        `
                : ''
        }
    `;

    container.innerHTML = Array.from({ length: duration }, (_, index) => {
        const day = index + 1;
        const assignment = _newProgramDayAssignments[day];

        let selectedValue = '';

        if (assignment) {
            selectedValue = encodeURIComponent(JSON.stringify(assignment));
        }

        return `
                <div class="program-builder-day">
                    <div class="program-builder-day-number">
                        <span>День ${escapeHtml(day)}</span>
                        <span class="program-builder-day-status"
                              id="programDayStatus${escapeHtml(day)}">
                            ${escapeHtml(assignment ? 'Тренировка' : 'Отдых')}
                        </span>
                    </div>

                    <select
                        class="form-select program-builder-select"
                        data-program-day="${escapeHtml(day)}"
                        onchange="updateProgramDayAssignment(this)">
                        ${optionsHtml}
                    </select>
                </div>
            `;
    }).join('');

    // Восстанавливаем выбранные тренировки
    container.querySelectorAll('[data-program-day]').forEach((select) => {
        const day = Number(select.dataset.programDay);
        const assignment = _newProgramDayAssignments[day];

        if (!assignment) return;

        const options = Array.from(select.options);

        const matchingOption = options.find((option) => {
            if (!option.value) return false;

            try {
                const item = JSON.parse(decodeURIComponent(option.value));

                if (item.source !== assignment.source) return false;

                if (item.source === 'ready') {
                    return item.category === assignment.category && item.level === assignment.level;
                }

                if (item.source === 'personal') {
                    return item.workoutId === assignment.workoutId;
                }

                return false;
            } catch {
                return false;
            }
        });

        if (matchingOption) {
            select.value = matchingOption.value;
        }
    });

    updateProgramDaysCount();
}

function updateProgramDayAssignment(select) {
    const day = Number(select.dataset.programDay);

    if (!select.value) {
        delete _newProgramDayAssignments[day];
    } else {
        try {
            _newProgramDayAssignments[day] = JSON.parse(decodeURIComponent(select.value));
        } catch (error) {
            console.error('Ошибка выбора тренировки:', error);
            delete _newProgramDayAssignments[day];
        }
    }

    const status = document.getElementById(`programDayStatus${day}`);

    if (status) {
        status.textContent = select.value ? 'Тренировка' : 'Отдых';
    }

    updateProgramDaysCount();
}

function updateProgramDaysCount() {
    const count = Object.keys(_newProgramDayAssignments).length;

    const counter = document.getElementById('newProgramDaysCount');
    const summary = document.getElementById('newProgramSummary');

    if (counter) counter.textContent = count;

    if (summary) {
        summary.textContent = count ? `Назначено тренировок: ${count}` : 'Выбери хотя бы одну тренировку';
    }
}

function generateProgramSchedule(durationDays, workoutsPerWeek, category, weekPattern = null, programId = null) {
    const customProgram =
        typeof getMyPrograms === 'function' ? getMyPrograms().find((p) => p.id === programId) : null;

    // Личные программы с индивидуальным расписанием
    if (customProgram && Array.isArray(customProgram.dayWorkouts)) {
        return Array.from({ length: durationDays }, (_, index) => {
            const assignment = customProgram.dayWorkouts[index] || null;

            return {
                day: index + 1,
                type: assignment ? 'workout' : 'rest',
                category: assignment ? assignment.category || category : null,
                workout: assignment
            };
        });
    }

    // Существующая логика готовых программ
    const programPlan = typeof PROGRAM_WORKOUTS !== 'undefined' ? PROGRAM_WORKOUTS[programId] : null;

    let pattern;

    if (Array.isArray(weekPattern) && weekPattern.length === 7) {
        pattern = weekPattern.map((isTraining) => (isTraining ? 'workout' : 'rest'));
    } else if (Array.isArray(programPlan?.weekPattern) && programPlan.weekPattern.length === 7) {
        pattern = programPlan.weekPattern.map((isTraining) => (isTraining ? 'workout' : 'rest'));
    } else {
        pattern = WEEK_PATTERNS[workoutsPerWeek] || WEEK_PATTERNS[3];
    }

    const schedule = [];

    for (let i = 0; i < durationDays; i++) {
        const type = pattern[i % 7];
        const dayPlan = programPlan?.weeklyPlan?.[i % 7] || null;

        schedule.push({
            day: i + 1,
            type,
            category: type === 'workout' ? dayPlan?.label || category : null
        });
    }

    return schedule;
}

// ─── Создание своей программы ───
let _editingCustomProgramId = null;
let _newProgramIcon = 'bodybuilding';
let _myProgramsEditBackup = null;

function selectProgramIcon(icon) {
    _newProgramIcon = icon;

    document.querySelectorAll('#newProgramIconPicker .icon-option').forEach((el) => {
        el.classList.toggle('icon-option-active', el.dataset.icon === icon);
    });
}

window.selectProgramIcon = selectProgramIcon;

function editCustomProgram(programId) {
    const program = getMyPrograms().find((p) => p.id === programId);

    if (!program) {
        showToast('⚠️ Программа не найдена');
        return;
    }

    _editingCustomProgramId = programId;
    _newProgramIcon = program.icon || 'bodybuilding';

    // Заголовок и кнопка
    document.getElementById('createProgramModalTitle').textContent = 'Редактирование программы';

    document.getElementById('saveCustomProgramBtn').textContent = 'Сохранить';

    // Заполняем основные данные
    document.getElementById('newProgramTitle').value = program.title || '';

    document.getElementById('newProgramDuration').value = String(program.durationDays || 30);

    document.getElementById('newProgramCategory').value = program.category || 'Пресс';
    for (const id of ['newProgramDuration', 'newProgramCategory']) {
        const field = document.getElementById(id);
        if (field.selectedIndex < 0) field.value = id === 'newProgramDuration' ? '30' : 'Пресс';
    }

    document.getElementById('newProgramTitle').classList.remove('error');

    // Восстанавливаем назначения тренировок по дням
    _newProgramDayAssignments = {};

    (program.dayWorkouts || []).forEach((workout, index) => {
        if (workout) {
            _newProgramDayAssignments[index + 1] = { ...workout };
        }
    });

    selectProgramIcon(_newProgramIcon);

    renderProgramScheduleBuilder();

    document.getElementById('newProgramDuration').onchange = renderProgramScheduleBuilder;

    openModal('createProgramModal');
}

window.editCustomProgram = editCustomProgram;

function openCreateProgramModal() {
    _editingCustomProgramId = null;
    _newProgramIcon = 'bodybuilding';
    _newProgramDayAssignments = {};

    // Заголовок и кнопка
    document.getElementById('createProgramModalTitle').textContent = 'Новая программа';

    document.getElementById('saveCustomProgramBtn').textContent = 'Создать';

    document.getElementById('newProgramTitle').value = '';
    document.getElementById('newProgramDuration').value = '30';
    document.getElementById('newProgramCategory').value = 'Пресс';

    document.getElementById('newProgramTitle').classList.remove('error');

    selectProgramIcon(_newProgramIcon);

    renderProgramScheduleBuilder();

    document.getElementById('newProgramDuration').onchange = renderProgramScheduleBuilder;

    openModal('createProgramModal');
}

window.openCreateProgramModal = openCreateProgramModal;

function saveCustomProgram() {
    const title = document.getElementById('newProgramTitle').value.trim();
    const durationDays = parseInt(document.getElementById('newProgramDuration').value);
    const category = document.getElementById('newProgramCategory').value;
    const titleInput = document.getElementById('newProgramTitle');

    titleInput.classList.remove('error');

    if (!title || title.length < 3) {
        titleInput.classList.add('error');
        showToast('⚠️ Введите название');
        return;
    }

    const assignments = Object.keys(_newProgramDayAssignments)
        .map(Number)
        .filter((day) => day >= 1 && day <= durationDays);

    if (!assignments.length) {
        showToast('⚠️ Добавьте тренировку');
        return;
    }

    // Получаем доступные тренировки с учётом Premium
    const availableOptions = getProgramWorkoutOptions();

    // Проверяем каждое назначение
    for (const day of assignments) {
        const workout = _newProgramDayAssignments[day];

        if (!workout) continue;

        // Проверяем готовые тренировки
        if (workout.source === 'ready') {
            const isAvailable = availableOptions.some(
                (option) =>
                    option.source === 'ready' &&
                    option.category === workout.category &&
                    option.level === workout.level
            );

            if (!isAvailable) {
                // Проверяем, относится ли тренировка к Premium
                let isPremiumCategory = false;

                for (const [parent, categories] of Object.entries(exercisesData)) {
                    const categoryData = categories?.[workout.category];

                    if (
                        categoryData &&
                        (parent === 'PREMIUM' || parent === 'Особые' || categoryData._premium === true)
                    ) {
                        isPremiumCategory = true;
                        break;
                    }
                }

                if (isPremiumCategory && !hasPremium()) {
                    showToast('🔒 Нужен Premium');
                } else {
                    showToast('⚠️ Тренировка недоступна');
                }

                return;
            }

            const exercises = getExercisesForEdit(workout.category, workout.level, false);

            if (!Array.isArray(exercises) || !exercises.length) {
                showToast('⚠️ Тренировка недоступна');
                return;
            }
        }

        // Проверяем личные тренировки
        else if (workout.source === 'personal') {
            const personalWorkout = getWorkoutById(workout.workoutId);

            if (!personalWorkout || !personalWorkout.exercises?.length) {
                showToast('⚠️ Тренировка не найдена');
                return;
            }
        } else {
            showToast('⚠️ Неверная тренировка');
            return;
        }
    }

    const dayWorkouts = Array.from({ length: durationDays }, (_, index) => {
        const assignment = _newProgramDayAssignments[index + 1];
        return assignment ? { ...assignment } : null;
    });

    const list = getMyPrograms();

    const existingIndex = _editingCustomProgramId ? list.findIndex((p) => p.id === _editingCustomProgramId) : -1;

    if (_editingCustomProgramId && existingIndex === -1) {
        showToast('⚠️ Программа не найдена');
        return;
    }

    const existingProgram = existingIndex >= 0 ? list[existingIndex] : null;

    const program = {
        ...(existingProgram || {}),
        id: existingProgram ? existingProgram.id : 'myprog_' + Date.now(),

        title,
        icon: _newProgramIcon,
        category,
        durationDays,
        dayWorkouts,

        workoutsPerWeek: Math.ceil(assignments.length / (durationDays / 7)),

        weekPattern: Array.from({ length: 7 }, (_, index) => Boolean(dayWorkouts[index])),

        createdAt: existingProgram ? existingProgram.createdAt : Date.now(),

        isCustom: true
    };

    if (existingIndex >= 0) {
        list[existingIndex] = program;
    } else {
        list.push(program);
    }

    saveMyPrograms(list);

    closeModal('createProgramModal');

    _newProgramDayAssignments = {};
    _editingCustomProgramId = null;

    showToast(existingProgram ? '✅ Программа обновлена' : '✅ Программа создана');

    if (existingProgram) {
        openProgramDetail(program.id);
    } else {
        switchProgramTab('my');
        renderMyPrograms();
    }
}

window.saveCustomProgram = saveCustomProgram;

function deleteCustomProgram(programId) {
    setTimeout(() => {
        showConfirmModal(
            'Удалить программу?',
            'Все настройки программы будут удалены. Это действие нельзя отменить.',
            () => {
                const list = getMyPrograms().filter((p) => p.id !== programId);
                saveMyPrograms(list);
                renderMyPrograms();
                showToast('🗑️ Программа удалена');
            },
            'Удалить'
        );
    }, 400);
}
window.deleteCustomProgram = deleteCustomProgram;
