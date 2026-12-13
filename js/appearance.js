// ===================УПРАВЛЕНИЕ ЦВЕТОМ ===================
let tempColor = null;

function selectColor(color) {
    // ★★★ СОХРАНЯЕМ ТОЛЬКО В ВРЕМЕННУЮ ПЕРЕМЕННУЮ ★★★
    tempColor = color;

    // ★★★ ПРИМЕНЯЕМ ВИЗУАЛЬНО (НО НЕ СОХРАНЯЕМ) ★★★
    document.body.style.removeProperty('--accent');
    document.body.style.removeProperty('--accent-dark');
    document.body.style.removeProperty('--accent-light');

    const isDarkMode =
        document.body.classList.contains('theme-dark-mode') ||
        getThemeMode() === 'dark' ||
        (getThemeMode() === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);

    document.body.className = 'theme-' + color;
    if (isDarkMode) {
        document.body.classList.add('theme-dark-mode');
    }

    // ★★★ ОБНОВЛЯЕМ АКТИВНУЮ КНОПКУ ★★★
    document.querySelectorAll('.color-btn').forEach((btn) => {
        btn.classList.toggle('color-btn-active', btn.dataset.color === color);
    });

    // ★★★ ОБНОВЛЯЕМ СТАТУС (НО НЕ СОХРАНЯЕМ) ★★★
    updateColorStatus(color);
}

function applySelectedColor(color) {
    // ★★★ УБИРАЕМ ВСЕ КАСТОМНЫЕ CSS-ПЕРЕМЕННЫЕ ★★★
    document.body.style.removeProperty('--accent');
    document.body.style.removeProperty('--accent-dark');
    document.body.style.removeProperty('--accent-light');

    // ★★★ УДАЛЯЕМ ФЛАГ КАСТОМНОГО ЦВЕТА ★★★
    localStorage.removeItem('themeColorCustom');

    // ★★★ ПРИМЕНЯЕМ СТАНДАРТНЫЙ ЦВЕТ ЧЕРЕЗ КЛАСС ★★★
    const isDarkMode =
        document.body.classList.contains('theme-dark-mode') ||
        getThemeMode() === 'dark' ||
        (getThemeMode() === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);

    document.body.className = 'theme-' + color;
    if (isDarkMode) {
        document.body.classList.add('theme-dark-mode');
    }

    // ★★★ СОХРАНЯЕМ В localStorage ★★★
    localStorage.setItem('themeColor', color);

    updateColorButtons(color);
    updateColorStatus(color);
}

function applyColor() {
    if (!tempColor) {
        showToast('⚠️ Выберите цвет');
        return;
    }

    const currentColor = getAccentChoice();
    const isCustom = localStorage.getItem('themeColorCustom') === 'true';

    // ★★★ ПРОВЕРЯЕМ, ИЗМЕНИЛСЯ ЛИ ЦВЕТ ★★★
    const colorChanged = tempColor !== currentColor || isCustom;

    if (colorChanged) {
        // ★★★ ПРИМЕНЯЕМ ЦВЕТ ★★★
        localStorage.setItem('themeColor', tempColor);
        localStorage.removeItem('themeColorCustom'); // ← сбрасываем флаг кастома

        syncSaveToFirestore('settings', {
            themeMode: getThemeMode(),
            themeColor: tempColor, // ← было color
            themeColorCustom: false // ← было true
        });

        // ★★★ ПРИМЕНЯЕМ ВИЗУАЛЬНО ★★★
        document.body.style.removeProperty('--accent');
        document.body.style.removeProperty('--accent-dark');
        document.body.style.removeProperty('--accent-light');

        const isDarkMode =
            document.body.classList.contains('theme-dark-mode') ||
            getThemeMode() === 'dark' ||
            (getThemeMode() === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);

        document.body.className = 'theme-' + tempColor;
        if (isDarkMode) {
            document.body.classList.add('theme-dark-mode');
        }

        // ★★★ ПОКАЗЫВАЕМ ТОСТ ★★★
        const colorNames = {
            red: 'Красный',
            orange: 'Оранжевый',
            yellow: 'Желтый',
            green: 'Зеленый',
            darkgreen: 'Темно-зеленый',
            blue: 'Голубой',
            darkblue: 'Синий',
            purple: 'Фиолетовый',
            pink: 'Розовый',
            gray: 'Серый'
        };
        showToast(`✅ Акцентный цвет изменён на ${colorNames[tempColor] || tempColor}`);

        // ★★★ ЗАДАНИЕ 5: ОФОРМЛЕНИЕ ★★★
        if (!tasks[5]) {
            tasks[5] = true;
            saveTasks();
            updateTasksUI();
            showToast('✅ Задание "Оформление" выполнено!');
            addTaskXp();
        }
    }

    // ★★★ ОБНОВЛЯЕМ СТАТУС ★★★
    updateColorStatus(tempColor);

    closeModal('colorModal');
}

function updateColorButtons(color) {
    document.querySelectorAll('.color-btn').forEach((btn) => {
        btn.classList.toggle('color-btn-active', btn.dataset.color === color);
    });
}

function getAccentChoice() {
    const key = localStorage.getItem('themeColor');
    if (localStorage.getItem('themeColorCustom') === 'true' && /^#[0-9a-f]{6}$/i.test(key)) return key;
    return Array.from(document.querySelectorAll('.color-btn[data-color]')).some((b) => b.dataset.color === key)
        ? key
        : 'red';
}

function updateColorStatus(color) {
    const colorNames = {
        red: 'Красный',
        orange: 'Оранжевый',
        yellow: 'Желтый',
        green: 'Зеленый',
        darkgreen: 'Темно-зеленый',
        blue: 'Голубой',
        darkblue: 'Синий',
        purple: 'Фиолетовый',
        pink: 'Розовый',
        gray: 'Серый'
    };

    const statusEl = document.getElementById('colorStatus');
    if (!statusEl) return;

    // ★★★ ЕСЛИ ЦВЕТ ИЗ ПАЛИТРЫ — ПИШЕМ "Из палитры" ★★★
    const isCustom = localStorage.getItem('themeColorCustom') === 'true';
    const isHex = typeof color === 'string' && color.startsWith('#');

    if (isCustom && isHex) {
        statusEl.textContent = 'Из палитры';
    } else {
        statusEl.textContent = colorNames[color] || colorNames.red;
    }
}

// ★★★ ИНИЦИАЛИЗАЦИЯ ПРИ ЗАГРУЗКЕ ★★★
const savedColor = getAccentChoice();
const isCustom = localStorage.getItem('themeColorCustom') === 'true';

if (isCustom && savedColor && savedColor.startsWith('#')) {
    // Кастомный цвет — применяем через CSS-переменные
    applyColorToTheme(savedColor);
} else {
    // Стандартный цвет — применяем через класс
    const isDarkMode =
        getThemeMode() === 'dark' ||
        (getThemeMode() === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);

    document.body.className = 'theme-' + savedColor;
    if (isDarkMode) {
        document.body.classList.add('theme-dark-mode');
    }
}

// ★★★ ОБНОВЛЯЕМ СТАТУС ★★★
updateColorStatus(savedColor);

// ★★★ ДОПОЛНИТЕЛЬНО: ОБНОВЛЯЕМ ПРИ ЗАГРУЗКЕ ★★★
document.addEventListener('DOMContentLoaded', function () {
    const savedColor2 = getAccentChoice();
    const isCustom2 = localStorage.getItem('themeColorCustom') === 'true';

    if (!isCustom2) {
        // Если это НЕ кастомный цвет, убеждаемся, что классы правильные
        const isDarkMode =
            document.body.classList.contains('theme-dark-mode') ||
            getThemeMode() === 'dark' ||
            (getThemeMode() === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);

        document.body.className = 'theme-' + savedColor2;
        if (isDarkMode) {
            document.body.classList.add('theme-dark-mode');
        }
    }
});

// ===================ВЫБОР ЦВЕТА ЧЕРЕЗ МОДАЛЬНОЕ ОКНО ===================
function openColorModal() {
    // ★★★ ЗАЩИТА ОТ ЗАЛИПШЕГО ФЛАГА ★★★
    const stored = getAccentChoice();
    if (localStorage.getItem('themeColorCustom') === 'true' && !stored.startsWith('#')) {
        localStorage.removeItem('themeColorCustom');
        document.body.style.removeProperty('--accent');
        document.body.style.removeProperty('--accent-dark');
        document.body.style.removeProperty('--accent-light');
    }

    const currentColor = getAccentChoice();
    const isCustom = localStorage.getItem('themeColorCustom') === 'true';

    // ★★★ СОХРАНЯЕМ ТЕКУЩИЙ ЦВЕТ КАК ВРЕМЕННЫЙ ★★★
    tempColor = currentColor;

    // ★★★ УБИРАЕМ КАСТОМНЫЕ CSS-ПЕРЕМЕННЫЕ ★★★
    document.body.style.removeProperty('--accent');
    document.body.style.removeProperty('--accent-dark');
    document.body.style.removeProperty('--accent-light');

    // ★★★ ПРИМЕНЯЕМ СТАНДАРТНЫЙ ЦВЕТ ЧЕРЕЗ КЛАСС ★★★
    if (!isCustom) {
        document.body.className = 'theme-' + currentColor;
    } else {
        applyColorToTheme(currentColor);
    }

    const isDarkMode =
        getThemeMode() === 'dark' ||
        (getThemeMode() === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (isDarkMode) {
        document.body.classList.add('theme-dark-mode');
    }

    // ★★★ ОБНОВЛЯЕМ АКТИВНУЮ КНОПКУ ★★★
    updateColorButtons(currentColor); // ← ДОБАВИТЬ ЭТУ СТРОКУ
    updateColorStatus(currentColor);

    // ★★★ ОБНОВЛЯЕМ ПАЛИТРУ ★★★
    const picker = document.getElementById('customColorPicker');
    if (picker) {
        picker.value = currentColor.startsWith('#') ? currentColor : '#DC143C';
    }

    openModal('colorModal');
}

function closeColorModal() {
    closeModal('colorModal');
}

document.querySelectorAll('.color-btn').forEach((btn) => {
    btn.addEventListener('click', function () {
        const color = this.dataset.color;
        document.querySelectorAll('.color-btn').forEach((b) => b.classList.remove('color-btn-active'));
        this.classList.add('color-btn-active');
        selectColor(color); // ← ИСПРАВЛЕНО
        updateColorStatus(color);
    });
});

// =================== УПРАВЛЕНИЕ ТЕМОЙ (СВЕТЛАЯ/ТЁМНАЯ/СИСТЕМНАЯ) ===================

// Ключ для localStorage
const THEME_MODE_KEY = 'appThemeMode';

// ★★★ ПЕРЕМЕННАЯ ДЛЯ ХРАНЕНИЯ ВРЕМЕННОГО ВЫБОРА ★★★
let tempTheme = null;

// ★★★ СЛУШАТЕЛЬ СИСТЕМНОЙ ТЕМЫ ★★★
let systemThemeListener = null;

/**
 * Получить текущую тему пользователя
 */
function getThemeMode() {
    const mode = localStorage.getItem('appThemeMode');
    return ['light', 'dark'].includes(mode) ? mode : 'system';
}

/**
 * Получить системную тему (dark/light)
 */
function getSystemTheme() {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Определить, какая тема должна быть применена
 */
function getEffectiveTheme() {
    const mode = getThemeMode();
    if (mode === 'system') {
        return getSystemTheme();
    }
    return mode;
}

/**
 * Обновить UI в зависимости от темы
 */
function updateThemeUI() {
    const mode = getThemeMode();
    const effectiveTheme = getEffectiveTheme();

    const themeStatus = document.getElementById('themeStatus');
    const themeIcon = document.getElementById('themeIcon');
    const themeIconElement = themeIcon?.querySelector('i');

    // ★★★ ПРИМЕНЯЕМ КЛАСС К BODY ★★★
    document.body.classList.remove('theme-dark-mode');
    if (effectiveTheme === 'dark') {
        document.body.classList.add('theme-dark-mode');
    }

    // ★★★ ОБНОВЛЯЕМ СТАТУС В НАСТРОЙКАХ ★★★
    if (themeStatus) {
        if (mode === 'system') {
            themeStatus.textContent = `Системная`;
        } else {
            themeStatus.textContent = mode === 'light' ? 'Светлая' : 'Тёмная';
        }
    }

    // ★★★ ОБНОВЛЯЕМ ИКОНКУ ★★★
    if (themeIconElement) {
        if (mode === 'system') {
            themeIconElement.className = 'fa-solid fa-cloud-sun-rain';
        } else if (mode === 'light') {
            themeIconElement.className = 'fa-solid fa-sun';
        } else {
            themeIconElement.className = 'fa-solid fa-moon';
        }
    }
}

/**
 * Настроить слушатель системной темы
 */
function setupSystemThemeListener() {
    // Удаляем старый слушатель, если есть
    if (systemThemeListener) {
        systemThemeListener.removeEventListener('change', handleSystemThemeChange);
        systemThemeListener = null;
    }

    // Создаём новый слушатель
    systemThemeListener = window.matchMedia('(prefers-color-scheme: dark)');
    systemThemeListener.addEventListener('change', handleSystemThemeChange);
}

/**
 * Обработчик изменения системной темы
 */
function handleSystemThemeChange(e) {
    const mode = getThemeMode();
    // Обновляем UI только если выбрана системная тема
    if (mode === 'system') {
        updateThemeUI();
    }
}

/**
 * Открыть модальное окно выбора темы
 */
function toggleThemeModal() {
    const currentTheme = getThemeMode();

    // ★★★ СОХРАНЯЕМ ТЕКУЩУЮ ТЕМУ КАК ВРЕМЕННУЮ ★★★
    tempTheme = currentTheme;

    // Убираем активный класс у всех вариантов
    document.querySelectorAll('.theme-option').forEach((el) => {
        el.classList.remove('theme-option-active');
    });

    // Добавляем активный класс выбранной теме
    const selectedOption = document.querySelector(`.theme-option[data-theme="${currentTheme}"]`);
    if (selectedOption) {
        selectedOption.classList.add('theme-option-active');
    }

    openModal('themeModal');
}

/**
 * Выбрать тему (временно, без сохранения)
 */
function selectTheme(theme) {
    // ★★★ СОХРАНЯЕМ ТОЛЬКО В ВРЕМЕННУЮ ПЕРЕМЕННУЮ ★★★
    tempTheme = theme;

    // Обновляем выделение в модалке
    document.querySelectorAll('.theme-option').forEach((el) => {
        el.classList.remove('theme-option-active');
    });

    const selectedOption = document.querySelector(`.theme-option[data-theme="${theme}"]`);
    if (selectedOption) {
        selectedOption.classList.add('theme-option-active');
    }
}

/**
 * ★★★ ПРИМЕНИТЬ ТЕМУ (ПРИ НАЖАТИИ "ГОТОВО") ★★★
 */
function applyTheme() {
    if (tempTheme) {
        const currentTheme = getThemeMode();

        // ★★★ ПРОВЕРЯЕМ, ИЗМЕНИЛАСЬ ЛИ ТЕМА ★★★
        if (tempTheme !== currentTheme) {
            // Тема реально изменилась - сохраняем
            localStorage.setItem(THEME_MODE_KEY, tempTheme);
            syncSaveToFirestore('settings', {
                themeMode: tempTheme,
                themeColor: getAccentChoice(),
                themeColorCustom: localStorage.getItem('themeColorCustom') === 'true'
            });

            // ★★★ ОБНОВЛЯЕМ UI ★★★
            updateThemeUI();

            // ★★★ НАСТРАИВАЕМ СЛУШАТЕЛЬ ДЛЯ СИСТЕМНОЙ ТЕМЫ ★★★
            setupSystemThemeListener();

            // ★★★ ПОКАЗЫВАЕМ ТОСТ ТОЛЬКО ПРИ РЕАЛЬНОМ ИЗМЕНЕНИИ ★★★
            const themeName = tempTheme === 'system' ? 'Системную' : tempTheme === 'light' ? 'Светлую' : 'Тёмную';
            showToast(`✅ Тема изменена на ${themeName}`);
        } else {
        }
    }

    // Закрываем модалку
    closeModal('themeModal');
}

// Триггер: добавление друга
// ★★★ ВЫБОР СВОБОДНОГО ЦВЕТА ★★★
function applyCustomColor() {
    const colorPicker = document.getElementById('customColorPicker');
    const color = colorPicker.value;

    // Сохраняем как custom цвет
    localStorage.setItem('themeColor', color);
    localStorage.setItem('themeColorCustom', 'true');

    // Применяем
    applyColorToTheme(color);
    closeModal('colorModal');
    showToast(`✅ Цвет изменён на ${color}`);
}

function applyColorToTheme(color) {
    // ★★★ УБИРАЕМ ВСЕ КЛАССЫ ТЕМ ★★★
    document.body.className = '';

    // ★★★ ДОБАВЛЯЕМ КАСТОМНЫЙ ЦВЕТ КАК CSS ПЕРЕМЕННУЮ ★★★
    document.body.style.setProperty('--accent', color);
    document.body.style.setProperty('--accent-dark', darkenColor(color, 30));
    document.body.style.setProperty('--accent-light', lightenColor(color, 85));

    if (isDarkMode) {
        document.body.classList.add('theme-dark-mode');
    }
}

// ★★★ УТЕМНЕНИЕ ЦВЕТА ★★★
function darkenColor(hex, percent) {
    if (typeof hex !== 'string' || !hex.startsWith('#')) return hex;
    const num = parseInt(hex.replace('#', ''), 16);
    if (isNaN(num)) return hex;
    const amt = Math.round(2.55 * percent);
    const R = Math.max((num >> 16) - amt, 0);
    const G = Math.max(((num >> 8) & 0x00ff) - amt, 0);
    const B = Math.max((num & 0x0000ff) - amt, 0);
    return `#${((1 << 24) | (R << 16) | (G << 8) | B).toString(16).slice(1)}`;
}

// ★★★ ОСВЕТЛЕНИЕ ЦВЕТА ★★★
function lightenColor(hex, percent) {
    const num = parseInt(hex.replace('#', ''), 16);
    const amt = Math.round(2.55 * percent);
    const R = Math.min((num >> 16) + amt, 255);
    const G = Math.min(((num >> 8) & 0x00ff) + amt, 255);
    const B = Math.min((num & 0x0000ff) + amt, 255);
    return `#${((1 << 24) | (R << 16) | (G << 8) | B).toString(16).slice(1)}`;
}

// ★★★ ОТКРЫТЬ ПАЛИТРУ ★★★
function openPaletteModal() {
    const currentColor = localStorage.getItem('themeColor') || '#DC143C';
    const picker = document.getElementById('customColorPicker');
    if (picker) {
        picker.value = currentColor;
    }
    openModal('paletteModal');
}

// ★★★ ПРИМЕНИТЬ ЦВЕТ ИЗ ПАЛИТРЫ ★★★
function applyPaletteColor() {
    const colorPicker = document.getElementById('customColorPicker');
    const color = colorPicker.value;

    // ★★★ ПРОВЕРЯЕМ, ИЗМЕНИЛСЯ ЛИ ЦВЕТ ★★★
    const currentColor = localStorage.getItem('themeColor') || '#DC143C';
    const colorChanged = color !== currentColor;

    if (colorChanged) {
        // ★★★ СОХРАНЯЕМ КАК КАСТОМНЫЙ ЦВЕТ ★★★
        localStorage.setItem('themeColor', color);
        syncSaveToFirestore('settings', {
            themeMode: getThemeMode(),
            themeColor: color,
            themeColorCustom: true // или false
        });
        localStorage.setItem('themeColorCustom', 'true');

        // ★★★ ПРИМЕНЯЕМ ★★★
        applyColorToTheme(color);

        // ★★★ ПОКАЗЫВАЕМ ТОСТ ★★★
        showToast(`✅ Цвет изменён`);

        // ★★★ ЗАДАНИЕ 5: ОФОРМЛЕНИЕ ★★★
        if (!tasks[5]) {
            tasks[5] = true;
            saveTasks();
            updateTasksUI();
            showToast('✅ Задание "Оформление" выполнено!');
            addTaskXp();
        }
    } else {
        showToast('ℹ️ Цвет не изменён');
    }

    // ★★★ ОБНОВЛЯЕМ СТАТУС ★★★
    updateColorStatus(color);

    // ★★★ ОБНОВЛЯЕМ АКТИВНЫЕ КНОПКИ ★★★
    document.querySelectorAll('.color-btn').forEach((btn) => {
        btn.classList.toggle('color-btn-active', btn.dataset.color === color);
    });

    closeModal('paletteModal');
}

function openPaletteWithPremiumCheck() {
    closeModal('colorModal');
    if (hasPremium()) {
        openPaletteModal();
    } else {
        openModal('premiumModal');
    }
}
