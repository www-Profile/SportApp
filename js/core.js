// =================== КЭШ FIRESTORE ===================
// Единая точка кэширования. Все функции чтения/записи проходят через него.
const Cache = {
    profiles: new Map(),
    workouts: new Map(),
    aggregates: new Map(),
    local: new Map(),

    // ★ ДЕДУПЛИКАЦИЯ ЗАПРОСОВ «В ПОЛЁТЕ»
    inflightProfiles: new Map(),
    inflightWorkouts: new Map(),

    TTL: {
        profile: 60_000,
        workouts: 30_000,
        aggregate: 5 * 60_000,
        local: 2_000
    },

    _get(map, key, ttl) {
        const e = map.get(key);
        if (!e) return null;
        if (Date.now() - e.ts > ttl) {
            map.delete(key);
            return null;
        }
        return e.data;
    },
    _set(map, key, data) {
        map.set(key, { data, ts: Date.now() });
    },

    getProfile(id) {
        return this._get(this.profiles, id, this.TTL.profile);
    },
    setProfile(id, d) {
        this._set(this.profiles, id, d);
    },
    clearProfile(id) {
        this.profiles.delete(id);
    },

    getWorkouts(id) {
        return this._get(this.workouts, id, this.TTL.workouts);
    },
    setWorkouts(id, d) {
        this._set(this.workouts, id, d);
    },
    clearWorkouts(id) {
        this.workouts.delete(id);
    },

    getAggregate(k) {
        return this._get(this.aggregates, k, this.TTL.aggregate);
    },
    setAggregate(k, d) {
        this._set(this.aggregates, k, d);
    },

    getLocal(k) {
        return this._get(this.local, k, this.TTL.local);
    },
    setLocal(k, d) {
        this._set(this.local, k, d);
    },
    clearLocal(k) {
        this.local.delete(k);
    },

    clearAll() {
        this.profiles.clear();
        this.workouts.clear();
        this.aggregates.clear();
        this.local.clear();
        this.inflightProfiles.clear();
        this.inflightWorkouts.clear();
    },

    stats() {
        return {
            profiles: this.profiles.size,
            workouts: this.workouts.size,
            aggregates: this.aggregates.size,
            local: this.local.size
        };
    }
};

window.Cache = Cache; // для отладки из консоли

// =================== МАППИНГ ИКОНОК В КАТЕГОРИИ ДЛЯ СТАТИСТИКИ ===================
const ICON_TO_CATEGORY = {
    bodybuilding: 'Руки',
    shoulder: 'Плечи',
    press: 'Пресс',
    breast: 'Грудь',
    back: 'Спина',
    legs: 'Ноги',
    WholeBody: 'Всё тело',
    cardio: 'Кардио',
    stretching: 'Гибкость',
    charging: 'Зарядка',
    Pilates: 'Всё тело',
    crossfit: 'Всё тело',
    men: 'Ягодицы',
    woman: 'Ягодицы'
};

const DISPLAY_CATEGORIES = [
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

// =================== ПОЛУЧЕНИЕ ИКОНКИ ТРЕНИРОВКИ ===================
function getWorkoutIcon(workout) {
    // Если у тренировки есть icon — возвращаем его
    if (workout.icon) return workout.icon;

    // Если нет — возвращаем null (ничего не показываем)
    return null;
}

// ===================ЕДИНАЯ СИСТЕМА УПРАВЛЕНИЯ ВКЛАДКАМИ ===================
const TabManager = {
    // Ключ для localStorage
    STORAGE_KEY: 'sportapp_tabs',

    // Состояние
    state: {
        stats: 'personal',
        workouts: 'ready',
        profile: 'my'
    },

    // Загрузить состояние из localStorage
    load() {
        const saved = localStorage.getItem(this.STORAGE_KEY);
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                for (const [group, choices] of Object.entries({
                    stats: ['personal', 'world'],
                    workouts: ['ready', 'my'],
                    profile: ['my', 'friends']
                })) {
                    this.state[group] = choices.includes(parsed?.[group]) ? parsed[group] : choices[0];
                }
            } catch (e) {
                console.warn('Ошибка загрузки вкладок:', e);
            }
        }
        return this.state;
    },

    // Сохранить состояние
    save() {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.state));
    },

    // Переключить вкладку статистики
    stats(tab) {
        this.state.stats = tab;
        activeStatsTab = tab;
        // Обновляем UI
        document.querySelectorAll('#page-stats .tab-btn').forEach((btn) => {
            btn.classList.toggle('tab-btn-active', btn.dataset.tab === tab);
        });
        document.querySelectorAll('#page-stats .stats-tab-content').forEach((content) => {
            content.classList.remove('stats-tab-content-active');
        });
        const target = document.getElementById('stats-' + tab);
        if (target) target.classList.add('stats-tab-content-active');
        this.save();
    },

    // Переключить вкладку тренировок
    workouts(tab) {
        this.state.workouts = tab;
        activeWorkoutsTab = tab;
        // Обновляем UI
        document.querySelectorAll('#page-workouts .tab-btn').forEach((btn) => {
            btn.classList.toggle('tab-btn-active', btn.dataset.tab === tab);
        });
        document.querySelectorAll('#page-workouts .tab-content').forEach((content) => {
            content.classList.remove('tab-content-active');
        });
        document.getElementById('tab-' + tab).classList.add('tab-content-active');

        const resetBtn = document.getElementById('resetWorkoutsBtn');
        if (resetBtn) {
            const pagesEnabled = localStorage.getItem(EDIT_PAGES_KEY) !== 'false';
            resetBtn.style.display = tab === 'ready' && pagesEnabled ? 'block' : 'none';
        }
        this.save();
    },

    // Переключить вкладку профиля
    profile(tab) {
        this.state.profile = tab;
        activeProfileTab = tab;

        const profileTabs = document.querySelectorAll('.profile-tab-btn');
        profileTabs.forEach((btn) => {
            btn.classList.toggle('tab-btn-active', btn.dataset.tab === tab);
        });
        const contents = document.querySelectorAll('.profile-tab-content');
        contents.forEach((content) => {
            content.classList.remove('profile-tab-content-active');
        });
        const target = document.getElementById('profileTab-' + tab);
        if (target) {
            target.classList.add('profile-tab-content-active');
        }
        if (tab === 'friends') {
            clearTimeout(this.friendsRenderTimer);
            this.friendsRenderTimer = setTimeout(() => renderFriendsInProfile(), 100);

            // ★★★ ДОБАВЬ ЭТИ 3 СТРОКИ ★★★
            if (typeof startChallengesListener === 'function') {
                startChallengesListener();
            }
        }
        this.save();
    },

    // Применить все сохранённые вкладки
    applyAll() {
        this.stats(this.state.stats);
        this.workouts(this.state.workouts);
        this.profile(this.state.profile);
    }
};

// Загружаем состояние при инициализации
TabManager.load();

// Создаём глобальные переменные для совместимости со старым кодом
let activeStatsTab = TabManager.state.stats;
let activeWorkoutsTab = TabManager.state.workouts;
let activeProfileTab = TabManager.state.profile;

// Обёртки для совместимости
function applyStatsTab(tab) {
    TabManager.stats(tab);
    activeStatsTab = tab;
}
function applyWorkoutsTab(tab) {
    TabManager.workouts(tab);
    activeWorkoutsTab = tab;
}
function switchProfileTab(tab) {
    TabManager.profile(tab);
    updateFriendsEditButtonVisibility();
}
function loadTabsState() {
    TabManager.load();
}
function saveTabsState() {
    TabManager.save();
}

// ===================ЗАЩИТА ОТ СПАМА КНОПОК ===================
const buttonCooldowns = new Map();

function preventDoubleClick(buttonId, cooldownMs = 2000) {
    const now = Date.now();
    const lastClick = buttonCooldowns.get(buttonId) || 0;
    if (now - lastClick < cooldownMs) {
        console.warn(`Кнопка ${buttonId} заблокирована (${cooldownMs}мс)`);
        return false;
    }
    buttonCooldowns.set(buttonId, now);
    return true;
}

function getButtonCooldown(buttonId) {
    const now = Date.now();
    const lastClick = buttonCooldowns.get(buttonId) || 0;
    return Math.max(0, 2000 - (now - lastClick));
}

// ===================ФОРМАТИРОВАНИЕ ПОВТОРЕНИЙ ===================
function formatSets(sets, short = false) {
    const num = parseInt(sets) || 0;
    if (short) return `${num} под`;
    return `${num} ${declOfNum(num, ['подход', 'подхода', 'подходов'])}`;
}

function formatReps(reps, short = false) {
    const repsStr = String(reps || '');
    if (repsStr.includes('сек') || repsStr.includes('с') || repsStr.includes('Секунд')) {
        const num = parseInt(repsStr.replace(/[^0-9.]/g, '')) || 0;
        if (short) return `${num} сек`;
        return `${num} ${declOfNum(num, ['секунда', 'секунды', 'секунд'])}`;
    }
    const num = parseInt(repsStr) || 0;
    if (short) return `${num} пов`;
    return `${num} ${declOfNum(num, ['повторение', 'повторения', 'повторений'])}`;
}

// ===================МАКСИМАЛЬНОЕ КОЛИЧЕСТВО УПРАЖНЕНИЙ ===================
function getMaxExercisesForLevel(level, isCustom) {
    if (isCustom) return 20;
    const maxMap = { '1 LVL': 10, '2 LVL': 15, '3 LVL': 20 };
    return maxMap[level] || 20;
}

// ===================ГЛОБАЛЬНЫЕ ПЕРЕМЕННЫЕ ===================
let currentMonth = new Date().getMonth();
let currentYear = new Date().getFullYear();
let isOfflineModalShown = false;
let isLoggingIn = false;
let isDataLoaded = false;

window._monthOffset = 0;

let editIsCustom = false;
let editWorkoutId = null;
let editExercises = [];
let editCategory = '';
let editingExerciseIndex = null;
let editLevel = '1 LVL';

window.statsEditor = null;
window.workoutsEditor = null;
window.worldStatsEditor = null;

let isEditingWorkout = false;
let isEditingProfile = false;

let dailyTasksList = [];
let dailyTasksCompleted = {};
let dailyTasksDate = '';

// Время отдыха по умолчанию (в секундах)
let sessionRestSeconds = 30;

// ===== ПЕРЕМЕННЫЕ ДЛЯ ТАЙМЕРА УПРАЖНЕНИЯ =====
let exerciseTimerInterval = null;
let exerciseTimeLeft = 0;
let exerciseTotalTime = 0;
let isExerciseTimerRunning = false;
let exerciseCurrentSet = 0;
let exerciseTotalSets = 0;
let isTimedExercise = false;
// Хранит количество выполненных подходов для каждого упражнения
let sessionCompletedSets = {};

let taskSessionData = null;
let taskSessionSeconds = 0;
let taskTimerInterval = null;
let taskExerciseTimerInterval = null;

// One active cursor per container. Position by snapshot so equal dates, names and XP are safe.
const pageJobs = new WeakMap();
function stopPages(el) {
    const job = pageJobs.get(el);
    job?.observer?.disconnect();
    pageJobs.delete(el);
}
function showPages(el, read, draw, empty, loading = '', auto = true) {
    stopPages(el);
    const uid = firebase.auth().currentUser?.uid;
    const job = { busy: false, count: 0 };
    pageJobs.set(el, job);
    const valid = () => pageJobs.get(el) === job && firebase.auth().currentUser?.uid === uid;
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'btn btn-secondary list-more';
    more.style.cssText = 'grid-column:1/-1;width:100%;margin:8px 0;overflow-anchor:none';
    el.innerHTML = loading || Skeleton.itemCardList(3);
    el.append(more);
    async function next() {
        if (job.busy || !valid() || more.parentNode !== el) return;
        job.busy = true;
        job.observer?.disconnect();
        more.disabled = true;
        more.hidden = true;
        const status = document.createElement('div');
        status.className = 'list-loading';
        status.setAttribute('role', 'status');
        status.textContent = 'Загрузка…';
        if (job.count) more.before(status);
        try {
            const result = read(job.cursor);
            const page = result?.then ? await result : result;
            if (!valid() || more.parentNode !== el) return;
            const html = draw(page.rows, job.count);
            if (!job.count) el.replaceChildren(more);
            if (html) more.insertAdjacentHTML('beforebegin', html);
            job.count += page.rows.length;
            job.cursor = page.cursor;
            if (!page.more) {
                more.remove();
                if (!job.count) el.innerHTML = empty;
                return;
            }
            more.textContent = page.rows.length ? 'Показать ещё' : 'Искать дальше';
            // Sparse filters require a deliberate tap instead of scanning the entire collection.
            if (auto && html && page.rows.length && 'IntersectionObserver' in window) {
                job.observer ??= new IntersectionObserver(
                    (entries) => {
                        if (!valid() || !more.isConnected) {
                            job.observer.disconnect();
                            return;
                        }
                        if (entries.some((e) => e.isIntersecting)) next();
                    },
                    { rootMargin: '0px 0px 220px 0px' }
                );
                job.observer.observe(more);
            }
        } catch (e) {
            if (!valid() || more.parentNode !== el) return;
            if (!job.count) el.replaceChildren(more);
            more.textContent = 'Не удалось загрузить. Повторить';
            console.warn('Загрузка списка', e);
        } finally {
            status.remove();
            more.hidden = false;
            more.disabled = false;
            job.busy = false;
        }
    }
    more.onclick = next;
    return next();
}
function localPages(el, items, size, draw) {
    return showPages(
        el,
        (start = 0) => ({
            rows: items.slice(start, start + size),
            cursor: start + size,
            more: start + size < items.length
        }),
        (rows, start) => rows.map((row, i) => draw(row, start + i)).join(''),
        ''
    );
}
async function queryPage(query, cursor, size) {
    const page = await (cursor ? query.startAfter(cursor) : query).limit(size).get();
    return { rows: page.docs, cursor: page.docs.at(-1), more: page.size === size };
}
async function scanPages(query, visit, size = 80) {
    let cursor;
    const uid = firebase.auth().currentUser?.uid;
    do {
        const page = await queryPage(query, cursor, size);
        if (firebase.auth().currentUser?.uid !== uid) throw Error('Аккаунт изменился');
        page.rows.forEach(visit);
        cursor = page.more && page.cursor;
    } while (cursor);
}
function uniqueRows(rows, seen) {
    const fresh = rows.filter((r) => !seen.has(r.id));
    fresh.forEach((r) => seen.add(r.id));
    return fresh;
}

// =================== МОДАЛКА: ФУНКЦИЯ НЕ ДОСТУПНА ===================
function openNotAvailableModal() {
    openModal('notAvailableModal');
}
window.openNotAvailableModal = openNotAvailableModal;

// =================== SKELETON-ЗАГЛУШКИ ===================
const Skeleton = {
    // Карточка как .item-card (для списков тренировок, друзей, рейтингов)
    itemCard() {
        return `
            <div class="skeleton-card">
                <div class="skeleton skeleton-icon"></div>
                <div class="skeleton-info">
                    <div class="skeleton skeleton-line skeleton-line-w-60"></div>
                    <div class="skeleton skeleton-line skeleton-line-w-40"></div>
                </div>
            </div>
        `;
    },

    // Пачка карточек
    itemCardList(count = 3) {
        return Array.from({ length: count }, () => this.itemCard()).join('');
    },

    // Карточка поста в ленте (большая, квадратная)
    feedPost() {
        return `
            <div class="feed-post">
                <div class="feed-post-header">
                    <div class="skeleton skeleton-avatar"></div>
                    <div class="skeleton-info" style="flex:1; display:flex; flex-direction:column; gap:0.3rem;">
                        <div class="skeleton skeleton-line skeleton-line-w-60"></div>
                        <div class="skeleton skeleton-line skeleton-line-w-40"></div>
                    </div>
                </div>
                <div class="skeleton" style="width:100%; aspect-ratio:1/1; border-radius:16px;"></div>
            </div>
        `;
    },

    feedPostList(count = 3) {
        return Array.from({ length: count }, () => this.feedPost()).join('');
    },

    // Строка истории (компактная)
    historyRow() {
        return `
            <div class="skeleton-card" style="padding:0.6rem 1rem;">
                <div class="skeleton-info">
                    <div class="skeleton skeleton-line skeleton-line-w-80"></div>
                    <div class="skeleton skeleton-line skeleton-line-w-40"></div>
                </div>
            </div>
        `;
    },

    historyRowList(count = 4) {
        return Array.from({ length: count }, () => this.historyRow()).join('');
    },

    // Карточки со статистикой (для статистики и рейтингов)
    statCard() {
        return `
            <div class="skeleton-card" style="justify-content:center; flex-direction:column; padding:0.8rem;">
                <div class="skeleton skeleton-line skeleton-line-w-40"></div>
                <div class="skeleton skeleton-line-lg skeleton-line-w-60" style="margin-top:0.3rem;"></div>
            </div>
        `;
    }
};

window.Skeleton = Skeleton;
