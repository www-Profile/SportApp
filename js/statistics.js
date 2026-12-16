// =================== ЕДИНАЯ ФУНКЦИЯ ОБНОВЛЕНИЯ СТАТИСТИКИ ===================
let statsUpdatePending = false;

function updateStats(tab) {
    // Если вкладка не передана — берём из TabManager
    const currentTab = tab || TabManager.state.stats || 'personal';

    // Защита от одновременных вызовов
    if (statsUpdatePending) {
        return;
    }

    statsUpdatePending = true;

    try {
        if (currentTab === 'world') {
            // ★ Первая волна — только самое видимое (одно поле)
            loadGlobalStats();

            // ★ Вторая волна — после отрисовки
            const runLater = () => {
                // ★ Волна 1: рейтинг мира (визуально важный) + счётчик пользователей
                loadGlobalUsersCount();
                loadWorldLeaderboard();
            };

            const runVeryLate = () => {
                // ★ Волна 2: остальное — после того, как первый рендер устоялся
                loadOnlineUsersCount();
                loadCommunityAchievements();
                loadFriendsLeaderboard();
            };

            if ('requestIdleCallback' in window) {
                requestIdleCallback(runLater, { timeout: 1000 });
                setTimeout(() => {
                    requestIdleCallback(runVeryLate, { timeout: 3000 });
                }, 800);
            } else {
                setTimeout(runLater, 100);
                setTimeout(runVeryLate, 800);
            }

            setTimeout(() => {
                applySavedWorldStatsOrder();
                statsUpdatePending = false;
            }, 200);
        } else {
            loadStats();
            setTimeout(() => {
                statsUpdatePending = false;
            }, 200);
        }
    } catch (error) {
        console.error('❌ [updateStats] Ошибка:', error);
        statsUpdatePending = false;
    }
}

// ===================КАТЕГОРИИ ТРЕНИРОВОК ===================
document.querySelectorAll('.item-card').forEach((card) => {
    card.addEventListener('click', async function (e) {
        const name = this.dataset.category;
        if (!name) return;

        // ★★★ НЕ ОБРАБАТЫВАЕМ КЛИК, ЕСЛИ БЛОК ЗАКРЫТ ★★★
        const parentBlock = this.closest('.section-block');
        if (parentBlock && !parentBlock.classList.contains('open')) {
            e.stopPropagation();
            return;
        }

        let parentCategory = null;
        let categoryData = null;

        for (const parent in exercisesData) {
            if (exercisesData[parent] && exercisesData[parent][name]) {
                parentCategory = parent;
                categoryData = exercisesData[parent][name];
                break;
            }
        }

        let isPremium = false;
        if (categoryData && categoryData._premium === true) {
            isPremium = true;
        }
        if (parentCategory === 'Особые') {
            isPremium = true;
        }

        if (isPremium && !hasPremium()) {
            openModal('premiumModal');
            return;
        }

        // ★★★ ГТО: пол берём из профиля и сразу открываем нужный гендер ★★★
        if (categoryData && categoryData._gender === true) {
            let gender = localStorage.getItem('userGender');

            // Если в localStorage нет — запрашиваем из Firestore
            if (!gender) {
                try {
                    const user = await getFirebaseUser();
                    if (user) {
                        const profileResult = await getUserProfile(user.uid);
                        if (profileResult.success) {
                            gender = normalizeGender(profileResult.data.gender);
                            localStorage.setItem('userGender', gender);
                        }
                    }
                } catch (err) {
                    console.warn('Не удалось получить пол из профиля:', err);
                }
            }

            const gtoGender = gender === 'female' ? 'Женский' : 'Мужской';

            window.navigateTo('level-select', {
                category: name,
                gtoGender: gtoGender,
                parentCategory: 'Особые'
            });
            return;
        }

        window.navigateTo('level-select', { category: name });
    });
});

// ===================СТАТИСТИКА ===================
function isMorningWorkout(workout) {
    return getWorkoutIcon(workout) === 'charging' || workout.category === 'Зарядка';
}

function countsAsWorkout(workout) {
    return !!getWorkoutIcon(workout) && !isMorningWorkout(workout) && !workout.isSingle;
}

function countWorldWorkouts(workouts) {
    return workouts.filter(w => w.icon && w.icon !== 'charging' && w.isSingle !== true).length;
}

let statsInsights = null;
async function loadStats() {
    statsInsights = null;
    const user = await getFirebaseUser();
    window.MuscleMap?.prepare();
    if (!user) return;
    const profile = getUserProfile(user.uid);
    const placeholders = [];
    for (const id of ['exerciseMuscleStats', 'categoriesStats', 'workoutHistory']) {
        const node = document.getElementById(id);
        if (!node || node.childElementCount) continue;
        node.innerHTML = Skeleton.historyRowList(3);
        placeholders.push(...node.children);
    }
    const result = await getUserWorkoutsFromFirestore(user.uid).finally(() => {
        for (const row of placeholders) row.remove();
    });
    if (firebase.auth().currentUser?.uid !== user.uid) return;
    if (!result.success) {
        window.MuscleMap?.error();
        return;
    }

    // ★★★ ИСКЛЮЧАЕМ ЗАРЯДКУ И ОДИНОЧНЫЕ УПРАЖНЕНИЯ (ДЛЯ ТРЕНИРОВОК) ★★★
    const workouts = result.data.filter(countsAsWorkout);

    // ★★★ ДЛЯ ПОДСЧЁТА УПРАЖНЕНИЙ БЕРЁМ ВСЕ, ВКЛЮЧАЯ ОДИНОЧНЫЕ ★★★
    const allWorkouts = result.data.filter((w) => !isMorningWorkout(w));
    // Остальная статистика доступна, пока загружается профиль для карты.
    profile.then(profileResult => {
        if (firebase.auth().currentUser?.uid !== user.uid) return;
        if (!profileResult.success) return window.MuscleMap?.error('Не удалось загрузить профиль. Откройте статистику ещё раз.');
        // Только карта получает полную историю, включая зарядку.
        window.MuscleMap?.update(result.data, normalizeGender(profileResult.data.gender));
    });

    // === ОБЩАЯ СТАТИСТИКА ===
    const total = workouts.length;
    const totalSeconds = workouts.reduce((sum, w) => sum + (w.durationSeconds || 0), 0);
    const totalMinutes = Math.floor(totalSeconds / 60);
    const totalExercises = allWorkouts.reduce((sum, w) => {
        const completed = w.exercises?.filter((e) => e.completed === true).length || 0;
        return sum + completed;
    }, 0);

    statsInsights = {
        uid: user.uid, count: total, seconds: totalSeconds,
        worldCount: countWorldWorkouts(result.data),
        longest: workouts.reduce((max,w) => Math.max(max, w.durationSeconds || 0), 0),
        done: workouts.reduce((n,w) => n + (w.exercises || []).filter(e => e.completed === true).length, 0)
    };
    const totalWorkoutsEl = document.getElementById('totalWorkouts');
    const totalMinutesEl = document.getElementById('totalMinutes');
    const totalExercisesEl = document.getElementById('totalExercises');

    if (totalWorkoutsEl) totalWorkoutsEl.textContent = total;
    if (totalMinutesEl) totalMinutesEl.textContent = totalMinutes;
    if (totalExercisesEl) totalExercisesEl.textContent = totalExercises;

    const exerciseCounts = {};
    allWorkouts.forEach((w) => {
        (w.exercises || []).forEach((ex) => {
            if (ex.completed) {
                // ★ Сначала пробуем category, fallback на иконку
                const icon = ex.icon || getExerciseIcon(ex.name);
                const category = ex.category || getCategoryByIcon(icon);
                if (category && category !== 'Зарядка') {
                    exerciseCounts[category] = (exerciseCounts[category] || 0) + 1;
                }
            }
        });
    });

    const exercisesContainer = document.getElementById('exerciseMuscleStats');
    if (exercisesContainer) {
        const displayCategories = ['Руки', 'Плечи', 'Пресс', 'Грудь', 'Спина', 'Ноги', 'Ягодицы'];
        const maxCount = Math.max(1, ...Object.values(exerciseCounts));
        exercisesContainer.innerHTML = displayCategories
            .map((cat) => {
                const count = exerciseCounts[cat] || 0;
                const percent = Math.round((count / maxCount) * 100);
                return `<div class="stat-item" data-muscle-name="${escapeHtml(cat)}"><span class="stat-name">${escapeHtml(cat)}</span><div class="stat-bar"><div class="stat-fill" style="width:${escapeHtml(percent)}%;"></div></div><span class="stat-count">${escapeHtml(count)}</span></div>`;
            })
            .join('');
    }

    // === ТРЕНИРОВКИ ПО КАТЕГОРИЯМ (ТОЛЬКО ПО ИКОНКАМ) ===
    const categoryCounts = {};
    workouts.forEach((w) => {
        const icon = getWorkoutIcon(w);
        if (!icon) return;
        const category = getCategoryByIcon(icon);
        if (category && category !== 'Зарядка') {
            categoryCounts[category] = (categoryCounts[category] || 0) + 1;
        }
    });

    const categoriesContainer = document.getElementById('categoriesStats');
    if (categoriesContainer) {
        const displayCategories = [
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
        const maxCount = Math.max(1, ...Object.values(categoryCounts));
        categoriesContainer.innerHTML = displayCategories
            .map((cat) => {
                const count = categoryCounts[cat] || 0;
                const percent = Math.round((count / maxCount) * 100);
                return `<div class="stat-item" data-category-name="${escapeHtml(cat)}"><span class="stat-name">${escapeHtml(cat)}</span><div class="stat-bar"><div class="stat-fill" style="width:${escapeHtml(percent)}%;"></div></div><span class="stat-count">${escapeHtml(count)}</span></div>`;
            })
            .join('');
    }

    // === КАЛЕНДАРЬ ===
    renderCalendar(currentMonth, currentYear);

    // === ИСТОРИЯ ТРЕНИРОВОК ★ с фильтрами ===
    _historyAllWorkouts = workouts.slice().sort((a, b) => new Date(b.date) - new Date(a.date));
    initHistoryFilters();
    renderWorkoutHistory();
    applyStatsTab(activeStatsTab);
    initAccordion();

    // ★★★ РЕНДЕРИМ ЕЖЕМЕСЯЧНЫЕ ЗНАЧКИ ★★★
    renderMonthlyBadges();

    // ★★★ ПРИМЕНЯЕМ ПОРЯДОК БЛОКОВ ★★★
    applySavedStatsOrder();

    // ★★★ ОТЛОЖЕННАЯ ЗАГРУЗКА: не блокируем первый рендер ★★★
    const runDeferred = () => {
        loadPremiumStats();
        scheduleBodyMeasurements();
    };

    if ('requestIdleCallback' in window) {
        requestIdleCallback(runDeferred, { timeout: 2000 });
    } else {
        setTimeout(runDeferred, 400);
    }
}

// =================== КАЛЕНДАРЬ ===================
async function renderCalendar(month, year) {
    const monthNames = [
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
    const monthYearEl = document.getElementById('currentMonthYear');
    if (monthYearEl) monthYearEl.textContent = `${monthNames[month]} ${year}`;

    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startDayOfWeek = firstDay.getDay() || 7;
    const container = document.getElementById('calendarDays');
    if (!container) return;

    container.innerHTML = '';

    for (let i = 1; i < startDayOfWeek; i++) {
        const empty = document.createElement('div');
        empty.classList.add('calendar-empty');
        container.appendChild(empty);
    }

    const today = new Date();
    const user = await getFirebaseUser();

    // ★★★ ПОЛУЧАЕМ ДАТЫ ТРЕНИРОВОК ★★★
    let workoutDates = [];
    if (user) {
        const result = await getUserWorkoutsFromFirestore(user.uid);
        if (result.success) {
            workoutDates = result.data
                .filter((w) => {
                    const icon = getWorkoutIcon(w);
                    return icon && !isMorningWorkout(w);
                })
                .map((w) => new Date(w.date));
        }
    }

    // ★★★ ПОДСЧИТЫВАЕМ КОЛИЧЕСТВО ТРЕНИРОВОК ПО ДНЯМ ★★★
    const workoutCount = {};
    workoutDates.forEach((d) => {
        const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
        workoutCount[key] = (workoutCount[key] || 0) + 1;
    });

    for (let day = 1; day <= daysInMonth; day++) {
        const dayEl = document.createElement('div');
        dayEl.classList.add('calendar-day');
        dayEl.textContent = day;

        const key = `${year}-${month}-${day}`;
        const count = workoutCount[key] || 0;

        // ★★★ ВЫДЕЛЯЕМ В ЗАВИСИМОСТИ ОТ КОЛИЧЕСТВА ТРЕНИРОВОК ★★★
        if (count === 1) {
            dayEl.classList.add('calendar-day-has-workout-1');
        } else if (count >= 2) {
            dayEl.classList.add('calendar-day-has-workout-2');
        }

        // ★★★ ВЫДЕЛЯЕМ СЕГОДНЯШНИЙ ДЕНЬ ★★★
        if (day === today.getDate() && month === today.getMonth() && year === today.getFullYear()) {
            dayEl.classList.add('calendar-day-today');
        }

        // ★★★ ДОБАВЛЯЕМ ОБРАБОТЧИК КЛИКА ДЛЯ ОТКРЫТИЯ МОДАЛКИ С ТРЕНИРОВКАМИ ЗА ДЕНЬ ★★★
        dayEl.addEventListener('click', function () {
            openDayWorkoutsModal(year, month, day);
        });

        container.appendChild(dayEl);
    }
}

document.getElementById('prevMonth')?.addEventListener('click', () => {
    currentMonth--;
    if (currentMonth < 0) {
        currentMonth = 11;
        currentYear--;
    }
    renderCalendar(currentMonth, currentYear);
});
document.getElementById('nextMonth')?.addEventListener('click', () => {
    currentMonth++;
    if (currentMonth > 11) {
        currentMonth = 0;
        currentYear++;
    }
    renderCalendar(currentMonth, currentYear);
});

// =================== ПРЕМИУМ СТАТИСТИКА: НАГРУЗОЧНЫЙ ИНДЕКС ПО НЕДЕЛЯМ ===================

let weeklyLoadStartDate = new Date();
weeklyLoadStartDate.setDate(1);
weeklyLoadStartDate.setMonth(weeklyLoadStartDate.getMonth() - 1);

function calculateTrainingLoad(workout) {
    let totalLoad = 0;
    if (workout.exercises) {
        workout.exercises.forEach((ex) => {
            const sets = parseInt(ex.sets) || 0;
            const repsStr = String(ex.reps || '');
            if (repsStr.includes('сек') || repsStr.includes('с')) {
                const secs = parseFloat(repsStr.replace(/[^0-9.]/g, '')) || 0;
                totalLoad += sets * (secs / 10);
            } else {
                const reps = parseFloat(repsStr) || 0;
                totalLoad += sets * reps;
            }
        });
    }
    const durationBonus = (workout.durationSeconds || 0) / 60;
    totalLoad += durationBonus * 0.5;
    return Math.round(totalLoad);
}

function getWeeksInRange(startDate, endDate) {
    const weeks = [];

    // Находим первый понедельник, который >= startDate
    let current = new Date(startDate);
    const day = current.getDay();
    const diff = day === 0 ? 6 : day - 1;
    current.setDate(current.getDate() - diff);

    while (current < startDate) {
        current.setDate(current.getDate() + 7);
    }

    if (current > startDate) {
        current.setDate(current.getDate() - 7);
    }

    while (current <= endDate) {
        const weekEnd = new Date(current);
        weekEnd.setDate(weekEnd.getDate() + 6);

        const weekStart = new Date(current);
        const weekFinish = new Date(weekEnd);

        const hasOverlap = weekStart <= endDate && weekFinish >= startDate;

        if (hasOverlap) {
            weeks.push({
                start: new Date(weekStart),
                end: new Date(weekFinish),
                key: weekStart.toISOString().split('T')[0]
            });
        }

        current.setDate(current.getDate() + 7);
    }

    return weeks;
}

function formatWeekDate(date) {
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    return `${d}.${m}`;
}

function renderWeeklyLoadChart(weeklyData, weeks) {
    const container = document.getElementById('weeklyLoadChart');
    if (!container) return;

    const today = new Date().setHours(0,0,0,0);
    if (statsInsights) statsInsights.weeks = weeks.filter(w => w.end < today).map(w => weeklyData[w.key] || 0);
    const values = Object.values(weeklyData).filter((v) => v > 0);
    const maxLoad = Math.max(0, ...values);
    const chartHeight = 180;

    let html = `<div style="position:relative; padding:0.5rem;  background-image:
        linear-gradient(rgba(100, 100, 100, 0.1) 1px, transparent 1px),
        linear-gradient(90deg, rgba(100, 100, 100, 0.1) 1px, transparent 1px);
        background-size: 20px 20px; border-radius:12px; min-height:${escapeHtml(chartHeight + 40)}px;">`;

    html += `<div style="display:flex; align-items:flex-end; gap:0.5rem; height:${escapeHtml(chartHeight)}px; padding-top:0.5rem;">`;

    weeks.forEach((week) => {
        const load = weeklyData[week.key] || 0;
        const percent = maxLoad > 0 ? (load / maxLoad) * 100 : 0;
        const barHeight = Math.max(4, (percent / 100) * (chartHeight - 20));
        const label = `${formatWeekDate(week.start)}-${formatWeekDate(week.end)}`;
        const percentDisplay = Math.round((load / maxLoad) * 100);
        const showInside = barHeight > 30;

        html += `
    <div style="flex:1; display:flex; flex-direction:column; align-items:center; gap:0.2rem; height:100%; justify-content:flex-end;">
        <span style="font-size:0.7rem; font-weight:700; color:var(--accent);">${escapeHtml(load > 0 ? load : '')}</span>
        <div style="width:100%; height:${escapeHtml(barHeight)}px; background:var(--accent); border-radius:6px 6px 0 0; min-height:4px; display:flex; align-items:flex-start; justify-content:center; padding-top:4px;">
            ${load > 0 && showInside ? `<span style="font-size:0.6rem; font-weight:700; color:var(--white);">${escapeHtml(percentDisplay)}%</span>` : ''}
        </div>
        <span style="font-size:0.55rem; color:var(--slate); text-align:center; line-height:1.2;">${escapeHtml(label)}</span>
    </div>
`;
    });

    html += `</div>`;

    const avg = values.length > 0 ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0;
    const total = values.reduce((a, b) => a + b, 0);
    const minValue = values.length > 0 ? Math.min(...values) : 0;

    html += `
    <div class="weekly-load-info">
        <span>Всего: ${escapeHtml(total)} ед.</span>
        <span>Средний: ${escapeHtml(avg)} ед.</span>
        <span>Макс: ${escapeHtml(maxLoad)} ед.</span>
        <span>Минимум: ${escapeHtml(minValue)} ед.</span>
    </div>
`;

    html += `</div>`;
    container.innerHTML = html;
}

async function loadPremiumStats() {
    // ★★★ УБИРАЕМ ПРОВЕРКУ PREMIUM ★★★
    const user = await getFirebaseUser();
    if (!user) return;

    const result = await getUserWorkoutsFromFirestore(user.uid);
    if (!result.success) return;

    const workouts = result.data.filter((w) => {
        const icon = getWorkoutIcon(w);
        return icon && !isMorningWorkout(w);
    });

    const workoutLoads = {};
    workouts.forEach((w) => {
        const date = new Date(w.date);
        const day = date.getDay();
        const diff = date.getDate() - day + (day === 0 ? -6 : 1);
        const monday = new Date(date);
        monday.setDate(diff);
        const weekKey = monday.toISOString().split('T')[0];
        const load = calculateTrainingLoad(w);
        if (workoutLoads[weekKey]) {
            workoutLoads[weekKey] += load;
        } else {
            workoutLoads[weekKey] = load;
        }
    });

    const now = new Date();
    const offset = window._monthOffset || 0;
    now.setMonth(now.getMonth() + offset);

    const monthStart = new Date(now);
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const monthEnd = new Date(now);
    monthEnd.setDate(1);
    monthEnd.setMonth(monthEnd.getMonth() + 1);
    monthEnd.setDate(monthEnd.getDate() - 1);
    monthEnd.setHours(23, 59, 59, 999);

    const startDate = new Date(now);
    startDate.setDate(1);
    startDate.setDate(startDate.getDate() - 7);

    const endDate = new Date(now);
    endDate.setDate(1);
    endDate.setMonth(endDate.getMonth() + 1);
    endDate.setDate(endDate.getDate() - 1);
    endDate.setDate(endDate.getDate() + 7);

    const weeks = getWeeksInRange(startDate, endDate);

    const filteredWeeks = weeks.filter((week) => {
        const weekStart = week.start;
        const weekEnd = week.end;
        return weekStart <= monthEnd && weekEnd >= monthStart;
    });

    const filteredLoads = {};
    filteredWeeks.forEach((week) => {
        if (workoutLoads[week.key]) {
            filteredLoads[week.key] = workoutLoads[week.key];
        } else {
            filteredLoads[week.key] = 0;
        }
    });

    renderWeeklyLoadChart(filteredLoads, filteredWeeks);

    const monthNames = [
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
    const titleEl = document.getElementById('weeklyLoadTitle');
    if (titleEl) {
        titleEl.textContent = monthNames[now.getMonth()] + ' ' + now.getFullYear();
    }

    const block = document.getElementById('weekly-load-block');
    if (block) block.style.display = 'block';
}

function changeWeeklyLoadMonth(delta) {
    if (typeof window._monthOffset === 'undefined') {
        window._monthOffset = 0;
    }
    window._monthOffset += delta;

    const user = firebase.auth().currentUser;
    if (!user) return;

    getUserWorkoutsFromFirestore(user.uid).then((result) => {
        if (!result.success) return;
        const workouts = result.data.filter((w) => {
            const icon = getWorkoutIcon(w);
            return icon && !isMorningWorkout(w);
        });

        const workoutLoads = {};
        workouts.forEach((w) => {
            const date = new Date(w.date);
            const day = date.getDay();
            const diff = date.getDate() - day + (day === 0 ? -6 : 1);
            const monday = new Date(date);
            monday.setDate(diff);
            const weekKey = monday.toISOString().split('T')[0];
            const load = calculateTrainingLoad(w);
            if (workoutLoads[weekKey]) {
                workoutLoads[weekKey] += load;
            } else {
                workoutLoads[weekKey] = load;
            }
        });

        const now = new Date();
        now.setMonth(now.getMonth() + window._monthOffset);

        // ★★★ ТОЧНЫЕ ГРАНИЦЫ МЕСЯЦА ★★★
        const monthStart = new Date(now);
        monthStart.setDate(1);
        monthStart.setHours(0, 0, 0, 0);

        const monthEnd = new Date(now);
        monthEnd.setDate(1);
        monthEnd.setMonth(monthEnd.getMonth() + 1);
        monthEnd.setDate(monthEnd.getDate() - 1);
        monthEnd.setHours(23, 59, 59, 999);

        // ★★★ РАСШИРЕННЫЙ ДИАПАЗОН ★★★
        const startDate = new Date(now);
        startDate.setDate(1);
        startDate.setDate(startDate.getDate() - 7);

        const endDate = new Date(now);
        endDate.setDate(1);
        endDate.setMonth(endDate.getMonth() + 1);
        endDate.setDate(endDate.getDate() - 1);
        endDate.setDate(endDate.getDate() + 7);

        const weeks = getWeeksInRange(startDate, endDate);

        // ★★★ ФИЛЬТРУЕМ НЕДЕЛИ: ОСТАВЛЯЕМ ТОЛЬКО ТЕ, КОТОРЫЕ ПЕРЕСЕКАЮТСЯ С МЕСЯЦЕМ ★★★
        const filteredWeeks = weeks.filter((week) => {
            const weekStart = week.start;
            const weekEnd = week.end;
            return weekStart <= monthEnd && weekEnd >= monthStart;
        });

        const filteredLoads = {};
        filteredWeeks.forEach((week) => {
            if (workoutLoads[week.key]) {
                filteredLoads[week.key] = workoutLoads[week.key];
            } else {
                filteredLoads[week.key] = 0;
            }
        });

        renderWeeklyLoadChart(filteredLoads, filteredWeeks);

        const monthNames = [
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
        const titleEl = document.getElementById('weeklyLoadTitle');
        if (titleEl) {
            titleEl.textContent = monthNames[now.getMonth()] + ' ' + now.getFullYear();
        }
    });
}

// =================== МОДАЛКА ТРЕНИРОВОК ЗА ДЕНЬ ===================
async function openDayWorkoutsModal(year, month, day) {
    const dateObj = new Date(year, month, day);
    const dateStr = dateObj.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });

    document.getElementById('dayWorkoutsDate').textContent = dateStr;

    const container = document.getElementById('dayWorkoutsList');
    container.innerHTML = Skeleton.historyRowList(3);

    try {
        const user = await getFirebaseUser();
        if (!user) {
            container.innerHTML =
                '<div style="text-align:center;color:var(--slate);padding:1rem;">Авторизуйтесь, чтобы увидеть тренировки</div>';
            openModal('dayWorkoutsModal');
            return;
        }

        const result = await getUserWorkoutsFromFirestore(user.uid);
        if (!result.success) {
            container.innerHTML =
                '<div style="text-align:center;color:var(--slate);padding:1rem;">Ошибка загрузки тренировок</div>';
            openModal('dayWorkoutsModal');
            return;
        }

        const targetDate = new Date(year, month, day);
        targetDate.setHours(0, 0, 0, 0);
        const nextDay = new Date(targetDate);
        nextDay.setDate(nextDay.getDate() + 1);

        const dayWorkouts = result.data.filter((w) => {
            const workoutDate = new Date(w.date);
            return workoutDate >= targetDate && workoutDate < nextDay;
        });

        const filteredWorkouts = dayWorkouts.filter((w) => {
            const icon = getWorkoutIcon(w);
            return icon && !isMorningWorkout(w);
        });

        if (filteredWorkouts.length === 0) {
            container.innerHTML =
                '<div style="text-align:center;color:var(--slate);padding:1rem;">В этот день тренировок не было :(</div>';
        } else {
            filteredWorkouts.sort((a, b) => new Date(b.date) - new Date(a.date));

            container.innerHTML = filteredWorkouts
                .map((w) => {
                    const totalEx = w.exercises?.length || 0;
                    const completedEx = w.exercises?.filter((e) => e.completed === true).length || 0;
                    const xpEarned = w.xpEarned || 0;
                    const minutes = Math.floor((w.durationSeconds || 0) / 60);
                    const detailsText = `${minutes} мин · ${completedEx}/${totalEx} ${declOfNum(totalEx, ['упражнение', 'упражнения', 'упражнений'])} · ${xpEarned.toFixed(1)} XP`;
                    const workoutTime = new Date(w.date).toLocaleTimeString('ru-RU', {
                        hour: '2-digit',
                        minute: '2-digit'
                    });

                    return `
                    <div class="history-item" style="margin-bottom:0.5rem;">
                        <div class="history-item-header">
                            <strong class="history-item-title">${escapeHtml(w.title || 'Тренировка')}</strong>
                            <span class="history-item-date">${escapeHtml(workoutTime)}</span>
                        </div>
                        <div class="history-item-details">${escapeHtml(detailsText)}</div>
                    </div>
                `;
                })
                .join('');
        }
    } catch (error) {
        console.error('Ошибка загрузки тренировок за день:', error);
        container.innerHTML = '<div style="text-align:center;color:#EF4444;padding:1rem;">Ошибка загрузки</div>';
    }

    openModal('dayWorkoutsModal');
}
