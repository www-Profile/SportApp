// ===================БЫСТРОЕ РЕДАКТИРОВАНИЕ УПРАЖНЕНИЯ ===================
function openQuickEditModal(index) {
    _quickEditIndex = index;

    const ex = _quickEditExercises[index];
    if (!ex) return;

    document.getElementById('quickEditSets').value = ex.sets || 3;

    const repsStr = String(ex.reps || '');
    const isSeconds = repsStr.includes('сек') || repsStr.includes('с') || repsStr.includes('Секунд');
    let repsValue = parseInt(repsStr.replace(/[^0-9.]/g, '')) || 12;
    if (isNaN(repsValue) || repsValue < 1) repsValue = 12;
    if (repsValue > 60) repsValue = 60;
    document.getElementById('quickEditReps').value = repsValue;

    const label = document.getElementById('quickEditRepsLabel');
    if (label) label.textContent = isSeconds ? 'Секунды' : 'Повторения';

    document.querySelectorAll('#quickEditModal input').forEach((inp) => {
        inp.classList.remove('error');
    });

    openModal('quickEditModal');
}

document.getElementById('quickEditSaveBtn')?.addEventListener('click', function () {
    if (_quickEditIndex === null || !_quickEditExercises) {
        showToast('⚠️ Ошибка: упражнение не найдено');
        return;
    }

    const sets = document.getElementById('quickEditSets').value.trim();
    const reps = document.getElementById('quickEditReps').value.trim();
    const setsInput = document.getElementById('quickEditSets');
    const repsInput = document.getElementById('quickEditReps');

    [setsInput, repsInput].forEach((inp) => inp.classList.remove('error'));
    let hasError = false;
    let errorMessage = '';

    if (!sets || parseInt(sets) < 1 || parseInt(sets) > 5) {
        setsInput.classList.add('error');
        hasError = true;
        errorMessage = 'Подходы должны быть от 1 до 5';
    }
    if (!reps || parseInt(reps) < 1 || parseInt(reps) > 60) {
        repsInput.classList.add('error');
        hasError = true;
        if (!errorMessage) errorMessage = 'Повторения должны быть от 2 до 60';
    }
    if (hasError) {
        showToast('⚠️ ' + errorMessage);
        return;
    }

    const label = document.getElementById('quickEditRepsLabel');
    const isSeconds = label ? label.textContent === 'Секунды' : false;
    const repsDisplay = isSeconds ? `${reps} секунд` : `${reps}`;

    _quickEditExercises[_quickEditIndex] = {
        ..._quickEditExercises[_quickEditIndex],
        sets: parseInt(sets),
        reps: repsDisplay
    };

    if (_quickEditIsCustom) {
        const allWorkouts = getMyWorkouts();
        const index = allWorkouts.findIndex((w) => w._id === _quickEditWorkoutId);
        if (index !== -1) {
            allWorkouts[index].exercises = _quickEditExercises;
            saveMyWorkouts(allWorkouts);
        }
    } else {
        let saved = false;
        for (const parent in exercisesData) {
            if (exercisesData[parent] && exercisesData[parent][_quickEditCategory]) {
                const levelData = exercisesData[parent][_quickEditCategory][_quickEditLevel];
                if (levelData) {
                    if (typeof levelData === 'object' && !Array.isArray(levelData) && levelData._exercises) {
                        levelData._exercises = _quickEditExercises;
                    } else if (Array.isArray(levelData)) {
                        exercisesData[parent][_quickEditCategory][_quickEditLevel] = _quickEditExercises;
                    }
                    saved = true;
                    break;
                }
            }
        }
        if (saved) saveExercisesData();
    }

    closeModal('quickEditModal');
    const editedIndex = _quickEditIndex;
    _quickEditIndex = null;

    const infoDiv = document.querySelector(`#exercise-${editedIndex} .item-info`);
    if (infoDiv) {
        const p = infoDiv.querySelector('.item-desc');
        if (p) {
            p.textContent = `${formatSets(sets)} × ${formatReps(repsDisplay)}`;
        }
    }

    showToast('✅ Упражнение обновлено');
});

document.getElementById('quickEditCancelBtn')?.addEventListener('click', function () {
    closeModal('quickEditModal');
    _quickEditIndex = null;
});

// ===================ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ДЛЯ РЕДАКТИРОВАНИЯ ===================
function getExercisesForEdit(category, level, isCustom, id) {
    // Личные тренировки
    if (isCustom && id && id !== 'new') {
        const workout = getWorkoutById(id);
        if (workout) return JSON.parse(JSON.stringify(workout.exercises || []));
        return [];
    }

    // Готовые тренировки
    if (!isCustom) {
        const targetLevel = level || '1 LVL';
        let levelData = null;

        // Ищем levelData в структуре exercisesData
        for (const parent in exercisesData) {
            if (exercisesData[parent] && exercisesData[parent][category]) {
                levelData = exercisesData[parent][category][targetLevel];
                if (levelData) break;
            }
        }
        if (!levelData && exercisesData[category] && exercisesData[category][targetLevel]) {
            levelData = exercisesData[category][targetLevel];
        }

        if (levelData) {
            // ★ 1. Старый формат — просто массив
            if (Array.isArray(levelData)) {
                return JSON.parse(JSON.stringify(levelData));
            }

            // ★ 2. Пользовательское переопределение с _exercises
            if (levelData._exercises) {
                return JSON.parse(JSON.stringify(levelData._exercises));
            }

            // ★ 3. Новый адаптивный формат — собираем по инвентарю
            if (typeof levelData === 'object') {
                const userInventory = getUserInventoryFromStorage();
                const built = buildWorkoutForUser(levelData, userInventory);
                return JSON.parse(JSON.stringify(built));
            }
        }
    }

    return [];
}

function saveWorkoutData(category, level, isCustom, id, title, icon, exercises) {
    // ★★★ ПОЛУЧАЕМ ВРЕМЯ ОТДЫХА ИЗ АКТИВНОЙ КНОПКИ ★★★
    const activeBtn = document.querySelector('.rest-time-btn.rest-time-active');
    const restTime = activeBtn ? parseInt(activeBtn.dataset.seconds) : 30;

    const exercisesToSave = editExercises;

    if (isCustom || id === 'new') {
        const allWorkouts = getMyWorkouts();
        const isDuplicate = allWorkouts.some((w) => w._id !== id && w.title.toLowerCase() === title.toLowerCase());
        if (isDuplicate) {
            showConfirmModal(
                'Тренировка с таким названием уже существует',
                'Сохранить с дубликатом?',
                function () {},
                'Да, сохранить'
            );
        }
        if (id === 'new') {
            // ★★★ ГЕНЕРИРУЕМ ID ЗДЕСЬ И ВОЗВРАЩАЕМ ЕГО ★★★
            const newId = Date.now().toString();
            const newWorkout = {
                _id: newId,
                title: title,
                icon: icon,
                exercises: exercisesToSave,
                restTime: restTime
            };
            const workouts = getMyWorkouts();
            workouts.push(newWorkout);
            saveMyWorkouts(workouts);

            if (!tasks[3]) {
                tasks[3] = true;
                saveTasks();
                updateTasksUI();
                showToast('✅ Задание "Индивидуальность" выполнено!');
                addTaskXp();
            }

            localStorage.removeItem('temp_edit_name');
            localStorage.removeItem('temp_edit_exercises');
            localStorage.removeItem('temp_edit_category');
            localStorage.removeItem('temp_edit_level');
            localStorage.removeItem('temp_edit_isCustom');
            localStorage.removeItem('temp_edit_id');
            localStorage.removeItem('temp_edit_icon');
            localStorage.removeItem('temp_edit_rest_time');

            // ★★★ ВОЗВРАЩАЕМ ОБЪЕКТ С ID ★★★
            return { success: true, id: newId };
        } else {
            const allWorkouts = getMyWorkouts();
            const index = allWorkouts.findIndex((w) => w._id === id);
            if (index !== -1) {
                allWorkouts[index] = {
                    ...allWorkouts[index],
                    title: title,
                    icon: icon,
                    exercises: exercisesToSave,
                    restTime: restTime
                };
                saveMyWorkouts(allWorkouts);
            }

            localStorage.removeItem('temp_edit_name');
            localStorage.removeItem('temp_edit_exercises');
            localStorage.removeItem('temp_edit_category');
            localStorage.removeItem('temp_edit_level');
            localStorage.removeItem('temp_edit_isCustom');
            localStorage.removeItem('temp_edit_id');
            localStorage.removeItem('temp_edit_icon');
            localStorage.removeItem('temp_edit_rest_time');

            return { success: true, id: id };
        }
    } else {
        const targetLevel = level || '1 LVL';
        let saved = false;
        for (const parent in exercisesData) {
            if (exercisesData[parent] && exercisesData[parent][category]) {
                if (exercisesData[parent][category][targetLevel]) {
                    if (Array.isArray(exercisesData[parent][category][targetLevel])) {
                        exercisesData[parent][category][targetLevel] = {
                            _title: title,
                            _exercises: JSON.parse(JSON.stringify(exercisesToSave)),
                            _restTime: restTime
                        };
                    } else {
                        exercisesData[parent][category][targetLevel]._title = title;
                        exercisesData[parent][category][targetLevel]._exercises = JSON.parse(
                            JSON.stringify(exercisesToSave)
                        );
                        exercisesData[parent][category][targetLevel]._restTime = restTime;
                    }
                    saved = true;
                    break;
                }
            }
        }
        if (!saved) {
            if (exercisesData[category] && exercisesData[category][targetLevel]) {
                if (Array.isArray(exercisesData[category][targetLevel])) {
                    exercisesData[category][targetLevel] = {
                        _title: title,
                        _exercises: JSON.parse(JSON.stringify(exercisesToSave)),
                        _restTime: restTime
                    };
                } else {
                    exercisesData[category][targetLevel]._title = title;
                    exercisesData[category][targetLevel]._exercises = JSON.parse(JSON.stringify(exercisesToSave));
                    exercisesData[category][targetLevel]._restTime = restTime;
                }
                saved = true;
            }
        }
        if (saved) {
            saveExercisesData();
            localStorage.removeItem('temp_edit_rest_time');
            return { success: true };
        }
        showToast('❌ Ошибка: категория "' + category + '" не найдена');
        return { success: false };
    }
}

// ★★★ ОБНОВЛЕНИЕ UI ВРЕМЕНИ ОТДЫХА ★★★
function updateRestTimeUI(seconds) {
    document.querySelectorAll('.rest-time-btn').forEach((btn) => {
        const val = parseInt(btn.dataset.seconds);
        btn.classList.toggle('rest-time-active', val === seconds);
    });

    // Сохраняем в глобальную переменную
    sessionRestSeconds = seconds;
}

// ★★★ ИНИЦИАЛИЗАЦИЯ ОБРАБОТЧИКОВ КНОПОК ВРЕМЕНИ ОТДЫХА ★★★
function initRestTimePicker() {
    const buttons = document.querySelectorAll('.rest-time-btn');

    buttons.forEach((btn) => {
        // Убираем старые обработчики
        const oldHandler = btn._restTimeHandler;
        if (oldHandler) {
            btn.removeEventListener('click', oldHandler);
        }

        // Создаём новый обработчик
        const handler = function (e) {
            e.stopPropagation();
            const seconds = parseInt(this.dataset.seconds);

            // Обновляем UI
            document.querySelectorAll('.rest-time-btn').forEach((b) => {
                b.classList.remove('rest-time-active');
            });
            this.classList.add('rest-time-active');

            // Сохраняем в глобальную переменную
            sessionRestSeconds = seconds;

            // ★★★ СОХРАНЯЕМ ТОЛЬКО В localStorage КАК ВРЕМЕННОЕ ЗНАЧЕНИЕ ★★★
            localStorage.setItem('temp_edit_rest_time', String(seconds));
        };

        // Сохраняем обработчик
        btn._restTimeHandler = handler;
        btn.addEventListener('click', handler);
    });
}

function loadEditPage(category, isCustom, id, level, exercises) {
    isEditingWorkout = true;
    editCategory = category;
    editIsCustom = isCustom;
    editWorkoutId = id;
    editLevel = level || '1 LVL';

    // ★★★ УНИЧТОЖАЕМ СТАРЫЙ SORTABLE ★★★
    destroyEditSortable();

    const iconPickerBlock = document.getElementById('iconPickerBlock');
    if (iconPickerBlock) {
        if (isCustom || id === 'new') {
            iconPickerBlock.style.display = 'block';
        } else {
            iconPickerBlock.style.display = 'none';
        }
    }

    let savedName = null;
    let savedIcon = null;

    if (isCustom || id === 'new') {
        savedName = localStorage.getItem('temp_edit_name');
        savedIcon = localStorage.getItem('temp_edit_icon');
    } else {
        localStorage.removeItem('temp_edit_name');
        localStorage.removeItem('temp_edit_exercises');
        localStorage.removeItem('temp_edit_category');
        localStorage.removeItem('temp_edit_level');
        localStorage.removeItem('temp_edit_isCustom');
        localStorage.removeItem('temp_edit_id');
        localStorage.removeItem('temp_edit_icon');
        localStorage.removeItem('temp_edit_rest_time');
    }

    if (!exercises || exercises.length === 0) {
        if (isCustom || id === 'new') {
            const saved = localStorage.getItem('temp_edit_exercises');
            if (saved) {
                const parsed = JSON.parse(saved);
                const savedCategory = localStorage.getItem('temp_edit_category');
                const savedLevel = localStorage.getItem('temp_edit_level');
                if (savedCategory === category && savedLevel === level) {
                    exercises = parsed;
                }
            }
        }
    }

    const titleEl = document.getElementById('editTitle');
    if (titleEl) {
        titleEl.textContent = id === 'new' ? 'СОЗДАНИЕ ТРЕНИРОВКИ' : 'РЕДАКТИРОВАТЬ';
    }
    const resetBtn = document.getElementById('resetWorkoutBtn');
    if (resetBtn) resetBtn.style.display = isCustom || id === 'new' ? 'none' : 'block';

    const iconPicker = document.querySelector('.edit-header-block .icon-picker');
    const iconPickerLabel = document.querySelector('.edit-header-block label[for="iconPicker"]');
    if (iconPicker) {
        if (isCustom || id === 'new') {
            iconPicker.style.display = 'flex';
            if (iconPickerLabel) iconPickerLabel.style.display = 'block';
        } else {
            iconPicker.style.display = 'none';
            if (iconPickerLabel) iconPickerLabel.style.display = 'none';
        }
    }

    const nameInput = document.getElementById('editWorkoutName');
    if (nameInput) {
        if (savedName) {
            nameInput.value = savedName;
        } else if (isCustom && id && id !== 'new') {
            const workout = getWorkoutById(id);
            if (workout) nameInput.value = workout.title || category;
        } else if (!isCustom) {
            let savedTitle = '';
            for (const parent in exercisesData) {
                if (exercisesData[parent] && exercisesData[parent][category]) {
                    const levelData = exercisesData[parent][category][editLevel];
                    if (levelData && levelData._title) {
                        savedTitle = levelData._title;
                        break;
                    }
                }
            }
            if (
                !savedTitle &&
                exercisesData[category] &&
                exercisesData[category][editLevel] &&
                exercisesData[category][editLevel]._title
            ) {
                savedTitle = exercisesData[category][editLevel]._title;
            }
            nameInput.value = savedTitle || category + ' ' + editLevel;
        } else {
            const workouts = getMyWorkouts();
            nameInput.value = 'Тренировка №' + (workouts.length + 1);
        }
    }

    // ★★★ ВСТАВЬ СЮДА ★★★
    if (nameInput && !nameInput._nameHandler) {
        const handler = function () {
            if (editIsCustom || editWorkoutId === 'new') {
                localStorage.setItem('temp_edit_name', this.value);
            }
        };
        nameInput._nameHandler = handler;
        nameInput.addEventListener('input', handler);
    }

    if (exercises && exercises.length > 0) {
        editExercises = exercises;
    } else {
        editExercises = getExercisesForEdit(category, editLevel, isCustom, id);
    }

    // ★★★ ПРИМЕНЯЕМ СОХРАНЁННЫЙ ПОРЯДОК ★★★
    const workoutIdForOrder = isCustom || id === 'new' ? id || 'temp_' + Date.now() : category + '_' + editLevel;
    editExercises = applySavedOrder(editExercises, workoutIdForOrder);

    if (isCustom || id === 'new') {
        const defaultIconMap = {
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
            'Растяжка позвоночника': 'stretching'
        };

        let iconToSet = savedIcon;
        if (!iconToSet) {
            if (id && id !== 'new') {
                const workout = getWorkoutById(id);
                if (workout && workout.icon) {
                    iconToSet = workout.icon;
                }
            }
            if (!iconToSet) {
                iconToSet = defaultIconMap[category] || 'bodybuilding';
            }
        }

        // ★ Скоупим на пикер редактора — фильтр и универсальный пикер не трогаем
        document.querySelectorAll('#createExerciseIconPicker .icon-option').forEach((el) => {
            el.classList.toggle('icon-option-active', el.dataset.icon === iconToSet);
        });

        // ★ Не сохраняем "null" / "undefined" — только реальный ID иконки
        if (iconToSet && iconToSet !== 'null' && iconToSet !== 'undefined') {
            localStorage.setItem('temp_edit_icon', iconToSet);
        } else {
            localStorage.removeItem('temp_edit_icon');
        }
    }

    let savedRestTime = null;

    if (isCustom || id === 'new') {
        savedRestTime = localStorage.getItem('temp_edit_rest_time');
        if (!savedRestTime && id && id !== 'new') {
            const workout = getWorkoutById(id);
            if (workout && workout.restTime) {
                savedRestTime = String(workout.restTime);
                localStorage.setItem('temp_edit_rest_time', savedRestTime);
            }
        }
    } else {
        let found = false;
        for (const parent in exercisesData) {
            if (exercisesData[parent] && exercisesData[parent][category]) {
                const levelData = exercisesData[parent][category][editLevel];
                if (levelData && levelData._restTime) {
                    savedRestTime = String(levelData._restTime);
                    found = true;
                    break;
                }
            }
        }
        if (!found && exercisesData[category] && exercisesData[category][editLevel]) {
            const levelData = exercisesData[category][editLevel];
            if (levelData && levelData._restTime) {
                savedRestTime = String(levelData._restTime);
            }
        }
    }

    const restTime = savedRestTime ? parseInt(savedRestTime) : 30;
    updateRestTimeUI(restTime);

    setTimeout(() => {
        initRestTimePicker();
        updateRestTimeUI(restTime);
    }, 200);

    // ★★★ РЕНДЕРИМ И ИНИЦИАЛИЗИРУЕМ SORTABLE ★★★
    setTimeout(() => {
        renderEditExercises();
        setTimeout(() => {
            if (editExercises.length > 1) {
                initEditSortable();
            }
        }, 300);
    }, 300);
}

// ===================ВЫБОР ЗНАЧКА (ТОЛЬКО В РЕДАКТОРЕ ТРЕНИРОВКИ) ===================
document.querySelectorAll('#createExerciseIconPicker .icon-option').forEach((el) => {
    el.addEventListener('click', function () {
        // ★ Сбрасываем активность ТОЛЬКО внутри этого пикера
        document
            .querySelectorAll('#createExerciseIconPicker .icon-option')
            .forEach((e) => e.classList.remove('icon-option-active'));
        this.classList.add('icon-option-active');

        // ★ Сохраняем ТОЛЬКО если у иконки реально есть data-icon
        if (this.dataset.icon && (editIsCustom || editWorkoutId === 'new')) {
            localStorage.setItem('temp_edit_icon', this.dataset.icon);
        }
    });
});

// =================== SORTABLE ДЛЯ УПРАЖНЕНИЙ В РЕДАКТИРОВАНИИ ===================

let editSortableInstance = null;

function initEditSortable() {
    const container = document.getElementById('editExercisesContainer');
    if (!container) return;

    const items = container.querySelectorAll('.edit-exercise-item');
    if (items.length < 2) return;
    if (editSortableInstance) return;

    editSortableInstance = new Sortable(container, {
        animation: 150,
        handle: '.edit-drag-handle',
        ghostClass: 'sortable-ghost',
        chosenClass: 'sortable-chosen',
        forceFallback: true,
        delay: 200,
        delayOnTouchOnly: true,
        touchStartThreshold: 10,
        scroll: true,
        scrollSensitivity: 50,
        scrollSpeed: 15,
        onEnd: function (evt) {
            // ★★★ ПОЛУЧАЕМ НОВЫЙ ПОРЯДОК ИЗ SORTABLE ★★★
            const newOrder = this.toArray();

            // ★★★ ПЕРЕСТРАИВАЕМ МАССИВ СОГЛАСНО НОВОМУ ПОРЯДКУ ★★★
            const oldExercises = [...editExercises];
            editExercises = newOrder
                .map((id) => {
                    const index = parseInt(id);
                    return oldExercises[index];
                })
                .filter((ex) => ex !== undefined);

            // ★★★ ОБНОВЛЯЕМ data-index У ВСЕХ ЭЛЕМЕНТОВ ★★★
            const items = container.querySelectorAll('.edit-exercise-item');
            items.forEach((item, index) => {
                item.dataset.index = index;
                const editBtn = item.querySelector('.edit-btn');
                if (editBtn) {
                    editBtn.setAttribute('onclick', `openEditExerciseModal(${index})`);
                }
                const deleteBtn = item.querySelector('.delete-btn');
                if (deleteBtn) {
                    deleteBtn.setAttribute('onclick', `removeEditExercise(${index})`);
                }
            });

            saveEditExercisesState();
        }
    });
}

function destroyEditSortable() {
    if (editSortableInstance) {
        editSortableInstance.destroy();
        editSortableInstance = null;
    }
}

function reinitEditSortable() {
    destroyEditSortable();
    setTimeout(initEditSortable, 50);
}

function renderEditExercisesSilent() {
    const container = document.getElementById('editExercisesContainer');
    if (!container) return;

    const validExercises = editExercises.filter((ex) => ex !== null && ex !== undefined);
    if (validExercises.length !== editExercises.length) {
        editExercises = validExercises;
        saveEditExercisesState();
    }

    const maxExercises = getMaxExercisesForLevel(editLevel, editIsCustom);
    const currentCount = editExercises.length;

    let headerHtml = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0rem; padding:0 0.2rem;">
            <span class="section-title">Упражнения</span>
            <span class="section-title0-10">${escapeHtml(currentCount)}/${escapeHtml(maxExercises)}</span>
        </div>
    `;

    if (editExercises.length === 0) {
        container.innerHTML =
            headerHtml +
            `<div class="empty-state"><span class="empty-icon">📋</span><h3 class="empty-title">Нет упражнений</h3><p class="empty-text">Добавьте свое первое упражнение!</p></div>`;
        destroyEditSortable();
        return;
    }

    const exercisesHtml = editExercises
        .map((ex, index) => {
            const icon = ex.icon || getExerciseIcon(ex.name);
            let detailsText = `${formatSets(ex.sets, true)} × ${formatReps(ex.reps, true)}`;
            if (hasWeight(ex)) detailsText += ` · ${ex.weight} кг`;
            return `
            <div class="edit-exercise-item" data-index="${escapeHtml(index)}" data-id="${escapeHtml(index)}" style="cursor: grab; border: 2px dashed transparent;">
                <div class="edit-drag-handle" touch-action="none"><span>☰</span></div>
                <div class="item-icon">
                    ${icon ? `<img src="images/${escapeHtml(icon)}.png" class="edit-exercise-icon">` : ''}
                </div>
                <div class="edit-exercise-info">
                    <h4 class="edit-exercise-name">${escapeHtml(ex.name)}</h4>
                    <p class="edit-exercise-details">${escapeHtml(detailsText)}</p>
                </div>
                <div class="edit-exercise-actions">
                    <button class="edit-btn" onclick="openEditExerciseModal(${escapeHtml(index)})"><i class="fa-regular fa-pen-to-square"></i></button>
                    <button class="delete-btn" onclick="removeEditExercise(${escapeHtml(index)})"><i class="fa-regular fa-trash-can"></i></button>
                </div>
            </div>
        `;
        })
        .join('');

    container.innerHTML = headerHtml + exercisesHtml;
}

// Ключ для сохранения порядка упражнений
const EXERCISES_ORDER_KEY = 'sportapp_exercises_order';

// Сохранить порядок упражнений
function saveExercisesOrder(workoutId, order) {
    const allOrders = JSON.parse(localStorage.getItem(EXERCISES_ORDER_KEY) || '{}');
    allOrders[workoutId] = order;
    localStorage.setItem(EXERCISES_ORDER_KEY, JSON.stringify(allOrders));
}

// Загрузить порядок упражнений
function loadExercisesOrder(workoutId) {
    const allOrders = JSON.parse(localStorage.getItem(EXERCISES_ORDER_KEY) || '{}');
    return allOrders[workoutId] || null;
}

// Применить сохранённый порядок к массиву упражнений
function applySavedOrder(exercises, workoutId) {
    const savedOrder = loadExercisesOrder(workoutId);
    if (!savedOrder || savedOrder.length === 0) return exercises;
    if (savedOrder.length !== exercises.length) return exercises;

    const exerciseMap = {};
    exercises.forEach((ex, index) => {
        exerciseMap[index] = ex;
    });

    const reordered = [];
    savedOrder.forEach((oldIndex) => {
        if (exerciseMap[oldIndex] !== undefined) {
            reordered.push(exerciseMap[oldIndex]);
        }
    });

    if (reordered.length !== exercises.length) {
        exercises.forEach((ex, index) => {
            if (!savedOrder.includes(index)) {
                reordered.push(ex);
            }
        });
    }

    return reordered;
}

function renderEditExercises() {
    renderEditExercisesSilent();
    if (editExercises.length > 1) {
        setTimeout(() => {
            destroyEditSortable();
            setTimeout(initEditSortable, 50);
        }, 50);
    } else {
        destroyEditSortable();
    }
}

function saveEditExercisesState() {
    if (editIsCustom || editWorkoutId === 'new') {
        const nameInput = document.getElementById('editWorkoutName');
        if (nameInput) localStorage.setItem('temp_edit_name', nameInput.value);
        localStorage.setItem('temp_edit_exercises', JSON.stringify(editExercises));
        localStorage.setItem('temp_edit_category', editCategory);
        localStorage.setItem('temp_edit_level', editLevel);
        localStorage.setItem('temp_edit_isCustom', editIsCustom);
        localStorage.setItem('temp_edit_id', editWorkoutId || '');
    } else {
        saveExercisesData();
    }
}

// =================== УПРАВЛЕНИЕ УПРАЖНЕНИЯМИ В РЕДАКТИРОВАНИИ ===================

function openEditExerciseModal(index) {
    if (index === undefined || index === null || !editExercises[index]) {
        showToast('⚠️ Упражнение не найдено');
        return;
    }
    openUniversalExerciseModal('edit', 'edit', index, editExercises, function (index, exercise) {
        editExercises[index] = exercise;
        renderEditExercises();
        saveEditExercisesState();
    });
}
window.openEditExerciseModal = openEditExerciseModal;

window.addEditExercise = function () {
    const maxExercises = getMaxExercisesForLevel(editLevel, editIsCustom);
    if (editExercises.length >= maxExercises) {
        showToast(`⚠️ Вы достигли максимума упражнений ${maxExercises}!`);
        return;
    }
    editExercises.push({ name: 'Новое упражнение', sets: 3, reps: 12, weight: 0 });
    renderEditExercises();
    openEditExerciseModal(editExercises.length - 1);
};

window.removeEditExercise = function (index) {
    showConfirmModal(
        'Удалить упражнение?',
        'Это действие нельзя отменить.',
        function () {
            editExercises.splice(index, 1);
            renderEditExercises();
            showToast('🗑️ Упражнение удалено');
        },
        'Удалить'
    );
};

// ===================СОХРАНЕНИЕ И ОТМЕНА В РЕДАКТИРОВАНИИ ===================
document.getElementById('saveEditBtn')?.addEventListener('click', function () {
    // ★★★ УНИЧТОЖАЕМ SORTABLE ★★★
    destroyEditSortable();

    if (!preventDoubleClick('saveEditBtn', 2000)) {
        showToast('⏳ Подождите, сохранение уже выполняется...');
        return;
    }

    if (editExercises.length === 0) {
        showToast('⚠️ Добавьте хотя бы одно упражнение');
        return;
    }
    const nameInput = document.getElementById('editWorkoutName');
    const title = nameInput ? nameInput.value.trim() : editCategory || 'Моя тренировка';
    if (!title) {
        showToast('⚠️ Введите название тренировки');
        return;
    }
    const selectedIcon = document.querySelector('#createExerciseIconPicker .icon-option-active');
    let icon = selectedIcon && selectedIcon.dataset.icon ? selectedIcon.dataset.icon : null;
    if (!icon) {
        const firstIcon = document.querySelector('#createExerciseIconPicker .icon-option');
        if (firstIcon && firstIcon.dataset.icon) icon = firstIcon.dataset.icon;
    }

    // ★★★ ПОЛУЧАЕМ РЕЗУЛЬТАТ С ID ★★★
    const result = saveWorkoutData(
        editCategory,
        editLevel,
        editIsCustom,
        editWorkoutId,
        title,
        icon,
        editExercises
    );

    if (result && result.success) {
        isEditingWorkout = false;

        showToast('✅ Тренировка сохранена!');
        localStorage.removeItem('temp_edit_name');
        localStorage.removeItem('temp_edit_exercises');
        localStorage.removeItem('temp_edit_category');
        localStorage.removeItem('temp_edit_level');
        localStorage.removeItem('temp_edit_isCustom');
        localStorage.removeItem('temp_edit_id');
        localStorage.removeItem('temp_edit_icon');
        localStorage.removeItem('temp_edit_rest_time');

        // ★★★ ИСПОЛЬЗУЕМ ID ИЗ РЕЗУЛЬТАТА ★★★
        if (editIsCustom || editWorkoutId === 'new') {
            const id = result.id;
            if (id) {
                const workout = getWorkoutById(id);
                if (workout) {
                    // ★★★ ОБНОВЛЯЕМ ГЛОБАЛЬНЫЕ ПЕРЕМЕННЫЕ ПЕРЕД ПЕРЕХОДОМ ★★★
                    currentCategory = workout.title;
                    currentIsCustom = true;
                    currentWorkoutId = id;
                    currentLevel = editLevel;

                    window.navigateTo('workout-detail', {
                        category: workout.title,
                        isCustom: true,
                        id: id,
                        level: editLevel
                    });
                    return;
                }
            }
            // Fallback
            window.navigateTo('workouts');
            return;
        }
        window.navigateTo('workout-detail', { category: editCategory, level: editLevel, parentCategory: '' });
    }
});

document.getElementById('cancelEditBtn')?.addEventListener('click', function () {
    // ★★★ УНИЧТОЖАЕМ SORTABLE ★★★
    destroyEditSortable();

    isEditingWorkout = false;

    localStorage.removeItem('temp_edit_name');
    localStorage.removeItem('temp_edit_exercises');
    localStorage.removeItem('temp_edit_category');
    localStorage.removeItem('temp_edit_level');
    localStorage.removeItem('temp_edit_isCustom');
    localStorage.removeItem('temp_edit_id');
    localStorage.removeItem('temp_edit_icon');
    localStorage.removeItem('temp_edit_rest_time');

    if (editIsCustom || editWorkoutId === 'new') {
        const id = editWorkoutId === 'new' ? null : editWorkoutId;
        if (id) {
            const workout = getWorkoutById(id);
            if (workout) {
                window.navigateTo('workout-detail', { category: workout.title, isCustom: true, id: id });
                return;
            }
        }
        window.navigateTo('workouts');
    } else {
        window.navigateTo('workout-detail', { category: editCategory, level: editLevel, parentCategory: '' });
    }
});

// ===================СБРОС ТРЕНИРОВКИ ===================
function resetWorkout() {
    if (!editCategory || editIsCustom) {
        showToast('⚠️ Эта функция только для готовых тренировок');
        return;
    }

    const oldModal = document.getElementById('resetConfirmModal');
    if (oldModal) oldModal.remove();

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'resetConfirmModal';
    overlay.innerHTML = `
        <div class="modal-content" style="max-width:420px; width:95%;">
            <div class="modal-title">Сбросить тренировку?</div>
            <p style="color:var(--slate); font-size:0.95rem; margin:0.5rem 0 1.5rem 0; text-align:center;">Тренировка вернется к исходному виду.</p>
            <div style="display:flex; gap:0.5rem;">
                <button class="btn btn-danger" id="resetConfirmYes" style="flex:1;">
                    Сбросить
                </button>
                <button class="btn btn-primary" id="resetConfirmNo" style="flex:1;">
                    Отмена
                </button>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);
    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.classList.add('modal-overlay-visible');

    document.getElementById('resetConfirmYes').addEventListener('click', function () {
        closeModal('resetConfirmModal');

        destroyEditSortable();

        const category = editCategory;
        const level = editLevel || '1 LVL';
        let parentCategory = null;
        for (const parent in exercisesDataDefault) {
            if (exercisesDataDefault[parent] && exercisesDataDefault[parent][category]) {
                parentCategory = parent;
                break;
            }
        }
        if (parentCategory) {
            const defaultExercises = exercisesDataDefault[parentCategory][category][level];
            if (defaultExercises) {
                editExercises = JSON.parse(JSON.stringify(defaultExercises));
                const nameInput = document.getElementById('editWorkoutName');
                if (nameInput) nameInput.value = category + ' ' + level;
                renderEditExercises();
                showToast('✅ Тренировка сброшена');
                return;
            }
        }
        if (exercisesDataDefault[category] && exercisesDataDefault[category][level]) {
            const defaultExercises = exercisesDataDefault[category][level];
            if (defaultExercises) {
                editExercises = JSON.parse(JSON.stringify(defaultExercises));
                const nameInput = document.getElementById('editWorkoutName');
                if (nameInput) nameInput.value = category + ' ' + level;
                renderEditExercises();
                showToast('✅ Тренировка сброшена');
                return;
            }
        }
        showToast('❌ Не удалось найти исходные данные для этой тренировки');
    });

    document.getElementById('resetConfirmNo').addEventListener('click', function () {
        closeModal('resetConfirmModal');
    });
}
