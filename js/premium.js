// =================== СЧЁТЧИК ТРЕНИРОВОК ДЛЯ PREMIUM ===================
const WORKOUTS_COUNT_KEY = 'sportapp_workouts_count';
const PREMIUM_OFFER_SHOWN_KEY = 'sportapp_premium_offer_shown';

/**
 * Увеличивает счётчик завершённых тренировок и возвращает новое значение
 */
function incrementWorkoutsCount() {
    const current = parseInt(localStorage.getItem(WORKOUTS_COUNT_KEY) || '0');
    const newCount = current + 1;
    localStorage.setItem(WORKOUTS_COUNT_KEY, String(newCount));

    return newCount;
}

/**
 * Проверяет, нужно ли показать предложение PREMIUM
 * Показываем каждую 3-ю тренировку, если нет PREMIUM
 */
function shouldShowPremiumOffer() {
    // Если уже есть PREMIUM — не показываем
    if (hasPremium()) {
        return false;
    }

    const count = parseInt(localStorage.getItem(WORKOUTS_COUNT_KEY) || '0');

    // Показываем каждую 3-ю тренировку (3, 6, 9, 12...)
    if (count > 0 && count % 3 === 0) {
        // Проверяем, не показывали ли уже для этого значения
        const shownFor = localStorage.getItem(PREMIUM_OFFER_SHOWN_KEY);
        if (shownFor === String(count)) {
            return false;
        }
        return true;
    }

    return false;
}

/**
 * Помечает, что предложение PREMIUM было показано для текущего счётчика
 */
function markPremiumOfferShown() {
    const count = parseInt(localStorage.getItem(WORKOUTS_COUNT_KEY) || '0');
    localStorage.setItem(PREMIUM_OFFER_SHOWN_KEY, String(count));
}

// ===================PREMIUM ===================
// ★★★ Статус PREMIUM хранится в Firestore (поле users/{uid}.premium).
// Флаг в localStorage больше НЕ используется — его легко подделать.
// Глобальный кэш заполняется при загрузке профиля (onAuthStateChanged, loadProfile).
window._userPremium = false;

function hasPremium() {
    return window._userPremium === true;
}

let premiumSlideshowRun = null;
const premiumClips = ['videos/premium.mp4', 'videos/premium-loop.mp4'];
const premiumBuffer = new Map();

function preloadPremiumOffer() {
    const next = Number(localStorage.getItem(WORKOUTS_COUNT_KEY) || 0) + 1;
    if (hasPremium() || next % 3 || premiumSlideshowRun) return;
    preloadClips(premiumClips);
}

function preloadClips(clips) {
    for (const path of clips) {
        if (premiumBuffer.has(path)) continue;
        const request = fetch(path, {priority:'low'}).then(response => {
            if (!response.ok) throw Error('Video unavailable');
            return response.blob();
        }).catch(() => {
            premiumBuffer.delete(path);
            return null;
        });
        premiumBuffer.set(path, request);
    }
}


function levelClips(id) {
    const base = 'videos/level-' + (id <= 4 ? '1-4' : id <= 9 ? '5-9' : '10-14');
    return [base + '.mp4', base + '_loop.mp4'];
}

function preloadNextLevel(xp) {
    const next = getNextLevel(xp);
    if (next && next.id <= 14) preloadClips(levelClips(next.id));
}

let pendingLevel = null;
let levelGeneration = 0;
function schedulePremiumOffer(delay) {
    const generation = levelGeneration;
    markPremiumOfferShown();
    setTimeout(() => {
        if (generation === levelGeneration && !pendingLevel && !premiumSlideshowRun)
            enqueueModal({ type: 'premium' });
    }, delay);
}

let lastCelebration = '';
function onLevelEarned(uid, level) {
    if (uid !== firebase.auth().currentUser?.uid || level.id > 14) return;
    const key = uid + ':' + level.id;
    if (lastCelebration === key) return;
    lastCelebration = key;
    levelGeneration++;
    pendingLevel = {uid, level};
    preloadClips(levelClips(level.id));
    if (!document.querySelector('#page-finish.page-active,#page-coop-finish.page-active,#page-training-session.page-active')) {
        showPendingLevel();
    }
}

function showPendingLevel() {
    if (!pendingLevel) return false;
    const {uid, level} = pendingLevel;
    if (uid !== firebase.auth().currentUser?.uid) {
        pendingLevel = null;
        return false;
    }
    if (!premiumSlideshowRun) {
        pendingLevel = null;
        playSportVideo(level);
    }
    return true;
}

window.openPremiumSlideshow = function () {
    return playSportVideo(null);
};

function playSportVideo(level) {
    if (premiumSlideshowRun) return premiumSlideshowRun;
    const clips = level ? levelClips(level.id) : premiumClips;
    premiumSlideshowRun = (async () => {
        const dialog = document.getElementById('premiumSlideshow');
        const stage = document.getElementById('premiumSlideshowStage');
        const buyButton = document.getElementById('premiumSlideshowBuy');
        const label = level ? 'Новый уровень ' + level.id + ' — ' + level.name : 'Предложение PREMIUM';
        dialog.setAttribute('aria-label', label);
        const originalButton = buyButton.innerHTML;
        const badge = document.createElement('div');
        badge.className = 'level-video-result';
        badge.hidden = true;
        if (level) {
            buyButton.textContent = 'Продолжить';
            const number = document.createElement('strong');
            number.textContent = level.id;
            const name = document.createElement('span');
            name.textContent = level.name;
            if (level.id >= 10) {
                badge.style.top = '51%';
                badge.style.gap = '0.5cqh';
                name.style.width = '29cqh';
                name.style.fontSize = 'min(4.2cqw, 2.1cqh)';
                name.style.textWrap = 'balance';
            }
            badge.append(number, name);
        }
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.disablePictureInPicture = true;
        video.setAttribute('aria-label', label);
        buyButton.disabled = true;
        const urls = [];
        async function source(path) {
            const blob = await premiumBuffer.get(path);
            if (!blob || !dialog.open) return path;
            const url = URL.createObjectURL(blob);
            urls.push(url);
            return url;
        }
        // На широких экранах продолжаем кадр по бокам, сохраняя текст в центре.
        const backdrop = document.createElement('canvas');
        backdrop.width = 54;
        backdrop.height = 96;
        const ctx = backdrop.getContext('2d');
        function paint() {
            const clip = stage.querySelector('video');
            if (clip?.readyState >= 2 && backdrop.offsetWidth) ctx.drawImage(clip, 0, 0, 54, 96);
        }
        stage.replaceChildren(backdrop, video, badge, buyButton);
        const timer = setInterval(paint, 100);
        dialog.oncancel = event => event.preventDefault();
        dialog.showModal();

        await new Promise(resolve => {
            // Если видео недоступно, сразу открываем обычное окно тарифов.
            let watchdog;
            function resetTimeout() {
                clearTimeout(watchdog);
                watchdog = setTimeout(unavailable, 12000);
            }
            function finish() {
                if (!dialog.open) return;
                clearTimeout(watchdog);
                clearInterval(timer);
                backdrop.remove();
                clips.forEach(path => premiumBuffer.delete(path));
                badge.remove();
                buyButton.innerHTML = originalButton;
                urls.forEach(url => URL.revokeObjectURL(url));
                buyButton.onclick = dialog.oncancel = null;
                video.onerror = video.onended = video.ontimeupdate = null;
                video.pause();
                video.removeAttribute('src');
                video.load();
                const current = stage.querySelector('video');
                if (current !== video && current) {
                    current.pause();
                    current.remove();
                }
                video.remove();
                stage.classList.remove('level-unavailable');
                dialog.close();
                resolve();
            }
            buyButton.onclick = () => {
                if (!buyButton.disabled) finish();
            };
            function unavailable() {
                if (!level) return finish();
                clearTimeout(watchdog);
                video.pause();
                video.hidden = true;
                stage.classList.add('level-unavailable');
                badge.hidden = buyButton.disabled = false;
            }
            video.onerror = unavailable;
            const revealAt = !level ? Infinity : level.id <= 4 ? 2.6 : level.id <= 9 ? 5.7 : 7.6;
            function revealFrame(_, frame) {
                if (!video.isConnected || !badge.hidden) return;
                if (frame.mediaTime >= revealAt) badge.hidden = false;
                else video.requestVideoFrameCallback(revealFrame);
            }
            if (level && video.requestVideoFrameCallback) video.requestVideoFrameCallback(revealFrame);
            video.ontimeupdate = () => {
                if (video.currentTime >= revealAt) badge.hidden = false;
                if (buyButton.disabled && !video.paused) resetTimeout();
            };
            video.onended = () => {
                clearTimeout(watchdog);
                if (level) badge.hidden = false;
                buyButton.disabled = false;
                if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
                // Сохраняем последний кадр под петлёй до начала воспроизведения.
                const loop = document.createElement('video');
                loop.muted = loop.loop = loop.playsInline = true;
                loop.setAttribute('aria-hidden', 'true');

                loop.onplaying = () => {
                    if (video.isConnected) video.replaceWith(loop);
                };
                loop.onerror = () => {
                    if (loop.isConnected) loop.replaceWith(video);
                };
                source(clips[1]).then(src => {
                    if (!video.isConnected) return;
                    loop.src = src;
                    loop.play().catch(() => {});
                });
            };
            resetTimeout();
            source(clips[0]).then(src => {
                if (!video.isConnected) return;
                video.src = src;
                video.play().catch(unavailable);
            });
        });

        if (level) {
            TabManager.profile('my');
            window.navigateTo('profile');
        } else openPremiumModal();
    })().finally(() => {
        premiumSlideshowRun = null;
        showPendingLevel();
    });

    return premiumSlideshowRun;
};

// В функцию openPremiumModal() добавить:
function openPremiumModal() {
    // Сброс выбора тарифа на Годовой
    selectPremiumTariff('yearly');

    // Обновляем счётчик PREMIUM
    setTimeout(async () => {
        await updatePremiumCounter();
    }, 100);

    openModal('premiumModal');
}

function closePremiumModal() {
    closeModal('premiumModal');
}

function openPremiumActiveModal() {
    openModal('premiumActiveModal');
}

function closePremiumActiveModal() {
    closeModal('premiumActiveModal');
}

// =================== ОПЛАТА PREMIUM (СБП) ===================
const PREMIUM_PAYMENT_CONFIG = {
    // ★★★ ЗАМЕНИ НА СВОИ ДАННЫЕ ★★★
    // Получи ссылки СБП в банке:
    //  - оформи самозанятость (НПД)
    //  - открой приложение банка (Т-Банк, ПСБ, Сбер)
    //  - найди «Приём платежей по СБП» / «СБП QR»
    //  - создай 2 ссылки: на 190₽ и на 2040₽
    monthly: {
        price: 190,
        label: 'Ежемесячный',
        link: 'https://messenger.sbrf.ru/sl/SSlaDz075ty9t5bXW' // ← вставь ссылку СБП для 190 ₽
    },
    yearly: {
        price: 2040,
        label: 'Годовой',
        link: 'https://messenger.sbrf.ru/sl/fQaOeRdQFNg2uVjbq' // ← вставь ссылку СБП для 2040 ₽
    }
};

let _premiumSelectedTariff = 'yearly';

/** Выбор тарифа в основной модалке PREMIUM (по клику на карточку) */
function selectPremiumTariff(tariff) {
    _premiumSelectedTariff = tariff;

    document.querySelectorAll('#premiumModal .premium-price-card').forEach((card) => {
        card.classList.toggle('premium-price-card-active', card.dataset.tariff === tariff);
    });
}

/** Кнопка «Купить» в основной модалке → открывает окно оплаты */
function buyPremium() {
    closePremiumModal();
    setTimeout(() => openPremiumPaymentModal(), 700);
}

function openPremiumPaymentModal() {
    renderPremiumPaymentModal();
    openModal('premiumPaymentModal');
}

function renderPremiumPaymentModal() {
    const cfg = PREMIUM_PAYMENT_CONFIG[_premiumSelectedTariff];
    if (!cfg) return;

    // Информация о тарифе
    const infoEl = document.getElementById('premiumPaymentTariffInfo');
    if (infoEl) {
        infoEl.textContent = `Тариф: ${cfg.label} · ${cfg.price} ₽`;
    }

    // QR-код
    const qrWrapper = document.getElementById('premiumPaymentQr');
    if (qrWrapper) {
        qrWrapper.innerHTML = '';

        if (cfg.link) {
            const img = document.createElement('img');
            img.src = localQRCode(cfg.link);
            img.alt = 'QR-код для оплаты';
            img.onerror = () => {
                img.remove();
                const ph = document.createElement('div');
                ph.className = 'payment-qr-placeholder';
                ph.textContent = 'Не удалось загрузить QR. Воспользуйтесь кнопкой ниже.';
                qrWrapper.appendChild(ph);
            };
            qrWrapper.appendChild(img);
        } else {
            const ph = document.createElement('div');
            ph.className = 'payment-qr-placeholder';
            ph.innerHTML = 'QR-код появится после настройки.<br>Оплата ещё не подключена.';
            qrWrapper.appendChild(ph);
        }
    }

    // Кнопка «Оплатить по ссылке»
    const linkBtn = document.getElementById('premiumPaymentLinkBtn');
    if (linkBtn) {
        if (cfg.link) {
            linkBtn.rel = 'noopener noreferrer';
            linkBtn.href = cfg.link;
            linkBtn.style.display = '';
        } else {
            linkBtn.style.display = 'none';
        }
    }
}

window.buyPremium = buyPremium;
window.selectPremiumTariff = selectPremiumTariff;
window.openPremiumPaymentModal = openPremiumPaymentModal;

/* function buyPremium() {
    localStorage.setItem(PREMIUM_KEY, 'true');
    closePremiumModal();

    // ★★★ ОБНОВЛЯЕМ ВСЕ UI ЭЛЕМЕНТЫ ★★★
    updatePremiumUI();
    updateWeeklyLoadBlocks();

    // ★★★ ОБНОВЛЯЕМ СТРАНИЦУ ТРЕНИРОВОК (ЕСЛИ ОНА АКТИВНА) ★★★
    const workoutsPage = document.getElementById('page-workouts');
    if (workoutsPage && workoutsPage.classList.contains('page-active')) {
        if (typeof renderExerciseListPageContent === 'function') {
            renderExerciseListPageContent();
        }
        updatePremiumUI();
    }

    // ★★★ ОБНОВЛЯЕМ СТАТИСТИКУ (ЕСЛИ ОНА АКТИВНА) ★★★
    const statsPage = document.getElementById('page-stats');
    if (statsPage && statsPage.classList.contains('page-active')) {
        if (typeof loadPremiumStats === 'function') {
            loadPremiumStats();
        }
        updateWeeklyLoadBlocks();
    }

    // ★★★ ОБНОВЛЯЕМ СПИСОК УПРАЖНЕНИЙ (ЕСЛИ ОН ОТКРЫТ) ★★★
    const exerciseListPage = document.getElementById('page-exercise-list');
    if (exerciseListPage && exerciseListPage.classList.contains('page-active')) {
        if (typeof allExercisesList !== 'undefined') {
            allExercisesList = getAllExercises();
            renderExerciseListPageContent();
        }
    }

    // ★★★ СОХРАНЯЕМ PREMIUM В FIRESTORE И ОБНОВЛЯЕМ СЧЕТЧИК ★★★
    (async function() {
        const user = await getFirebaseUser();
        if (user) {
            await updateUserProfile(user.uid, { premium: true });
            console.log('✅ PREMIUM сохранен в Firestore');

            // ★ Сбрасываем кэш — только что добавился +1 premium
            Cache.aggregates.delete('premiumCount');
            await updatePremiumCounter(true);
        }
    })();

    // ★★★ ПОКАЗЫВАЕМ УВЕДОМЛЕНИЕ ★★★
    showToast('👑 Поздравляем! PREMIUM активирован!');

    // ★★★ ОТКРЫВАЕМ МОДАЛКУ PREMIUM АКТИВИРОВАН ★★★
    setTimeout(() => openPremiumActiveModal(), 500);
} */

function updatePremiumUI() {
    const premium = hasPremium();
    const statusEl = document.getElementById('premiumStatus');
    if (statusEl) {
        statusEl.textContent = premium ? 'Активирован' : 'Откройте все особые тренировки';
    }
    const icon = document.querySelector('.settings-item .fa-crown');
    if (icon) {
        icon.className = 'fa-solid fa-crown';
        icon.style.color = '#F7C948';
    }
    document.querySelectorAll('.item-card[data-premium="true"]').forEach((card) => {
        card.style.display = 'flex';
    });
    updateWeeklyLoadBlocks();
}

function updateWeeklyLoadBlocks() {
    // Просто показываем блок, без проверки Premium
    const originalBlock = document.getElementById('weekly-load-block');
    if (originalBlock) {
        originalBlock.style.display = 'block';
    }
}

function checkPremiumAndNavigate(category) {
    if (!hasPremium()) {
        openModal('premiumModal');
        return;
    }
    window.navigateTo('level-select', { category: category });
}

function handlePremiumClick() {
    if (hasPremium()) {
        openModal('premiumActiveModal');
    } else {
        openModal('premiumModal');
    }
}

// =================== ОТПРАВКА ЗАЯВКИ НА PREMIUM ===================
const PREMIUM_REQUEST_COOLDOWN_MS = 10 * 60 * 1000; // 10 минут

async function submitPremiumPaymentRequest() {
    const cfg = PREMIUM_PAYMENT_CONFIG[_premiumSelectedTariff];
    if (!cfg) return;

    // ★★★ УРОВЕНЬ 1: защита от двойного клика (3 сек) ★★★
    if (!preventDoubleClick('premiumPaymentConfirmBtn', 3000)) {
        showToast('⏳ Заявка уже отправляется...');
        return;
    }

    const user = await getFirebaseUser();
    if (!user) {
        showToast('❌ Вы не авторизованы');
        return;
    }

    // ★★★ ЗАЩИТА: если уже PREMIUM — не отправляем ★★★
    if (hasPremium()) {
        closeModal('premiumPaymentModal');
        showToast('ℹ️ У вас уже активирован PREMIUM');
        return;
    }

    const btn = document.getElementById('premiumPaymentConfirmBtn');

    // ★★★ УРОВЕНЬ 2: блокируем кнопку на время запроса ★★★
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Отправка...';
    }

    try {
        // ★★★ УРОВЕНЬ 3: проверяем, нет ли уже pending-заявки ★★★
        const recentSnap = await firebase
            .firestore()
            .collection('premiumRequests')
            .where('userId', '==', user.uid)
            .where('status', '==', 'pending')
            .get();

        const now = Date.now();
        const hasRecent = recentSnap.docs.some((d) => {
            const ts = d.data().createdAt?.seconds * 1000 || 0;
            return now - ts < PREMIUM_REQUEST_COOLDOWN_MS;
        });

        if (hasRecent) {
            closeModal('premiumPaymentModal');
            showToast('⏳ Заявка уже отправлена. Ждём активации.');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fa-solid fa-check"></i> Я оплатил';
            }
            return;
        }

        // 1. Сохраняем заявку в Firestore
        await submitLimitedRequest('premiumRequests', {
            userId: user.uid,
            email: user.email || '',
            displayName: user.displayName || '',
            tariff: _premiumSelectedTariff,
            tariffLabel: cfg.label,
            price: cfg.price,
            status: 'pending',
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        closeModal('premiumPaymentModal');
        showToast('✅ Заявка на Premium отправлена на проверку.');

        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-check"></i> Я оплатил';
        }
    } catch (e) {
        console.error('Ошибка отправки заявки:', e);
        showToast(
            e.code === 'cooldown'
                ? 'Повторная заявка доступна через 10 минут.'
                : '❌ Не удалось отправить заявку. Напишите в поддержку.'
        );
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-check"></i> Я оплатил';
        }
    }
}
window.submitPremiumPaymentRequest = submitPremiumPaymentRequest;
