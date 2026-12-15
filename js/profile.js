// =================== ПРОФИЛЬ ===================
async function loadProfile() {
    const user = await getFirebaseUser();
    if (!user) return;
    const profileResult = await getUserProfile(user.uid);
    if (!profileResult.success) return;
    const profile = profileResult.data;
    if (user.uid !== firebase.auth().currentUser?.uid) return;
    applyInventory(user.uid, profile.inventory);
    FirstRun.refreshProfile(user.uid, profile);
    // ★★★ СИНХРОНИЗИРУЕМ PREMIUM ★★★
    window._userPremium = profile.premium === true;
    const xp = profile.totalXp || 0;
    const currentLevel = getCurrentLevel(xp);
    preloadNextLevel(xp);
    const progress = getXpProgress(xp);
    const nextLevel = getNextLevel(xp);

    // ★★★ ОКРУГЛЯЕМ XP ДО ЦЕЛОГО ★★★
    const xpRounded = Math.round(xp);
    window._lastProfileXp = xpRounded;
    let progressText = nextLevel ? `${xpRounded}/${nextLevel.minXp} XP` : `${xpRounded}+ XP`;

    const profileName = document.getElementById('profileName');
    const profileInitials = document.getElementById('profileInitials');
    const profileEmailDisplay = document.getElementById('profileEmailDisplay');
    const profileDate = document.getElementById('profileDate');
    const editName = document.getElementById('editName');
    const levelLvl = document.getElementById('levelLvl');
    const levelTitle = document.getElementById('levelTitle');
    const levelProgressText = document.getElementById('levelProgressText');
    const levelFill = document.getElementById('levelFill');

    if (profileName) profileName.textContent = profile.displayName || 'Пользователь';
    if (profileInitials) profileInitials.textContent = (profile.displayName || 'П')[0].toUpperCase();
    if (profileEmailDisplay) profileEmailDisplay.textContent = user.email || '';
    if (profileDate && profile.createdAt) {
        const date = new Date(profile.createdAt);
        profileDate.textContent = date.toLocaleDateString('ru-RU', {
            day: '2-digit',
            month: 'long',
            year: 'numeric'
        });
    }
    if (editName) editName.value = profile.displayName || '';
    if (levelLvl) levelLvl.textContent = currentLevel.id + ' LVL';
    if (levelTitle) levelTitle.textContent = currentLevel.name;
    if (levelProgressText) levelProgressText.textContent = progressText;
    if (levelFill) levelFill.style.width = progress + '%';

    // ★★★ ЗАГРУЖАЕМ ПОЛ И АВАТАР ★★★
    applyGenderToUI(normalizeGender(profile.gender));

    // ★★★ СОХРАНЯЕМ ПОЛ В LOCALSTORAGE — пригодится для ГТО ★★★
    localStorage.setItem('userGender', normalizeGender(profile.gender));

    const avatarImg = document.querySelector('.profile-avatar img');
    if (avatarImg) {
        avatarImg.src = profile.gender === 'female' ? 'images/avatar-woman.png' : 'images/avatar-men.png';
    }

    // ★★★ ПРОВЕРКА ПОВЫШЕНИЯ УРОВНЯ И СОХРАНЕНИЕ СОБЫТИЯ ★★★
    const prevLevelData = await syncLoadFromFirestore('prevLevel');
    const prevLevel = parseInt(prevLevelData || localStorage.getItem('prevLevel') || '0');
    if (currentLevel.id > prevLevel) {
        // Сохраняем событие о новом уровне
        await saveUserEvent(user.uid, 'level_up', {
            level: currentLevel.id,
            levelName: currentLevel.name
        });

        // Показываем уведомление
        if (currentLevel.id > 14) {
            const id = 'new_level_' + currentLevel.id;
            if (!isNotificationSeen(id)) {
                showNotification(
                    '🎉',
                    `Поздравляем! Вы достигли ${currentLevel.id} уровня!`,
                    null,
                    true,
                    function () {
                        TabManager.profile('my');
                        window.navigateTo('profile');
                        setTimeout(() => loadProfile(), 300);
                    }
                );
                markNotificationSeen(id);
            }
        }
        localStorage.setItem('prevLevel', String(currentLevel.id));
        syncSaveToFirestore('prevLevel', currentLevel.id);
    }

    const lastVisit = localStorage.getItem(LAST_VISIT_KEY);
    if (lastVisit) {
        const daysDiff = Math.floor((Date.now() - parseInt(lastVisit)) / (1000 * 60 * 60 * 24));
        if (daysDiff >= 7) {
            const id = 'welcome_back_' + Date.now();
            if (!isNotificationSeen(id)) {
                showNotification('👋', 'Давно не виделись, с возвращением!', null);
            }
        }
    }
    localStorage.setItem(LAST_VISIT_KEY, String(Date.now()));
    initProfileBlocks();
    if (
        !document.getElementById('profileTab-' + activeProfileTab)?.classList.contains('profile-tab-content-active')
    ) {
        switchProfileTab(activeProfileTab);
    } else {
        updateFriendsEditButtonVisibility();
    }

    await loadFriendsHistoryVisibilityFromProfile();

    updateNotificationsSettingsItem();

    renderAchievements();
    loadAchievementsVisibility();
    document.getElementById('profileLevelBlock')?.addEventListener('click', openLevelInfoModal);

    // ★ Откладываем всё второстепенное — не блокируем первый рендер
    const runDeferred = async () => {
        try {
            await updateProfileStreak();
            const results = await checkAllAchievements(user.uid);
            if (results) renderAchievements();
        } catch (error) {
            console.warn('Ошибка отложенной загрузки профиля:', error);
        }
    };

    if ('requestIdleCallback' in window) {
        requestIdleCallback(runDeferred, { timeout: 3000 });
    } else {
        setTimeout(runDeferred, 800);
    }

    if (typeof refreshAutoCarousel === 'function') refreshAutoCarousel();
}

// ===================ПРОФИЛЬ - РЕДАКТИРОВАНИЕ ===================
document.getElementById('editProfileBtn')?.addEventListener('click', () => {
    isEditingProfile = true;
    document.getElementById('profileView').style.display = 'none';
    document.getElementById('profileEdit').style.display = 'block';
    const currentName = document.getElementById('profileName').textContent;
    document.getElementById('editName').value = currentName;

    // ★★★ ПОДСВЕЧИВАЕМ ВЫБРАННЫЙ ПОЛ ★★★
    applyGenderToUI(tempGender || 'male');
});

document.getElementById('cancelProfileEditBtn')?.addEventListener('click', () => {
    isEditingProfile = false;
    document.getElementById('profileView').style.display = 'flex'; // ← flex вместо block
    document.getElementById('profileEdit').style.display = 'none';
    loadProfile();
});

document.getElementById('saveProfileBtn')?.addEventListener('click', async () => {
    const nameInput = document.getElementById('editName');
    const name = nameInput.value.trim();

    if (!name) {
        showToast('⚠️ Введите имя и фамилию');
        nameInput.classList.add('error');
        return;
    }
    nameInput.classList.remove('error');

    const user = await getFirebaseUser();
    if (!user) {
        showToast('❌ Пользователь не авторизован');
        return;
    }

    // ★★★ ВСЕГДА СОХРАНЯЕМ И ИМЯ, И ПОЛ ★★★
    const updates = {
        displayName: name,
        gender: tempGender || 'male'
    };

    const result = await updateUserProfile(user.uid, updates);

    if (result.success) {
        isEditingProfile = false;
        document.getElementById('profileView').style.display = 'flex';
        document.getElementById('profileEdit').style.display = 'none';

        // ★★★ СРАЗУ МЕНЯЕМ АВАТАР, НЕ ДОЖИДАЯСЬ loadProfile ★★★
        const avatarImg = document.querySelector('.profile-avatar img');
        if (avatarImg) {
            avatarImg.src = updates.gender === 'female' ? 'images/avatar-woman.png' : 'images/avatar-men.png';
        }

        await loadProfile();
        showToast('✅ Профиль обновлён');
    } else {
        showToast('❌ Ошибка сохранения профиля');
    }
});

// ===================НАСТРОЙКИ РЕДАКТИРОВАНИЯ ===================
const EDIT_PAGES_KEY = 'editPagesEnabled';
const EDIT_WORKOUT_KEY = 'editWorkoutEnabled';

function loadEditSettings() {
    const pagesEnabled = localStorage.getItem(EDIT_PAGES_KEY) !== 'false';
    updateEditPagesUI(pagesEnabled);

    const workoutEnabled = localStorage.getItem(EDIT_WORKOUT_KEY) !== 'false';
    updateEditWorkoutUI(workoutEnabled);
}

function updateEditPagesUI(enabled) {
    const statusEl = document.getElementById('editPagesStatus');
    if (statusEl) statusEl.textContent = enabled ? 'Включено' : 'Выключено';

    const editStatsBtn = document.getElementById('editStatsBtn');
    const editWorkoutsBtn = document.getElementById('editWorkoutsBtn');

    if (editStatsBtn) editStatsBtn.style.display = enabled ? 'block' : 'none';
    if (editWorkoutsBtn) editWorkoutsBtn.style.display = enabled ? 'block' : 'none';
}

// ★★★ ФУНКЦИЯ ДЛЯ УПРАВЛЕНИЯ ВИДИМОСТЬЮ КНОПКИ РЕДАКТИРОВАНИЯ ДРУЗЕЙ ★★★
function updateFriendsEditButtonVisibility() {
    const pagesEnabled = localStorage.getItem(EDIT_PAGES_KEY) !== 'false';
    const editFriendsBtn = document.getElementById('editFriendsBtn');
    if (!editFriendsBtn) return;

    if (!pagesEnabled) {
        editFriendsBtn.style.display = 'none';
        return;
    }

    const friendsTab = document.getElementById('profileTab-friends');
    if (friendsTab && friendsTab.classList.contains('profile-tab-content-active')) {
        editFriendsBtn.style.display = 'block';
    } else {
        editFriendsBtn.style.display = 'none';
    }
}

function updateEditWorkoutUI(enabled) {
    const statusEl = document.getElementById('editWorkoutStatus');
    if (statusEl) statusEl.textContent = enabled ? 'Включено' : 'Выключено';

    const editWorkoutBtn = document.getElementById('editWorkoutBtn');
    if (editWorkoutBtn) {
        const pageWorkoutDetail = document.getElementById('page-workout-detail');
        if (pageWorkoutDetail && pageWorkoutDetail.classList.contains('page-active')) {
            const isPremium = window._currentIsPremium || false;
            if (!enabled || isPremium) {
                editWorkoutBtn.style.display = 'none';
            } else {
                editWorkoutBtn.style.display = 'block';
            }
        }
    }
}

function toggleEditPages() {
    const current = localStorage.getItem(EDIT_PAGES_KEY) !== 'false';
    const newState = !current;
    showConfirmModal(
        newState ? 'Включить ред. страниц?' : 'Выключить ред. страниц?',
        newState
            ? 'Кнопки "Редактировать страницу" снова появятся в статистике и тренировках.'
            : 'Кнопки "Редактировать страницу" будут скрыты в статистике и тренировках.',
        function () {
            localStorage.setItem(EDIT_PAGES_KEY, String(newState));
            updateEditPagesUI(newState);
            showToast(`✅ Редактирование страниц ${newState ? 'включено' : 'выключено'}`);
        },
        newState ? 'Включить' : 'Выключить'
    );
}

function toggleEditWorkout() {
    const current = localStorage.getItem(EDIT_WORKOUT_KEY) !== 'false';
    const newState = !current;
    showConfirmModal(
        newState ? 'Включить ред. тренировок?' : 'Выключить ред. тренировок?',
        newState
            ? 'Кнопка "Редактировать тренировку" снова появится на странице деталей тренировки.'
            : 'Кнопка "Редактировать тренировку" будет скрыта на странице деталей тренировки.',
        function () {
            localStorage.setItem(EDIT_WORKOUT_KEY, String(newState));
            updateEditWorkoutUI(newState);
            showToast(`✅ Редактирование тренировок ${newState ? 'включено' : 'выключено'}`);
        },
        newState ? 'Включить' : 'Выключить'
    );
}

// =================== СТРАНИЦА: ВЫБОР ИНВЕНТАРЯ ===================

// Массив выбранного инвентаря
function normalizeInventory(raw) {
    const items = Array.isArray(raw) ? raw : [raw];
    const valid = items.filter(
        (k) => typeof k === 'string' && k !== 'none' && Object.prototype.hasOwnProperty.call(FirstRun.options, k)
    );
    return valid.length ? [...new Set(valid)] : ['none'];
}

function normalizeGender(value) {
    return value === 'female' ? 'female' : 'male';
}

let selectedInventory = ['none'];
let inventoryDraft = ['none'];
let inventoryOwner = null;

function renderInventoryButtons(items) {
    document.querySelectorAll('#inventoryModal [data-inventory]').forEach((btn) => {
        const active = items.includes(btn.dataset.inventory);
        btn.classList.toggle('selected', active);
        btn.setAttribute('aria-pressed', String(active));
    });
}

function loadInventorySelection(uid = firebase.auth().currentUser?.uid) {
    if (inventoryOwner !== uid) selectedInventory = ['none'];
    inventoryOwner = uid;
    selectedInventory = getUserInventoryFromStorage();
    renderInventoryButtons(selectedInventory);
    updateInventoryStatus();
}

function applyInventory(uid, items) {
    if (uid !== firebase.auth().currentUser?.uid) return;
    inventoryOwner = uid;
    selectedInventory = normalizeInventory(items);
    try {
        localStorage.setItem('userInventory:' + uid, JSON.stringify(selectedInventory));
    } catch (error) {
        console.warn('Не удалось сохранить инвентарь на устройстве', error);
    }
    updateInventoryStatus();
    if (!document.getElementById('inventoryModal')?.classList.contains('modal-overlay-visible'))
        renderInventoryButtons(selectedInventory);
}

// Загружаем сохранённый выбор при инициализации
document.addEventListener('DOMContentLoaded', function () {
    loadInventorySelection();
});

// =================== УПРАВЛЕНИЕ ЯЗЫКОМ ===================

// Ключ для localStorage
const LANGUAGE_KEY = 'appLanguage';

// ★★★ ПЕРЕМЕННАЯ ДЛЯ ХРАНЕНИЯ ВРЕМЕННОГО ВЫБОРА ★★★
let tempLanguage = null;

/**
 * Получить текущий язык приложения
 */
function getLanguage() {
    return localStorage.getItem(LANGUAGE_KEY) === 'en' ? 'en' : 'ru';
}

/**
 * Обновить UI статуса языка в настройках
 */
function updateLanguageUI() {
    const lang = getLanguage();
    const statusEl = document.getElementById('languageStatus');
    if (statusEl) {
        statusEl.textContent = lang === 'ru' ? 'Русский' : 'English';
    }
}

/**
 * Открыть модальное окно выбора языка
 */
function toggleLanguageModal() {
    const currentLang = getLanguage();

    // ★★★ СОХРАНЯЕМ ТЕКУЩИЙ ЯЗЫК КАК ВРЕМЕННЫЙ ★★★
    tempLanguage = currentLang;

    document.querySelectorAll('#languageModal .language-option').forEach((el) => {
        el.classList.remove('language-option-active');
    });

    const selectedOption = document.querySelector(
        `#languageModal .language-option[data-language="${currentLang}"]`
    );
    if (selectedOption) {
        selectedOption.classList.add('language-option-active');
    }

    openModal('languageModal');
}

/**
 * Выбрать язык (временно, без сохранения)
 */
function selectLanguage(lang) {
    // ★★★ СОХРАНЯЕМ ТОЛЬКО В ВРЕМЕННУЮ ПЕРЕМЕННУЮ ★★★
    tempLanguage = lang;

    document.querySelectorAll('#languageModal .language-option').forEach((el) => {
        el.classList.remove('language-option-active');
    });

    const selectedOption = document.querySelector(`#languageModal .language-option[data-language="${lang}"]`);
    if (selectedOption) {
        selectedOption.classList.add('language-option-active');
    }
}

/**
 * ★★★ ПРИМЕНИТЬ ЯЗЫК (ПРИ НАЖАТИИ "ГОТОВО") ★★★
 * Логика смены языка не реализована — только сохранение выбора.
 */
function applyLanguage() {
    if (tempLanguage) {
        const currentLang = getLanguage();

        // ★★★ ПРОВЕРЯЕМ, ИЗМЕНИЛСЯ ЛИ ЯЗЫК ★★★
        if (tempLanguage !== currentLang) {
            // Язык реально изменился - сохраняем
            localStorage.setItem(LANGUAGE_KEY, tempLanguage);

            // ★★★ ОБНОВЛЯЕМ UI ★★★
            updateLanguageUI();

            // ★★★ ПОКАЗЫВАЕМ ТОСТ ТОЛЬКО ПРИ РЕАЛЬНОМ ИЗМЕНЕНИИ ★★★
            const langName = tempLanguage === 'ru' ? 'Русский' : 'English';
            showToast(`✅ Язык изменён на ${langName}`);
        } else {
        }
    }

    // Закрываем модалку
    closeModal('languageModal');
}

// =================== ИНВЕНТАРЬ (МОДАЛКА В НАСТРОЙКАХ) ===================

/**
 * Открыть модалку "Инвентарь" в настройках
 */
function openInventoryModal() {
    inventoryDraft = [...selectedInventory];
    renderInventoryButtons(inventoryDraft);
    openModal('inventoryModal');
}

async function saveInventoryFromModal() {
    const uid = firebase.auth().currentUser?.uid;
    if (!uid || uid !== inventoryOwner) return;
    const inventory = normalizeInventory(inventoryDraft);
    const result = await updateUserProfile(uid, { inventory });
    if (!result.success || uid !== firebase.auth().currentUser?.uid) return;
    applyInventory(uid, inventory);
    FirstRun.refreshProfile(uid, { inventory });
    showToast('✅ Инвентарь сохранён');
    closeModal('inventoryModal');
}

function updateInventoryStatus() {
    const el = document.getElementById('inventoryStatus');
    if (el)
        el.textContent = normalizeInventory(selectedInventory)
            .map((k) => FirstRun.options[k])
            .join(' · ');
}

function toggleInventory(btn) {
    const key = btn.dataset.inventory;
    inventoryDraft = normalizeInventory(
        key === 'none'
            ? []
            : inventoryDraft.includes(key)
              ? inventoryDraft.filter((k) => k !== key)
              : [...inventoryDraft, key]
    );
    renderInventoryButtons(inventoryDraft);
}

// Экспорт в window
window.openInventoryModal = openInventoryModal;
window.saveInventoryFromModal = saveInventoryFromModal;

// =================== ИНВЕНТАРЬ ДЛЯ ФИЛЬТРАЦИИ УПРАЖНЕНИЙ ===================
function getUserInventoryFromStorage() {
    const uid = firebase.auth().currentUser?.uid;
    if (!uid) return ['none'];
    try {
        const cached = localStorage.getItem('userInventory:' + uid);
        if (cached) return normalizeInventory(JSON.parse(cached));
    } catch (error) {
        console.warn('Не удалось прочитать инвентарь', error);
    }
    return uid === inventoryOwner ? [...selectedInventory] : ['none'];
}

/**
 * Фильтровать упражнения по инвентарю
 * Если у упражнения нет поля equipment — показываем всегда
 * Если есть — показываем только если инвентарь подходит
 */
function filterExercisesByInventory(userInventory) {
    if (typeof EXERCISES_CATALOG === 'undefined') return [];

    return EXERCISES_CATALOG.filter((ex) => {
        // Если у упражнения нет requirements — показываем всегда
        if (!ex.equipment || !Array.isArray(ex.equipment) || ex.equipment.length === 0) {
            return true;
        }

        // Если у пользователя нет инвентаря — показываем только bodyweight
        if (userInventory.length === 0) {
            return ex.equipment.includes('bodyweight') || ex.equipment.includes('none');
        }

        // Показываем, если хотя бы одно требование есть у пользователя
        return ex.equipment.some(
            (item) => userInventory.includes(item) || item === 'bodyweight' || item === 'none'
        );
    });
}

// =================== ВЫБОР ПОЛА ===================
let tempGender = null;

/**
 * Выбор пола — визуально + сразу меняет аватар на превью
 */
function selectGender(gender) {
    tempGender = gender;

    // Подсветка активной кнопки
    document.querySelectorAll('#profileEdit .toggle-btn[data-gender]').forEach((btn) => {
        btn.classList.toggle('toggle-btn-active', btn.dataset.gender === gender);
    });

    // Меняем картинку аватара на превью
    const avatarImg = document.querySelector('.profile-avatar img');
    if (avatarImg) {
        avatarImg.src = gender === 'female' ? 'images/avatar-woman.png' : 'images/avatar-men.png';
    }
}

/**
 * Применить пол к UI (при загрузке профиля)
 */
function applyGenderToUI(gender) {
    const g = normalizeGender(gender);
    tempGender = g;

    document.querySelectorAll('#profileEdit .toggle-btn[data-gender]').forEach((btn) => {
        btn.classList.toggle('toggle-btn-active', btn.dataset.gender === g);
    });
}
