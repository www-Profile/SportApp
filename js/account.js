// ===================СЛУШАТЕЛЬ АВТОРИЗАЦИИ ===================
let accountGeneration = 0;
let initializingUid = null;

async function initializeAccount(user) {
    if (user && initializingUid === user.uid) return;
    if (historyOwner && historyOwner !== user?.uid) {
        historyJob?.disconnect();
        historyJob = historyMarkup = historyOwner = null;
        document.getElementById('friendsHistoryContainer')?.replaceChildren();
    }
    if (!user || initializeAccount.owner !== user.uid) {
        initializeAccount.owner = user?.uid;
        for (const id of ['editEmailModal', 'emailVerificationModal', 'editPasswordModal', 'confirmModal']) {
            document.getElementById(id)?.remove();
        }
        for (const id of [
            'profileEmailDisplay',
            'supportMessage',
            'supportContact',
            'myWorkoutsList',
            'myProgramsList'
        ]) {
            const node = document.getElementById(id);
            if (node?.matches('input,textarea')) node.value = '';
            else node?.replaceChildren();
        }
        measurementObserver?.disconnect();
        measurementObserver = measurementJob = null;
        _cachedMeasurements = [];
        for (const id of [
            'feedContainer',
            'friendsList',
            'friendRequests',
            'searchResults',
            'friendsHistoryContainer',
            'worldLeaderboard'
        ]) {
            const list = document.getElementById(id);
            if (list) {
                stopPages(list);
                list.replaceChildren();
            }
        }
        _feedPosts = [];
    }
    const generation = ++accountGeneration;
    const current = () => generation === accountGeneration && firebase.auth().currentUser?.uid === user?.uid;
    const bottomNav = document.getElementById('bottomNav');
    initializingUid = user?.uid || null;
    loadInventorySelection(user?.uid);
    isDataLoaded = false;
    const startButton = document.getElementById('enterWorkoutApp');
    const recovery = document.getElementById('photoLoadRecovery');
    startButton.disabled = true;
    startButton.onclick = null;
    startButton.parentElement.classList.remove('hero-buttons-ready');
    recovery.hidden = true;
    FirstRun.close();
    setupInviteListener(null);
    setupFriendAcceptedListener(null);
    bottomNav.style.display = 'none';
    try {
        if (!user) {
            window._userPremium = false;
            AuthFlow.signedOut();
            return;
        }
        const coldStart = user.emailVerified && !document.querySelector('.page-active');
        if (coldStart) switchToPage('page-loading');
        let offline = false;
        try {
            await user.reload();
            if (user.emailVerified) await user.getIdToken();
        } catch (error) {
            if (error.code !== 'auth/network-request-failed') throw error;
            AuthFlow.recordSession?.('offline-start');
            if (user.emailVerified) {
                offline = await FirstRun.restoreOffline(user);
                if (!offline) throw error;
            }
        }
        if (!current()) return;
        if (!user.emailVerified) {
            AuthFlow.show('verify');
            return;
        }
        if (!offline) await AuthFlow.persistSignup(user);
        const fullLogin =
            AuthFlow.takeLogin() || sessionStorage.getItem('sportapp.login.' + user.uid) === 'pending';
        if (fullLogin) sessionStorage.setItem('sportapp.login.' + user.uid, 'pending');
        if (!offline) await FirstRun.prepare(user, fullLogin);
        if (!current()) return;
        if (!offline) {
            FCM.autoInit();
            migratePrivateProfile(user.uid).catch((error) =>
                console.warn('Перенос старого профиля отложен', error.code)
            );
        }
        adoptLocalWorkouts(user.uid);
        sessionStorage.removeItem('sportapp.login.' + user.uid);
        AuthFlow.clear();
        const openWorkouts = () => {
            if (!current() || !FirstRun.ready) return;
            startButton.onclick = null;
            startButton.disabled = true;
            enterApp();
            FirstRun.render();
            setupInviteListener(user);
        };
        if (!coldStart) openWorkouts();
        const preload = (items = [], catalog = true) =>
            exercisePhotos.startup(items, catalog).catch(() => false);
        const initialPhotos = preload();
        if (typeof refreshAutoCarousel === 'function') refreshAutoCarousel();

        // ★★★ ЕДИНАЯ ПАРАЛЛЕЛЬНАЯ ЗАГРУЗКА ★★★
        // Прогреваем кэш профиля и тренировок ОДНИМ заходом,
        // а затем параллельно рендерим всё, что нужно.

        await Promise.all([getUserProfile(user.uid), getUserWorkoutsFromFirestore(user.uid)]);

        // Теперь всё читается из памяти — гоним параллельно
        await Promise.all([loadProfile(), loadStats(), renderMyWorkouts()]);

        // renderCalendar уже вызван внутри loadStats — отдельно НЕ надо
        updatePremiumUI();
        initProfileBlocks();
        switchProfileTab('my');

        const premiumReady = loadPremiumStats().catch(error => console.warn(error));
        // ★★★ ЗАГРУЖАЕМ ЗАДАНИЯ ★★★
        await loadTasks();
        await initDailyTasks();
        if (!current()) return;
        setupFriendAcceptedListener(user);

        // ★★★ ЗАГРУЖАЕМ ЛИЧНЫЕ ТРЕНИРОВКИ ★★★
        const customWorkouts = await syncLoadWithFallback('customWorkouts', accountKey('myCustomWorkouts'), []);
        if (!current()) return;
        if (Array.isArray(customWorkouts)) {
            localStorage.setItem(accountKey('myCustomWorkouts'), JSON.stringify(customWorkouts));
            renderMyWorkouts();
        }

        // ★★★ ЗАГРУЖАЕМ ПРОГРЕСС ПРОГРАММ ★★★
        await syncLoadWithFallback('programProgress', accountKey(PROGRAM_PROGRESS_KEY), {});
        if (!current()) return;
        await syncLoadWithFallback('myPrograms', accountKey(MY_PROGRAMS_KEY), []);
        if (!current()) return;

        // ★★★ ЗАГРУЖАЕМ НАСТРОЙКИ ТЕМЫ ★★★
        const settings = await syncLoadFromFirestore('settings');
        if (!current()) return;
        if (settings) {
            if (settings.themeMode) {
                localStorage.setItem('appThemeMode', settings.themeMode);
            }
            if (settings.themeColor) {
                localStorage.setItem('themeColor', settings.themeColor);
                localStorage.setItem('themeColorCustom', String(settings.themeColorCustom === true));
            }
            // Применяем тему
            updateThemeUI();
            setupSystemThemeListener();

            const savedColor = getAccentChoice();
            const isCustom = localStorage.getItem('themeColorCustom') === 'true';
            if (isCustom && savedColor.startsWith('#')) {
                applyColorToTheme(savedColor);
            } else {
                document.body.className = 'theme-' + savedColor;
                const isDarkMode =
                    getThemeMode() === 'dark' ||
                    (getThemeMode() === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
                if (isDarkMode) document.body.classList.add('theme-dark-mode');
            }
        }

        await loadLayoutsFromFirestore();
        applySavedStatsOrder();
        applySavedWorkoutsOrder();
        applySavedWorldStatsOrder();

        if (!current()) return;
        if (typeof syncPendingWorkouts === 'function') syncPendingWorkouts();
        if (coldStart) {
            const custom = Array.isArray(customWorkouts) ? customWorkouts : [];
            const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
            const remaining = reduced ? 0 : LOADING_ANIM_DURATION_MS - (Date.now() - _loadingAnimStartTime);
            const [catalogReady, customReady] = await Promise.all([
                initialPhotos, preload(custom, false), premiumReady,
                new Promise(resolve => setTimeout(resolve, Math.max(0, remaining)))
            ]);
            if (!current()) return;
            const reveal = () => {
                if (!current() || isDataLoaded) return;
                recovery.hidden = true;
                retry.onclick = skip.onclick = null;
                isDataLoaded = true;
                startButton.onclick = openWorkouts;
                startButton.disabled = false;
                startButton.parentElement.classList.add('hero-buttons-ready');
            };
            const retry = document.getElementById('retryWorkoutPhotos');
            const skip = document.getElementById('skipWorkoutPhotos');
            if (catalogReady && customReady) reveal();
            else {
                recovery.hidden = false;
                retry.disabled = false;
                skip.onclick = reveal;
                retry.onclick = async () => {
                    retry.disabled = true;
                    const ok = await preload(custom);
                    if (!current() || isDataLoaded) return;
                    retry.disabled = false;
                    if (ok) reveal();
                };
            }
        } else isDataLoaded = true;
    } catch (error) {
        if (!current()) return;
        console.warn('Не удалось загрузить аккаунт:', error);
        if (FirstRun.ready && bottomNav.style.display === 'block') {
            showToast('Не удалось загрузить часть данных. Проверь подключение.');
        } else {
            FirstRun.close();
            AuthFlow.show(
                'retry',
                'Не удалось загрузить аккаунт. Проверь подключение к интернету и попробуй снова.'
            );
        }
    } finally {
        if (generation === accountGeneration) initializingUid = null;
    }
}

// ===================ПЕРЕКЛЮЧЕНИЕ СТРАНИЦ ===================
function showHero() {
    document.querySelectorAll('.page').forEach((p) => {
        p.classList.remove('page-active');
        p.style.display = '';
    });
    const heroPage = document.getElementById('page-hero');
    if (heroPage) {
        heroPage.classList.add('page-active');
        heroPage.style.display = 'block';
    }
    // ★★★ ЗАПУСКАЕМ АНИМАЦИЮ ФИЧ ★★★
    triggerHeroAnimations();
    // ★ Кнопки появятся сами после анимации (через showHeroButtons)
    showHeroButtons();
}

// ★★★ ПЛАВНО ПОКАЗАТЬ КНОПКИ НА ЭКРАНАХ HERO / LOADING ★★★
function showHeroButtons() {
    // Отменяем предыдущий отложенный показ (если был)
    if (_showButtonsTimeout) {
        clearTimeout(_showButtonsTimeout);
        _showButtonsTimeout = null;
    }

    const now = Date.now();
    const elapsed = now - _loadingAnimStartTime;
    // ★ Если данные уже загружены и анимация давно стартовала — показываем сразу
    const remaining = Math.max(0, Math.min(LOADING_ANIM_DURATION_MS - elapsed, 600));

    _showButtonsTimeout = setTimeout(() => {
        document.querySelectorAll('.page-active .hero-buttons').forEach((el) => {
            if (el.querySelector('#enterWorkoutApp:disabled')) return;
            el.classList.add('hero-buttons-ready');
        });
        _showButtonsTimeout = null;
    }, remaining);
}

// ★★★ СКРЫТЬ КНОПКИ ★★★
function hideHeroButtons() {
    if (_showButtonsTimeout) {
        clearTimeout(_showButtonsTimeout);
        _showButtonsTimeout = null;
    }
    document.querySelectorAll('.hero-buttons').forEach((el) => {
        el.classList.remove('hero-buttons-ready');
    });
}

// =================== АНИМАЦИЯ ЭКРАНА ЗАГРУЗКИ ===================
const LOADING_ANIM_DURATION_MS = 1800; // достаточно, чтобы анимация успела проиграть
let _loadingAnimStartTime = 0;
let _showButtonsTimeout = null;

/**
 * Запускает анимацию появления фич на экране загрузки
 * и запоминает время старта, чтобы потом правильно рассчитать
 * момент появления кнопки.
 */
function triggerLoadingAnimations() {
    const loadingPage = document.getElementById('page-loading');
    if (!loadingPage) return;

    // ★★★ СБРАСЫВАЕМ И ПЕРЕЗАПУСКАЕМ АНИМАЦИИ ★★★
    loadingPage.classList.remove('loading-animate');
    void loadingPage.offsetWidth; // force reflow — обязательно, иначе не перезапустится
    loadingPage.classList.add('loading-animate');

    _loadingAnimStartTime = Date.now();
}

/**
 * Запускает анимацию появления фич на странице приветствия (hero)
 * и запоминает время старта для показа кнопок.
 */
function triggerHeroAnimations() {
    const heroPage = document.getElementById('page-hero');
    if (!heroPage) return;

    // Сбрасываем и перезапускаем анимации
    heroPage.classList.remove('loading-animate');
    void heroPage.offsetWidth; // force reflow
    heroPage.classList.add('loading-animate');

    _loadingAnimStartTime = Date.now();
}

// =================== РЕГИСТРАЦИЯ (ПОШАГОВАЯ) ===================

// Хранилище данных регистрации
function switchToPage(pageId) {
    // Сначала скрываем ВСЕ страницы
    document.querySelectorAll('.page').forEach((p) => {
        p.classList.remove('page-active');
        p.style.display = 'none';
    });

    // Потом показываем нужную страницу
    const target = document.getElementById(pageId);
    if (target) {
        target.classList.add('page-active');
        target.style.display = 'block';

        // ★★★ ЗАПУСКАЕМ АНИМАЦИЮ, ЕСЛИ ЭТО ЭКРАН ЗАГРУЗКИ ★★★
        const feedback = target.querySelector('.auth-feedback');
        if (feedback) feedback.textContent = '';
        if (pageId === 'page-loading') {
            triggerLoadingAnimations();
        }
    }
}

// ===================ВЫХОД ===================
async function logout() {
    showConfirmWithPasswordModal(
        'Выйти из аккаунта?',
        'Введите пароль для подтверждения выхода из аккаунта.',
        function () {
            if (inviteListener) {
                inviteListener();
                inviteListener = null;
            }
            if (window._friendAcceptedListener) {
                window._friendAcceptedListener();
                window._friendAcceptedListener = null;
            }
            if (sessionListener) {
                sessionListener();
                sessionListener = null;
            }

            // ★ ДОБАВИТЬ:
            if (typeof Challenges !== 'undefined') {
                Challenges.unsubscribeAll();
            }

            window._userPremium = false;
            if (window.exitDeviceSession) return window.exitDeviceSession();
            firebase.auth().signOut();
        },
        'Выйти'
    );
}

function enterApp() {
    if (!FirstRun.ready || !firebase.auth().currentUser?.emailVerified) return;
    exercisePhotos.background();
    // ★★★ ЗАПУСКАЕМ СЛУШАТЕЛЬ ВЫЗОВОВ ★★★
    if (typeof startChallengesListener === 'function') {
        startChallengesListener();
    }

    // Закрываем страницу загрузки
    const loadingPage = document.getElementById('page-loading');
    if (loadingPage) {
        loadingPage.style.display = 'none';
        loadingPage.classList.remove('page-active');
    }

    // Переходим на страницу тренировок
    window.navigateTo('workouts');
    document.getElementById('bottomNav').style.display = 'block';

    refreshNotificationData();

    // Раскрываем все блоки (аккордеоны)
    setTimeout(() => {
        document.querySelectorAll('.section-block').forEach((block) => block.classList.add('open'));
        saveBlocksState();
    }, 100);
}

function afterAccountGate() {
    setTimeout(showResumePersonalTrainingPrompt, 700);
    // ★★★ ОФЛАЙН-МОДАЛКА ★★★
    if (!navigator.onLine) {
        setTimeout(() => {
            showOfflineModal();
        }, 1000);
    }

    // ★★★ ПРОВЕРЯЕМ ОТЛОЖЕННОЕ ПРИГЛАШЕНИЕ ★★★
    setTimeout(() => {
        tryOpenPendingInvite();
    }, 800);
    // ★★★ ВОТ ЭТО ДОБАВЛЯЕМ — пробуем показать PWA-баннер ★★★
    // Ждём 5 секунд — чтобы бета-модалка (если есть) успела появиться и закрыться
    // Если туториал активен или бета-модалка показана — canShowBanner() вернёт false
    // Показываем баннер установки при каждом входе (если не установлено)
    setTimeout(() => PWA.tryShowBanner(), 3000);

    // ★★★ МОДАЛКА ОБНОВЛЕНИЙ ★★★
    // Показываем через 2 секунды после входа, если:
    // - не видели эту версию
    // - туториал не активен и его не было в сессии
    // - нет открытых модалок
    setTimeout(() => CHANGELOG.tryShow(), 2000);
}

// ===================ПОВТОРНАЯ ОТПРАВКА ПИСЬМА ===================
async function resendVerification() {
    const user = firebase.auth().currentUser;
    if (!user) {
        showToast('❌ Вы не авторизованы');
        return;
    }
    if (user.emailVerified) {
        showToast('✅ Почта уже подтверждена');
        return;
    }
    try {
        await user.sendEmailVerification();
        showToast('📧 Письмо отправлено на ' + user.email);
    } catch (error) {
        if (error.code === 'auth/too-many-requests') {
            showToast('⚠️ Слишком много попыток. Подождите несколько минут.');
        } else {
            showToast('❌ Ошибка: ' + error.message);
        }
    }
}

// ===================МОДАЛЬНОЕ ОКНО ПОДТВЕРЖДЕНИЯ С ПАРОЛЕМ ===================
function showConfirmWithPasswordModal(title, message, onConfirm, confirmText = 'Да') {
    const oldModal = document.getElementById('confirmModal');
    if (oldModal) oldModal.remove();

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'confirmModal';
    overlay.innerHTML = `
        <div class="modal-content" style="max-width:420px; width:95%;">
            <div class="modal-title">${escapeHtml(title)}</div>
            <p class="modal-text">${escapeHtml(message)}</p>
            <div class="form-group" style="text-align:left; margin-bottom:0.5rem;">
                <label class="form-label">Введите пароль</label>
                <input type="password" id="confirmPassword" class="form-input" placeholder="Пароль" autocomplete="current-password" />
            </div>
            <div style="display:flex; gap:0.5rem;">
                <button class="btn btn-danger" id="confirmYes" style="flex:1;">${escapeHtml(confirmText)}</button>
                <button class="btn btn-primary" id="confirmNo" style="flex:1;">Отмена</button>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);
    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.classList.add('modal-overlay-visible');

    document.getElementById('confirmYes').addEventListener('click', async function () {
        const passwordInput = document.getElementById('confirmPassword');
        const password = passwordInput.value;
        if (!password) {
            showToast('⚠️ Введите пароль');
            passwordInput.classList.add('error');
            return;
        }
        passwordInput.classList.remove('error');

        const user = await getFirebaseUser();
        if (!user) {
            showToast('❌ Пользователь не авторизован');
            closeModal('confirmModal');
            return;
        }

        try {
            const credential = firebase.auth.EmailAuthProvider.credential(user.email, password);
            await user.reauthenticateWithCredential(credential);
            closeModal('confirmModal');
            if (typeof onConfirm === 'function') onConfirm();
        } catch (error) {
            console.error('Ошибка аутентификации:', error);
            showToast('❌ Неверный пароль');
            closeModal('confirmModal');
        }
    });

    document.getElementById('confirmNo').addEventListener('click', function () {
        closeModal('confirmModal');
    });
}

// ===================МОДАЛЬНОЕ ОКНО ПОДТВЕРЖДЕНИЯ (БЕЗ ПАРОЛЯ) ===================
function showConfirmModal(title, message, onConfirm, confirmText = 'Да') {
    const oldModal = document.getElementById('confirmModal');
    if (oldModal) oldModal.remove();

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'confirmModal';
    overlay.innerHTML = `
        <div class="modal-content">
            <div class="modal-title">${escapeHtml(title)}</div>
            <p class="modal-text">${escapeHtml(message)}</p>
            <div style="display:flex; gap:0.5rem;">
                <button class="btn btn-danger" id="confirmYes" style="flex:1;">${escapeHtml(confirmText)}</button>
                <button class="btn btn-primary" id="confirmNo" style="flex:1;">Отмена</button>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);
    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.classList.add('modal-overlay-visible');

    document.getElementById('confirmYes').addEventListener('click', function () {
        closeModal('confirmModal'); // ← было overlay.remove()
        if (typeof onConfirm === 'function') onConfirm();
    });

    document.getElementById('confirmNo').addEventListener('click', function () {
        closeModal('confirmModal'); // ← было overlay.remove()
    });
}

// ===================НЕВОЗВРАТНЫЕ НАСТРОЙКИ ===================
function confirmResetProgress() {
    showConfirmWithPasswordModal(
        'Сбросить прогресс?',
        'Это действие безвозвратно удалит статистику тренировок и обнулит прогресс.',
        resetProgress,
        'Сбросить'
    );
}

async function resetProgress() {
    const user = await getFirebaseUser();
    if (!user) {
        showToast('❌ Пользователь не авторизован');
        return;
    }

    try {
        showToast('✅ Прогресс сброшен');

        // ★★★ 1. Удаляем ВСЕ тренировки пользователя из Firestore ★★★
        const workoutsResult = await getUserWorkoutsFromFirestore(user.uid);
        if (workoutsResult.success) {
            const workouts = workoutsResult.data;
            for (const workout of workouts) {
                await firebase.firestore().collection('workouts').doc(workout.id).delete();
            }
        }

        // ★★★ 2. Удаляем ВСЕ активные сессии, где пользователь участник ★★★
        try {
            const sessionsSnapshot = await firebase
                .firestore()
                .collection('trainingSessions')
                .where('participants', 'array-contains', { id: user.uid })
                .get();

            const sessionDeletions = [];
            sessionsSnapshot.forEach((doc) => {
                sessionDeletions.push(doc.ref.delete());
            });

            if (sessionDeletions.length > 0) {
                await Promise.all(sessionDeletions);
            } else {
            }
        } catch (error) {
            console.warn('⚠️ Ошибка при удалении сессий:', error);
        }

        // ★★★ 3. Обнуляем XP в профиле ★★★
        await updateUserProfile(user.uid, { totalXp: 0 });

        // ★★★ 4. Сбрасываем достижения ★★★
        await updateUserProfile(user.uid, { achievements: {} });

        // ★★★ СБРАСЫВАЕМ ЕЖЕМЕСЯЧНЫЕ ЗНАЧКИ ★★★
        await updateUserProfile(user.uid, { monthlyBadges: {} });

        // ★★★ 5. Очищаем уведомления о достижениях ★★★
        for (const ach of ACHIEVEMENTS_CONFIG) {
            localStorage.removeItem('achievement_notified_' + ach.id);
        }

        // Reset progress without deleting credentials or the active device identity.
        clearAccountCache(user.uid, false);

        // ★★★ ЯВНО УДАЛЯЕМ ПОРЯДКИ СТРАНИЦ ★★★
        localStorage.removeItem('statsLayout');
        localStorage.removeItem('workoutsLayout');
        localStorage.removeItem('worldStatsLayout');
        localStorage.removeItem('blocksState');

        // ★★★ 10. Перезагружаем страницу ★★★
        setTimeout(() => {
            window.location.reload();
        }, 500);
    } catch (error) {
        console.error('❌ Ошибка сброса прогресса:', error);
        showToast('❌ Ошибка при сбросе прогресса: ' + error.message);
    }
}

function confirmDeleteAccount() {
    showConfirmWithPasswordModal(
        'Удалить аккаунт?',
        'Это действие безвозвратно удалит ваш профиль и все данные.',
        deleteAccount,
        'Удалить'
    );
}

async function deleteAccount() {
    const user = await getFirebaseUser();
    if (!user) {
        showToast('❌ Пользователь не авторизован');
        return;
    }

    try {
        const setupMeasurements = await firebase
            .firestore()
            .collection('measurements')
            .where('userId', '==', user.uid)
            .get();
        for (const doc of setupMeasurements.docs) {
            await doc.ref.delete();
        }
        const workoutsResult = await getUserWorkoutsFromFirestore(user.uid);
        if (workoutsResult.success) {
            const workouts = workoutsResult.data;
            for (const workout of workouts) {
                await firebase.firestore().collection('workouts').doc(workout.id).delete();
            }
        }

        const db = firebase.firestore(),
            batch = db.batch();
        batch.delete(db.collection('accountOnboarding').doc(user.uid));
        batch.delete(db.collection('users').doc(user.uid));
        await batch.commit();
        await user.delete();

        clearAccountCache(user.uid, true);

        setTimeout(() => {
            window.location.reload();
        }, 500);
    } catch (error) {
        console.error('Ошибка удаления аккаунта:', error);
        if (error.code === 'auth/requires-recent-login') {
            showToast('⚠️ Для удаления аккаунта требуется повторный вход.');
            await firebase.auth().signOut();
        } else {
            showToast('❌ Ошибка при удалении аккаунта: ' + error.message);
        }
    }
}

// =================== РЕДАКТИРОВАНИЕ ПОЧТЫ И ПАРОЛЯ ===================

/**
 * Редактирование почты
 */
function editEmail() {
    const user = firebase.auth().currentUser;
    if (!user) {
        showToast('❌ Вы не авторизованы');
        return;
    }

    const currentEmail = user.email || '';

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    document.getElementById('editEmailModal')?.remove();
    overlay.id = 'editEmailModal';
    overlay.innerHTML = `
        <div class="modal-content" style="max-width:420px; width:95%;">
            <div class="modal-title">Изменить почту</div>
            <p class="modal-text" style="margin-bottom: 1rem;">
                Введите новый email. На него придёт письмо для подтверждения.
            </p>
            <div class="form-group" style="text-align:left; margin-bottom: 1rem;">
                <label class="form-label">Новая почта</label>
                <input type="email" id="newEmailInput" class="form-input" placeholder="example@mail.ru" value="${escapeHtml(currentEmail)}" maxlength="50" />
            </div>
            <div class="form-group" style="text-align:left; margin-bottom: 1rem;">
                <label class="form-label">Пароль для подтверждения</label>
                <input type="password" id="emailConfirmPassword" class="form-input" placeholder="Введите пароль" autocomplete="current-password" />
            </div>
            <div style="display:flex; gap:0.5rem;">
                <button class="btn btn-secondary" id="editEmailCancel" style="flex:1;">Отмена</button>
                <button class="btn btn-primary" id="editEmailSave" style="flex:1;">Сохранить</button>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);
    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.classList.add('modal-overlay-visible');

    document.getElementById('editEmailCancel').addEventListener('click', function () {
        closeModal('editEmailModal');
    });

    document.getElementById('editEmailSave').addEventListener('click', async function () {
        const newEmail = document.getElementById('newEmailInput').value.trim();
        const password = document.getElementById('emailConfirmPassword').value;

        const emailInput = document.getElementById('newEmailInput');
        const passwordInput = document.getElementById('emailConfirmPassword');

        emailInput.classList.remove('error');
        passwordInput.classList.remove('error');

        let hasError = false;
        let errorMessage = '';

        if (!newEmail) {
            emailInput.classList.add('error');
            hasError = true;
            errorMessage = 'Введите email';
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
            emailInput.classList.add('error');
            hasError = true;
            errorMessage = 'Неверный формат email';
        }

        if (!password) {
            passwordInput.classList.add('error');
            hasError = true;
            if (!errorMessage) errorMessage = 'Введите пароль';
        }

        if (hasError) {
            showToast('⚠️ ' + errorMessage);
            return;
        }

        if (newEmail === currentEmail) {
            showToast('ℹ️ Почта не изменилась');
            return;
        }

        try {
            // ★★★ 1. ПЕРЕАУТЕНТИФИКАЦИЯ ★★★
            const credential = firebase.auth.EmailAuthProvider.credential(user.email, password);
            await user.reauthenticateWithCredential(credential);

            await user.verifyBeforeUpdateEmail(newEmail);
            closeModal('editEmailModal');
            showEmailVerificationModal(newEmail);
        } catch (error) {
            console.error('Ошибка изменения почты:', error);

            let message = 'Ошибка изменения почты';

            switch (error.code) {
                case 'auth/invalid-credential':
                case 'auth/wrong-password':
                    message = 'Неверный пароль';
                    passwordInput.classList.add('error');
                    break;
                case 'auth/email-already-in-use':
                    message = 'Эта почта уже используется';
                    emailInput.classList.add('error');
                    break;
                case 'auth/requires-recent-login':
                    message = 'Требуется повторный вход. Выйдите и зайдите снова.';
                    break;
                case 'auth/network-request-failed':
                    message = 'Проверьте интернет-соединение';
                    break;
                case 'auth/too-many-requests':
                    message = 'Слишком много попыток. Подождите.';
                    break;
                case 'auth/invalid-email':
                    message = 'Неверный формат email';
                    emailInput.classList.add('error');
                    break;
                case 'auth/operation-not-allowed':
                    message = 'Операция запрещена. Обратитесь к администратору.';
                    break;
                default:
                    message = error.message || 'Ошибка изменения почты';
            }

            showToast('❌ ' + message);
        }
    });
}

/**
 * Показать модальное окно подтверждения почты
 */
function showEmailVerificationModal(newEmail) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    document.getElementById('emailVerificationModal')?.remove();
    overlay.id = 'emailVerificationModal';
    overlay.innerHTML = `
        <div class="modal-content" style="max-width:420px; width:95%;">
            <div style="text-align: center; margin-bottom: 0.5rem;">
                <div style="font-size: 4rem; margin-bottom: 0.5rem;">📧</div>
                <div class="modal-title">Подтвердите почту</div>
                <p class="modal-text" style="margin-bottom: 1rem;">
                    Вам пришло письмо на <strong>${escapeHtml(newEmail)}</strong>
                </p>
            </div>
            <div style="display:flex; gap:0.5rem;">
                <button class="btn btn-secondary" id="emailVerifyCancel" style="flex:1;">Отмена</button>
                <button class="btn btn-primary" id="emailVerifyConfirm" style="flex:1;">Продолжить</button>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);
    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.classList.add('modal-overlay-visible');

    // Firebase меняет адрес только после подтверждения ссылки в письме.
    document.getElementById('emailVerifyCancel').addEventListener('click', function () {
        closeModal('emailVerificationModal');
    });

    document.getElementById('emailVerifyConfirm').addEventListener('click', async function () {
        const btn = this;
        btn.disabled = true;
        btn.textContent = 'Проверка...';

        try {
            const user = firebase.auth().currentUser;

            if (!user) {
                showToast('❌ Пользователь не найден');
                btn.disabled = false;
                btn.textContent = 'Продолжить';
                return;
            }

            await user.reload();

            if (user.email === newEmail && user.emailVerified) {
                try {
                    document.getElementById('profileEmailDisplay').textContent = newEmail;

                    closeModal('emailVerificationModal');
                    showToast('✅ Почта успешно изменена на ' + newEmail);
                } catch (error) {
                    console.error('Ошибка обновления профиля:', error);
                    showToast('❌ Ошибка обновления профиля');
                    btn.disabled = false;
                    btn.textContent = 'Продолжить';
                }
            } else {
                showToast('⚠️ Подтвердите почту! Проверьте письмо');
                btn.disabled = false;
                btn.textContent = 'Продолжить';
            }
        } catch (error) {
            console.error('Ошибка проверки почты:', error);
            showToast('❌ Ошибка проверки почты');
            btn.disabled = false;
            btn.textContent = 'Продолжить';
        }
    });
}

/**
 * Редактирование пароля
 */
function editPassword() {
    const user = firebase.auth().currentUser;
    if (!user) {
        showToast('❌ Вы не авторизованы');
        return;
    }

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    document.getElementById('editPasswordModal')?.remove();
    overlay.id = 'editPasswordModal';
    overlay.innerHTML = `
        <div class="modal-content" style="max-width:420px; width:95%;">
            <div class="modal-title">Изменить пароль</div>
            <p class="modal-text" style="margin-bottom: 1rem;">
                Введите текущий пароль и новый пароль.
            </p>
            <div class="form-group" style="text-align:left; margin-bottom: 0.8rem;">
                <label class="form-label">Текущий пароль</label>
                <input type="password" id="currentPasswordInput" class="form-input" placeholder="Введите текущий пароль" autocomplete="current-password" />
            </div>
            <div class="form-group" style="text-align:left; margin-bottom: 0.8rem;">
                <label class="form-label">Новый пароль</label>
                <input type="password" id="newPasswordInput" class="form-input" placeholder="Минимум 8 символов, буква и цифра" autocomplete="new-password" />
            </div>
            <div class="form-group" style="text-align:left; margin-bottom: 1rem;">
                <label class="form-label">Подтвердите новый пароль</label>
                <input type="password" id="confirmPasswordInput" class="form-input" placeholder="Повторите новый пароль" autocomplete="new-password" />
            </div>
            <div style="display:flex; gap:0.5rem;">
                <button class="btn btn-secondary" id="editPasswordCancel" style="flex:1;">Отмена</button>
                <button class="btn btn-primary" id="editPasswordSave" style="flex:1;">Сохранить</button>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);
    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.classList.add('modal-overlay-visible');

    document.getElementById('editPasswordCancel').addEventListener('click', function () {
        closeModal('editPasswordModal');
    });

    document.getElementById('editPasswordSave').addEventListener('click', async function () {
        const currentPassword = document.getElementById('currentPasswordInput').value;
        const newPassword = document.getElementById('newPasswordInput').value;
        const confirmPassword = document.getElementById('confirmPasswordInput').value;

        const currentInput = document.getElementById('currentPasswordInput');
        const newInput = document.getElementById('newPasswordInput');
        const confirmInput = document.getElementById('confirmPasswordInput');

        [currentInput, newInput, confirmInput].forEach((inp) => inp.classList.remove('error'));

        let hasError = false;
        let errorMessage = '';

        if (!currentPassword) {
            currentInput.classList.add('error');
            hasError = true;
            errorMessage = 'Введите текущий пароль';
        }

        if (!passwordChecks(newPassword).every(Boolean)) {
            newInput.classList.add('error');
            hasError = true;
            if (!errorMessage) errorMessage = 'Используйте минимум 8 символов, включая букву и цифру.';
        }

        if (newPassword !== confirmPassword) {
            confirmInput.classList.add('error');
            hasError = true;
            if (!errorMessage) errorMessage = 'Пароли не совпадают';
        }

        if (newPassword === currentPassword) {
            newInput.classList.add('error');
            hasError = true;
            if (!errorMessage) errorMessage = 'Новый пароль совпадает с текущим';
        }

        if (hasError) {
            showToast('⚠️ ' + errorMessage);
            return;
        }

        try {
            const credential = firebase.auth.EmailAuthProvider.credential(user.email, currentPassword);
            await user.reauthenticateWithCredential(credential);
            await user.updatePassword(newPassword);

            showToast('✅ Пароль обновлён!');
            closeModal('editPasswordModal');
        } catch (error) {
            console.error('Ошибка изменения пароля:', error);

            let message = 'Ошибка изменения пароля';

            // ★★★ ОБНОВЛЁННАЯ ОБРАБОТКА ОШИБОК ★★★
            switch (error.code) {
                case 'auth/invalid-credential':
                case 'auth/wrong-password':
                    message = 'Неверный текущий пароль';
                    currentInput.classList.add('error');
                    break;
                case 'auth/requires-recent-login':
                    message = 'Требуется повторный вход. Выйдите и зайдите снова.';
                    break;
                case 'auth/weak-password':
                    message = 'Пароль слишком простой. Минимум 8 символов, буква и цифра.';
                    newInput.classList.add('error');
                    break;
                case 'auth/network-request-failed':
                    message = 'Проверьте интернет-соединение';
                    break;
                case 'auth/too-many-requests':
                    message = 'Слишком много попыток. Подождите.';
                    break;
                case 'auth/user-not-found':
                    message = 'Пользователь не найден';
                    break;
                default:
                    message = error.message || 'Ошибка изменения пароля';
            }

            showToast('❌ ' + message);
        }
    });
}
