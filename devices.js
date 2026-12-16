(() => {
    'use strict';
    const auth = firebase.auth(),
        db = firebase.firestore(),
        fv = firebase.firestore.FieldValue;
    const $ = (id) => document.getElementById(id);
    const panel = $('devicesPanel'),
        confirm = $('deviceConfirm'),
        list = $('devicesList');
    const storage = 'sportapp.deviceSession.v1';
    const timestamp = (v) => v?.toMillis?.() || 0;
    let active = null,
        selection = [],
        busy = false;
    const current = (s) => s && s === active && auth.currentUser?.uid === s.uid;
    function describe() {
        const ua = navigator.userAgent;
        const os =
            /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
                ? 'iPad'
                : /iPhone/.test(ua)
                  ? 'iPhone'
                  : /Android/.test(ua)
                    ? 'Android'
                    : /Windows/.test(ua)
                      ? 'Windows'
                      : /Macintosh/.test(ua)
                        ? 'macOS'
                        : /CrOS/.test(ua)
                          ? 'ChromeOS'
                          : /Linux/.test(ua)
                            ? 'Linux'
                            : 'Устройство';
        const browser =
            window.navigator.standalone || matchMedia('(display-mode: standalone)').matches
                ? 'SportApp'
                : /YaBrowser/.test(ua)
                  ? 'Яндекс Браузер'
                  : /Edg/.test(ua)
                    ? 'Edge'
                    : /Firefox|FxiOS/.test(ua)
                      ? 'Firefox'
                      : /OPR/.test(ua)
                        ? 'Opera'
                        : /Chrome|CriOS/.test(ua)
                          ? 'Chrome'
                          : /Safari/.test(ua)
                            ? 'Safari'
                            : 'Браузер';
        return { name: os + ' · ' + browser, mobile: /iPhone|iPad|Android/.test(os) };
    }
    const status = (msg) => {
        $('devicesStatus').textContent = msg;
    };
    function element(parent, tag, cls, label) {
        const node = document.createElement(tag);
        node.className = cls;
        if (label) node.textContent = label;
        parent.append(node);
        return node;
    }
    function render(s) {
        if (!current(s)) return;
        const entries = Object.entries(s.devices).filter(([id, d]) => /^[a-f0-9]{32}$/.test(id) && d?.name);
        entries.sort(
            ([a, x], [b, y]) => Number(b === s.id) - Number(a === s.id) || timestamp(y.seen) - timestamp(x.seen)
        );
        $('devicesCount').textContent = s.ready
            ? 'Активных сеансов: ' + entries.length
            : 'Устройства и сеансы входа';
        const others = entries.filter(([id]) => id !== s.id);
        $('devicesAll').hidden = !others.length;
        $('devicesAll').disabled = !s.online || busy;
        $('devicesAll').onclick = () => ask(others);
        list.replaceChildren();
        for (const [id, d] of entries) {
            const row = element(list, 'article', 'item-card-light');
            element(
                element(row, 'div', 'settings-icon'),
                'i',
                'fa-solid ' + (d.mobile ? 'fa-mobile-screen-button' : 'fa-laptop')
            );
            const info = element(row, 'div', 'settings-info');
            element(info, 'div', 'settings-title', d.name);
            if (id === s.id) element(info, 'div', 'here', 'Это устройство');
            const t = timestamp(d.seen);
            const date = t
                ? new Date(t).toLocaleString('ru-RU', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                  })
                : '—';
            element(info, 'div', 'settings-desc', 'Активность: ' + date);
            if (id !== s.id) {
                const end = element(row, 'button', 'btn btn-secondary');
                end.type = 'button';
                end.title = 'Завершить сеанс';
                end.setAttribute('aria-label', 'Завершить сеанс на устройстве ' + d.name);
                end.style.cssText = 'width:36px;height:36px;padding:0;display:grid;place-items:center';
                element(end, 'i', 'fa-solid fa-trash-can').setAttribute('aria-hidden', 'true');
                end.disabled = !s.online || busy;
                end.onclick = () => ask([[id, d]]);
            }
        }
        if (!entries.length) element(list, 'div', 'settings-desc', 'Нет данных об устройствах');
    }
    function ask(entries) {
        if (!current(active) || busy || !entries.length) return;
        selection = entries.map(([id]) => id);
        $('deviceTarget').textContent =
            entries.length === 1
                ? 'Выйти из SportApp на устройстве «' + entries[0][1].name + '»?'
                : 'Завершить остальные сеансы (' +
                  entries.length +
                  ')? На этом устройстве Вы останетесь в аккаунте.';
        $('deviceQuestion').textContent = entries.length === 1 ? 'Завершить сеанс?' : 'Завершить сеансы?';
        confirm.showModal();
    }
    async function remove(s, ids) {
        await db.runTransaction(async (tx) => {
            const doc = await tx.get(s.ref);
            const data = doc.data()?.deviceSessions || {};
            if (!current(s) || !data[s.id]) throw Error('Session ended');
            const changes = {};
            for (const id of ids) if (data[id]) changes['deviceSessions.' + id] = fv.delete();
            if (Object.keys(changes).length) tx.update(s.ref, changes);
        });
    }
    $('deviceEnd').onclick = async () => {
        const s = active,
            ids = selection.filter((id) => id !== s?.id);
        if (!current(s) || busy || !ids.length) return;
        busy = true;
        confirm.close();
        status('Завершаем сеансы…');
        render(s);
        try {
            await remove(s, ids);
            if (current(s)) status('Команда выхода отправлена.');
        } catch {
            if (current(s)) status('Не удалось завершить сеанс. Проверьте подключение.');
        } finally {
            busy = false;
            render(s);
        }
    };
    $('deviceCancel').onclick = () => confirm.close();
    $('devicesClose').onclick = () => panel.close();
    $('devicesSettings').onclick = () => {
        if (current(active)) {
            render(active);
            heartbeat(active);
        }
        panel.showModal();
    };
    function dispose() {
        clearTimeout(active?.checkTimer);
        active?.off?.();
        active = null;
        if (confirm.open) confirm.close();
        if (panel.open) panel.close();
        list.replaceChildren();
        $('devicesAll').hidden = true;
        $('devicesCount').textContent = 'Устройства и сеансы входа';
        status('');
    }
    async function signOut(s, remote) {
        if (!current(s) || s.leaving) return;
        s.leaving = true;
        clearTimeout(s.checkTimer);
        AuthFlow?.recordSession?.(remote ? 'remote-revocation' : 'manual-signout');
        const cleanup = [];
        if (!remote && s.ready) cleanup.push(remove(s, [s.id]));
        const token = typeof FCM !== 'undefined' && FCM.token;
        if (token) cleanup.push(s.ref.update({ fcmTokens: fv.arrayRemove(token) }));
        if (token && FCM.messaging) cleanup.push(FCM.messaging.deleteToken());
        await Promise.race([Promise.allSettled(cleanup), new Promise((resolve) => setTimeout(resolve, 2000))]);
        if (!current(s)) return;
        try {
            await auth.signOut();
            if (remote) showToast('Сеанс завершён с другого устройства');
        } catch {
            s.leaving = false;
            showToast('Не удалось выйти из аккаунта');
        }
    }
    window.exitDeviceSession = () => (current(active) ? signOut(active, false) : auth.signOut());

    // Never treat a cached snapshot, failed read or missing profile as revocation.
    function verifyRemoval(s) {
        if (!current(s) || s.leaving || !s.ready || s.checkTimer || s.checking) return;
        s.checkTimer = setTimeout(async () => {
            s.checkTimer = null;
            if (!current(s) || s.leaving || !s.online || s.devices[s.id]) return;
            s.checking = true;
            let retry = false;
            try {
                const revoked = await db.runTransaction(async (tx) => {
                    const doc = await tx.get(s.ref);
                    return doc.exists && !doc.data().deviceSessions?.[s.id];
                });
                if (revoked && current(s) && !s.leaving && s.online && !s.devices[s.id]) await signOut(s, true);
            } catch {
                retry = true;
                AuthFlow.recordSession?.('session-check-unavailable');
            } finally {
                s.checking = false;
                if (retry && current(s) && s.online && !s.devices[s.id]) verifyRemoval(s);
            }
        }, s.retryDelay || 1200);
        s.retryDelay = Math.min((s.retryDelay || 2500) * 2, 60000);
    }

    // Register once. Heartbeats never recreate a removed session.
    async function heartbeat(s) {
        if (!current(s) || s.leaving || s.writing || !s.online || document.hidden) return;
        if (s.ready && !s.devices[s.id]) {
            verifyRemoval(s);
            return;
        }
        if (s.ready && Date.now() - timestamp(s.devices[s.id]?.seen) < 240000) return;
        s.writing = true;
        try {
            const ok = await db.runTransaction(async (tx) => {
                const doc = await tx.get(s.ref);
                if (!current(s) || s.leaving || !doc.exists) return false;
                const exists = doc.data().deviceSessions?.[s.id];
                if (!exists && s.ready) return false;
                const key = 'deviceSessions.' + s.id;
                tx.update(
                    s.ref,
                    exists
                        ? { [key + '.seen']: fv.serverTimestamp() }
                        : { [key]: { ...describe(), seen: fv.serverTimestamp() } }
                );
                return true;
            });
            if (!current(s)) return;
            if (ok) {
                s.ready = true;
                remember(s);
                render(s);
            } else if (s.ready && !s.leaving && !s.devices[s.id]) verifyRemoval(s);
        } catch (error) {
            if (current(s)) status('Не удалось обновить список устройств. Проверьте подключение.');
            console.warn('Device session', error.code);
        } finally {
            s.writing = false;
        }
    }
    function remember(s) {
        localStorage.setItem(storage, JSON.stringify({ uid: s.uid, id: s.id, ready: s.ready }));
    }
    function start(user) {
        if (user?.emailVerified && active?.uid === user.uid) return;
        dispose();
        if (!user || !user.emailVerified) {
            if (!user)
                try {
                    localStorage.removeItem(storage);
                } catch {}
            return;
        }
        let saved;
        try {
            saved = JSON.parse(localStorage.getItem(storage));
        } catch {}
        const reuse = saved?.uid === user.uid && /^[a-f0-9]{32}$/.test(saved.id);
        const id = reuse
            ? saved.id
            : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(
                  ''
              );
        const s = (active = {
            id,
            uid: user.uid,
            devices: {},
            ready: reuse && saved.ready === true,
            online: false,
            ref: db.collection('accountOnboarding').doc(user.uid)
        });
        try {
            remember(s);
        } catch {
            status('Для управления устройствами разрешите хранение данных сайта.');
            return;
        }
        $('devicesStatus').innerHTML = Skeleton.historyRowList(2);
        s.off = s.ref.onSnapshot(
            { includeMetadataChanges: true },
            (snap) => {
                if (!current(s) || s.leaving || snap.metadata.hasPendingWrites) return;
                const reconnected = !s.online;
                s.online = !snap.metadata.fromCache && snap.exists;
                s.devices = snap.data()?.deviceSessions || {};
                if (s.online && !s.devices[id] && s.ready) {
                    verifyRemoval(s);
                    return;
                }
                if (s.devices[id] || !s.online) {
                    clearTimeout(s.checkTimer);
                    s.checkTimer = null;
                    s.retryDelay = 0;
                }
                if (s.devices[id] && s.online && !s.ready) {
                    s.ready = true;
                    remember(s);
                }
                if (s.online && (reconnected || !s.devices[id])) heartbeat(s);
                status(
                    s.online
                        ? ''
                        : snap.metadata.fromCache
                          ? 'Нет связи с сервером'
                          : 'Ожидание регистрации устройства…'
                );
                render(s);
            },
            () => {
                if (current(s)) status('Не удалось загрузить устройства.');
            }
        );
    }
    const canShow = Challenges._canShowChallengeModal;
    Challenges._canShowChallengeModal = function (...args) {
        return !panel.open && !confirm.open && canShow.apply(this, args);
    };
    auth.onIdTokenChanged(start);
    document.addEventListener('visibilitychange', () => heartbeat(active));
    window.addEventListener('online', () => heartbeat(active));
    window.addEventListener('pageshow', () => heartbeat(active));
    setInterval(() => heartbeat(active), 300000);
})();
