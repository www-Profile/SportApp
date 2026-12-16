// ===================СТРАНИЦА ВЫБОРА УРОВНЯ ===================
function loadLevelSelect(category, params = {}) {
    let parentCategory = null;
    for (const parent in exercisesData) {
        if (exercisesData[parent] && exercisesData[parent][category]) {
            parentCategory = parent;
            break;
        }
    }
    if (parentCategory === 'Особые') {
        if (!hasPremium()) {
            openModal('premiumModal');
            window.navigateTo('workouts');
            return;
        }
    }
    // ★★★ ЗАГОЛОВОК СТРАНИЦЫ — ВСЕГДА "ТРЕНИРОВКА" ★★★
    const titleEl = document.getElementById('levelSelectTitle');
    if (titleEl) titleEl.textContent = 'ТРЕНИРОВКА';

    // ★★★ ПОДЗАГОЛОВОК: для ГТО — "Уровни тренировки для мужчин/женщин" ★★★
    const subtitleEl = document.getElementById('levelSelectSubtitle');
    if (subtitleEl) {
        if (category === 'ГТО' && params.gtoGender) {
            const genderWord = params.gtoGender === 'Женский' ? 'женщин' : 'мужчин';
            subtitleEl.textContent = 'Уровни тренировки для ' + genderWord;
        } else {
            subtitleEl.textContent = 'Уровни тренировки';
        }
    }
    let isPremium = false;
    if (parentCategory && exercisesData[parentCategory] && exercisesData[parentCategory][category]) {
        isPremium = exercisesData[parentCategory][category]._premium || false;
    }

    // ★★★ ОПРЕДЕЛЯЕМ СПИСОК УРОВНЕЙ ★★★
    let levelsArr = ['1 LVL', '2 LVL', '3 LVL'];
    let levelDescs = ['Начинающий', 'Любитель', 'Профессионал'];

    // ★★★ ДЛЯ ГТО — СВОИ УРОВНИ ★★★
    if (category === 'ГТО' && params.gtoGender) {
        const gender = params.gtoGender;
        if (exercisesData['Особые'] && exercisesData['Особые']['ГТО'] && exercisesData['Особые']['ГТО'][gender]) {
            levelsArr = Object.keys(exercisesData['Особые']['ГТО'][gender]).filter((k) => !k.startsWith('_'));
            levelDescs = levelsArr.map((level) => GTO_AGE_MAP[level] || 'Ступень ГТО');
        }
    }

    const CATEGORY_ICON_MAP = {
        Руки: 'bodybuilding',
        Плечи: 'shoulder',
        Пресс: 'press',
        Грудь: 'breast',
        Спина: 'back',
        Ноги: 'legs',
        'Всё тело': 'WholeBody',
        Кардио: 'cardio',
        Растяжка: 'stretching',
        Зарядка: 'charging',
        Пилатес: 'Pilates',
        Кроссфит: 'crossfit',
        'Мужская сила': 'men',
        'Женское счастье': 'woman',
        'Растяжка позвоночника': 'stretching-back',
        ГТО: 'gto'
    };
    const icon = CATEGORY_ICON_MAP[category] || null;

    const container = document.getElementById('levelsContainer');
    const userInventory = getUserInventoryFromStorage();

    container.innerHTML = levelsArr
        .map((level, index) => {
            let exercises = [];
            let displayName = category + ' ' + level;

            let levelData = null;
            if (category === 'ГТО' && params.gtoGender) {
                if (
                    exercisesData['Особые'] &&
                    exercisesData['Особые']['ГТО'] &&
                    exercisesData['Особые']['ГТО'][params.gtoGender]
                ) {
                    levelData = exercisesData['Особые']['ГТО'][params.gtoGender][level];
                }
            } else if (parentCategory && exercisesData[parentCategory] && exercisesData[parentCategory][category]) {
                levelData = exercisesData[parentCategory][category][level];
            } else if (exercisesData[category] && exercisesData[category][level]) {
                levelData = exercisesData[category][level];
            } else {
                for (const parent in exercisesData) {
                    if (exercisesData[parent] && exercisesData[parent][category]) {
                        levelData = exercisesData[parent][category][level];
                        if (levelData) break;
                    }
                }
            }

            // ★★★ СОБИРАЕМ УПРАЖНЕНИЯ С УЧЁТОМ ИНВЕНТАРЯ ★★★
            if (levelData) {
                if (Array.isArray(levelData)) {
                    exercises = levelData;
                } else if (typeof levelData === 'object' && levelData._exercises) {
                    exercises = levelData._exercises;
                    displayName = levelData._title || displayName;
                } else if (typeof levelData === 'object') {
                    // ★★★ НОВЫЙ ФОРМАТ: none / dumbbells / pullup / dumbbells_pullup
                    exercises = buildWorkoutForUser(levelData, userInventory);
                }
            }

            const count = exercises.length;
            return `
            <div class="item-card" onclick="window.navigateTo('workout-detail', {
                category: ${htmlArgument(category)},
                level: ${htmlArgument(level)},
                parentCategory: ${htmlArgument(parentCategory || '')},
                isPremium: ${Boolean(isPremium)},
                gtoGender: ${htmlArgument(params.gtoGender || '')}
            })">
                <div class="item-icon">${icon ? `<img src="images/${escapeHtml(icon)}.png">` : ''}</div>
                <div class="item-info">
                    <h3 class="item-title">${escapeHtml(displayName)}</h3>
                    <p class="item-desc">${escapeHtml(levelDescs[index] || '')} · ${escapeHtml(count)} ${escapeHtml(declOfNum(count, ['упражнение', 'упражнения', 'упражнений']))}</p>
                </div>
                <button class="item-action"><i class="fa-solid fa-chevron-right"></i></button>
            </div>
        `;
        })
        .join('');
}

// ===================СТРАНИЦА ДЕТАЛЕЙ ТРЕНИРОВКИ ===================
let currentCategory = '';
let currentLevel = '1 LVL';
let currentIsCustom = false;
let currentWorkoutId = null;

let _quickEditIndex = null;
let _quickEditExercises = null;
let _quickEditIsCustom = false;
let _quickEditCategory = '';
let _quickEditLevel = '';
let _quickEditParentCategory = '';
let _quickEditWorkoutId = null;

function loadWorkoutDetail(category, level, isCustom, id, parentCategory, isPremium, gtoGender) {
    let isPremiumWorkout = false;
    if (isPremium === true) isPremiumWorkout = true;
    if (parentCategory === 'Особые') isPremiumWorkout = true;
    if (!isPremiumWorkout) {
        for (const parent in exercisesData) {
            if (
                exercisesData[parent] &&
                exercisesData[parent][category] &&
                exercisesData[parent][category]._premium === true
            ) {
                isPremiumWorkout = true;
                break;
            }
        }
    }
    if (isPremiumWorkout && !hasPremium()) {
        setTimeout(() => {
            openModal('premiumModal');
            window.navigateTo('workouts');
        }, 100);
        return;
    }
    currentCategory = category;
    currentLevel = level || '1 LVL';
    currentIsCustom = isCustom || false;
    currentWorkoutId = id || null;

    window._currentIsPremium = isPremiumWorkout;
    window._currentGtoGender = gtoGender || '';

    _quickEditCategory = category;
    _quickEditLevel = currentLevel;
    _quickEditIsCustom = isCustom;
    _quickEditParentCategory = parentCategory || '';
    _quickEditWorkoutId = id || null;

    let exercises = [];
    let displayTitle = '';
    let workoutIcon = null;

    if (isCustom && id) {
        const workout = getWorkoutById(id);
        if (workout) {
            exercises = workout.exercises || [];
            displayTitle = workout.title;
            currentCategory = workout.title;
            workoutIcon = workout.icon || null;
        } else {
            console.warn('⚠️ Тренировка не найдена по id:', id);
            showToast('⚠️ Тренировка не найдена');
            setTimeout(() => window.navigateTo('workouts'), 100);
            return;
        }
    } else {
        let found = false;
        let savedTitle = '';
        let levelData = null;

        // ★★★ ДЛЯ ГТО — ИЩЕМ В ПОДРАЗДЕЛЕ ПОЛА ★★★
        if (
            category === 'ГТО' &&
            gtoGender &&
            exercisesData['Особые'] &&
            exercisesData['Особые']['ГТО'] &&
            exercisesData['Особые']['ГТО'][gtoGender]
        ) {
            levelData = exercisesData['Особые']['ГТО'][gtoGender][currentLevel];
        } else {
            for (const parent in exercisesData) {
                if (exercisesData[parent] && exercisesData[parent][category]) {
                    levelData = exercisesData[parent][category][currentLevel];
                    if (levelData) break;
                }
            }
            if (!levelData && exercisesData[category] && exercisesData[category][currentLevel]) {
                levelData = exercisesData[category][currentLevel];
            }
        }

        // ★★★ СОБИРАЕМ УПРАЖНЕНИЯ ПО ИНВЕНТАРЮ ★★★
        if (levelData) {
            if (Array.isArray(levelData) && levelData.length > 0) {
                exercises = levelData;
                found = true;
            } else if (typeof levelData === 'object' && !Array.isArray(levelData) && levelData._exercises) {
                exercises = levelData._exercises;
                found = true;
                if (levelData._title) savedTitle = levelData._title;
            } else if (typeof levelData === 'object' && !Array.isArray(levelData)) {
                const userInventory = getUserInventoryFromStorage(); // ← ДОБАВИЛИ
                exercises = buildWorkoutForUser(levelData, userInventory);
                found = exercises.length > 0;
            }
        }

        if (!found) {
            for (const parent in exercisesData) {
                if (exercisesData[parent] && exercisesData[parent][category]) {
                    const levelsArr = ['1 LVL', '2 LVL', '3 LVL'];
                    for (const lvl of levelsArr) {
                        const data = exercisesData[parent][category][lvl];
                        if (data) {
                            if (data.core && Array.isArray(data.core)) {
                                const userInventory = getUserInventoryFromStorage();
                                exercises = buildWorkoutForUser(data, userInventory);
                            } else if (typeof data === 'object' && !Array.isArray(data) && data._exercises) {
                                exercises = data._exercises;
                                if (data._title) savedTitle = data._title;
                            } else if (Array.isArray(data) && data.length > 0) {
                                exercises = data;
                            }
                            if (exercises.length > 0) {
                                found = true;
                                break;
                            }
                        }
                    }
                    if (found) break;
                }
            }
        }

        if (savedTitle) {
            displayTitle = savedTitle;
        } else if (category === 'ГТО' && gtoGender) {
            displayTitle = 'ГТО · ' + gtoGender + ' · ' + (level || '1 LVL');
        } else {
            displayTitle = category + ' ' + (level || '1 LVL');
        }

        const CATEGORY_ICON_MAP = {
            Руки: 'bodybuilding',
            Плечи: 'shoulder',
            Пресс: 'press',
            Грудь: 'breast',
            Спина: 'back',
            Ноги: 'legs',
            'Всё тело': 'WholeBody',
            Кардио: 'cardio',
            Растяжка: 'stretching',
            Зарядка: 'charging',
            Пилатес: 'Pilates',
            Кроссфит: 'crossfit',
            'Мужская сила': 'men',
            'Женское счастье': 'woman',
            'Растяжка позвоночника': 'stretching-back',
            ГТО: 'gto'
        };
        workoutIcon = CATEGORY_ICON_MAP[category] || null;
    }

    exercisePhotos.workout(exercises);
    _quickEditExercises = exercises;

    window._currentWorkoutForInvite = {
        title: displayTitle,
        exercises: exercises
    };

    // ★★★ ЗАГРУЖАЕМ ВРЕМЯ ОТДЫХА ★★★
    let restTime = 30;

    if (isCustom && id) {
        const workout = getWorkoutById(id);
        if (workout && workout.restTime) {
            restTime = workout.restTime;
        }
    } else {
        for (const parent in exercisesData) {
            if (exercisesData[parent] && exercisesData[parent][category]) {
                const levelData = exercisesData[parent][category][currentLevel];
                if (levelData && levelData._restTime) {
                    restTime = levelData._restTime;
                    break;
                }
            }
        }
    }

    const titleEl = document.getElementById('workoutDetailTitle');
    if (titleEl) {
        titleEl.textContent = 'ТРЕНИРОВКА';
    }

    const container = document.getElementById('exercisesContainer');
    if (container) {
        if (exercises.length === 0) {
            container.innerHTML = `<div class="empty-state"><span class="empty-icon">📋</span><h3 class="empty-title">Упражнения не найдены</h3><p class="empty-text">По вашему запросу ничего не нашлось.</p></div>`;
        } else {
            container.innerHTML = exercises
                .map((ex, index) => {
                    const icon = ex.icon || getExerciseIcon(ex.name);
                    let detailsText = `${formatSets(ex.sets)} × ${formatReps(ex.reps)}`;
                    if (hasWeight(ex) && ex.weight > 0) {
                        detailsText += ` · ${ex.weight} кг`;
                    }
                    return `
                    <div class="item-card" id="exercise-${escapeHtml(index)}">
                        <div class="exercise-status" id="status-${escapeHtml(index)}">
                            <span class="exercise-number" id="number-${escapeHtml(index)}">${escapeHtml(index + 1)}</span>
                        </div>
                        <div class="item-info" style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem; flex:1; min-width:0;">
                            <div style="flex:1; min-width:0;">
                                <h3 class="item-title">${escapeHtml(ex.name)}</h3>
                                <p class="item-desc">${escapeHtml(detailsText)}</p>
                            </div>
                        </div>
                    </div>
                `;
                })
                .join('');
        }
    }

    // ★★★ КНОПКА ПОДЕЛИТЬСЯ ССЫЛКОЙ ★★★
    const shareLinkBtn = document.getElementById('shareWorkoutLinkBtn');
    if (shareLinkBtn) {
        shareLinkBtn.onclick = function () {
            shareWorkoutLink(displayTitle, exercises, workoutIcon, restTime);
        };
    }

    const editWorkoutBtn = document.getElementById('editWorkoutBtn');
    const workoutEditEnabled = localStorage.getItem(EDIT_WORKOUT_KEY) !== 'false';

    if (editWorkoutBtn) {
        if (isPremiumWorkout || !workoutEditEnabled) {
            editWorkoutBtn.style.display = 'none';
        } else {
            editWorkoutBtn.style.display = 'block';
            editWorkoutBtn.onclick = function () {
                const params = { category: currentCategory, isCustom: currentIsCustom, id: currentWorkoutId };
                if (!currentIsCustom && currentLevel) params.level = currentLevel;
                if (parentCategory) params.parentCategory = parentCategory;
                if (gtoGender) params.gtoGender = gtoGender;
                window.navigateTo('workout-edit', params);
            };
        }
    }

    const actionButton = document.getElementById('actionButton');
    if (actionButton) {
        actionButton.onclick = function () {
            if (!preventDoubleClick('startWorkoutBtn', 3000)) {
                showToast('⏳ Подождите, тренировка уже запускается...');
                return;
            }

            let sessionExercises = [];
            let finalWorkoutIcon = workoutIcon;
            let workoutId = null;
            let workoutTitle = '';
            let resolvedCategory = 'Без категории';

            if (currentIsCustom && currentWorkoutId) {
                const workout = getWorkoutById(currentWorkoutId);
                if (workout) {
                    sessionExercises = workout.exercises || [];
                    finalWorkoutIcon = workout.icon || null;
                    workoutId = currentWorkoutId;
                    workoutTitle = workout.title || currentCategory;
                }
            } else {
                sessionExercises = exercises;
                if (category === 'ГТО' && gtoGender) {
                    workoutTitle = 'ГТО · ' + gtoGender + ' · ' + currentLevel;
                } else {
                    workoutTitle = currentCategory + ' ' + currentLevel;
                }
            }

            if (sessionExercises.length === 0) {
                showToast('⚠️ Нет упражнений для тренировки');
                return;
            }

            if (currentIsCustom && currentWorkoutId) {
                resolvedCategory = finalWorkoutIcon
                    ? ICON_TO_CATEGORY[finalWorkoutIcon] || 'Всё тело'
                    : 'Без категории';
            } else if (category === 'ГТО') {
                resolvedCategory = 'ГТО';
            } else {
                let parent = parentCategory || '';
                if (!parent) {
                    for (const p in exercisesData) {
                        if (exercisesData[p] && exercisesData[p][currentCategory]) {
                            parent = p;
                            break;
                        }
                    }
                }
                resolvedCategory = resolveWorkoutCategory(currentCategory, parent, isPremiumWorkout);
            }

            startTrainingSession(sessionExercises, workoutTitle, resolvedCategory, finalWorkoutIcon);
        };
    }

    const inviteBtn = document.getElementById('coopInviteBtn');
    if (inviteBtn) {
        inviteBtn.onclick = function () {
            getFriendsList().then((result) => {
                if (!result.success || result.data.length === 0) {
                    showToast('⚠️ Сначала добавьте друзей в профиле');
                    TabManager.profile('friends');
                    return;
                }
                showFriendSelectModal(result.data);
            });
        };
    }

    if (actionButton) {
        actionButton.parentNode.insertBefore(inviteBtn, actionButton);
    }
}

// ===================МОИ ТРЕНИРОВКИ (localStorage) ===================
function getMyWorkouts() {
    const cached = Cache.getLocal(accountKey('myCustomWorkouts'));
    if (cached) return cached;

    const data = JSON.parse(localStorage.getItem(accountKey('myCustomWorkouts'))) || [];
    Cache.setLocal(accountKey('myCustomWorkouts'), data);
    return data;
}

function saveMyWorkouts(workouts) {
    Cache.setLocal(accountKey('myCustomWorkouts'), workouts);
    localStorage.setItem(accountKey('myCustomWorkouts'), JSON.stringify(workouts));
    syncSaveToFirestore('customWorkouts', workouts);
}

function getWorkoutById(id) {
    const all = getMyWorkouts();
    return all.find((w) => w._id === id);
}

function updateWorkout(id, data) {
    const all = getMyWorkouts();
    const index = all.findIndex((w) => w._id === id);
    if (index !== -1) {
        all[index] = { ...all[index], ...data };
        saveMyWorkouts(all);
        return true;
    }
    return false;
}

function deleteWorkout(id) {
    const all = getMyWorkouts();
    const filtered = all.filter((w) => w._id !== id);
    saveMyWorkouts(filtered);
}

function renderMyWorkouts() {
    const container = document.getElementById('myWorkoutsList');
    const order = readLayout('workoutsLayout').myWorkoutsList || [];
    const ranks = new Map(order.map((id, i) => [id, i]));
    const workouts = [...getMyWorkouts()].sort((a,b) =>
        (ranks.get(String(a._id)) ?? Infinity) - (ranks.get(String(b._id)) ?? Infinity));
    const isEditing = !!(window.workoutsEditor && window.workoutsEditor.isEditing);

    if (workouts.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">📋</span>
                <h3 class="empty-title">Нет своих тренировок</h3>
                <p class="empty-text">Создайте свою первую тренировку!</p>
                <button class="btn btn-primary" onclick="createNewWorkout()">
                    <i class="fa-solid fa-plus"></i> Создать тренировку
                </button>
            </div>`;
        return;
    }

    const workoutCard = (w) => `
        <div class="item-card" data-workout-id="${escapeHtml(w._id)}" onclick="handleWorkoutClick(${htmlArgument(w._id)}, event)">
            ${w.icon ? `<div class="item-icon"><img src="images/${escapeHtml(w.icon)}.png"></div>` : ''}
            <div class="item-info">
                <h3 class="item-title">${escapeHtml(w.title)}</h3>
                <p class="item-desc">${escapeHtml(w.exercises?.length || 0)} ${escapeHtml(declOfNum(w.exercises?.length || 0, ['упражнение', 'упражнения', 'упражнений']))}</p>
            </div>
            ${
                isEditing
                    ? `<button class="item-action workout-delete" onclick="event.stopPropagation(); deleteCustomWorkout(${htmlArgument(w._id)})"><i class="fa-regular fa-trash-can"></i></button>`
                    : `<button class="item-action"><i class="fa-solid fa-chevron-right"></i></button>`
            }
        </div>
    `;
    stopPages(container);
    if (isEditing || workouts.length <= 15) container.innerHTML = workouts.map(workoutCard).join('');
    else localPages(container, workouts, 15, workoutCard);
}

function handleWorkoutClick(id, event) {
    const card = event.target.closest('.item-card');
    if (card && card.classList.contains('sortable-chosen')) {
        return;
    }
    const workout = getWorkoutById(id);
    if (workout) {
        window.navigateTo('workout-detail', {
            category: workout.title,
            isCustom: true,
            id: id
            // parentCategory НЕ ПЕРЕДАЁМ!
        });
    }
}

window.deleteCustomWorkout = function (id) {
    showConfirmModal(
        'Удалить тренировку?',
        'Это действие нельзя отменить.',
        function () {
            deleteWorkout(id);
            renderMyWorkouts();
            showToast('🗑️ Тренировка удалена');
        },
        'Удалить'
    );
};

function createNewWorkout() {
    window.navigateTo('workout-edit', { category: 'Новая тренировка', isCustom: true, id: 'new' });
}

// ===================СТРАНИЦА ФИНИШ ===================
function showFinishPage(exercisesCount, completedCount, seconds, xpEarned) {
    // Сохраняем статистику именно этого дня программы.
    _lastCompletedProgramDay = null;
    if (_pendingProgramDay) {
        const { programId, day } = _pendingProgramDay;
        if (completedCount > 0) {
            const progress = getProgramProgress(programId);
            progress.workoutStats = progress.workoutStats || {};
            progress.workoutStats[day] = {
                title: sessionWorkoutTitle || 'Тренировка',
                date: new Date().toISOString(),
                durationSeconds: seconds,
                completedCount,
                totalCount: exercisesCount,
                xpEarned,
                exercises: (sessionExercises || []).map((exercise, index) => ({
                    name: exercise.name,
                    sets: exercise.sets,
                    reps: exercise.reps,
                    completed: sessionCompleted.has(index)
                }))
            };
            saveProgramProgress(programId, progress);
            completeProgramDay(programId, day);
            _lastCompletedProgramDay = { programId, day };
        }
        _pendingProgramDay = null;
    } // ★★★ ЗАПОЛНЯЕМ СТАТИСТИКУ ★★★
    document.getElementById('finishExercises').textContent = `${completedCount}/${exercisesCount}`;

    const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
    const secs = String(seconds % 60).padStart(2, '0');
    document.getElementById('finishMinutes').textContent = `${mins}:${secs}`;
    document.getElementById('finishXp').textContent = '+' + xpEarned.toFixed(1) + ' XP';

    // ★★★ УБИРАЕМ АКТИВНОСТЬ ЗВЁЗД (если они есть) ★★★
    document.querySelectorAll('#finishStars i').forEach((star) => star.classList.remove('active'));

    // ★★★ КНОПКА "ПОДЕЛИТЬСЯ" — сохраняет тренировку и открывает модалку поста ★★★
    const shareBtn = document.getElementById('finishShareBtn');
    if (shareBtn) {
        shareBtn.onclick = function () {
            finishWorkoutAndShare(completedCount, xpEarned, exercisesCount, seconds);
        };
    }

    // ★★★ КНОПКА "ЗАКОНЧИТЬ" ★★★
    const finishBtn = document.getElementById('finishDoneBtn');
    if (finishBtn) {
        finishBtn.disabled = false;
        finishBtn.textContent = 'Закончить';

        finishBtn.onclick = function () {
            // ★★★ ЕСЛИ 0 УПРАЖНЕНИЙ — НЕ СОХРАНЯЕМ ★★★
            if (completedCount === 0) {
                showToast('⚠️ Выполнено 0 упражнений.');

                sessionExercises = [];
                sessionCompleted = new Set();
                sessionSkipped = new Set();
                sessionCompletedSets = {};
                sessionSeconds = 0;
                sessionWorkoutTitle = '';
                sessionCategory = '';
                sessionWorkoutIcon = null;

                _lastCompletedProgramDay = null;
                window.navigateTo('workouts');
                return;
            }

            if (!preventDoubleClick('finishDoneBtn', 3000)) {
                showToast('⏳ Подождите, тренировка уже сохраняется...');
                return;
            }

            const btn = this;
            btn.disabled = true;
            const completedProgramReturn = _lastCompletedProgramDay;
            _lastCompletedProgramDay = null;

            // ★★★ УВЕЛИЧИВАЕМ СЧЁТЧИК ТРЕНИРОВОК ★★★
            incrementWorkoutsCount();
            const showPremium = !completedProgramReturn && shouldShowPremiumOffer();

            // ★★★ XP ИЗ UI ★★★
            const xpText = document.getElementById('finishXp').textContent;
            const xpEarned2 = parseFloat(xpText) || 0;

            // ★★★ ОПРЕДЕЛЯЕМ КАТЕГОРИЮ ★★★
            let finalCategory = sessionCategory;
            if (!finalCategory || finalCategory === 'Без категории') {
                const title = sessionWorkoutTitle || '';
                if (title.includes('Руки')) finalCategory = 'Руки';
                else if (title.includes('Плечи')) finalCategory = 'Плечи';
                else if (title.includes('Пресс')) finalCategory = 'Пресс';
                else if (title.includes('Грудь')) finalCategory = 'Грудь';
                else if (title.includes('Спина')) finalCategory = 'Спина';
                else if (title.includes('Ноги')) finalCategory = 'Ноги';
                else if (title.includes('Кардио')) finalCategory = 'Кардио';
                else if (title.includes('Растяжка')) finalCategory = 'Гибкость';
                else if (title.includes('Пилатес') || title.includes('Кроссфит') || title.includes('Всё тело'))
                    finalCategory = 'Всё тело';
                else if (title.includes('Мужская сила') || title.includes('Женское счастье'))
                    finalCategory = 'Ягодицы';
                else finalCategory = 'Без категории';
            }

            const workoutExercises = sessionExercises.map((ex, index) => ({
                ...ex,
                icon: ex.icon || null,
                completed: sessionCompleted.has(index)
            }));

            const workoutIcon = sessionWorkoutIcon || null;

            const workoutData = {
                title: sessionWorkoutTitle || 'Тренировка',
                date: new Date().toISOString(),
                durationSeconds: sessionSeconds,
                exercises: workoutExercises,
                xpEarned: xpEarned2,
                category: finalCategory,
                icon: workoutIcon
            };

            (async function () {
                try {
                    const user = await getFirebaseUser();
                    if (user) {
                        const result = await saveWorkoutToFirestore(user.uid, workoutData);
                        if (result.success) {
                            const profileResult = await getUserProfile(user.uid);
                            if (profileResult.success) {
                                const currentXp = profileResult.data.totalXp || 0;
                                await updateUserProfile(user.uid, { totalXp: currentXp + xpEarned2 });
                                if (typeof refreshAutoCarousel === 'function') refreshAutoCarousel(); // ★
                            }
                            showToast('💾 Тренировка сохранена');
                            await updateAchievementsAfterWorkout();
                            await updateProfileStreak();
                            // ★★★ ДОБАВИТЬ ЭТУ СТРОКУ ★★★
                            if (typeof Challenges !== 'undefined') {
                                Challenges.onWorkoutFinished(user.uid);
                            }
                        } else {
                            addPendingWorkout(workoutData);
                            showToast('⚠️ Тренировка сохранена локально, синхронизация позже');
                        }
                    } else {
                        addPendingWorkout(workoutData);
                        showToast('⚠️ Тренировка сохранена локально');
                    }

                    // Сбрасываем переменные
                    sessionExercises = [];
                    sessionCompleted = new Set();
                    sessionSkipped = new Set();
                    sessionCompletedSets = {};
                    sessionSeconds = 0;
                    sessionWorkoutTitle = '';
                    sessionCategory = '';
                    sessionWorkoutIcon = null;

                    // После программной тренировки возвращаемся к её расписанию
                    // и открываем статистику только что завершённого дня.
                    if (showPendingLevel()) {
                        window.navigateTo('workouts');
                        return;
                    }
                    if (completedProgramReturn) {
                        openProgramDetail(completedProgramReturn.programId);
                        openProgramWorkoutStats(completedProgramReturn.programId, completedProgramReturn.day);
                    } else {
                        window.navigateTo('workouts');
                    }

                    // ★★★ ПОКАЗЫВАЕМ PREMIUM ★★★
                    if (showPremium) {
                        schedulePremiumOffer(800);
                    }
                } catch (error) {
                    console.error('❌ Ошибка сохранения тренировки:', error);
                    showToast('❌ Ошибка сохранения тренировки');
                } finally {
                    btn.disabled = false;
                }
            })();
        };
    }

    window.navigateTo('finish');
}

// ===================ЗВЁЗДЫ ===================
document.querySelectorAll('#finishStars i').forEach((star) => {
    star.addEventListener('click', function () {
        const value = parseInt(this.dataset.value);
        document.querySelectorAll('#finishStars i').forEach((s) => {
            s.classList.toggle('active', parseInt(s.dataset.value) <= value);
        });
    });
});

// =================== ПОЛУЧЕНИЕ ИКОНКИ УПРАЖНЕНИЯ ===================
const _exerciseIconCache = new Map();

function getExerciseIcon(exerciseName) {
    // ★ Кэш — не ищем повторно одно и то же имя
    if (_exerciseIconCache.has(exerciseName)) {
        return _exerciseIconCache.get(exerciseName);
    }

    let result = null;

    // ★★★ СНАЧАЛА ИЩЕМ В ОТДЕЛЬНОМ КАТАЛОГЕ ★★★
    if (typeof EXERCISES_CATALOG !== 'undefined') {
        const found = findCatalogExercise(exerciseName);
        if (found && found.icon) {
            result = found.icon;
        }
    }

    // ★★★ ПОТОМ В exercisesData (как fallback) ★★★
    if (!result) {
        for (const parent in exercisesData) {
            if (typeof exercisesData[parent] === 'object') {
                for (const subCategory in exercisesData[parent]) {
                    if (typeof exercisesData[parent][subCategory] === 'object') {
                        if (exercisesData[parent][subCategory]._premium) continue;
                        for (const level in exercisesData[parent][subCategory]) {
                            const levelData = exercisesData[parent][subCategory][level];
                            if (Array.isArray(levelData)) {
                                const found = levelData.find((e) => e.name === exerciseName);
                                if (found && found.icon) {
                                    result = found.icon;
                                    break;
                                }
                            } else if (levelData && typeof levelData === 'object' && levelData._exercises) {
                                const found = levelData._exercises.find((e) => e.name === exerciseName);
                                if (found && found.icon) {
                                    result = found.icon;
                                    break;
                                }
                            }
                        }
                        if (result) break;
                    }
                }
                if (result) break;
            }
        }
    }

    // ★★★ ЕСЛИ НЕ НАШЛИ — ОПРЕДЕЛЯЕМ ПО КАТЕГОРИИ ★★★
    if (!result && typeof EXERCISES_CATALOG !== 'undefined') {
        const found = findCatalogExercise(exerciseName);
        if (found && found.category) {
            const categoryIconMap = {
                Грудь: 'breast',
                Спина: 'back',
                Ноги: 'legs',
                Плечи: 'shoulder',
                Пресс: 'press',
                Руки: 'bodybuilding',
                'Всё тело': 'WholeBody',
                Кардио: 'cardio',
                Растяжка: 'stretching',
                'Растяжка позвоночника': 'stretching-back',
                Зарядка: 'charging',
                Пилатес: 'Pilates',
                Кроссфит: 'crossfit',
                ГТО: 'gto',
                'Мужская сила': 'men',
                'Женское счастье': 'woman'
            };
            result = categoryIconMap[found.category] || null;
        }
    }

    _exerciseIconCache.set(exerciseName, result);
    return result;
}

// =================== ФУНКЦИЯ ПОЛУЧЕНИЯ КАТЕГОРИИ ПО ИКОНКЕ ===================
function getCategoryByIcon(icon) {
    if (!icon) return null;
    return ICON_TO_CATEGORY[icon] || 'Без категории';
}
