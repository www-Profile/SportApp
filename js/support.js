// =================== СВЯЗЬ С АДМИНИСТРАЦИЕЙ ===================

const SUPPORT_COOLDOWN_KEY = 'supportLastSent';
const SUPPORT_COOLDOWN_MS = 12 * 60 * 60 * 1000; // 12 часов между сообщениями

async function openSupportModal() {
    // ★★★ СИНХРОНИЗИРУЕМ С FIRESTORE ПЕРЕД ПРОВЕРКОЙ ★★★
    try {
        const user = await getFirebaseUser();
        if (user) {
            const fromFirestore = await syncLoadFromFirestore('supportLastSent');
            if (fromFirestore !== null) {
                const firestoreTs = parseInt(fromFirestore);
                const localTs = parseInt(localStorage.getItem(accountKey(SUPPORT_COOLDOWN_KEY)) || '0');
                if (firestoreTs > localTs) {
                    localStorage.setItem(accountKey(SUPPORT_COOLDOWN_KEY), String(firestoreTs));
                }
            }
        }
    } catch (e) {}

    const lastSent = parseInt(localStorage.getItem(accountKey(SUPPORT_COOLDOWN_KEY)) || '0');
    const now = Date.now();
    const elapsed = now - lastSent;

    if (elapsed < SUPPORT_COOLDOWN_MS) {
        const remainingText = formatCooldownTime(SUPPORT_COOLDOWN_MS - elapsed);
        showToast(`⏳ Сообщение можно отправить через ${remainingText}`);
        return;
    }

    // Очищаем поля
    document.getElementById('supportSubject').value = 'bug';
    document.getElementById('supportMessage').value = '';
    document.getElementById('supportContact').value = '';
    document.getElementById('supportCharCount').textContent = '0';

    openModal('supportModal');

    const textarea = document.getElementById('supportMessage');
    textarea.oninput = function () {
        document.getElementById('supportCharCount').textContent = this.value.length;
    };
}

// ★★★ ФОРМАТИРОВАНИЕ ОСТАВШЕГОСЯ ВРЕМЕНИ КУЛДАУНА ★★★
function formatCooldownTime(ms) {
    const totalSeconds = Math.ceil(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);

    const hoursWord = declOfNum(hours, ['час', 'часа', 'часов']);
    const minutesWord = declOfNum(minutes, ['минута', 'минуты', 'минут']);

    if (hours > 0) {
        return `${hours} ${hoursWord} ${minutes} ${minutesWord}`;
    }
    if (minutes > 0) {
        return `${minutes} ${minutesWord}`;
    }
    return 'меньше минуты';
}

async function sendSupportMessage() {
    const subject = document.getElementById('supportSubject').value;
    const message = document.getElementById('supportMessage').value.trim();
    const contact = document.getElementById('supportContact').value.trim();

    // Валидация
    if (!message || message.length < 5) {
        showToast('⚠️ Опишите проблему подробнее (минимум 5 символов)');
        document.getElementById('supportMessage').classList.add('error');
        return;
    }
    document.getElementById('supportMessage').classList.remove('error');

    const user = await getFirebaseUser();
    if (!user) {
        showToast('❌ Вы не авторизованы');
        return;
    }

    // ★★★ ПОВТОРНАЯ ПРОВЕРКА КУЛДАУНА ★★★
    const lastSent = parseInt(localStorage.getItem(accountKey(SUPPORT_COOLDOWN_KEY)) || '0');
    const now = Date.now();
    if (now - lastSent < SUPPORT_COOLDOWN_MS) {
        const remainingText = formatCooldownTime(SUPPORT_COOLDOWN_MS - (now - lastSent));
        showToast(`⏳ Сообщение можно отправить через ${remainingText}`);
        closeModal('supportModal');
        return;
    }

    const btn = document.getElementById('supportSendBtn');
    btn.disabled = true;
    btn.textContent = 'Отправка...';

    try {
        const profileResult = await getUserProfile(user.uid);
        const profile = profileResult.success ? profileResult.data : {};

        // ★★★ 1. СОХРАНЯЕМ В FIRESTORE ★★★
        await submitLimitedRequest('supportMessages', {
            userName: profile.displayName || 'Пользователь',
            userEmail: contact ? '' : user.email || '',
            userContact: contact || '—',
            subject: subject,
            message: message,
            userId: user.uid,
            status: 'new',
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        // ★★★ 2. СОХРАНЯЕМ ВРЕМЯ ОТПРАВКИ ★★★
        const sentAt = Date.now();
        localStorage.setItem(accountKey(SUPPORT_COOLDOWN_KEY), String(sentAt));

        closeModal('supportModal');
        showToast('✅ Сообщение отправлено! Мы свяжемся с вами.');
    } catch (error) {
        console.error('❌ Ошибка отправки:', error);
        showToast(
            error.code === 'cooldown'
                ? 'Повторное обращение доступно через 12 часов.'
                : '❌ Не удалось отправить. Попробуйте позже.'
        );
    } finally {
        btn.disabled = false;
        btn.textContent = 'Отправить';
    }
}

// ★★★ ЗАГРУЗКА КУЛДАУНА ИЗ FIRESTORE ★★★
async function loadSupportCooldown() {
    try {
        const user = await getFirebaseUser();
        if (!user) return;

        const fromFirestore = await syncLoadFromFirestore('supportLastSent');
        if (fromFirestore !== null) {
            const firestoreTs = parseInt(fromFirestore);
            const localTs = parseInt(localStorage.getItem(accountKey(SUPPORT_COOLDOWN_KEY)) || '0');
            // Берём максимальное значение (более свежее)
            const latest = Math.max(firestoreTs, localTs);
            if (latest > 0) {
                localStorage.setItem(accountKey(SUPPORT_COOLDOWN_KEY), String(latest));
            }
        }
    } catch (error) {
        console.warn('⚠️ Ошибка загрузки кулдауна поддержки:', error);
    }
}

// Привязка кнопки
document.getElementById('supportSendBtn')?.addEventListener('click', sendSupportMessage);

window.openSupportModal = openSupportModal;
