const passwordChecks = (value) => [Array.from(value).length >= 8, /\p{L}/u.test(value), /[0-9]/.test(value)];

// Для обычного текста используйте textContent. В HTML-шаблонах экранируются значения.
function escapeHtml(value) {
    return String(value ?? '').replace(
        /[&<>"']/g,
        (ch) =>
            ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            })[ch]
    );
}

function htmlArgument(value) {
    return escapeHtml(JSON.stringify(String(value)));
}

function safePostImage(value) {
    return typeof value === 'string' &&
        value.length <= 1048576 &&
        /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
        ? value
        : 'images/preview.png';
}

function showImageFallback(image, className) {
    const block = document.createElement('div');
    block.className = className;
    block.textContent = image.dataset.fallback || '🏆';
    image.replaceWith(block);
}

// Ссылка профиля или оплаты остаётся на устройстве.
function localQRCode(value) {
    const qr = qrcode(0, 'M');
    qr.addData(String(value));
    qr.make();
    const canvas = document.createElement('canvas');
    const size = qr.getModuleCount();
    canvas.width = canvas.height = (size + 8) * 8;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            if (qr.isDark(y, x)) ctx.fillRect((x + 4) * 8, (y + 4) * 8, 8, 8);
        }
    }
    return canvas.toDataURL('image/png');
}

// Правила проверяют ID созданного документа и серверное время в одной транзакции.
async function submitLimitedRequest(collection, data) {
    const db = firebase.firestore(),
        uid = firebase.auth().currentUser?.uid;
    if (!uid || uid !== data.userId) throw new Error('Войдите в аккаунт');
    const [field, wait] = {
        supportMessages: ['supportGate', 12 * 60 * 60 * 1000],
        premiumRequests: ['premiumGate', 10 * 60 * 1000],
        posts: ['postGate', 30000]
    }[collection];
    const state = db.collection('accountOnboarding').doc(uid);
    const doc = db.collection(collection).doc();
    await db.runTransaction(async (tx) => {
        const info = await tx.get(state);
        const previous = info.get(field)?.at?.toMillis();
        if (previous && Date.now() - previous < wait) {
            throw Object.assign(new Error('Повторная отправка временно ограничена'), { code: 'cooldown' });
        }
        const changes = { [field]: { id: doc.id, at: firebase.firestore.FieldValue.serverTimestamp() } };
        if (collection === 'supportMessages') changes.supportLastSent = Date.now();
        tx.update(state, changes);
        tx.set(doc, data);
    });
    // A failed notification must never cause a duplicate Firestore submission.
    if (collection === 'supportMessages' || collection === 'premiumRequests') {
        notifySportAppVK(collection, doc.id, uid).catch(() =>
            console.warn('Заявка сохранена, но отправку уведомления в VK подтвердить не удалось.')
        );
    }
    return doc;
}

async function notifySportAppVK(collection, id, uid) {
    const user = firebase.auth().currentUser;
    if (user?.uid !== uid || !/^[a-zA-Z0-9]{20}$/.test(id)) return;
    const token = await user.getIdToken();
    if (firebase.auth().currentUser?.uid !== uid) return;
    const response = await fetch('https://sportapp-vk.sportapp-f8a.workers.dev/notify/' + collection + '/' + id, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        keepalive: true
    });
    if (response.status !== 204) throw new Error('VK notification failed');
}

// GitHub Pages и Firestore обновляются отдельно. Новые правила разрешают get
// этого пустого пути. Проверка не требует записи или создания документа.
let accessVersion;
async function hasPrivacyRules() {
    const uid = firebase.auth().currentUser?.uid;
    if (!uid) return false;
    if (accessVersion?.uid === uid && Date.now() < accessVersion.until) return accessVersion.check;
    const check = firebase
        .firestore()
        .doc('appCapabilities/privacyV1')
        .get({ source: 'server' })
        .then(() => true)
        .catch((error) => {
            if (error.code === 'permission-denied') return false;
            accessVersion = null;
            throw error;
        });
    accessVersion = { uid, check, until: Date.now() + 60000 };
    return check;
}

async function checkSupportVK() {
    try {
        const user = firebase.auth().currentUser;
        if (!user) return console.info('AUTH');
        const state = await firebase.firestore().collection('accountOnboarding').doc(user.uid).get({source:'server'});
        const id = state.get('supportGate')?.id;
        if (!/^[a-zA-Z0-9]{20}$/.test(id)) return console.info('NO_REQUEST');
        const res = await fetch('https://sportapp-vk.sportapp-f8a.workers.dev/check/supportMessages/' + id, {
            headers: {Authorization: 'Bearer ' + await user.getIdToken(true)},
            credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer'
        });
        const code = await res.text();
        console.info('SportApp VK', res.status, /^[A-Z0-9_]{1,40}$/.test(code) ? code : 'UNKNOWN');
    } catch { console.info('SportApp VK CONNECTION_ERROR'); }
}
