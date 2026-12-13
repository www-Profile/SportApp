// ===================УРОВНИ (15 УРОВНЕЙ) ===================
const levels = [
    { id: 1, name: 'НОВИЧОК', minXp: 0, maxXp: 99 },
    { id: 2, name: 'ЛЮБИТЕЛЬ', minXp: 100, maxXp: 249 },
    { id: 3, name: 'УЧЕНИК', minXp: 250, maxXp: 449 },
    { id: 4, name: 'ПРОДВИНУТЫЙ', minXp: 450, maxXp: 699 },
    { id: 5, name: 'ЭКСПЕРТ', minXp: 700, maxXp: 999 },
    { id: 6, name: 'ПРОФЕССИОНАЛ', minXp: 1000, maxXp: 1499 },
    { id: 7, name: 'МАСТЕР', minXp: 1500, maxXp: 1999 },
    { id: 8, name: 'ГРАНДМАСТЕР', minXp: 2000, maxXp: 2599 },
    { id: 9, name: 'ЧЕМПИОН', minXp: 2600, maxXp: 3299 },
    { id: 10, name: 'ЮНОШЕСКИЙ РАЗРЯД', minXp: 3300, maxXp: 4199 },
    { id: 11, name: 'СПОРТИВНЫЙ РАЗРЯД', minXp: 4200, maxXp: 5299 },
    { id: 12, name: 'КАНДИДАТ В МАСТЕРЫ СПОРТА', minXp: 5300, maxXp: 6599 },
    { id: 13, name: 'МАСТЕР СПОРТА', minXp: 6600, maxXp: 8199 },
    { id: 14, name: 'МЕЖДУНАРОДНЫЙ МАСТЕР СПОРТА', minXp: 8200, maxXp: 9999 },
    { id: 15, name: 'ЗАСЛУЖЕННЫЙ МАСТЕР СПОРТА', minXp: 10000, maxXp: Infinity }
];

function getCurrentLevel(xp) {
    let currentLevel = levels[0];
    for (let i = levels.length - 1; i >= 0; i--) {
        if (xp >= levels[i].minXp) {
            currentLevel = levels[i];
            break;
        }
    }
    return currentLevel;
}

function getNextLevel(xp) {
    for (let i = 0; i < levels.length; i++) {
        if (xp < levels[i].minXp) {
            return levels[i];
        }
    }
    return null;
}

function getXpProgress(xp) {
    const current = getCurrentLevel(xp);
    const next = getNextLevel(xp);
    if (!next) return 100;
    const total = next.minXp - current.minXp;
    const earned = xp - current.minXp;
    return Math.min(100, Math.round((earned / total) * 100));
}

// =================== НОВАЯ СИСТЕМА РАСЧЁТА XP ===================
// =================== ИСПРАВЛЕННАЯ СИСТЕМА РАСЧЁТА XP ===================

function isTimeBased(reps) {
    const repsStr = String(reps || '');
    return repsStr.includes('сек') || repsStr.includes('с') || repsStr.includes('Секунд');
}

function hasWeight(exercise) {
    if (!exercise) return false;
    const weight = exercise.weight;
    return weight !== undefined && weight !== null && !isNaN(parseFloat(weight)) && parseFloat(weight) > 0;
}

function getWeightValue(exercise) {
    if (!hasWeight(exercise)) return 0;
    return parseFloat(exercise.weight) || 0;
}

function getRepsValue(exercise) {
    const repsStr = String(exercise?.reps || '');
    return parseFloat(repsStr.replace(/[^0-9.]/g, '')) || 0;
}

function getSetsValue(exercise) {
    return parseInt(exercise?.sets) || 0;
}

function calculateExerciseXP(exercise, completedSets) {
    const sets = getSetsValue(exercise);
    const repsStr = String(exercise?.reps || '');
    const isTime = isTimeBased(repsStr);
    const value = getRepsValue(exercise);
    const weight = getWeightValue(exercise);

    // ★★★ ЕСЛИ НЕТ ВЫПОЛНЕННЫХ ПОДХОДОВ — XP = 0 ★★★
    if (completedSets === undefined || completedSets === null || completedSets === 0) {
        return 0;
    }

    // ★★★ ИСПОЛЬЗУЕМ РЕАЛЬНОЕ КОЛИЧЕСТВО ВЫПОЛНЕННЫХ ПОДХОДОВ ★★★
    const actualSets = Math.min(completedSets, sets);

    if (actualSets === 0 || value === 0) return 0;

    let xp = 0;
    if (isTime) {
        // ★★★ ФОРМУЛА ДЛЯ ВРЕМЕННЫХ УПРАЖНЕНИЙ ★★★
        // XP = (подходы × секунды) / 20
        xp = (actualSets * value) / 20;

        // ★★★ ДОБАВЛЯЕМ БОНУС ЗА ВЕС ★★★
        if (weight > 0) {
            xp = xp * (1 + weight / 20);
        }
    } else {
        // Для упражнений с повторениями
        xp = (actualSets * value) / 10;
        if (weight > 0) {
            xp = xp * (1 + weight / 20);
        }
    }

    // Округление до 0.1
    return isNaN(xp) ? 0 : Math.round(xp * 10) / 10;
}

function calculateWorkoutXp(exercises, completedSetsMap) {
    if (!exercises || !Array.isArray(exercises) || exercises.length === 0) return 0;

    let total = 0;
    exercises.forEach((ex, index) => {
        // ★★★ ПОЛУЧАЕМ КОЛИЧЕСТВО ВЫПОЛНЕННЫХ ПОДХОДОВ ★★★
        let completedSets = 0;
        if (completedSetsMap && completedSetsMap[index] !== undefined && completedSetsMap[index] > 0) {
            completedSets = completedSetsMap[index];
        } else {
            // Если данных нет — значит упражнение НЕ выполнено
            completedSets = 0;
        }

        // ★★★ РАССЧИТЫВАЕМ XP ЗА УПРАЖНЕНИЕ ★★★
        total += calculateExerciseXP(ex, completedSets);
    });

    return isNaN(total) ? 0 : Math.round(total * 10) / 10;
}

function resolveWorkoutCategory(category, parentCategory, isPremium) {
    if (!parentCategory) {
        return 'Личные';
    }

    // ДОБАВИТЬ:
    if (parentCategory === 'Особые') {
        if (category === 'Мужская сила' || category === 'Женское счастье') {
            return 'Ягодицы';
        }
        if (category === 'Кроссфит') {
            return 'Всё тело';
        }
        if (category === 'ГТО') {
            return 'Всё тело'; // ← ДОБАВИТЬ
        }
        return category;
    }

    if (parentCategory === 'Фитнес') {
        if (category === 'Кардио') return 'Кардио';
        if (category === 'Растяжка') return 'Гибкость';
        if (category === 'Растяжка позвоночника') return 'Гибкость'; // ← ДОБАВИТЬ
        if (category === 'Пилатес') return 'Всё тело';
        if (category === 'Зарядка') return 'Зарядка';
        return category;
    }

    if (parentCategory === 'PREMIUM') {
        return category;
    }

    if (parentCategory === 'Силовые') {
        if (category === 'Всё тело') return 'Всё тело';
        return category;
    }

    return category;
}

const ACHIEVEMENTS_CONFIG = [
    {
        id: 'friendly',
        icon: 'fa-solid fa-user-group',
        name: 'Дружелюбный',
        description: 'Добавить 10 человек в друзья',
        check: async (userId, profile, workouts) => {
            const friends = profile.friends || [];
            return friends.length >= 10;
        }
    },
    {
        id: 'marathoner',
        icon: 'fa-solid fa-dumbbell',
        name: 'Марафонец',
        description: 'Выполнить 100 силовых тренировок',
        check: async (userId, profile, workouts) => {
            const filtered = workouts.filter((w) => {
                const icon = getWorkoutIcon(w);
                return getParentCategory(icon) === 'strength';
            });
            return filtered.length >= 100;
        }
    },
    {
        id: 'fitnessMaster',
        icon: 'fa-solid fa-heart-pulse',
        name: 'Фитнес-мастер',
        description: 'Выполнить 100 фитнес-тренировок',
        check: async (userId, profile, workouts) => {
            const filtered = workouts.filter((w) => {
                const icon = getWorkoutIcon(w);
                return getParentCategory(icon) === 'fitness';
            });
            return filtered.length >= 100;
        }
    },
    {
        id: 'unstoppable',
        icon: 'fa-solid fa-fire',
        name: 'Неудержимый',
        description: 'Выполнить 21 дневную серию тренировок',
        check: async (userId, profile, workouts) => {
            const streak = profile.streakDays || 0;
            return streak >= 21;
        }
    },
    {
        id: 'ironEndurance',
        icon: 'fa-solid fa-stopwatch',
        name: 'Железная выдержка',
        description: 'Тренироваться 1000 минут суммарно',
        check: async (userId, profile, workouts) => {
            const totalSeconds = workouts.reduce((sum, w) => sum + (w.durationSeconds || 0), 0);
            const minutes = Math.floor(totalSeconds / 60);
            return minutes >= 1000;
        }
    },
    {
        id: 'masterOfStyles',
        icon: 'fa-solid fa-award',
        name: 'Мастер всех стилей',
        description: 'Выполнить 10 тренировок в каждой категории',
        check: async (userId, profile, workouts) => {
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
            const counts = {};
            categories.forEach((c) => (counts[c] = 0));
            workouts.forEach((w) => {
                const icon = getWorkoutIcon(w);
                const cat = getCategoryByIcon(icon);
                if (cat && counts[cat] !== undefined) {
                    counts[cat] = (counts[cat] || 0) + 1;
                }
            });
            return categories.every((c) => (counts[c] || 0) >= 10);
        }
    },
    {
        id: 'vip',
        icon: 'fa-solid fa-crown',
        name: 'PREMIUM',
        description: 'Купить PREMIUM',
        check: async (userId, profile, workouts) => {
            return profile.premium === true;
        }
    }
];

// =================== ДОСТИЖЕНИЯ ===================
async function checkAllAchievements(userId) {
    try {
        // Получаем профиль и тренировки
        const profileResult = await getUserProfile(userId);
        if (!profileResult.success) return null;
        const profile = profileResult.data;
        const workoutsResult = await getUserWorkoutsFromFirestore(userId);
        const workouts = workoutsResult.success ? workoutsResult.data : [];

        // Проверяем каждое достижение
        const results = {};
        for (const ach of ACHIEVEMENTS_CONFIG) {
            const unlocked = await ach.check(userId, profile, workouts);
            results[ach.id] = unlocked;
        }

        // Обновляем Firestore
        const currentAchievements = profile.achievements || {};
        let changed = false;
        let newUnlocked = [];
        for (const id in results) {
            if (currentAchievements[id] !== results[id]) {
                changed = true;
                // Если стало true (было false) - новое достижение
                if (results[id] === true && currentAchievements[id] !== true) {
                    newUnlocked.push(id);
                }
                currentAchievements[id] = results[id];
            }
        }
        if (changed) {
            await updateUserProfile(userId, { achievements: currentAchievements });

            // ★★★ ПОКАЗЫВАЕМ УВЕДОМЛЕНИЯ И СОХРАНЯЕМ СОБЫТИЯ ДЛЯ НОВЫХ ДОСТИЖЕНИЙ ★★★
            for (const id of newUnlocked) {
                const ach = ACHIEVEMENTS_CONFIG.find((a) => a.id === id);
                if (ach) {
                    // Сохраняем событие о новом достижении
                    await saveUserEvent(userId, 'achievement_unlocked', {
                        achievementId: ach.id,
                        achievementName: ach.name,
                        achievementIcon: ach.icon
                    });

                    // Показываем уведомление
                    showAchievementNotification(id);
                }
            }
        }

        return results;
    } catch (error) {
        console.error('Ошибка проверки достижений:', error);
        return null;
    }
}

function renderAchievements() {
    const user = firebase.auth().currentUser;
    if (!user) return;

    const visible = getAchievementsVisibility();
    const container = document.getElementById('achievementsContainer');
    if (container) {
        container.classList.toggle('hidden', !visible);
    }
    if (!visible) return;

    getUserProfile(user.uid).then((result) => {
        if (!result.success) return;
        const achievements = result.data.achievements || {};
        const icons = document.querySelectorAll('.achievement-icon');
        icons.forEach((el) => {
            const id = el.dataset.achievement;
            const unlocked = achievements[id] === true;
            el.classList.remove('unlocked', 'locked');
            el.classList.add(unlocked ? 'unlocked' : 'locked');
        });
    });
}

function openAchievementsModal() {
    const user = firebase.auth().currentUser;
    if (!user) {
        showToast('⚠️ Авторизуйтесь, чтобы увидеть достижения');
        return;
    }
    getUserProfile(user.uid).then(async (result) => {
        if (!result.success) return;
        const profile = result.data;
        const achievements = profile.achievements || {};
        const workoutsResult = await getUserWorkoutsFromFirestore(user.uid);
        const workouts = workoutsResult.success ? workoutsResult.data : [];

        // Собираем прогресс для каждого достижения
        const progressList = [];
        for (const ach of ACHIEVEMENTS_CONFIG) {
            let progress = '';
            let isUnlocked = achievements[ach.id] === true;
            // Для каждого достижения вычисляем прогресс (для отображения в модалке)
            switch (ach.id) {
                case 'friendly': {
                    const friends = profile.friends || [];
                    progress = `${friends.length}/10`;
                    break;
                }
                case 'marathoner': {
                    const filtered = workouts.filter((w) => getParentCategory(getWorkoutIcon(w)) === 'strength');
                    progress = `${filtered.length}/100`;
                    break;
                }
                case 'fitnessMaster': {
                    const filtered = workouts.filter((w) => getParentCategory(getWorkoutIcon(w)) === 'fitness');
                    progress = `${filtered.length}/100`;
                    break;
                }
                case 'vip': {
                    progress = profile.premium === true ? '✓' : '—';
                    break;
                }
                case 'unstoppable': {
                    const streak = profile.streakDays || 0;
                    progress = `${streak}/21`; // ← ИЗМЕНЕНО (было /14)
                    break;
                }
                case 'ironEndurance': {
                    const totalSeconds = workouts.reduce((sum, w) => sum + (w.durationSeconds || 0), 0);
                    const minutes = Math.floor(totalSeconds / 60);
                    progress = `${minutes}/1000`;
                    break;
                }
                case 'masterOfStyles': {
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
                    const counts = {};
                    categories.forEach((c) => (counts[c] = 0));
                    workouts.forEach((w) => {
                        const icon = getWorkoutIcon(w);
                        const cat = getCategoryByIcon(icon);
                        if (cat && counts[cat] !== undefined) {
                            counts[cat] = (counts[cat] || 0) + 1;
                        }
                    });
                    const done = categories.filter((c) => (counts[c] || 0) >= 10).length;
                    progress = `${done}/${categories.length}`;
                    break;
                }
                default:
                    progress = '';
            }
            progressList.push({
                ...ach,
                unlocked: isUnlocked,
                progress: progress
            });
        }

        // Рендерим модалку
        const list = document.getElementById('achievementsList');
        if (!list) return;
        list.innerHTML = progressList
            .map(
                (ach) => `
    <div class="achievement-modal-item">
        <div class="achievement-modal-icon ${escapeHtml(ach.unlocked ? 'unlocked' : 'locked')}">
            <i class="${escapeHtml(ach.icon)}"></i>
        </div>
        <div class="achievement-modal-info">
            <div class="achievement-modal-name">${escapeHtml(ach.name)}</div>
            <div class="achievement-modal-desc">${escapeHtml(ach.description)}</div>
        </div>
        <div class="achievement-modal-progress">
            <div class="achievement-modal-progress-text ${escapeHtml(ach.unlocked ? 'unlocked' : 'locked')}">
                ${escapeHtml(ach.progress)}
            </div>
        </div>
    </div>
`
            )
            .join('');

        openModal('achievementsModal');
    });
}

// Обёртка для вызова проверки достижений после завершения тренировки
async function updateAchievementsAfterWorkout() {
    const user = await getFirebaseUser();
    if (!user) return;
    await checkAllAchievements(user.uid);
    renderAchievements();
}

// =================== УВЕДОМЛЕНИЕ О ДОСТИЖЕНИИ ===================
function showAchievementNotification(achievementId) {
    const ach = ACHIEVEMENTS_CONFIG.find((a) => a.id === achievementId);
    if (!ach) return;

    // Проверяем, не показывали ли уже уведомление для этого достижения
    const notificationKey = 'achievement_notified_' + achievementId;
    if (localStorage.getItem(notificationKey) === 'true') return;

    // Показываем уведомление
    showNotification('🏆', `Новое достижение: ${ach.name}!`, null, true, function () {
        window.navigateTo('profile');
        TabManager.profile('my');
    });

    // Отмечаем, что уведомление показано
    localStorage.setItem(notificationKey, 'true');
}

// =================== НАСТРОЙКА: СКРЫТИЕ ДОСТИЖЕНИЙ ===================
const ACHIEVEMENTS_VISIBILITY_KEY = 'achievementsVisible';

function getAchievementsVisibility() {
    return localStorage.getItem(ACHIEVEMENTS_VISIBILITY_KEY) !== 'false';
}

function updateAchievementsVisibilityUI(visible) {
    const statusEl = document.getElementById('achievementsStatus');
    if (statusEl) {
        statusEl.textContent = visible ? 'Показаны' : 'Скрыты';
    }
    const container = document.getElementById('achievementsContainer');
    if (container) {
        container.classList.toggle('hidden', !visible);
    }
}

function loadAchievementsVisibility() {
    const visible = getAchievementsVisibility();
    updateAchievementsVisibilityUI(visible);
}

function toggleAchievementsVisibility() {
    const current = getAchievementsVisibility();
    const newState = !current;

    showConfirmModal(
        newState ? 'Показать достижения?' : 'Скрыть достижения?',
        newState
            ? 'Достижения снова будут видны в вашем профиле и в рейтингах пользователей.'
            : 'Достижения будут скрыты из вашего профиля и из рейтингов пользователей.',
        function () {
            localStorage.setItem(ACHIEVEMENTS_VISIBILITY_KEY, String(newState));
            updateAchievementsVisibilityUI(newState);

            // ★★★ В FIRESTORE ★★★
            syncSaveToFirestore('achievementsVisible', newState);

            showToast(`✅ Достижения ${newState ? 'показаны' : 'скрыты'}`);
        },
        newState ? 'Показать' : 'Скрыть'
    );
}

// =================== ОБНОВЛЕНИЕ ДОСТИЖЕНИЙ В ЛЮБОМ КОНТЕЙНЕРЕ ===================
function updateAchievementsUI(containerId, achievements) {
    const container = document.getElementById(containerId);
    if (!container) {
        console.warn('Контейнер ' + containerId + ' не найден');
        return;
    }
    // Получаем все иконки достижений внутри контейнера
    const icons = container.querySelectorAll('.achievement-icon');
    icons.forEach((el) => {
        const id = el.dataset.achievement;
        const unlocked = achievements && achievements[id] === true;
        el.classList.remove('unlocked', 'locked');
        el.classList.add(unlocked ? 'unlocked' : 'locked');
    });
}

function openLevelInfoModal() {
    const user = firebase.auth().currentUser;
    if (!user) {
        showToast('❌ Авторизуйтесь');
        return;
    }
    getUserProfile(user.uid).then((result) => {
        if (!result.success) return;
        const profile = result.data;
        const xp = profile.totalXp || 0;
        const currentLevel = getCurrentLevel(xp);
        const progress = getXpProgress(xp);
        const nextLevel = getNextLevel(xp);

        // ★★★ ОКРУГЛЯЕМ XP ДО ЦЕЛОГО ★★★
        const xpRounded = Math.round(xp);
        const progressText = nextLevel ? `${xpRounded}/${nextLevel.minXp} XP` : `${xpRounded}+ XP`;

        document.getElementById('levelInfoLvl').textContent = currentLevel.id + ' LVL';
        document.getElementById('levelInfoTitle').textContent = currentLevel.name;
        document.getElementById('levelInfoProgress').textContent = progressText;
        document.getElementById('levelInfoFill').style.width = progress + '%';

        openModal('levelInfoModal');
    });
}

document.getElementById('levelInfoOkBtn')?.addEventListener('click', function () {
    closeModal('levelInfoModal');
    openAchievementsModal();
});

// =================== СЕРИЯ ТРЕНИРОВОК ===================
async function calculateStreak(userId) {
    const cacheKey = `streak_${userId}`;
    const cached = Cache.getAggregate(cacheKey);
    if (cached !== null && cached !== undefined) return cached;

    try {
        const result = await getUserWorkoutsFromFirestore(userId); // ← уже кэш
        if (!result.success) return 0;

        const workouts = result.data.filter(countsAsWorkout);

        if (workouts.length === 0) {
            Cache.setAggregate(cacheKey, 0);
            return 0;
        }

        const dates = new Set();
        workouts.forEach((w) => {
            const d = new Date(w.date);
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            dates.add(key);
        });

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        let streak = 0;
        let current = new Date(today);

        const todayKey = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}-${String(current.getDate()).padStart(2, '0')}`;
        if (!dates.has(todayKey)) current.setDate(current.getDate() - 1);

        while (true) {
            const key = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}-${String(current.getDate()).padStart(2, '0')}`;
            if (dates.has(key)) {
                streak++;
                current.setDate(current.getDate() - 1);
            } else break;
        }

        Cache.setAggregate(cacheKey, streak);
        return streak;
    } catch (error) {
        console.error('❌ Ошибка подсчёта серии:', error);
        return 0;
    }
}

// =================== ОТОБРАЖЕНИЕ СЕРИИ ===================
async function updateProfileStreak() {
    const user = await getFirebaseUser();
    if (!user) return;

    const streakEl = document.getElementById('profileStreakValue');
    const streakContainer = document.getElementById('profileStreak');
    if (!streakEl || !streakContainer) return;

    const streak = await calculateStreak(user.uid);
    streakEl.textContent = streak;

    // ★★★ СОХРАНЯЕМ В FIRESTORE ★★★
    const profileResult = await getUserProfile(user.uid);
    if (profileResult.success && profileResult.data.streakDays !== streak) {
        await updateUserProfile(user.uid, { streakDays: streak });
    }

    // Если 0 — приглушаем цвет
    if (streak === 0) {
        streakContainer.classList.add('zero');
    } else {
        streakContainer.classList.remove('zero');
    }

    return streak;
}

// =================== МОДАЛКА: СЕРИЯ ТРЕНИРОВОК ===================
async function openStreakModal() {
    const user = await getFirebaseUser();
    if (!user) return;

    const streak = await calculateStreak(user.uid);

    // ★★★ ЗАПОЛНЯЕМ ЗНАЧЕНИЕ ★★★
    const valueEl = document.getElementById('streakModalValue');
    if (valueEl) valueEl.textContent = streak;

    // ★★★ МЕНЯЕМ ТЕКСТ В ЗАВИСИМОСТИ ОТ СЕРИИ ★★★
    const text1 = document.getElementById('streakModalText1');
    const text2 = document.getElementById('streakModalText2');
    const text3 = document.getElementById('streakModalText3');

    if (streak === 0) {
        if (text1) text1.textContent = 'У вас пока нет активной серии.';
        if (text2) text2.textContent = 'Выполните тренировку сегодня, чтобы начать серию.';
        if (text3) text3.textContent = 'Тренируйтесь каждый день — серия будет расти.';
    } else if (streak < 21) {
        if (text1)
            text1.textContent = `Вы тренируетесь ${streak} ${declOfNum(streak, ['день', 'дня', 'дней'])} подряд!`;
        if (text2) text2.textContent = 'До достижения "21 день подряд" осталось совсем немного.';
        if (text3) text3.textContent = 'Не пропускайте дни, чтобы не сбросить серию.';
    } else {
        if (text1)
            text1.textContent = `Невероятно! ${streak} ${declOfNum(streak, ['день', 'дня', 'дней'])} подряд!`;
        if (text2) text2.textContent = 'Вы настоящий чемпион дисциплины.';
        if (text3) text3.textContent = 'Так держать! Продолжайте тренироваться каждый день.';
    }

    openModal('streakModal');
}

// ★★★ СКЛОНЕНИЕ СЛОВ ★★★
function declOfNum(n, titles) {
    const cases = [2, 0, 1, 1, 1, 2];
    return titles[n % 100 > 4 && n % 100 < 20 ? 2 : cases[n % 10 < 5 ? n % 10 : 5]];
}

window.openStreakModal = openStreakModal;

// =================== ЕЖЕМЕСЯЧНЫЕ ЗНАЧКИ ===================
const MONTHLY_BADGES_KEY = 'sportapp_monthly_badges';
const MONTHS_GOAL = 15;

const MONTH_EMOJI = ['❄️', '💝', '🌷', '🌧️', '🌸', '☀️', '🏄', '🌻', '🍂', '🎃', '☕', '🎄'];
const MONTH_NAMES = [
    'Январь',
    'Февраль',
    'Март',
    'Апрель',
    'Май',
    'Июнь',
    'Июль',
    'Август',
    'Сентябрь',
    'Октябрь',
    'Ноябрь',
    'Декабрь'
];

/** Получить объект значков */
function getMonthlyBadges() {
    try {
        const saved = localStorage.getItem(MONTHLY_BADGES_KEY);
        if (saved) return JSON.parse(saved);
    } catch (e) {
        console.warn('Ошибка чтения значков:', e);
    }
    return {};
}

/** Загрузить значки из Firestore и обновить кэш + UI */
async function loadMonthlyBadgesFromFirestore() {
    try {
        const badgesData = await syncLoadWithFallback('monthlyBadges', MONTHLY_BADGES_KEY, null);
        if (badgesData) {
            const parsed = typeof badgesData === 'string' ? JSON.parse(badgesData) : badgesData;
            localStorage.setItem(MONTHLY_BADGES_KEY, JSON.stringify(parsed));
        }
        renderMonthlyBadges();
    } catch (e) {
        console.warn('⚠️ Ошибка загрузки значков:', e);
    }
}

/** Сохранить значки */
function saveMonthlyBadges(badges) {
    localStorage.setItem(MONTHLY_BADGES_KEY, JSON.stringify(badges));
    syncSaveToFirestore('monthlyBadges', badges);
}

/** Получить сегодняшнюю дату в формате "2026-01-15" */
function getTodayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Получить ключ текущего месяца "2026-01" */
function getCurrentMonthKey() {
    return getTodayKey().slice(0, 7);
}

/** Начислить балл, если все 3 задания сегодня выполнены */
async function addMonthlyPointIfAllDone() {
    if (!dailyTasksList || dailyTasksList.length === 0) return;

    // Все задания выполнены?
    if (!dailyTasksList.every((t) => t.completed)) return;

    const todayKey = getTodayKey();
    const monthKey = getCurrentMonthKey();
    const badges = getMonthlyBadges();
    const month = badges[monthKey] || { points: 0, closedDays: [], golden: false };

    // Уже засчитано сегодня?
    if (month.closedDays.includes(todayKey)) return;

    // Начисляем балл
    month.closedDays.push(todayKey);
    month.points = month.closedDays.length;

    const justGotGolden = month.points >= MONTHS_GOAL && !month.golden;
    if (justGotGolden) {
        month.golden = true;
    }

    badges[monthKey] = month;
    saveMonthlyBadges(badges);

    // Обновляем UI
    renderMonthlyBadges();

    // Уведомление о золотом значке
    if (justGotGolden) {
        const user = await getFirebaseUser();
        if (user) {
            const profileResult = await getUserProfile(user.uid);
            if (profileResult.success) {
                const currentXp = profileResult.data.totalXp || 0;
                await updateUserProfile(user.uid, { totalXp: currentXp + 50 });
            }
        }

        showNotification(
            '🏅',
            `Золотой значок за ${MONTH_NAMES[new Date().getMonth()]} получен! +50 XP`,
            null,
            true,
            function () {
                TabManager.stats('personal');
                window.navigateTo('stats');
                setTimeout(() => {
                    const block = document.getElementById('monthly-badges-block');
                    if (block) {
                        block.classList.add('open');
                        block.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                }, 300);
            }
        );
    } else {
        showToast(`⭐ +1 балл! Всего за месяц: ${month.points}/${MONTHS_GOAL}`);
    }
}

/** Рендер значков в блоке */
function renderMonthlyBadges() {
    const container = document.getElementById('monthlyBadgesContainer');
    if (!container) return;

    const badges = getMonthlyBadges();
    const currentYear = new Date().getFullYear();

    let html = '';
    for (let m = 0; m < 12; m++) {
        const monthKey = `${currentYear}-${String(m + 1).padStart(2, '0')}`;
        const month = badges[monthKey] || { points: 0, golden: false };
        const emoji = MONTH_EMOJI[m];

        html += `
            <div class="month-badge ${escapeHtml(month.golden ? 'golden' : '')}"
                 onclick="openMonthBadgeModal(${htmlArgument(monthKey)})"
                 data-month="${escapeHtml(m)}"
                 title="${escapeHtml(MONTH_NAMES[m])} — ${escapeHtml(month.points)}/${escapeHtml(MONTHS_GOAL)}">
                <span class="month-badge-emoji">${escapeHtml(emoji)}</span>
            </div>
        `;
    }

    container.innerHTML = html;
}

/** Открыть модалку с деталями месяца */
function openMonthBadgeModal(monthKey) {
    const [year, monthStr] = monthKey.split('-');
    const monthIndex = parseInt(monthStr, 10) - 1;

    const badges = getMonthlyBadges();
    const data = badges[monthKey] || { points: 0, closedDays: [], golden: false };

    document.getElementById('monthBadgeModalTitle').textContent = `${MONTH_NAMES[monthIndex]} ${year}`;
    document.getElementById('monthBadgeModalEmoji').textContent = MONTH_EMOJI[monthIndex];
    document.getElementById('monthBadgeModalProgress').textContent = `${data.points}/${MONTHS_GOAL}`;

    const percent = Math.min(100, Math.round((data.points / MONTHS_GOAL) * 100));
    document.getElementById('monthBadgeModalFill').style.width = percent + '%';

    openModal('monthBadgeModal');
}

window.openMonthBadgeModal = openMonthBadgeModal;
