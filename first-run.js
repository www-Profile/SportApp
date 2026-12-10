// The private account document is independent of public profiles and training history.
const FirstRun = (() => {
    const VERSION = 1;
    const db = firebase.firestore();
    const ref = (uid) => db.collection('accountOnboarding').doc(uid);
    const profileRef = (uid) => db.collection('users').doc(uid);
    const stamp = () => firebase.firestore.FieldValue.serverTimestamp();
    const modal = document.getElementById('firstRun');
    const card = document.getElementById('profileReminder');
    const options = {
        none: 'Без инвентаря',
        dumbbells: 'Гантели',
        barbell: 'Штанга',
        pullup: 'Турник',
        bars: 'Брусья',
        bands: 'Фитнес-резинки',
        kettlebells: 'Гири',
        bench: 'Скамья',
        machines: 'Тренажёры'
    };
    const rules = [
        [
            'Следи за самочувствием',
            'При боли, головокружении или ухудшении самочувствия прекрати тренировку.'
        ],
        ['Тренируйся правильно', 'Соблюдай технику упражнений и выбирай подходящую нагрузку.'],
        ['Не забывай о разминке', 'Подготавливай организм перед физической нагрузкой.'],
        ['Давай себе отдых', 'Не перегружай организм и уделяй внимание восстановлению.'],
        [
            'Учитывай своё здоровье',
            'SportApp не заменяет медицинскую консультацию. При наличии противопоказаний проконсультируйся со специалистом.'
        ],
        ['Уважай других', 'Не оскорбляй пользователей и соблюдай правила сообщества.']
    ];
    let session,
        editing = false,
        dismissed = false,
        busy = false,
        route;
    const owns = (s) => s && s === session && s.uid === firebase.auth().currentUser?.uid;
    const element = (parent, tag, text, cls) => {
        const node = document.createElement(tag);
        if (text) node.textContent = text;
        if (cls) node.className = cls;
        parent.append(node);
        return node;
    };
    const bodyDraftKey = (uid) => 'sportapp.bodyDraft.' + uid;
    let draftTimer;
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
    function queueDraft(key, value) {
        const active = session;
        const draft = savedDraft(active.uid);
        draft.date = new Date().toISOString();
        draft.params = { ...draft.params, [key]: value };
        sessionStorage.setItem(bodyDraftKey(active.uid), JSON.stringify(draft));
        clearTimeout(draftTimer);
        draftTimer = setTimeout(() => flushDraft(active).catch(console.warn), 400);
    }
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && owns(session)) flushDraft(session).catch(console.warn);
    });
    async function register(user, name) {
        await db.runTransaction(async (tx) => {
            const doc = await tx.get(ref(user.uid));
            if (!doc.exists) tx.set(doc.ref, { stage: 'welcome', signupName: name });
        });
    }
    function close() {
        session = null;
        route = null;
        editing = false;
        dismissed = false;
        busy = false;
        card.hidden = true;
        if (modal.open) modal.close();
    }
    async function prepare(user, fullLogin) {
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
        if (data.returnGreeting) {
            const workouts = await getUserWorkoutsFromFirestore(uid, { force: true });
            if (!workouts.success) throw new Error(workouts.error);
            data.count = workouts.data.filter(countsAsWorkout).length;
        }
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
        for (const key of ['age', 'height', 'weight']) {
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
            session = { uid: user.uid, profile, state, name: profile.displayName, params: {}, offline: true };
            return true;
        } catch {
            return false;
        }
    }
    function refreshProfile(uid, profile) {
        if (!owns(session) || session.uid !== uid) return;
        Object.assign(session.profile, profile);
        if (route === 'done') reminder();
    }
    function refreshMeasurements(uid, list) {
        if (!owns(session) || session.uid !== uid) return;
        session.params = latestParameters(list);
        if (route === 'done') reminder();
    }
    function resolvedRoute() {
        const s = session;
        if (s.returnGreeting) return 'returning';
        if (s.state.stage !== 'done' && s.state.stage !== 'rules') return s.state.stage;
        if (s.state.rulesVersion === VERSION && s.state.stage === 'done') return 'done';
        if (s.state.rulesVersion && !s.readUpdate) return 'updated';
        return 'rules';
    }
    function render() {
        if (!owns(session)) return;
        route = editing ? session.editStage : resolvedRoute();
        if (route === 'done') {
            if (modal.open) modal.close();
            reminder();
            if (!session.entered) {
                session.entered = true;
                afterAccountGate();
            }
            return;
        }
        if (route === 'tutorial') {
            if (modal.open) modal.close();
            if (!tutorialActive) restartTutorial();
            return;
        }
        modal.replaceChildren();
        const header = element(modal, 'div', '', 'first-header');
        element(header, 'b', 'SportApp');
        const step = ['gender', 'inventory', 'body'].indexOf(route) + 1;
        if (step) {
            element(header, 'span', step + '/3');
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
        const actions = element(modal, 'div', '', 'first-actions');
        function action(label, fn, secondary = false, parent = actions) {
            const b = element(parent, 'button', label, secondary ? 'btn btn-secondary' : 'btn btn-primary');
            b.type = 'button';
            b.onclick = () => operate(fn);
            return b;
        }
        function x(fn) {
            const b = action('×', fn, true, header);
            b.className = 'first-dismiss';
            b.setAttribute('aria-label', 'Закрыть');
        }
        if (route === 'welcome') {
            title.textContent = 'Добро пожаловать, ' + session.name + '!';
            desc.textContent = 'Твой путь к лучшей версии себя начинается здесь.';
            element(body, 'p', 'Давай познакомимся с SportApp и настроим приложение под тебя.');
            action('Начнём', () => move('offer'));
        } else if (route === 'offer') {
            title.textContent = 'Сделаем SportApp твоим';
            desc.textContent =
                'Расскажи немного о себе, чтобы приложение могло лучше подбирать тренировки и отслеживать твой прогресс.';
            element(body, 'small', 'Около 1 минуты');
            action('Настроить профиль', () => move('gender'));
            const skip = () => move('learn', { skippedProfile: true });
            action('Не сейчас', skip, true);
            x(skip);
        } else if (step) {
            const previous = ['offer', 'gender', 'inventory'][step - 1];
            const next = ['inventory', 'body', 'learn'][step - 1];
            const values = {};
            let read = () => ({});
            if (route === 'gender') {
                title.textContent = 'Укажи свой пол';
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
                    b.setAttribute('aria-pressed', String(session.profile.gender === value));
                    b.onclick = () => {
                        values.gender = value;
                        grid.querySelectorAll('button').forEach((item) =>
                            item.setAttribute('aria-pressed', String(item === b))
                        );
                    };
                }
            } else if (route === 'inventory') {
                title.textContent = 'Какой инвентарь у тебя есть?';
                desc.textContent = 'Выбери всё, что можешь использовать во время тренировок.';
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
            } else {
                title.textContent = 'Твои параметры';
                desc.textContent = 'Добавь информацию о себе, чтобы отслеживать изменения и прогресс.';
                for (const [key, label, hint, unit, min, max, increment] of [
                    ['age', 'Возраст', 'Укажи возраст', 'лет', 1, 120, 1],
                    ['height', 'Рост', 'Укажи рост', 'см', 100, 250, 0.1],
                    ['weight', 'Вес', 'Укажи вес', 'кг', 20, 500, 0.1]
                ]) {
                    const wrap = element(body, 'label', '', 'auth-field');
                    element(wrap, 'span', label);
                    const row = element(wrap, 'span', '', 'auth-input-row');
                    const input = element(row, 'input', '', 'form-input');
                    Object.assign(input, {
                        type: 'number',
                        name: key,
                        min,
                        max,
                        step: increment,
                        placeholder: hint,
                        value: session.params[key] ?? ''
                    });
                    input.oninput = () => {
                        input.dataset.changed = 'true';
                        if (input.validity.valid && input.value !== '') queueDraft(key, input.valueAsNumber);
                    };
                    element(row, 'span', unit);
                }
                element(body, 'small', 'Эти данные не отображаются публично.');
                read = (strict) => {
                    const params = {};
                    for (const input of body.querySelectorAll('input')) {
                        if (!input.validity.valid && strict) {
                            input.reportValidity();
                            throw new Error('Проверь введённое значение.');
                        }
                        if (input.dataset.changed && input.validity.valid && input.value !== '')
                            params[input.name] = input.valueAsNumber;
                    }
                    return params;
                };
            }
            const nav = (to, skip = false, strict = false) =>
                move(to, skip ? { ['skipped_' + route]: true } : {}, values, read(strict));
            action(step === 3 ? 'Сохранить и продолжить' : 'Продолжить', () => nav(next, false, true));
            action('Пропустить', () => nav(next, true), true);
            const goBack = action('←', () => nav(previous), true, header);
            goBack.setAttribute('aria-label', 'Назад');
            goBack.className = 'first-back';
            x(() => nav('learn', true));
        } else if (route === 'learn') {
            title.textContent = 'Познакомимся со SportApp?';
            desc.textContent =
                'Покажем, как создавать тренировки, зарабатывать опыт, следить за прогрессом и пользоваться основными функциями.';
            element(body, 'small', 'Около 2 минут');
            action('Пройти обучение', () => move('tutorial'));
            const skip = () => move('rules', { skippedTutorial: true });
            action('Начать самостоятельно', skip, true);
            x(skip);
        } else if (route === 'returning') {
            const then = session.prior?.toMillis?.() ?? Date.parse(session.prior);
            const days = Number.isFinite(then) ? Math.floor((Date.now() - then) / 86400000) : 0;
            const [heading, line] =
                days < 1
                    ? ['С возвращением, ' + session.name + '!', 'Продолжим двигаться к твоим целям.']
                    : days < 4
                      ? ['Рады снова видеть тебя!', 'Готов к новым достижениям?']
                      : days < 8
                        ? ['Давно не виделись!', 'Отличный день, чтобы вернуться к тренировкам.']
                        : days <= 30
                          ? [session.name + ', с возвращением!', 'Продолжим с того места, где остановились.']
                          : ['Как давно мы не виделись!', 'Начать снова никогда не поздно.'];
            title.textContent = heading;
            desc.textContent = line;
            element(body, 'p', 'Твой опыт: ' + (session.profile.totalXp ?? 0) + ' XP');
            element(body, 'p', 'Тренировок: ' + session.count);
            const finish = () => {
                session.returnGreeting = false;
                render();
            };
            action('Продолжить', finish);
            x(finish);
        } else if (route === 'updated') {
            title.textContent = 'Мы обновили правила';
            desc.textContent =
                'Правила использования SportApp изменились. Пожалуйста, ознакомься с новой версией, чтобы продолжить пользоваться приложением.';
            action('Ознакомиться с правилами', () => {
                session.readUpdate = true;
                render();
            });
            action('Выйти из аккаунта', () => firebase.auth().signOut(), true);
        } else {
            title.textContent = 'Тренируйся безопасно';
            desc.textContent = 'Перед началом использования SportApp ознакомься с важными правилами.';
            const list = element(body, 'dl');
            for (const [name, text] of rules) {
                element(list, 'dt', name);
                element(list, 'dd', text);
            }
            const label = element(body, 'label', '', 'consent-row');
            const check = element(label, 'input');
            check.type = 'checkbox';
            const updated = Boolean(session.state.rulesVersion);
            element(
                label,
                'span',
                updated
                    ? 'Я ознакомился с обновлёнными правилами и принимаю их.'
                    : 'Я ознакомился с правилами SportApp и принимаю их.'
            );
            const accept = action(updated ? 'Принять и продолжить' : 'Продолжить', () => {
                if (check.checked) return move('done', { rulesVersion: VERSION, acceptedAt: stamp() });
            });
            accept.disabled = true;
            check.onchange = () => (accept.disabled = !check.checked);
            action('Выйти из аккаунта', () => firebase.auth().signOut(), true);
        }
        if (!modal.open) modal.showModal();
        modal.scrollTop = 0;
        title.focus({ preventScroll: true });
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
            const error = modal.querySelector('.first-status') || card.querySelector('[role=status]');
            if (error)
                error.textContent = e.code
                    ? 'Не удалось сохранить данные. Проверь подключение и попробуй снова.'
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
        clearTimeout(draftTimer);
        await flushDraft(active);
        const updated = await db.runTransaction(async (tx) => {
            const doc = await tx.get(ref(uid));
            const state = doc.data();
            if (!state || state.stage !== expected || state.rulesVersion !== active.state.rulesVersion)
                return { state, matched: false };
            const changes = editing ? {} : { stage: next, ...patch };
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
        if (editing) {
            if (['learn', 'offer'].includes(next) || !updated.matched) editing = false;
            else active.editStage = next;
        }
        render();
    }
    function reminder() {
        const s = session;
        const flags = [
            !!s.profile.gender,
            !!s.profile.inventory?.length,
            ...['age', 'height', 'weight'].map((k) => Number.isFinite(s.params[k]))
        ];
        const percent = flags.filter(Boolean).length * 20;
        card.hidden = s.offline || dismissed || s.state.reminderHidden === true || percent === 100;
        if (card.hidden) return;
        card.replaceChildren();
        element(card, 'h3', 'Настрой свой профиль');
        element(card, 'p', 'Заполненность профиля: ' + percent + '%');
        for (const [name, complete] of [
            ['Пол', flags[0]],
            ['Спортивный инвентарь', flags[1]],
            ['Параметры тела', flags.slice(2).every(Boolean)]
        ]) {
            element(card, 'span', (complete ? '✓ ' : '○ ') + name);
        }
        const start = element(card, 'button', 'Продолжить настройку', 'btn btn-primary');
        start.onclick = () => {
            editing = true;
            s.editStage = !flags[0] ? 'gender' : !flags[1] ? 'inventory' : 'body';
            render();
        };
        element(card, 'button', 'Не сейчас', 'auth-back').onclick = () => {
            dismissed = true;
            card.hidden = true;
        };
        const hide = element(card, 'button', '×', 'first-dismiss');
        hide.setAttribute('aria-label', 'Скрыть навсегда');
        element(card, 'p', '', 'first-status').setAttribute('role', 'status');
        hide.onclick = () =>
            operate(async () => {
                await ref(s.uid).update({ reminderHidden: true });
                s.state.reminderHidden = true;
                reminder();
            });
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
