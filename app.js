// Запуск после загрузки разделов и обработчиков.

document.addEventListener('DOMContentLoaded', function () {
    initFeedSearch();

    // 1. Очистка сессионных данных
    shownThisSession.clear();

    // 2. PREMIUM UI
    updatePremiumUI();

    // ★★★ 4. ВОССТАНАВЛИВАЕМ КАСТОМНЫЙ ЦВЕТ ★★★
    const savedColor = getAccentChoice();
    const isCustom = localStorage.getItem('themeColorCustom') === 'true';

    if (isCustom && savedColor && savedColor.startsWith('#')) {
        applyColorToTheme(savedColor);
    } else {
        document.body.className = 'theme-' + (savedColor || 'red');
    }

    // ★★★ 5. ОБНОВЛЯЕМ СТАТУС ЦВЕТА ★★★
    const currentColor = getAccentChoice();
    updateColorStatus(currentColor);

    // 6. Настройки редактирования
    loadEditSettings();

    // 7. Аккордеон
    initAccordion();

    // 8. Состояние блоков
    setTimeout(loadBlocksState, 1000);

    // 10. Применить сохраненный порядок
    applySavedWorldStatsOrder();

    // 11. Применяем сохранённые вкладки
    setTimeout(() => {
        TabManager.applyAll();
    }, 100);

    // ★ Инициализация карусели
    setTimeout(initAutoCarousel, 500);

    // ★★★ 12. ИНИЦИАЛИЗИРУЕМ ТЕМУ ★★★
    updateThemeUI();
    setupSystemThemeListener();

    // Загрузка настройки видимости достижений
    loadAchievementsVisibility();

    updateLanguageUI();

    updateInventoryStatus();

    // ★★★ 13. ИНИЦИАЛИЗИРУЕМ ВЫБОР ВРЕМЕНИ ОТДЫХА ★★★
    initRestTimePicker();

    updateWeeklyLoadBlocks();

    // Загрузка кулдауна поддержки
    setTimeout(() => loadSupportCooldown(), 2500);

    // ★★★ ОБНОВЛЯЕМ СЧЕТЧИК ПРИ ЗАГРУЗКЕ ★★★
    setTimeout(async () => {
        await updatePremiumCounter();
    }, 3000);

    // ★★★ HEARTBEAT: ОБНОВЛЯЕМ lastSeenAt КАЖДЫЕ 10 МИНУТ ★★★
    let _lastHeartbeat = 0;
    const HEARTBEAT_INTERVAL = 10 * 60 * 1000;

    async function _sendHeartbeat() {
        if (document.hidden || !FirstRun.ready) return;
        const now = Date.now();
        if (now - _lastHeartbeat < HEARTBEAT_INTERVAL - 30_000) return;
        _lastHeartbeat = now;
        try {
            const user = firebase.auth().currentUser;
            if (!user) return;
            await firebase.firestore().collection('users').doc(user.uid).set(
                {
                    lastSeenAt: firebase.firestore.FieldValue.serverTimestamp()
                },
                { merge: true }
            );
        } catch (e) {}
    }

    setInterval(_sendHeartbeat, HEARTBEAT_INTERVAL);

    // Обновляем при возврате на вкладку — но не чаще 10 минут
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) return;
        _sendHeartbeat();
    });
});

firebase.auth().onAuthStateChanged((user) => {
    if (user && AuthFlow.changing) return;
    if (AuthFlow.handlingLink) {
        AuthFlow.handleLink();
        return;
    }
    initializeAccount(user);
});
