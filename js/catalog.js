// ===================СОХРАНЕНИЕ ДАННЫХ В localStorage ===================
const exercisesDataDefault = JSON.parse(JSON.stringify(exercisesData));
const STORAGE_KEY = 'sportapp_exercisesData';

function loadExercisesData() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            const morning = parsed['Фитнес']?.['Зарядка'];
            if (morning && typeof morning === 'object') {
                for (const level of Object.values(morning)) {
                    const exercises = Array.isArray(level) ? level : level?._exercises;
                    if (!Array.isArray(exercises)) continue;
                    for (const exercise of exercises) {
                        const updated = MORNING_EXERCISES.find((item) => item.name === exercise?.name);
                        if (updated && exercise.images?.[0]?.startsWith('images/exercises/FullBody/')) {
                            exercise.images = updated.images;
                            exercise.description = updated.description;
                        }
                    }
                }
                parsed['Фитнес']['Зарядка'] = { ...exercisesData['Фитнес']['Зарядка'], ...morning };
            }
            for (const category in parsed) {
                if (exercisesData[category]) {
                    for (const level in parsed[category]) {
                        exercisesData[category][level] = parsed[category][level];
                    }
                } else {
                    exercisesData[category] = parsed[category];
                }
            }
        } catch (e) {
            console.warn('Ошибка загрузки данных тренировок:', e);
        }
    }
}

function saveExercisesData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(exercisesData));
}

loadExercisesData();

// =================== ВСЕ УПРАЖНЕНИЯ ДЛЯ СПИСКА ===================
function getAllExercises() {
    // ★★★ ИСПОЛЬЗУЕМ ОТДЕЛЬНЫЙ КАТАЛОГ ★★★
    if (typeof EXERCISES_CATALOG === 'undefined') {
        console.warn('EXERCISES_CATALOG не найден, используем пустой список');
        return [];
    }

    // Маппинг категорий на иконки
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
        'Мужская сила': 'men',
        'Женское счастье': 'woman'
    };

    return EXERCISES_CATALOG.map((ex) => ({
        ...ex,
        // Если у упражнения нет icon - берём по категории
        icon: ex.icon || categoryIconMap[ex.category] || null,
        category: ex.category || 'Без категории',
        level: ex.level || '1 LVL'
    }));
}

let allExercisesList = [];
let currentCategoryFilter = 'all';
let currentSearchQuery = '';

function openExerciseList() {
    closeModal('addExerciseModal');

    // ★★★ СОХРАНЯЕМ НАЗВАНИЕ ПЕРЕД УХОДОМ ★★★
    if (editIsCustom || editWorkoutId === 'new') {
        const nameInput = document.getElementById('editWorkoutName');
        if (nameInput) {
            localStorage.setItem('temp_edit_name', nameInput.value);
        }
        localStorage.setItem('temp_edit_exercises', JSON.stringify(editExercises));
        localStorage.setItem('temp_edit_category', editCategory);
        localStorage.setItem('temp_edit_level', editLevel);
        localStorage.setItem('temp_edit_isCustom', editIsCustom);
        localStorage.setItem('temp_edit_id', editWorkoutId || '');
        const selectedIcon = document.querySelector('#createExerciseIconPicker .icon-option-active');
        if (selectedIcon) localStorage.setItem('temp_edit_icon', selectedIcon.dataset.icon);
    }

    allExercisesList = getAllExercises();
    currentCategoryFilter = 'all';
    currentSearchQuery = '';
    document.getElementById('exerciseSearchInput').value = '';
    window.navigateTo('exercise-list');
}

// ===================РЕНДЕР СТРАНИЦЫ СПИСКА УПРАЖНЕНИЙ ===================
function renderExerciseListPage() {
    const premium = hasPremium();

    // ★ Обновляем активное состояние + подсветку премиума
    document.querySelectorAll('#exerciseCategoryFilter .icon-option').forEach((el) => {
        el.classList.toggle('icon-option-active', el.dataset.category === currentCategoryFilter);

        // ★ Помечаем премиум-категории классом locked, если нет премиума
        if (el.classList.contains('icon-option-premium')) {
            el.classList.toggle('locked', !premium);
        }
    });

    // ★ Обработчик клика
    document.querySelectorAll('#exerciseCategoryFilter .icon-option').forEach((el) => {
        el.onclick = function () {
            document
                .querySelectorAll('#exerciseCategoryFilter .icon-option')
                .forEach((e) => e.classList.remove('icon-option-active'));
            this.classList.add('icon-option-active');
            currentCategoryFilter = this.dataset.category;
            renderExerciseListPageContent();
        };
    });

    // ★★★ НАСТРАИВАЕМ ПОИСК УПРАЖНЕНИЙ ★★★
    const searchInput = document.getElementById('exerciseSearchInput');
    const searchBtn = document.getElementById('searchExerciseBtn');

    if (searchBtn) {
        searchBtn.onclick = function () {
            currentSearchQuery = searchInput.value.trim().toLowerCase();
            renderExerciseListPageContent();
        };
    }

    if (searchInput) {
        searchInput.oninput = function () {
            currentSearchQuery = this.value.trim().toLowerCase();
            renderExerciseListPageContent();
        };
    }

    renderExerciseListPageContent();
}

function goBackToEditWorkout() {
    // ★★★ СОХРАНЯЕМ ВСЁ ПЕРЕД ВОЗВРАТОМ ★★★
    if (editIsCustom || editWorkoutId === 'new') {
        const nameInput = document.getElementById('editWorkoutName');
        if (nameInput) {
            localStorage.setItem('temp_edit_name', nameInput.value);
        }
        localStorage.setItem('temp_edit_exercises', JSON.stringify(editExercises));
        localStorage.setItem('temp_edit_category', editCategory);
        localStorage.setItem('temp_edit_level', editLevel);
        localStorage.setItem('temp_edit_isCustom', editIsCustom);
        localStorage.setItem('temp_edit_id', editWorkoutId || '');
        const selectedIcon = document.querySelector('#createExerciseIconPicker .icon-option-active');
        if (selectedIcon) localStorage.setItem('temp_edit_icon', selectedIcon.dataset.icon);
    }

    window.navigateTo('workout-edit', {
        category: editCategory,
        isCustom: editIsCustom,
        id: editWorkoutId,
        level: editLevel,
        exercises: editExercises
    });
}

function renderExerciseListPageContent() {
    const container = document.getElementById('exerciseListContainer');
    const searchQuery = currentSearchQuery.toLowerCase();
    let filtered = allExercisesList;

    // Фильтр по категории
    if (currentCategoryFilter !== 'all') {
        filtered = filtered.filter((ex) => ex.category === currentCategoryFilter);
    }

    // Поиск по названию
    if (searchQuery) {
        filtered = filtered.filter((ex) => exerciseMatchesSearch(ex, searchQuery));
    }

    // ★★★ ФИЛЬТРУЕМ PREMIUM УПРАЖНЕНИЯ ★★★
    const premiumCategories = ['Кроссфит', 'Мужская сила', 'Женское счастье', 'ГТО'];
    const hasPremiumAccess = hasPremium(); // ← проверяем актуальный статус

    // Keep category filtering and equipment variants, but show one card per movement.
    const uniqueExercises = new Map();
    for (const exercise of filtered) {
        const key = JSON.stringify([exerciseNameKey(exercise.name), exercise.equipment || 'none']);
        const existing = uniqueExercises.get(key);
        if (
            !existing ||
            (premiumCategories.includes(existing.category) && !premiumCategories.includes(exercise.category))
        ) {
            uniqueExercises.set(key, exercise);
        }
    }
    filtered = [...uniqueExercises.values()];

    filtered.sort((a, b) => a.name.localeCompare(b.name));

    if (filtered.length === 0) {
        let message = 'Упражнения не найдены';
        if (
            !hasPremiumAccess &&
            currentCategoryFilter !== 'all' &&
            premiumCategories.includes(currentCategoryFilter)
        ) {
            message = 'Купите PREMIUM, чтобы открыть их!';
        }
        container.innerHTML = `<div class="empty-state"><span class="empty-icon">📋</span><h3 class="empty-title">${escapeHtml(message)}</h3><p class="empty-text">По вашему запросу ничего не нашлось.</p></div>`;
        return;
    }

    container.innerHTML = filtered
        .map((ex) => {
            const icon = ex.icon || getExerciseIcon(ex.name);
            const isPremium = premiumCategories.includes(ex.category);
            const disabled = isPremium && !hasPremiumAccess;

            let detailsText = `${formatSets(ex.sets)} × ${formatReps(ex.reps)}`;
            if (hasWeight(ex) && ex.weight > 0) {
                detailsText += ` · ${ex.weight} кг`;
            }

            return `<div class="item-card exercise-list-card ${escapeHtml(disabled ? 'premium-locked' : '')}"
                 onclick="${escapeHtml(disabled ? 'openPremiumModal()' : `addExerciseFromList(${JSON.stringify(String(ex.name))}, ${Number(ex.sets)}, ${JSON.stringify(String(ex.reps))})`)}">
        <div class="item-icon">
            ${icon ? `<img src="images/${escapeHtml(icon)}.png">` : ''}
        </div>
        <div class="item-info">
            <h3 class="item-title">${escapeHtml(ex.name)}</h3>
            <p class="item-desc">${escapeHtml(detailsText)}</p>
        </div>
        ${disabled ? '<span class="premium-badge">PR</span>' : ''}
        <button class="item-action"><i class="fa-solid fa-chevron-right"></i></button>
    </div>`;
        })
        .join('');
}

// ===================ДОБАВЛЕНИЕ УПРАЖНЕНИЯ ===================
function openAddExerciseModal() {
    const maxExercises = getMaxExercisesForLevel(editLevel, editIsCustom);
    if (editExercises.length >= maxExercises) {
        showToast(`⚠️ Вы достигли максимума упражнений ${maxExercises}!`);
        return;
    }

    // ★★★ СОХРАНЯЕМ СОСТОЯНИЕ ПЕРЕД ОТКРЫТИЕМ МОДАЛКИ ★★★
    if (editIsCustom || editWorkoutId === 'new') {
        const nameInput = document.getElementById('editWorkoutName');
        if (nameInput) {
            localStorage.setItem('temp_edit_name', nameInput.value);
        }
        localStorage.setItem('temp_edit_exercises', JSON.stringify(editExercises));
        localStorage.setItem('temp_edit_category', editCategory);
        localStorage.setItem('temp_edit_level', editLevel);
        localStorage.setItem('temp_edit_isCustom', editIsCustom);
        localStorage.setItem('temp_edit_id', editWorkoutId || '');
        const selectedIcon = document.querySelector('#createExerciseIconPicker .icon-option-active');
        if (selectedIcon) localStorage.setItem('temp_edit_icon', selectedIcon.dataset.icon);
    }

    openModal('addExerciseModal');
}

function closeAddExerciseModal() {
    closeModal('addExerciseModal');
}

// ===================ДОБАВЛЕНИЕ УПРАЖНЕНИЯ ИЗ СПИСКА ===================
function addExerciseFromList(name, sets, reps) {
    const repsStr = String(reps || '');
    const isSeconds = repsStr.includes('сек') || repsStr.includes('с') || repsStr.includes('Секунд');
    const repsValue = parseInt(repsStr.replace(/[^0-9.]/g, '')) || 0;
    const repsDisplay = isSeconds ? `${repsValue} секунд` : `${repsValue}`;

    let icon = null;
    let weight = 0;
    let images = []; // ← ДОБАВЛЯЕМ ПЕРЕМЕННУЮ ДЛЯ ВЕСА

    if (typeof EXERCISES_CATALOG !== 'undefined') {
        const found = findCatalogExercise(name);
        if (found) images = Array.isArray(found.images) ? [...found.images] : [];
        if (found && found.icon) {
            icon = found.icon;
            weight = found.weight || 0; // ← ПОЛУЧАЕМ ВЕС ИЗ КАТАЛОГА
        } else if (found && found.category) {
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
                'Мужская сила': 'men',
                'Женское счастье': 'woman'
            };
            icon = categoryIconMap[found.category] || null;
            weight = found.weight || 0; // ← ПОЛУЧАЕМ ВЕС ИЗ КАТАЛОГА
        }
    }

    // ★★★ ДОБАВЛЯЕМ ВЕС В УПРАЖНЕНИЕ ★★★
    editExercises.push({
        name: name,
        sets: parseInt(sets) || 3,
        reps: repsDisplay,
        icon: icon,
        weight: weight,
        images: images // Пути к фотографиям из каталога
    });

    showToast('✅ Упражнение добавлено');

    if (editIsCustom || editWorkoutId === 'new') {
        const nameInput = document.getElementById('editWorkoutName');
        if (nameInput) localStorage.setItem('temp_edit_name', nameInput.value);
        localStorage.setItem('temp_edit_exercises', JSON.stringify(editExercises));
        localStorage.setItem('temp_edit_category', editCategory);
        localStorage.setItem('temp_edit_level', editLevel);
        localStorage.setItem('temp_edit_isCustom', editIsCustom);
        localStorage.setItem('temp_edit_id', editWorkoutId || '');

        const selectedIcon = document.querySelector('#createExerciseIconPicker .icon-option-active');
        const iconToSave = selectedIcon
            ? selectedIcon.dataset.icon
            : localStorage.getItem('temp_edit_icon') || null;
        localStorage.setItem('temp_edit_icon', iconToSave);
    }

    window.navigateTo('workout-edit', {
        category: editCategory,
        isCustom: editIsCustom,
        id: editWorkoutId,
        level: editLevel,
        exercises: editExercises
    });
}
// =================== ДОСТИЖЕНИЯ ===================

// =================== ХЕЛПЕР: РОДИТЕЛЬСКАЯ КАТЕГОРИЯ ПО ИКОНКЕ ===================
const ICON_TO_PARENT = {
    // Силовые
    bodybuilding: 'strength',
    shoulder: 'strength',
    press: 'strength',
    breast: 'strength',
    back: 'strength',
    legs: 'strength',
    WholeBody: 'strength',
    // Фитнес
    cardio: 'fitness',
    stretching: 'fitness',
    charging: 'fitness',
    Pilates: 'fitness',
    'stretching-back': 'fitness',
    // Особые (считаем premium, не попадают в силовые/фитнес)
    crossfit: 'premium',
    men: 'premium',
    woman: 'premium'
};

function getParentCategory(icon) {
    if (!icon) return null;
    return ICON_TO_PARENT[icon] || null;
}

// ★★★ СОХРАНЕНИЕ ВЕСА В ИСХОДНЫЕ ДАННЫЕ ★★★
function saveExerciseWeightToSource(index, newWeight) {
    const workoutTitle = sessionWorkoutTitle || '';
    const cleanTitle = workoutTitle.replace(' (совместно)', '');

    let saved = false;

    // 1. Проверяем личные тренировки
    const allWorkouts = getMyWorkouts();
    for (const workout of allWorkouts) {
        if (workout.title === cleanTitle) {
            if (workout.exercises && workout.exercises[index]) {
                workout.exercises[index].weight = newWeight;
                saveMyWorkouts(allWorkouts);
                saved = true;
                break;
            }
        }
    }

    // 2. Если не нашли в личных — ищем в готовых
    if (!saved) {
        for (const parent in exercisesData) {
            if (typeof exercisesData[parent] === 'object') {
                for (const category in exercisesData[parent]) {
                    if (typeof exercisesData[parent][category] === 'object') {
                        for (const level in exercisesData[parent][category]) {
                            if (level === '_premium') continue;
                            const levelData = exercisesData[parent][category][level];
                            let exercisesArray = null;
                            let titleFromData = '';

                            if (Array.isArray(levelData)) {
                                exercisesArray = levelData;
                                titleFromData = category + ' ' + level;
                            } else if (levelData && typeof levelData === 'object' && levelData._exercises) {
                                exercisesArray = levelData._exercises;
                                titleFromData = levelData._title || category + ' ' + level;
                            }

                            if (exercisesArray && exercisesArray[index]) {
                                if (titleFromData === cleanTitle || category === cleanTitle) {
                                    exercisesArray[index].weight = newWeight;
                                    saveExercisesData();
                                    saved = true;
                                    break;
                                }
                            }
                        }
                        if (saved) break;
                    }
                    if (saved) break;
                }
                if (saved) break;
            }
        }
    }
}

// =================== УНИВЕРСАЛЬНАЯ МОДАЛКА УПРАЖНЕНИЯ ===================

// Состояние модалки
let universalModalState = {
    mode: 'create', // 'create' | 'edit'
    source: 'edit', // 'edit' | 'session'
    index: null,
    exercises: null,
    callback: null
};

function openUniversalExerciseModal(
    mode = 'create',
    source = 'edit',
    index = null,
    exercises = null,
    callback = null
) {
    const modal = document.getElementById('exerciseUniversalModal');
    if (!modal) return;

    // Сохраняем состояние
    universalModalState.mode = mode;
    universalModalState.source = source;
    universalModalState.index = index;
    universalModalState.exercises = exercises;
    universalModalState.callback = callback;

    // ★★★ ПОКАЗЫВАЕМ/СКРЫВАЕМ БЛОК ВЫБОРА ЗНАЧКА ★★★
    const iconPickerBlock = document.getElementById('universalIconPickerBlock');
    if (iconPickerBlock) {
        iconPickerBlock.style.display = source === 'session' ? 'none' : 'block';
    }

    // ★★★ ВСЕГДА ПОКАЗЫВАЕМ ВЕС ★★★
    const weightGroup = document.getElementById('universalWeightGroup');
    if (weightGroup) {
        weightGroup.style.display = 'block';
    }

    // Устанавливаем заголовок
    const title = document.getElementById('exerciseUniversalTitle');
    if (title) {
        title.textContent = mode === 'create' ? 'СОЗДАТЬ УПРАЖНЕНИЕ' : 'РЕДАКТИРОВАТЬ УПРАЖНЕНИЕ';
    }

    // Очищаем ошибки
    document.querySelectorAll('#exerciseUniversalModal input').forEach((inp) => inp.classList.remove('error'));

    // Если редактируем — заполняем поля
    if (mode === 'edit' && index !== null && exercises && exercises[index]) {
        const ex = exercises[index];
        document.getElementById('exerciseUniversalName').value = ex.name || '';
        document.getElementById('exerciseUniversalSets').value = ex.sets || 3;

        const repsStr = String(ex.reps || '');
        const isSeconds = isTimeBased(repsStr);
        let repsValue = parseInt(repsStr.replace(/[^0-9.]/g, '')) || 12;
        if (isNaN(repsValue) || repsValue < 1) repsValue = 12;
        if (repsValue > 60) repsValue = 60;
        document.getElementById('exerciseUniversalReps').value = repsValue;

        // ★★★ УСТАНАВЛИВАЕМ ВЕС ★★★
        const weightDisplay = document.getElementById('exerciseUniversalWeightDisplay');
        if (weightDisplay) {
            weightDisplay.textContent = (ex.weight || 0) + ' кг';
        }

        // ★★★ ВОССТАНАВЛИВАЕМ ЗНАЧОК (ЕСЛИ ЕСТЬ) ★★★
        if (source !== 'session' && ex.icon) {
            document.querySelectorAll('#universalIconPicker .icon-option').forEach((el) => {
                el.classList.toggle('icon-option-active', el.dataset.icon === ex.icon);
            });
        }

        // Устанавливаем тип
        setExerciseTypeUniversal(isSeconds ? 'seconds' : 'reps');
    } else {
        // Создание — сбрасываем поля
        document.getElementById('exerciseUniversalName').value = '';
        document.getElementById('exerciseUniversalSets').value = 3;
        document.getElementById('exerciseUniversalReps').value = 12;
        document.getElementById('exerciseUniversalWeightDisplay').textContent = '0 кг';
        setExerciseTypeUniversal('reps');

        // ★★★ ВЫБИРАЕМ ЗНАЧОК ПО УМОЛЧАНИЮ ★★★
        if (source !== 'session') {
            const defaultIcon = 'bodybuilding';
            document.querySelectorAll('#universalIconPicker .icon-option').forEach((el) => {
                el.classList.toggle('icon-option-active', el.dataset.icon === defaultIcon);
            });
        }
    }

    // Показываем модалку
    openModal('exerciseUniversalModal');
}
window.openUniversalExerciseModal = openUniversalExerciseModal;

// Закрыть универсальную модалку
function closeUniversalExerciseModal() {
    closeModal('exerciseUniversalModal');
    universalModalState = { mode: 'create', source: 'edit', index: null, exercises: null, callback: null };
}
window.closeUniversalExerciseModal = closeUniversalExerciseModal;

// ★★★ КОРРЕКТИРОВКА ВЕСА ★★★
function adjustUniversalWeight(delta) {
    const display = document.getElementById('exerciseUniversalWeightDisplay');
    let val = parseFloat(display.textContent.replace(' кг', '')) || 0;
    val = val + delta;
    if (val < 0) val = 0;
    if (val > 100) val = 100;
    display.textContent = val + ' кг';
}

// Переключить тип (повторения / секунды)
function toggleExerciseTypeUniversal(type) {
    const label = document.getElementById('exerciseUniversalRepsLabel');
    if (label) {
        label.textContent = type === 'seconds' ? 'Секунды' : 'Повторения';
    }

    // Обновляем активную кнопку
    document.querySelectorAll('#exerciseUniversalModal .toggle-btn').forEach((btn) => {
        btn.classList.toggle('toggle-btn-active', btn.dataset.type === type);
        if (btn.dataset.type === type) {
            btn.style.background = 'var(--white)';
            btn.style.color = 'var(--slate)';
        } else {
            btn.style.background = 'transparent';
            btn.style.color = 'var(--slate)';
        }
    });
}

// Установить тип без обновления UI кнопок (для загрузки данных)
function setExerciseTypeUniversal(type) {
    const label = document.getElementById('exerciseUniversalRepsLabel');
    if (label) {
        label.textContent = type === 'seconds' ? 'Секунды' : 'Повторения';
    }

    document.querySelectorAll('#exerciseUniversalModal .toggle-btn').forEach((btn) => {
        const isActive = btn.dataset.type === type;
        btn.classList.toggle('toggle-btn-active', isActive);
        if (isActive) {
            btn.style.background = 'var(--white)';
            btn.style.color = 'var(--slate)';
        } else {
            btn.style.background = 'transparent';
            btn.style.color = 'var(--slate)';
        }
    });
}

// ★★★ ВЫБОР ЗНАЧКА ★★★
document.querySelectorAll('#universalIconPicker .icon-option').forEach((el) => {
    el.addEventListener('click', function () {
        document
            .querySelectorAll('#universalIconPicker .icon-option')
            .forEach((e) => e.classList.remove('icon-option-active'));
        this.classList.add('icon-option-active');
    });
});

// Сохранить упражнение из универсальной модалки
document.getElementById('exerciseUniversalSaveBtn')?.addEventListener('click', function () {
    const name = document.getElementById('exerciseUniversalName').value.trim();
    const sets = document.getElementById('exerciseUniversalSets').value.trim();
    const reps = document.getElementById('exerciseUniversalReps').value.trim();
    const weightDisplay = document.getElementById('exerciseUniversalWeightDisplay');
    let weight = parseFloat(weightDisplay.textContent.replace(' кг', '')) || 0;

    const nameInput = document.getElementById('exerciseUniversalName');
    const setsInput = document.getElementById('exerciseUniversalSets');
    const repsInput = document.getElementById('exerciseUniversalReps');

    [nameInput, setsInput, repsInput].forEach((inp) => inp.classList.remove('error'));

    let hasError = false;
    let errorMessage = '';

    if (!name) {
        nameInput.classList.add('error');
        hasError = true;
        errorMessage = 'Введите название упражнения';
    }
    if (!sets || parseInt(sets) < 1 || parseInt(sets) > 5) {
        setsInput.classList.add('error');
        hasError = true;
        if (!errorMessage) errorMessage = 'Подходы должны быть от 1 до 5';
    }
    if (!reps || parseInt(reps) < 1 || parseInt(reps) > 60) {
        repsInput.classList.add('error');
        hasError = true;
        if (!errorMessage) errorMessage = 'Повторения должны быть от 1 до 60';
    }

    if (hasError) {
        showToast('⚠️ ' + errorMessage);
        return;
    }

    // Определяем тип
    const activeBtn = document.querySelector('#exerciseUniversalModal .toggle-btn-active');
    const isSeconds = activeBtn ? activeBtn.dataset.type === 'seconds' : false;
    const repsDisplay = isSeconds ? `${reps} секунд` : `${reps}`;

    // ★★★ ПОЛУЧАЕМ ВЫБРАННЫЙ ЗНАЧОК (ЕСЛИ БЛОК ВИДЕН) ★★★
    let icon = null;
    const iconPickerBlock = document.getElementById('universalIconPickerBlock');
    if (iconPickerBlock && iconPickerBlock.style.display !== 'none') {
        const selectedIcon = document.querySelector('#universalIconPicker .icon-option-active');
        if (selectedIcon) {
            icon = selectedIcon.dataset.icon;
        }
    }

    // Создаём объект упражнения
    const exercise = {
        name: name,
        sets: parseInt(sets),
        reps: repsDisplay,
        weight: weight
    };

    // Добавляем иконку, если она есть
    if (icon) {
        exercise.icon = icon;
    }

    // ★★★ СОХРАНЯЕМ В ЗАВИСИМОСТИ ОТ РЕЖИМА ★★★
    if (
        universalModalState.mode === 'edit' &&
        universalModalState.index !== null &&
        universalModalState.exercises
    ) {
        // Редактирование
        universalModalState.exercises[universalModalState.index] = exercise;

        // ★★★ ЕСЛИ ИЗ СЕССИИ — СОХРАНЯЕМ В ИСХОДНЫЙ ИСТОЧНИК ★★★
        if (universalModalState.source === 'session') {
            saveExerciseToSource(universalModalState.index, exercise);
        }

        // Если есть колбэк — вызываем
        if (typeof universalModalState.callback === 'function') {
            universalModalState.callback(universalModalState.index, exercise);
        }

        showToast('✅ Упражнение обновлено');
    } else {
        // Создание
        if (universalModalState.exercises) {
            universalModalState.exercises.push(exercise);
        }

        // Если есть колбэк — вызываем
        if (typeof universalModalState.callback === 'function') {
            universalModalState.callback(null, exercise);
        }

        showToast('✅ Упражнение создано');
    }

    closeUniversalExerciseModal();
});

// Отмена в универсальной модалке
document.getElementById('exerciseUniversalCancelBtn')?.addEventListener('click', function () {
    closeUniversalExerciseModal();
});

// Открыть модалку для создания упражнения (из редактирования тренировки)
function openCreateExerciseModal() {
    // Используем editExercises как массив
    openUniversalExerciseModal('create', 'edit', null, editExercises, function (index, exercise) {
        // После создания обновляем UI
        renderEditExercises();
        // Сохраняем в localStorage
        if (editIsCustom || editWorkoutId === 'new') {
            const nameInput = document.getElementById('editWorkoutName');
            if (nameInput) localStorage.setItem('temp_edit_name', nameInput.value);
            localStorage.setItem('temp_edit_exercises', JSON.stringify(editExercises));
            localStorage.setItem('temp_edit_category', editCategory);
            localStorage.setItem('temp_edit_level', editLevel);
            localStorage.setItem('temp_edit_isCustom', editIsCustom);
            localStorage.setItem('temp_edit_id', editWorkoutId || '');
        }
    });
}

// Открыть модалку для редактирования упражнения (из сессии)
function openSessionEditExerciseModal(index) {
    if (index === undefined || index === null || !sessionExercises || !sessionExercises[index]) {
        showToast('⚠️ Упражнение не найдено');
        return;
    }
    openUniversalExerciseModal('edit', 'session', index, sessionExercises, function (index, exercise) {
        renderSessionExercise();
        renderSessionProgress();

        if (currentSessionId && sessionData) {
            if (sessionData.exercises && sessionData.exercises[index]) {
                sessionData.exercises[index] = { ...exercise };
            }
            if (coopExercises && coopExercises[index]) {
                coopExercises[index] = { ...exercise };
            }
            updateCoopProgress(sessionCompleted.size, false);
        }
        // saveExerciseToSource и showToast уже вызываются в обработчике
        // сохранения openUniversalExerciseModal — дублировать не нужно
    });
}
window.openSessionEditExerciseModal = openSessionEditExerciseModal;

// ★★★ НОВАЯ ФУНКЦИЯ: СОХРАНЕНИЕ УПРАЖНЕНИЯ В ИСХОДНЫЙ ИСТОЧНИК ★★★
function saveExerciseToSource(index, exercise) {
    if (index === undefined || index === null) return;

    const workoutTitle = sessionWorkoutTitle || '';
    const cleanTitle = workoutTitle.replace(' (совместно)', '').trim();

    let saved = false;

    // ★★★ 1. ПРОВЕРЯЕМ ЛИЧНЫЕ ТРЕНИРОВКИ (myCustomWorkouts) ★★★
    const allWorkouts = getMyWorkouts();
    for (const workout of allWorkouts) {
        if (workout.title === cleanTitle) {
            if (workout.exercises && workout.exercises[index]) {
                workout.exercises[index] = { ...exercise };
                saveMyWorkouts(allWorkouts);
                saved = true;

                break;
            }
        }
    }

    // ★★★ 2. ЕСЛИ НЕ НАШЛИ В ЛИЧНЫХ — ИЩЕМ В ГОТОВЫХ (exercisesData) ★★★
    if (!saved) {
        for (const parent in exercisesData) {
            if (typeof exercisesData[parent] === 'object') {
                for (const category in exercisesData[parent]) {
                    if (typeof exercisesData[parent][category] === 'object') {
                        for (const level in exercisesData[parent][category]) {
                            if (level === '_premium' || level === '_restTime') continue;

                            const levelData = exercisesData[parent][category][level];
                            let exercisesArray = null;
                            let titleFromData = '';

                            if (Array.isArray(levelData)) {
                                exercisesArray = levelData;
                                titleFromData = category + ' ' + level;
                            } else if (levelData && typeof levelData === 'object' && levelData._exercises) {
                                exercisesArray = levelData._exercises;
                                titleFromData = levelData._title || category + ' ' + level;
                            }

                            if (exercisesArray && exercisesArray[index]) {
                                // Проверяем совпадение по названию тренировки
                                const isMatch =
                                    titleFromData === cleanTitle ||
                                    category === cleanTitle ||
                                    cleanTitle.includes(category) ||
                                    category.includes(cleanTitle);

                                if (isMatch) {
                                    exercisesArray[index] = { ...exercise };
                                    saveExercisesData();
                                    saved = true;

                                    break;
                                }
                            }
                        }
                        if (saved) break;
                    }
                    if (saved) break;
                }
                if (saved) break;
            }
        }
    }

    // ★★★ 3. ЕСЛИ НЕ НАШЛИ — СОХРАНЯЕМ В СЕССИЮ (КАК FALLBACK) ★★★
    if (!saved) {
        // Сохраняем в sessionExercises (уже есть)
        // И в sessionData.exercises
        if (sessionData && sessionData.exercises && sessionData.exercises[index]) {
            sessionData.exercises[index] = { ...exercise };
        }
        if (coopExercises && coopExercises[index]) {
            coopExercises[index] = { ...exercise };
        }
    }
}

// =================== МОДАЛКА: УПРАЖНЕНИЯ ПО ГРУППАМ МЫШЦ ===================

// ★★★ КОНФИГУРАЦИЯ ТЕКСТОВ ДЛЯ РАЗНЫХ БЛОКОВ ★★★
const MUSCLE_MODAL_CONFIG = {
    muscles: {
        title: 'Нагрузка по группам мышц',
        text1: 'Этот блок показывает, сколько упражнений вы выполнили на каждую группу мышц за всё время тренировок.',
        text2: 'Это помогает понять, какие мышцы вы прорабатываете чаще, а какие - отстают и требуют больше внимания.',
        text3: 'Если какая-то группа мышц заполнена слабо - добавьте в свою программу больше упражнений на неё. Так вы сделаете тренировки сбалансированными и будете развиваться равномерно.'
    },
    categories: {
        title: 'Тренировки по категориям',
        text1: 'Этот блок показывает, сколько тренировок вы выполнили по каждой категории за всё время.',
        text2: 'Это помогает понять, какие типы тренировок вы выбираете чаще, а какие - остаются без внимания.',
        text3: 'Если какая-то категория заполнена слабо - попробуйте добавить её в свой план. Разнообразие тренировок помогает развиваться гармонично и не застревать на одном месте.'
    },
    weeklyLoad: {
        title: 'Нагрузочный индекс',
        text1: 'Этот блок показывает, насколько интенсивно вы тренировались каждую неделю месяца.',
        text2: 'Индекс рассчитывается из количества подходов, повторений и общей длительности тренировок. Чем выше индекс - тем больше нагрузки получил ваш организм.',
        text3: 'Следите за тем, чтобы нагрузка росла постепенно. Резкие скачки могут привести к перетренированности, а слишком низкий индекс - к застою в прогрессе.'
    },
    // ★★★ НОВЫЙ БЛОК: РЕДКОСТЬ ДОСТИЖЕНИЙ ★★★
    communityAchievements: {
        title: 'Редкость достижений',
        text1: 'Этот блок показывает, у какого процента пользователей SportApp есть каждое достижение.',
        text2: 'Золотая иконка - достижение есть у вас. Серая иконка - вы его ещё не получили. Процент рядом показывает, насколько достижение распространено среди всех пользователей.',
        text3: 'Чем меньше процент - тем реже встречается достижение. Соберите все пять и станьте одним из немногих, кто прошёл весь путь!'
    },
    // ★★★ НОВЫЕ ★★★
    personalStats: {
        title: 'Личная статистика',
        text1: 'Здесь собрана основная статистика по всем вашим тренировкам за всё время.',
        text2: '«Минут» - суммарное время всех тренировок. «Тренировок» - общее количество завершённых тренировок. «Упражнений» - сколько упражнений вы выполнили суммарно.',
        text3: 'Данные обновляются автоматически после каждой завершённой тренировки. Зарядка и одиночные упражнения в счётчик тренировок не входят, но упражнения из них учитываются.'
    },

    worldStats: {
        title: 'Мировая статистика',
        text1: 'Здесь собрана статистика всего сообщества SportApp - всех пользователей приложения.',
        text2: '«Минут» - суммарное время всех тренировок сообщества. «Тренировок» - сколько раз пользователи тренировались. «Упражнений» - общее количество выполненных упражнений.',
        text3: 'Данные обновляются в реальном времени по мере того, как пользователи завершают тренировки. Это помогает увидеть, насколько активно тренируется сообщество в целом.'
    }
};

/**
 * Открыть модалку с описанием блока статистики
 * @param {string} type - тип блока: 'muscles' или 'categories'
 */
function openMuscleGroupsModal(type = 'muscles') {
    // ★ Не открываем при редактировании страницы статистики
    if (window.statsEditor && window.statsEditor.isEditing) return;

    const config = MUSCLE_MODAL_CONFIG[type];
    if (!config) {
        console.warn('⚠️ Нет конфига для модалки:', type);
        return;
    }

    const titleEl = document.getElementById('muscleModalTitle');
    const text1El = document.getElementById('muscleModalText1');
    const text2El = document.getElementById('muscleModalText2');
    const text3El = document.getElementById('muscleModalText3');

    if (titleEl) titleEl.textContent = config.title;
    if (text1El) text1El.textContent = config.text1;
    if (text2El) text2El.textContent = config.text2;
    if (text3El) text3El.textContent = config.text3;

    openModal('muscleGroupsModal');
}

// Экспорт в window для вызова из консоли и из HTML
window.openMuscleGroupsModal = openMuscleGroupsModal;

// Нормализуем названия: разные варианты формулировки одного упражнения
// должны находить одну и ту же запись каталога.
function getExerciseForMusclesHint() {
    if (!Array.isArray(sessionExercises)) return null;

    // Во время отдыха индекс ещё указывает на только что выполненное упражнение.
    // Поэтому описание должно относиться к следующему элементу массива.
    const index = isResting ? sessionCurrentIndex + 1 : sessionCurrentIndex;
    return sessionExercises[index] || null;
}

function updateMusclesHintState() {
    const seen = localStorage.getItem('musclesHintSeen') === 'true';

    document.querySelectorAll('.session-muscles-hint:not(.mm-info)').forEach((btn) => {
        btn.classList.toggle('compact', seen);
    });
}

window.updateMusclesHintState = updateMusclesHintState;

// =================== ГТО: ВОЗРАСТНЫЕ КАТЕГОРИИ (15 СТУПЕНЕЙ) ===================
const GTO_AGE_MAP = {
    '1 СТУПЕНЬ': '6 - 7 лет',
    '2 СТУПЕНЬ': '8 - 9 лет',
    '3 СТУПЕНЬ': '10 - 11 лет',
    '4 СТУПЕНЬ': '12 - 13 лет',
    '5 СТУПЕНЬ': '14 - 15 лет',
    '6 СТУПЕНЬ': '16 - 17 лет',
    '7 СТУПЕНЬ': '18 - 19 лет',
    '8 СТУПЕНЬ': '20 - 24 года',
    '9 СТУПЕНЬ': '25 - 29 лет',
    '10 СТУПЕНЬ': '30 - 34 года',
    '11 СТУПЕНЬ': '35 - 39 лет',
    '12 СТУПЕНЬ': '40 - 44 года',
    '13 СТУПЕНЬ': '45 - 49 лет',
    '14 СТУПЕНЬ': '50 - 54 года',
    '15 СТУПЕНЬ': '55 - 59 лет'
};
