// =================== ПРОГРЕСС ПРОГРАММ ===================
const PROGRAM_PROGRESS_KEY = 'sportapp_program_progress';
let _pendingProgramDay = null; // { programId, day, category }
let _lastCompletedProgramDay = null;
let _activeProgramDetailId = null;
let _programDetailReturnTab = 'ready';

function getAllProgramProgress() {
    try {
        return JSON.parse(localStorage.getItem(accountKey(PROGRAM_PROGRESS_KEY)) || '{}');
    } catch (e) {
        return {};
    }
}

function getProgramProgress(programId) {
    const all = getAllProgramProgress();
    return all[programId] || { completedDays: [], startedAt: null };
}

function saveProgramProgress(programId, progress) {
    const all = getAllProgramProgress();
    all[programId] = progress;
    localStorage.setItem(accountKey(PROGRAM_PROGRESS_KEY), JSON.stringify(all));
    syncSaveToFirestore('programProgress', all);
}

function completeProgramDay(programId, day) {
    const progress = getProgramProgress(programId);
    progress.completedDays = progress.completedDays || [];
    if (!progress.completedDays.includes(day)) {
        progress.completedDays.push(day);
        progress.completedDays.sort((a, b) => a - b);
        if (!progress.startedAt) progress.startedAt = new Date().toISOString();
        saveProgramProgress(programId, progress);
        showToast(`✅ День ${day} программы выполнен!`);
    }
}

// =================== СТРАНИЦА ПРОГРАММ ===================
function switchProgramTab(tab) {
    document.querySelectorAll('#page-programs .tab-btn').forEach((btn) => {
        btn.classList.toggle('tab-btn-active', btn.dataset.programTab === tab);
    });
    document.querySelectorAll('#page-programs .program-tab-content').forEach((el) => {
        el.classList.remove('program-tab-content-active');
    });
    const target = document.getElementById('programs-' + tab);
    if (target) target.classList.add('program-tab-content-active');

    if (tab === 'my') renderMyPrograms();
}
window.switchProgramTab = switchProgramTab;

function renderProgramsPage() {
    renderReadyPrograms();
    renderMyPrograms();
    switchProgramTab('ready');
}
window.renderProgramsPage = renderProgramsPage;

// ─── Готовые программы ───
function renderReadyPrograms() {
    const freeList = document.getElementById('freeProgramsList');
    const premiumList = document.getElementById('premiumProgramsList');

    // Если старый контейнер ещё где-то используется — не падаем
    if (!freeList && !premiumList) {
        // fallback на старый одиночный контейнер, если HTML не обновлён
        const legacy = document.getElementById('readyProgramsList');
        if (legacy) {
            legacy.innerHTML = PRESET_PROGRAMS.map((p) => buildProgramCardHTML(p)).join('');
        }
        return;
    }

    const freeHtml = [];
    const premiumHtml = [];

    PRESET_PROGRAMS.forEach((p) => {
        const card = buildProgramCardHTML(p);
        if (p.isPremium) {
            premiumHtml.push(card);
        } else {
            freeHtml.push(card);
        }
    });

    if (freeList) {
        freeList.innerHTML = freeHtml.join('');
        // ★ Скрываем блок «Бесплатные», если бесплатных программ нет
        const block = freeList.closest('.section-block');
        if (block) block.style.display = freeHtml.length ? '' : 'none';
    }

    if (premiumList) {
        premiumList.innerHTML = premiumHtml.join('');
        // ★ Скрываем блок PREMIUM, если premium-программ нет
        const block = premiumList.closest('.section-block');
        if (block) block.style.display = premiumHtml.length ? '' : 'none';
    }
    window.readyProgramsEditor?.loadLayout();
}

// ─── Карточка готовой программы (вынесено, чтобы не дублировать разметку) ───
function buildProgramCardHTML(p) {
    const totalWorkouts =
        typeof getProgramWorkoutCount === 'function'
            ? getProgramWorkoutCount(p)
            : generateProgramSchedule(p.durationDays, p.workoutsPerWeek, p.category, p.weekPattern, p.id).filter(
                  (d) => d.type === 'workout'
              ).length;

    // ★ Фото с fallback на эмодзи
    const photoHtml = p.image
        ? `<img src="${escapeHtml(p.image)}"
                alt=""
                data-fallback="${escapeHtml(p.emoji || '🏆')}" onerror="showImageFallback(this, 'program-list-emoji-fallback')">`
        : `<div class="program-list-emoji-fallback">${escapeHtml(p.emoji || '🏆')}</div>`;

    return `
        <div class="program-list-card" data-program-id="${escapeHtml(p.id)}" onclick="openProgramDetail(${htmlArgument(p.id)})">
            <div class="program-list-cover">
                ${photoHtml}
            </div>
            <div class="program-list-info">
                <div class="program-list-title">${escapeHtml(p.title)} ${escapeHtml(p.subtitle)}</div>
                <div class="program-list-subtitle">${escapeHtml(p.description)}</div>
                <div class="program-list-meta">
                    <span><i class="fa-solid fa-calendar"></i> ${escapeHtml(p.durationDays)} дн.</span>
                    <span><i class="fa-solid fa-dumbbell"></i> ${escapeHtml(totalWorkouts)} трен.</span>
                    <span><i class="fa-solid fa-gauge-high"></i> ${escapeHtml(p.difficulty)}</span>
                </div>
            </div>
            <div class="program-list-arrow"><i class="fa-solid fa-chevron-right"></i></div>
        </div>
    `;
}

// ─── Мои программы ───
const MY_PROGRAMS_KEY = 'sportapp_my_programs';

function getMyPrograms() {
    try {
        return JSON.parse(localStorage.getItem(accountKey(MY_PROGRAMS_KEY)) || '[]');
    } catch (e) {
        return [];
    }
}

function saveMyPrograms(list) {
    localStorage.setItem(accountKey(MY_PROGRAMS_KEY), JSON.stringify(list));
    syncSaveToFirestore('myPrograms', list);
}

function renderMyPrograms() {
    const container = document.getElementById('myProgramsList');
    if (!container) return;

    const list = getMyPrograms();
    const isEditing = window.myProgramsEditor && window.myProgramsEditor.isEditing;

    if (list.length === 0) {
        container.innerHTML = `
    <div class="empty-state">
        <span class="empty-icon">📋</span>
        <h3 class="empty-title">Нет своих программ</h3>
        <p class="empty-text">Создайте первую программу — и следите за прогрессом по дням!</p>
    </div>`;
        return;
    }

    const programCard = (p) => {
        const catIconMap = {
            Пресс: 'press',
            Ноги: 'legs',
            Ягодицы: 'woman',
            Руки: 'bodybuilding',
            Плечи: 'shoulder',
            Спина: 'back',
            Грудь: 'breast',
            Кардио: 'cardio',
            Гибкость: 'stretching',
            'Всё тело': 'WholeBody'
        };
        const icon = p.icon || catIconMap[p.category] || 'WholeBody';

        // ★ Прогресс программы
        const schedule = generateProgramSchedule(
            p.durationDays,
            p.workoutsPerWeek,
            p.category,
            p.weekPattern,
            p.id
        );
        const totalWorkouts = schedule.filter((d) => d.type === 'workout').length;
        const progress = getProgramProgress(p.id);
        const completedCount = (progress.completedDays || []).length;
        const percent = totalWorkouts > 0 ? Math.min(100, Math.round((completedCount / totalWorkouts) * 100)) : 0;

        // В режиме редактирования — мусорка, иначе — стрелка
        const actionHtml = isEditing
            ? `<button class="item-action program-delete"
                       onclick="event.stopPropagation(); deleteProgramFromList(${htmlArgument(p.id)})">
                   <i class="fa-regular fa-trash-can"></i>
               </button>`
            : `<div class="program-list-arrow"><i class="fa-solid fa-chevron-right"></i></div>`;

        return `
            <div class="program-list-card" data-program-id="${escapeHtml(p.id)}"
                 onclick="handleProgramClick(${htmlArgument(p.id)}, event)">
                <div class="program-list-icon">
                    <img src="images/${escapeHtml(icon)}.png" alt="">
                </div>
                <div class="program-list-info">
                    <div class="program-list-title">${escapeHtml(p.title)}</div>
                    <div class="program-list-progress">
                        <div class="program-list-progress-line">
                            <div class="program-list-progress-fill" style="width:${escapeHtml(percent)}%"></div>
                        </div>
                        <span class="program-list-progress-text">${escapeHtml(completedCount)}/${escapeHtml(totalWorkouts)}</span>
                    </div>
                    <div class="program-list-meta">
                        <span><i class="fa-solid fa-calendar"></i> ${escapeHtml(p.durationDays)} дн.</span>
                        <span><i class="fa-solid fa-dumbbell"></i> ${escapeHtml(totalWorkouts)} трен.</span>
                    </div>
                </div>
                ${actionHtml}
            </div>
        `;
    };
    stopPages(container);
    if (isEditing || list.length <= 12) container.innerHTML = list.map(programCard).join('');
    else localPages(container, list, 12, programCard);
}

function handleProgramClick(programId, event) {
    if (event) event.stopPropagation();
    // ★ В режиме редактирования клик по карточке ничего не делает
    if (window.myProgramsEditor && window.myProgramsEditor.isEditing) return;
    openProgramDetail(programId);
}

function deleteProgramFromList(programId) {
    if (!window.myProgramsEditor?.isEditing) return;

    const list = getMyPrograms();
    const program = list.find((p) => p.id === programId);

    if (!program) return;

    showConfirmModal(
        'Удалить программу?',
        'Это действие нельзя отменить.',
        () => {
            const updatedList = getMyPrograms().filter((p) => p.id !== programId);

            saveMyPrograms(updatedList);
            renderMyPrograms();

            showToast('🗑️ Программа удалена');
        },
        'Удалить'
    );
}

// =================== ДЕТАЛИ ПРОГРАММЫ ===================

function openProgramDetail(programId) {
    const programsPage = document.getElementById('page-programs');
    if (programsPage && programsPage.classList.contains('page-active')) {
        const activeTab = document.querySelector('#page-programs .tab-btn-active');
        if (activeTab && activeTab.dataset.programTab) _programDetailReturnTab = activeTab.dataset.programTab;
    }
    let program = PRESET_PROGRAMS.find((p) => p.id === programId);
    let isCustom = false;

    if (!program) {
        const mine = getMyPrograms();
        program = mine.find((p) => p.id === programId);
        isCustom = true;
    }

    if (!program) {
        showToast('❌ Программа не найдена');
        return;
    }

    if (!isCustom && program.isPremium && !hasPremium()) {
        openModal('premiumModal');
        return;
    }

    _activeProgramDetailId = programId;

    // ── Иконка и заголовок ──
    const catIconMap = {
        Пресс: 'press',
        Ноги: 'legs',
        Ягодицы: 'woman',
        Руки: 'bodybuilding',
        Плечи: 'shoulder',
        Спина: 'back',
        Грудь: 'breast',
        Кардио: 'cardio',
        Гибкость: 'stretching',
        'Всё тело': 'WholeBody'
    };

    const iconEl = document.getElementById('programDetailIcon');
    const emoji = program.emoji || PROGRAM_EMOJI[program.id] || '🏆';

    if (isCustom) {
        // ★ Своя программа — иконка категории (как в блоке), фон оставляем
        const catIcon = program.icon || catIconMap[program.category] || 'WholeBody';
        iconEl.style.background = ''; // сброс → возьмётся accent-light из CSS
        iconEl.innerHTML = `<img src="images/${escapeHtml(catIcon)}.png" alt="" class="program-detail-cat-icon">`;
    } else if (program.image) {
        // ★ Готовая программа с фото — фото, ФОН УБИРАЕМ
        iconEl.style.background = 'transparent';
        iconEl.innerHTML = `<img src="${escapeHtml(program.image)}"
        alt=""
        data-fallback="${escapeHtml(emoji)}" onerror="showImageFallback(this, 'program-detail-emoji-fallback')">`;
    } else {
        // Fallback — эмодзи с фоном (на случай программы без фото)
        iconEl.style.background = '';
        iconEl.innerHTML = `<div class="program-detail-emoji-fallback">${escapeHtml(emoji)}</div>`;
    }
    document.getElementById('programDetailTitle').textContent = program.title;

    const subEl = document.getElementById('programDetailSubtitle');
    const totalProgramWorkouts =
        typeof getProgramWorkoutCount === 'function'
            ? getProgramWorkoutCount(program)
            : generateProgramSchedule(
                  program.durationDays,
                  program.workoutsPerWeek,
                  program.category,
                  program.weekPattern,
                  program.id
              ).filter((d) => d.type === 'workout').length;
    subEl.innerHTML =
        '<i class="fa-solid fa-calendar"></i> ' +
        program.durationDays +
        ' дн. · ' +
        '<i class="fa-solid fa-dumbbell"></i> ' +
        totalProgramWorkouts +
        ' трен. · ' +
        '<i class="fa-solid fa-gauge-high"></i> ' +
        (program.difficulty || 'Своя');

    // ── Прогресс ──
    const progress = getProgramProgress(programId);
    const completedDays = progress.completedDays || [];

    const schedule = generateProgramSchedule(
        program.durationDays,
        program.workoutsPerWeek,
        program.category,
        program.weekPattern,
        program.id
    );

    // текущий день = первый невыполненный workout
    let currentDayNumber = null;
    for (const d of schedule) {
        if (d.type === 'workout' && !completedDays.includes(d.day)) {
            currentDayNumber = d.day;
            break;
        }
    }

    // ── Верхний прогресс-бар (рендерим отдельно над «Расписание») ──
    const totalWorkouts = schedule.filter((d) => d.type === 'workout').length;
    const doneWorkouts = completedDays.length;
    const overallPercent = totalWorkouts > 0 ? Math.round((doneWorkouts / totalWorkouts) * 100) : 0;

    document.getElementById('programProgressBar').innerHTML = `
        <div class="program-progress-bar">
            <div class="program-progress-line">
                <div class="program-progress-line-fill" style="width:${escapeHtml(overallPercent)}%"></div>
            </div>
            <div class="program-progress-text">${escapeHtml(doneWorkouts)} / ${escapeHtml(totalWorkouts)}</div>
        </div>
    `;

    // ── Timeline ──
    let scheduleHtml = `<div class="program-timeline">`;

    const weeks = {};
    schedule.forEach((day) => {
        const weekNum = Math.ceil(day.day / 7);
        if (!weeks[weekNum]) weeks[weekNum] = [];
        weeks[weekNum].push(day);
    });

    Object.entries(weeks).forEach(([weekNum, days]) => {
        scheduleHtml += `<div class="program-week-sep">Неделя ${escapeHtml(weekNum)}</div>`;

        days.forEach((d) => {
            const isCompleted = completedDays.includes(d.day);
            const isCurrent = d.day === currentDayNumber;

            if (d.type === 'rest') {
                const previousWorkout = [...schedule]
                    .reverse()
                    .find((day) => day.day < d.day && day.type === 'workout');

                const lastCompletedWorkoutDay = Math.max(
                    0,
                    ...schedule
                        .filter((day) => day.type === 'workout' && completedDays.includes(day.day))
                        .map((day) => day.day)
                );

                const restCompleted =
                    (previousWorkout && completedDays.includes(previousWorkout.day)) ||
                    d.day < lastCompletedWorkoutDay;

                scheduleHtml += `
        <div class="program-tl-item rest ${escapeHtml(restCompleted ? 'rest-completed' : '')}">
            <div class="program-tl-dot"></div>
            <div class="program-tl-body">
                <span class="program-tl-day">День ${Number(d.day)}</span>
                <span class="program-tl-sep-dot">·</span>
                <span class="program-tl-cat italic">Отдых</span>
            </div>
        </div>`;
                return;
            }

            if (isCompleted) {
                scheduleHtml += `
        <div class="program-tl-item done">
            <div class="program-tl-dot"></div>
            <div class="program-tl-body">
                <span class="program-tl-day">День ${Number(d.day)}</span>
                <span class="program-tl-sep-dot">-</span>
                <span class="program-tl-cat">${escapeHtml(d.category)}</span>
            </div>
            <button class="program-tl-btn program-tl-stats-btn"
                    onclick="openProgramWorkoutStats(${htmlArgument(programId)}, ${Number(d.day)}, event)">Статистика</button>
        </div>`;
                return;
            }

            if (isCurrent) {
                scheduleHtml += `
                    <div class="program-tl-item current">
                        <div class="program-tl-dot"></div>
                        <div class="program-tl-body">
                            <span class="program-tl-day">День ${Number(d.day)}</span>
                            <span class="program-tl-sep-dot">-</span>
                            <span class="program-tl-cat">${escapeHtml(d.category)}</span>
                        </div>
                        <button class="program-tl-btn"
                                onclick="startProgramDay(${htmlArgument(programId)}, ${Number(d.day)}, ${htmlArgument(d.category)}, event)">
                            Старт
                        </button>
                    </div>`;
                return;
            }

            // будущие дни — просто текст, без кнопки
            scheduleHtml += `
                <div class="program-tl-item future">
                    <div class="program-tl-dot"></div>
                    <div class="program-tl-body">
                        <span class="program-tl-day">День ${Number(d.day)}</span>
                        <span class="program-tl-sep-dot">-</span>
                        <span class="program-tl-cat">${escapeHtml(d.category)}</span>
                    </div>
                </div>`;
        });
    });

    scheduleHtml += `</div>`;
    document.getElementById('programDetailSchedule').innerHTML = scheduleHtml;

    // ── Кнопка «Начать» ──
    const startBtn = document.getElementById('programDetailStartBtn');
    startBtn.innerHTML = '<i class="fa-solid fa-play"></i> Начать';
    startBtn.className = 'btn btn-primary';
    startBtn.onclick = () => startProgram(programId);

    const editProgramBtn = document.getElementById('editCustomProgramBtn');

    if (editProgramBtn) {
        editProgramBtn.style.display = isCustom ? 'flex' : 'none';
    }

    const shareProgramBtn = document.getElementById('shareProgramLinkBtn');

    if (shareProgramBtn) {
        shareProgramBtn.style.display = isCustom ? 'flex' : 'none';
        shareProgramBtn.onclick = () => shareProgramLink(programId);
    }

    window.navigateTo('program-detail');
}
window.openProgramDetail = openProgramDetail;

function backFromProgramDetail() {
    const tab = _programDetailReturnTab === 'my' ? 'my' : 'ready';
    window.navigateTo('programs');
    switchProgramTab(tab);
}
window.backFromProgramDetail = backFromProgramDetail;

function startProgramDay(programId, day, category, event) {
    if (event) event.stopPropagation();

    const presetProgram = PRESET_PROGRAMS.find((item) => item.id === programId);

    const customProgram = !presetProgram ? getMyPrograms().find((item) => item.id === programId) : null;

    const program = presetProgram || customProgram;

    if (!program) {
        showToast('⚠️ Программа не найдена');
        return;
    }

    let workout = null;

    // Личная программа
    if (customProgram) {
        const assignment = customProgram.dayWorkouts?.[day - 1];

        if (!assignment) {
            showToast('⚠️ День отдыха');
            return;
        }

        if (assignment.source === 'personal') {
            const personalWorkout = getWorkoutById(assignment.workoutId);

            if (!personalWorkout || !personalWorkout.exercises?.length) {
                showToast('⚠️ Тренировка не найдена');
                return;
            }

            workout = {
                title: personalWorkout.title,
                icon: personalWorkout.icon || null,
                exercises: JSON.parse(JSON.stringify(personalWorkout.exercises))
            };
        }

        if (assignment.source === 'ready') {
            const exercises = getExercisesForEdit(assignment.category, assignment.level, false);

            if (!exercises.length) {
                showToast('⚠️ Тренировка недоступна');
                return;
            }

            workout = {
                title: assignment.title,
                icon: null,
                exercises
            };
        }
    } else {
        // Готовая программа
        if (typeof buildProgramWorkout !== 'function') {
            showToast('⚠️ Не загружены тренировки');
            return;
        }

        workout = buildProgramWorkout(programId, day);
    }

    if (assignment.source === 'shared') {
        if (!Array.isArray(assignment.exercises) || !assignment.exercises.length) {
            showToast('⚠️ Тренировка программы повреждена');
            return;
        }

        workout = {
            title: assignment.title || 'Тренировка',
            icon: assignment.icon || null,
            exercises: JSON.parse(JSON.stringify(assignment.exercises))
        };
    }

    if (!workout || !Array.isArray(workout.exercises) || workout.exercises.length === 0) {
        showToast('⚠️ Не удалось загрузить тренировку');
        return;
    }

    _pendingProgramDay = {
        programId,
        day,
        category: program.category
    };

    startTrainingSession(workout.exercises, workout.title, program.category, workout.icon);
}

window.startProgramDay = startProgramDay;

function startProgram(programId) {
    let program = PRESET_PROGRAMS.find((p) => p.id === programId);
    if (!program) program = getMyPrograms().find((p) => p.id === programId);
    if (!program) return;

    const progress = getProgramProgress(programId);
    const completedDays = progress.completedDays || [];

    const schedule = generateProgramSchedule(
        program.durationDays,
        program.workoutsPerWeek,
        program.category,
        program.weekPattern,
        program.id
    );

    const nextDay = schedule.find((d) => d.type === 'workout' && !completedDays.includes(d.day));

    if (!nextDay) {
        showToast('🎉 Программа уже завершена!');
        return;
    }

    setTimeout(() => {
        startProgramDay(programId, nextDay.day, nextDay.category);
    }, 300);
}
window.startProgram = startProgram;

// ─── Статистика отдельной тренировки из программы ───
function openProgramWorkoutStats(programId, day, event) {
    if (event) event.stopPropagation();
    const progress = getProgramProgress(programId);
    const stats = progress.workoutStats && progress.workoutStats[day];
    const modal = document.getElementById('programWorkoutStatsModal');
    if (!modal) return;
    document.getElementById('programWorkoutStatsTitle').textContent = stats?.title || 'Тренировка - день ' + day;
    const dateText = stats?.date ? new Date(stats.date).toLocaleDateString('ru-RU') : 'Дата не сохранена';
    const duration = stats?.durationSeconds || 0;
    const completed = stats?.completedCount || 0;
    const total = stats?.totalCount || 0;
    const xp = Number(stats?.xpEarned || 0).toFixed(1);
    document.getElementById('programWorkoutStatsBody').innerHTML = stats
        ? `
        <div class="program-workout-stats-date">${escapeHtml(dateText)}</div>
        <div class="finish-stats">
            <div class="finish-stat-item"><span class="finish-stat-label">Время</span><span class="finish-stat-value">${escapeHtml(formatTime(duration))}</span></div>
            <div class="finish-stat-item"><span class="finish-stat-label">Упражнения</span><span class="finish-stat-value">${escapeHtml(completed)}/${escapeHtml(total)}</span></div>
            <div class="finish-stat-item"><span class="finish-stat-label">Опыт</span><span class="finish-stat-value">+${escapeHtml(xp)}</span></div>
        </div>
        <div class="program-workout-exercise-list">
            ${(stats.exercises || [])
                .map(
                    (exercise, index) => `
                <div class="program-workout-exercise-row">
                    <span class="program-workout-exercise-number">${escapeHtml(index + 1)}</span>
                    <span class="program-workout-exercise-name">${escapeHtml(exercise.name || 'Упражнение')}</span>
                    <span class="program-workout-exercise-value">${escapeHtml(exercise.sets || 0)} × ${escapeHtml(exercise.reps || '-')}</span>
                    <span class="program-workout-exercise-status">${escapeHtml(exercise.completed ? '✓' : '–')}</span>
                </div>`
                )
                .join('')}
        </div>`
        : '<div class="empty-state"><p class="empty-text">Подробная статистика этого занятия ещё не сохранена. Она будет доступна для тренировок, завершённых после обновления.</p></div>';
    openModal('programWorkoutStatsModal');
}
window.openProgramWorkoutStats = openProgramWorkoutStats;
