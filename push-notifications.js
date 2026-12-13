const FCM = {
    messaging: null,
    token: null,
    async autoInit() {
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && this._getTokenAndSave)
            return this._getTokenAndSave();
    }
};
// GitHub Pages hosts SportApp in a subdirectory. Do not register the messaging
// worker at the same scope as the offline application worker.
(() => {
    'use strict';
    if (!('serviceWorker' in navigator) || !('Notification' in window)) return;
    let subscribed = false,
        saving = null;
    const worker = new URL('./firebase-messaging-sw.js', document.baseURI);
    const scope = new URL('./notifications/', document.baseURI).href;
    async function register(user) {
        try {
            const registration = await navigator.serviceWorker.register(worker.href, { scope });
            const messaging = firebase.messaging();
            const token = await messaging.getToken({
                serviceWorkerRegistration: registration,
                vapidKey: 'BGpP4nhyFFPERRlmdfDi2fTLUB-bb6cGCD4KhwkZQFbJiFWXC10TMEyz4ydhlzEdbJXrc-T-9A37vdG9QHOM8RI'
            });
            if (!token || firebase.auth().currentUser?.uid !== user.uid) return false;
            await firebase
                .firestore()
                .collection('accountOnboarding')
                .doc(user.uid)
                .update({
                    fcmTokens: firebase.firestore.FieldValue.arrayUnion(token)
                });
            if (firebase.auth().currentUser?.uid !== user.uid) return false;
            FCM.token = token;
            FCM.messaging = messaging;
            window.dispatchEvent(new CustomEvent('push-state', { detail: user.uid }));
            return true;
        } catch (error) {
            window.dispatchEvent(new CustomEvent('push-state', { detail: null }));
            console.warn('SportApp: не удалось подключить push', error.code || error.name);
            return false;
        }
    }
    FCM._subscribeForeground = function () {
        if (subscribed || !this.messaging) return;
        this.messaging.onMessage((payload) => {
            const title = payload.notification?.title || payload.data?.title || 'SportApp';
            const body = payload.notification?.body || payload.data?.body || '';
            window.dispatchEvent(new CustomEvent('foreground-push', { detail: payload }));
            showToast('🔔 ' + title + (body ? ': ' + body : ''));
        });
        subscribed = true;
    };
    FCM._getTokenAndSave = async function () {
        const user = firebase.auth().currentUser;
        if (!user?.emailVerified || Notification.permission !== 'granted') return false;
        if (saving?.user === user) return saving.promise;
        const job = (saving = { user, promise: register(user) });
        try {
            const ok = await job.promise;
            if (ok) this._subscribeForeground();
            return ok;
        } finally {
            if (job === saving) saving = null;
        }
    };
    FCM.requestPermission = async function () {
        if (Notification.permission === 'default') await Notification.requestPermission();
        if (Notification.permission !== 'granted') {
            showToast('⚠️ Уведомления не включены');
            return false;
        }
        const ok = await this._getTokenAndSave();
        if (!ok) showToast('⚠️ Не удалось подключить уведомления. Попробуйте ещё раз.');
        return ok;
    };
    firebase.auth().onAuthStateChanged((user) => {
        if (!user) FCM.token = null;
    });
    async function autoEnablePush() {
        if (!firebase.auth().currentUser?.emailVerified) return;

        if (Notification.permission === 'default') {
            await FCM.requestPermission();
        }
    }

    document.addEventListener('click', autoEnablePush, {
        once: true
    });
})();
