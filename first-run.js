// The private account document is independent of public profiles and training history.
const FirstRun = (() => {
    const VERSION = 1;
    const db = firebase.firestore();
    const ref = (uid) => db.collection('accountOnboarding').doc(uid);
    const profileRef = (uid) => db.collection('users').doc(uid);
    const stamp = () => firebase.firestore.FieldValue.serverTimestamp();
    const modal = document.getElementById('firstRun');
    const options = { none: 'Без инвентаря', dumbbells: 'Гантели', mat: 'Коврик', pullup: 'Турник' };
    let session, route, busy = false;
    const owns = (s) => s && s === session && s.uid === firebase.auth().currentUser?.uid;
    const element = (parent, tag, text, cls) => {
        const node = document.createElement(tag);
        if (text) node.textContent = text;
        if (cls) node.className = cls;
        parent.append(node);
        return node;
    };
    const bodyDraftKey = (uid) => 'sportapp.bodyDraft.' + uid;
    function savedDraft(uid) {
        try {
            return JSON.parse(sessionStorage.getItem(bodyDraftKey(uid))) || {};
        } catch {
            return {};
        }
    }
    function measurement(uid, date) {
        return db.collection('measurements').doc('setup-' + uid + '-' + date.slice(0, 10));
    }
    async function flushDraft(active) {
        if (!owns(active)) return;
        const key = bodyDraftKey(active.uid);
        const snapshot = sessionStorage.getItem(key);
        if (!snapshot) return;
        const draft = savedDraft(active.uid);
        if (!draft.date || !draft.params) return;
        await measurement(active.uid, draft.date).set(
            { ...draft.params, userId: active.uid, date: draft.date },
            { merge: true }
        );
        if (owns(active) && sessionStorage.getItem(key) === snapshot) {
            Object.assign(active.params, draft.params);
            sessionStorage.removeItem(key);
        }
    }
    async function register(user, name) {
        await db.runTransaction(async (tx) => {
            const doc = await tx.get(ref(user.uid));
            if (!doc.exists) tx.set(doc.ref, { stage: 'welcome', signupName: name });
        });
    }
    function close() {
        session = null;
        route = null;
        busy = false;
        if (modal.open) modal.close();
    }
    let versionFilterInstalled = false;
    function installVersionFilter() {
        if (versionFilterInstalled) return;
        versionFilterInstalled = true;
        const key = 'sportapp.initialVersion';
        if (!localStorage.getItem(key)) localStorage.setItem(key, CHANGELOG.CURRENT_VERSION);
        const canShow = CHANGELOG.canShow;
        CHANGELOG.canShow = function () {
            return localStorage.getItem(key) !== this.CURRENT_VERSION && canShow.call(this);
        };
    }
    async function prepare(user, fullLogin) {
        installVersionFilter();
        const uid = user.uid;
        const data = await db.runTransaction(async (tx) => {
            const [privateDoc, publicDoc] = await Promise.all([tx.get(ref(uid)), tx.get(profileRef(uid))]);
            const profile = publicDoc.data() || {};
            // Only explicit signup markers qualify. Older profiles need no destructive migration.
            const state = privateDoc.data() || {
                stage: profile.profileSetupPending === true ? 'welcome' : 'rules'
            };
            if (!privateDoc.exists) tx.set(ref(uid), state);
            const name =
                profile.displayName || state.signupName || user.displayName || user.email.split('@')[0];
            const updates = { emailVerified: true, email: user.email, lastSeenAt: stamp() };
            if (!publicDoc.exists)
                Object.assign(updates, {
                    displayName: name,
                    email: user.email,
                    createdAt: user.metadata.creationTime,
                    avatar: 'bodybuilding',
                    level: 1,
                    totalXp: 0
                });
            tx.set(profileRef(uid), updates, { merge: true });
            return { uid, profile, state, name, prior: profile.lastSeenAt, params: {} };
        });
        if (firebase.auth().currentUser?.uid !== uid) return;
        Cache.clearProfile(uid);
        const returning =
            data.state.stage === 'done' || (data.state.stage === 'rules' && !data.state.signupName);
        data.returnGreeting = fullLogin && returning;
        const snap = await db.collection('measurements').where('userId', '==', uid).get({ source: 'server' });
        data.params = latestParameters(snap.docs.map((doc) => doc.data()));
        if (firebase.auth().currentUser?.uid === uid) {
            session = data;
            Object.assign(data.params, savedDraft(uid).params);
            await flushDraft(data);
        }
    }
    function latestParameters(history) {
        const params = {};
        const newest = [...history].sort((a, b) => String(b.date).localeCompare(String(a.date)));
        for (const key of ['height', 'weight', 'chest', 'waist', 'hips', 'arm']) {
            const found = newest.find((m) => typeof m[key] === 'number');
            if (found) params[key] = found[key];
        }
        return params;
    }
    async function restoreOffline(user) {
        try {
            const [privateDoc, publicDoc] = await Promise.all([
                ref(user.uid).get({ source: 'cache' }),
                profileRef(user.uid).get({ source: 'cache' })
            ]);
            const state = privateDoc.data(),
                profile = publicDoc.data();
            if (!profile || state?.stage !== 'done' || state.rulesVersion !== VERSION || !state.acceptedAt)
                return false;
            if (firebase.auth().currentUser?.uid !== user.uid) return false;
            installVersionFilter();
            session = { uid: user.uid, profile, state, name: profile.displayName, params: {}, offline: true };
            return true;
        } catch {
            return false;
        }
    }
    function refreshProfile(uid, profile) {
        if (!owns(session) || session.uid !== uid) return;
        Object.assign(session.profile, profile);
    }
    function refreshMeasurements(uid, list) {
        if (!owns(session) || session.uid !== uid) return;
        session.params = latestParameters(list);
    }
    function resolvedRoute() {
        const s = session;
        if (s.returnGreeting) return 'returning';
        if (s.state.stage !== 'done' && s.state.stage !== 'rules') return s.state.stage;
        if (s.state.rulesVersion === VERSION && s.state.stage === 'done') return 'done';
        return 'rules';
    }
    function render() {
        if (!owns(session)) return;
        route = resolvedRoute();
        if (route === 'done') {
            if (modal.open) modal.close();
            if (!session.entered) {
                session.entered = true;
                afterAccountGate();
            }
            return;
        }
        if (route === 'tutorial') {
            if (modal.open) modal.close();
            if (!tutorialActive) {
                // Step one can display while the feed and its images are loading.
                const intro = tutorialSteps[0];
                const prepareFeed = intro.action;
                intro.action = () => {
                    intro.action = prepareFeed;
                    Promise.resolve().then(prepareFeed).catch(console.warn);
                };
                restartTutorial();
            }
            return;
        }
        modal.replaceChildren();
        const step = ['gender', 'inventory'].indexOf(route) + 1;
        if (step) {
            const bars = element(modal, 'div', '', 'step-dots');
            for (let i = 0; i < 3; i++) element(bars, 'span', '', 'step-dot' + (i < step ? ' active' : ''));
        }
        const title = element(modal, 'h2', '', 'modal-title');
        title.id = 'firstTitle';
        title.tabIndex = -1;
        const desc = element(modal, 'p', '', 'first-description');
        const body = element(modal, 'div', '', 'first-fields');
        const status = element(modal, 'p', '', 'first-status');
        status.setAttribute('role', 'alert');
        const actions = element(modal, 'div', '', step ? 'modal-buttons' : 'first-actions');
        function action(label, fn, secondary = false, parent = actions) {
            const b = element(parent, 'button', label, secondary ? 'btn btn-secondary' : 'btn btn-primary');
            b.type = 'button';
            b.onclick = () => operate(fn);
            return b;
        }
        if (route === 'welcome') {
            title.textContent = 'Добро пожаловать, ' + session.name + '!';
            desc.textContent = 'Ваш путь к лучшей версии себя начинается здесь.';
            element(body, 'p', 'Настройте SportApp под себя.');
            action('Начнём', () => move('offer'));
        } else if (route === 'offer') {
            title.textContent = 'Настроим Ваш профиль?';
            desc.textContent =
                'Расскажите немного о себе, чтобы приложение могло лучше подбирать тренировки и отслеживать Ваш прогресс.';
            element(body, 'small', 'Около 1 минуты');
            action('Настроить профиль', () => move('gender'));
            const skip = () => move('body', { skippedProfile: true });
            action('Не сейчас', skip, true);
        } else if (step) {
            const values = {};
            if (route === 'gender') {
                values.gender = session.profile.gender || 'male';
                title.textContent = 'Укажите свой пол';
                desc.textContent = 'Это поможет персонализировать рекомендации.';
                const grid = element(body, 'div', '', 'first-choices');
                for (const [value, name, img] of [
                    ['male', 'Мужской', 'avatar-men'],
                    ['female', 'Женский', 'avatar-woman']
                ]) {
                    const b = element(grid, 'button', '', 'first-choice');
                    const image = element(b, 'img');
                    image.src = 'images/' + img + '.png';
                    image.alt = '';
                    element(b, 'span', name);
                    b.setAttribute('aria-pressed', String(values.gender === value));
                    b.onclick = () => {
                        values.gender = value;
                        grid.querySelectorAll('button').forEach((item) =>
                            item.setAttribute('aria-pressed', String(item === b))
                        );
                    };
                }
            } else if (route === 'inventory') {
                title.textContent = 'Какой инвентарь у Вас есть?';
                desc.textContent = 'Выберите всё, что можете использовать во время тренировок.';
                const selected = new Set(session.profile.inventory || []);
                const grid = element(body, 'div', '', 'first-choices');
                const count = element(body, 'small');
                function refresh() {
                    count.textContent = 'Выбрано: ' + selected.size;
                    for (const b of grid.children)
                        b.setAttribute('aria-pressed', String(selected.has(b.value)));
                }
                for (const [key, label] of Object.entries(options)) {
                    const b = element(grid, 'button', label, 'first-choice');
                    b.value = key;
                    if (key === 'none') element(b, 'small', 'Тренировки с собственным весом');
                    b.onclick = () => {
                        if (selected.has(key)) selected.delete(key);
                        else {
                            if (key === 'none') selected.clear();
                            else selected.delete('none');
                            selected.add(key);
                        }
                        values.inventory = [...selected];
                        refresh();
                    };
                }
                refresh();
            }
            const next = step === 1 ? 'inventory' : 'body';
            action('Пропустить', () => move(next), true);
            const proceed = action('Продолжить', () => move(next, {}, values));
            proceed.disabled = step === 1 && !values.gender;
        } else if (route === 'body') {
            title.textContent = 'Заполните параметры тела';
            desc.textContent = 'Вы можете добавить замеры для отслеживания прогресса.';
            action('Заполнить параметры', () => {
                const original = document.querySelector('#addMeasurementModal .modal-content');
                const form = original.cloneNode(true);
                form.querySelector('.modal-title').id = 'firstTitle';
                form.querySelector('.modal-text').textContent = 'Вы можете заполнить часть полей.';
                const inputs = [...form.querySelectorAll('input')];
                for (const input of inputs) {
                    input.name = input.id.slice('measure'.length).toLowerCase();
                    input.removeAttribute('id');
                    input.value = '';
                }
                const [skip, save] = form.querySelectorAll('button');
                skip.removeAttribute('onclick');
                save.removeAttribute('onclick');
                skip.textContent = 'Пропустить';
                skip.onclick = () => operate(() => move('learn'));
                save.onclick = () => operate(() => {
                    const params = {};
                    for (const input of inputs) {
                        if (!input.reportValidity()) return;
                        if (input.value !== '') params[input.name] = input.valueAsNumber;
                    }
                    return move('learn', {}, {}, params);
                });
                modal.replaceChildren(...form.childNodes, status);
                inputs[0].focus();

            });
            action('Пропустить', () => move('learn'), true);
        } else if (route === 'learn') {
            title.textContent = 'Познакомимся со SportApp?';
            desc.textContent =
                'Покажем, как создавать тренировки, зарабатывать опыт, следить за прогрессом и пользоваться основными функциями.';
            element(body, 'small', 'Около 2 минут');
            action('Пройти обучение', () => move('tutorial'));
            const skip = () => move('rules', { skippedTutorial: true });
            action('Начать самостоятельно', skip, true);
        } else if (route === 'returning') {
            title.textContent = 'С возвращением!';
            desc.textContent = 'Хотите пройти обучение?';
            action('Пройти обучение', () => move('tutorial'));
            action('Пропустить', () => move('rules'), true);
        } else {
            const template = document.getElementById('originalRules');
            modal.replaceChildren(template.content.cloneNode(true), status);
            const accept = modal.querySelector('#rulesAcceptBtn');
            accept.onclick = () => operate(async () => {
                if (modal.querySelector('.rule-checkbox:not(:checked)')) {
                    showToast('⚠️ Примите все правила, чтобы продолжить');
                    return;
                }
                await move('done', { rulesVersion: VERSION, acceptedAt: stamp() });
                showToast('✅ Спасибо за честность! Приятных тренировок!');
            });
        }
        if (!modal.open) modal.showModal();
        modal.scrollTop = 0;
        (modal.querySelector('.modal-title') || title).focus({ preventScroll: true });
    }
    async function operate(fn) {
        if (busy) return;
        busy = true;
        const active = session;
        modal.setAttribute('aria-busy', 'true');
        modal.inert = true;
        try {
            await fn();
        } catch (e) {
            if (!owns(active)) return;
            const error = modal.querySelector('.first-status');
            if (error)
                error.textContent = e.code
                    ? 'Не удалось сохранить данные. Проверьте подключение и попробуйте снова.'
                    : e.message;
        } finally {
            modal.inert = false;
            busy = false;
            modal.removeAttribute('aria-busy');
        }
    }
    async function move(next, patch = {}, profile = {}, params = {}) {
        const active = session;
        if (!owns(active)) return;
        const uid = active.uid,
            expected = active.state.stage;
        await flushDraft(active);
        const updated = await db.runTransaction(async (tx) => {
            const doc = await tx.get(ref(uid));
            const state = doc.data();
            if (!state || state.stage !== expected || state.rulesVersion !== active.state.rulesVersion)
                return { state, matched: false };
            const changes = { stage: next, ...patch };
            if (Object.keys(changes).length) tx.set(doc.ref, changes, { merge: true });
            if (Object.keys(profile).length) tx.update(profileRef(uid), profile);
            if (Object.keys(params).length) {
                const day = new Date().toISOString();
                tx.set(
                    measurement(uid, day),
                    {
                        ...params,
                        userId: uid,
                        date: day
                    },
                    { merge: true }
                );
            }
            return { state: { ...state, ...changes }, matched: true };
        });
        if (!owns(active)) return;
        active.returnGreeting = false;
        active.state = updated.state;
        if (updated.matched) {
            Object.assign(active.profile, profile);
            Object.assign(active.params, params);
            if (Object.keys(profile).length) {
                Cache.clearProfile(uid);
                if (profile.inventory) loadInventoryFromProfile();
                if (profile.gender) loadProfile();
            }
            if (Object.keys(params).length) loadBodyMeasurements();
        }
        render();
    }
    modal.addEventListener('cancel', (e) => e.preventDefault());
    async function finishTutorial(early) {
        if (!owns(session) || session.state.stage !== 'tutorial') return;
        // Keep the modal blockade even if the network fails just as the tour ends.
        modal.replaceChildren();
        const retry = element(modal, 'button', 'Продолжить', 'btn btn-primary');
        element(modal, 'p', '', 'first-status').setAttribute('role', 'alert');
        retry.onclick = () => operate(() => move('rules', { skippedTutorial: early }));
        if (!modal.open) modal.showModal();
        await operate(() => move('rules', { skippedTutorial: early }));
    }
    return {
        register,
        prepare,
        restoreOffline,
        refreshProfile,
        refreshMeasurements,
        render,
        close,
        finishTutorial,
        options,

        get ready() {
            return owns(session);
        },
        get blocked() {
            return !owns(session) || modal.open || resolvedRoute() !== 'done';
        }
    };
})();
