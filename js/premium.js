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

window.openPremiumSlideshow = function () {
    if (premiumSlideshowRun) return premiumSlideshowRun;

    premiumSlideshowRun = (async () => {
        const dialog = document.getElementById('premiumSlideshow');
        const stage = document.getElementById('premiumSlideshowStage');
        const buyButton = document.getElementById('premiumSlideshowBuy');
        const slideDuration = 3000;
        const animate = window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
        const introDuration = animate ? 1000 : 0;
        const slidePrefix = document.body.classList.contains('theme-dark-mode') ? 'D' : 'L';

        const slides = await Promise.all(
            Array.from({ length: 6 }, async (_, index) => {
                const slide = new Image();
                slide.alt = `PREMIUM — ${index + 1} из 6`;
                slide.src = `images/PREMIUM/${slidePrefix}-${index + 1}.png`;
                await slide.decode();
                return slide;
            })
        );

        const totalDuration = slides.length * slideDuration;
        let currentSlide = 0;
        let startTime;

        buyButton.disabled = true;
        buyButton.style.setProperty('--premium-progress', '0%');
        stage.replaceChildren(slides[0]);
        dialog.oncancel = (event) => event.preventDefault();
        dialog.showModal();

        await new Promise((resolve) => {
            function update(timestamp) {
                startTime ??= timestamp + introDuration;

                const elapsed = Math.min(Math.max(timestamp - startTime, 0), totalDuration);
                const nextSlide = Math.min(Math.floor(elapsed / slideDuration), slides.length - 1);

                if (nextSlide !== currentSlide) {
                    const previous = slides[currentSlide];
                    const next = slides[nextSlide];

                    if (animate) {
                        previous.className = 'premium-slide-exit';
                        next.className = 'premium-slide-enter';
                        previous.addEventListener(
                            'animationend',
                            () => {
                                previous.remove();
                            },
                            { once: true }
                        );
                        stage.append(next);
                    } else {
                        stage.replaceChildren(next);
                    }

                    currentSlide = nextSlide;
                }

                buyButton.style.setProperty('--premium-progress', `${(elapsed / totalDuration) * 100}%`);

                if (elapsed < totalDuration) {
                    requestAnimationFrame(update);
                } else {
                    buyButton.disabled = false;
                }
            }

            buyButton.onclick = () => {
                if (buyButton.disabled) return;

                buyButton.onclick = null;
                dialog.close();
                stage.replaceChildren();
                resolve();
            };

            requestAnimationFrame(update);
        });

        openPremiumModal();
    })().finally(() => {
        premiumSlideshowRun = null;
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
