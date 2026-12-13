// ★★★ История тренировок: кэш и фильтры ★★★
let _historyAllWorkouts = []; // все тренировки (уже отфильтрованные от зарядки)
let _historySearchQuery = ''; // текущий поисковый запрос
let _historyCategory = 'all'; // текущая категория
let _historyPeriod = 'all';

// =================== ИСТОРИЯ ТРЕНИРОВОК: ФИЛЬТРЫ ===================

/**
 * Инициализация обработчиков фильтров истории.
 * Вызывается один раз при каждой загрузке статистики.
 */
function initHistoryFilters() {
    const searchInput = document.getElementById('historySearchInput');
    const categorySelect = document.getElementById('historyCategoryFilter');
    const periodSelect = document.getElementById('historyPeriodFilter');
    const resetBtn = document.getElementById('historyResetBtn');

    if (!searchInput || !categorySelect || !periodSelect) return;

    // Чтобы не вешать обработчики повторно
    if (searchInput._historyBound) return;
    searchInput._historyBound = true;

    // Поиск (с дебаунсом)
    let searchTimeout = null;
    searchInput.addEventListener('input', () => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            _historySearchQuery = searchInput.value.trim().toLowerCase();
            renderWorkoutHistory();
        }, 200);
    });

    // Категория
    categorySelect.addEventListener('change', () => {
        _historyCategory = categorySelect.value;
        renderWorkoutHistory();
    });

    // Период
    periodSelect.addEventListener('change', () => {
        _historyPeriod = periodSelect.value;
        renderWorkoutHistory();
    });

    // Сброс
    resetBtn.addEventListener('click', () => {
        searchInput.value = '';
        categorySelect.value = 'all';
        periodSelect.value = 'all';

        _historySearchQuery = '';
        _historyCategory = 'all';
        _historyPeriod = 'all';

        renderWorkoutHistory();
    });
}

/**
 * Получить нижнюю границу периода (timestamp в мс) или null, если «всё время».
 */
function getHistoryPeriodStart(period) {
    if (period === 'all') return null;

    const now = new Date();
    const start = new Date(now);

    switch (period) {
        case 'week':
            start.setDate(now.getDate() - 7);
            break;
        case 'month':
            start.setMonth(now.getMonth() - 1);
            break;
        case '3months':
            start.setMonth(now.getMonth() - 3);
            break;
        case 'year':
            start.setFullYear(now.getFullYear() - 1);
            break;
        default:
            return null;
    }

    start.setHours(0, 0, 0, 0);
    return start.getTime();
}

/**
 * Отфильтровать тренировки по текущим условиям.
 */
function filterHistoryWorkouts() {
    let result = _historyAllWorkouts;

    // 1. Поиск по названию
    if (_historySearchQuery) {
        result = result.filter((w) =>
            String(w.title || '')
                .toLowerCase()
                .includes(_historySearchQuery)
        );
    }

    // 2. Категория
    if (_historyCategory !== 'all') {
        result = result.filter((w) => {
            const cat = w.category || 'Без категории';
            return cat === _historyCategory;
        });
    }

    // 3. Период
    const periodStart = getHistoryPeriodStart(_historyPeriod);
    if (periodStart !== null) {
        result = result.filter((w) => {
            const t = new Date(w.date).getTime();
            return !isNaN(t) && t >= periodStart;
        });
    }

    return result;
}

/**
 * Отрисовать историю с учётом фильтров.
 */
function renderWorkoutHistory() {
    const container = document.getElementById('workoutHistory');
    const countEl = document.getElementById('historyFilterCount');
    const resetBtn = document.getElementById('historyResetBtn');
    if (!container) return;

    stopPages(container);
    const filtered = filterHistoryWorkouts();
    const total = _historyAllWorkouts.length;
    const found = filtered.length;

    // ★ Счётчик и кнопка сброса
    const hasFilters = _historySearchQuery || _historyCategory !== 'all' || _historyPeriod !== 'all';

    if (countEl) {
        if (hasFilters) {
            countEl.textContent = `Найдено ${found} из ${total}`;
        } else {
            countEl.textContent = `Всего тренировок: ${total}`;
        }
    }
    if (resetBtn) {
        resetBtn.style.display = hasFilters ? 'inline-flex' : 'none';
    }

    // ★ Пустые состояния
    if (total === 0) {
        container.innerHTML = `
        <div class="empty-state">
            <span class="empty-icon">📋</span>
            <h3 class="empty-title">Нет выполненных тренировок</h3>
            <p class="empty-text">Выполните свою первую тренировку!</p>
            <button class="btn btn-primary" onclick="goToWorkoutsFromEmpty()">
                <i class="fa-solid fa-dumbbell"></i> К тренировкам
            </button>
        </div>`;
        return;
    }

    if (found === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">🔍</span>
                <h3 class="empty-title">Ничего не найдено</h3>
                <p class="empty-text">Попробуйте изменить фильтры.</p>
            </div>`;
        return;
    }

    // ★ Рендер
    localPages(container, filtered, 20, (w) => {
        const totalEx = w.exercises?.length || 0;
        const completedEx = w.exercises?.filter((e) => e.completed === true).length || 0;
        const xpEarned = w.xpEarned || 0;
        const minutes = Math.floor((w.durationSeconds || 0) / 60);
        const detailsText = `${minutes} мин · ${completedEx}/${totalEx} ${declOfNum(totalEx, ['упражнение', 'упражнения', 'упражнений'])} · ${xpEarned.toFixed(1)} XP`;

        return `<div class="history-item">
            <div class="history-item-header">
                <strong class="history-item-title">${escapeHtml(w.title)}</strong>
                <span class="history-item-date">${escapeHtml(new Date(w.date).toLocaleDateString('ru-RU'))}</span>
            </div>
            <div class="history-item-details">${escapeHtml(detailsText)}</div>
        </div>`;
    });
}
