// The private account document is independent of public profiles and training history.
const FirstRun = (() => {
    const VERSION = 1;
    const db = firebase.firestore();
    const ref = (uid) => db.collection('accountOnboarding').doc(uid);
    const profileRef = (uid) => db.collection('users').doc(uid);
    const stamp = () => firebase.firestore.FieldValue.serverTimestamp();
    const modal = document.getElementById('firstRun');
    const options = { none: 'Без инвентаря', dumbbells: 'Гантели', mat: 'Коврик', pullup: 'Турник' };
    let session,
        route,
        busy = false;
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
        previewMode = false;
        originalSession = null;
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
            const name = profile.displayName || state.signupName || user.displayName || 'Пользователь';
            const updates = { emailVerified: true, lastSeenAt: stamp() };

            if (!publicDoc.exists)
                Object.assign(updates, {
                    displayName: name,
                    createdAt: user.metadata.creationTime,
                    avatar: 'bodybuilding',
                    level: 1,
                    totalXp: 0,
                    inventory: ['none'],
                    gender: 'male',
                    premium: false
                });
            tx.set(profileRef(uid), updates, { merge: true });
            return { uid, profile: { ...profile, ...updates }, state, name, prior: profile.lastSeenAt, params: {} };
        });
        if (firebase.auth().currentUser?.uid !== uid) return;
        Cache.clearProfile(uid);
        const returning = data.state.stage === 'done' || (data.state.stage === 'rules' && !data.state.signupName);
        data.returnGreeting = fullLogin && returning;
        // The statistics view supplies measurements via refreshMeasurements on demand.
        data.params = {};
        if (firebase.auth().currentUser?.uid === uid) {
            session = data;
            applyInventory(uid, data.profile.inventory);
            if (!Object.prototype.hasOwnProperty.call(data.profile, 'premium')) {
                db.runTransaction(async (tx) => {
                    const ref = profileRef(uid);
                    const snapshot = await tx.get(ref);

                    if (snapshot.exists && snapshot.data().premium === undefined) {
                        tx.update(ref, {
                            premium: false
                        });
                    }
                }).catch((error) => {
                    console.warn('Не удалось создать поле premium:', error);
                });
            }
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
            applyInventory(user.uid, profile.inventory);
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
        if (s.returningFinished) return 'done';
        if (s.returnGreeting) return 'returning';
        if (s.state.stage !== 'done' && s.state.stage !== 'rules') return s.state.stage;
        if (s.state.rulesVersion === VERSION && s.state.stage === 'done') return 'done';
        return 'rules';
    }
    function animateFirstRunStep() {
        modal.animate(
            [
                {
                    opacity: 0,
                    transform: 'translateY(60px) scale(0.95)'
                },
                {
                    opacity: 1,
                    transform: 'translateY(0) scale(1)'
                }
            ],
            {
                duration: 600,
                easing: 'cubic-bezier(0.4, 0, 0.2, 1)'
            }
        );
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
            if (previewMode) {
                session.state.stage = 'rules';
                render();
                return;
            }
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
            for (let i = 0; i < 2; i++) element(bars, 'span', '', 'step-dot' + (i < step ? ' active' : ''));
        }
        const title = element(modal, 'h2', '', 'modal-title');
        title.id = 'firstTitle';
        title.tabIndex = -1;
        const desc = element(modal, 'p', '', 'modal-text first-description');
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
            title.className = 'modal-title';
            title.textContent = 'Добро пожаловать, ' + session.name + '!';

            desc.className = 'modal-text';
            title.style.textAlign = 'center';
            desc.innerHTML = 'Ваш путь к лучшей версии себя начинается здесь.<br>Настройте SportApp под себя.';

            body.innerHTML = `
    <div class="welcome-features">
        <div class="welcome-feature">
            <i class="fa-solid fa-chart-bar"></i>
            <span>Результаты</span>
        </div>
        <div class="welcome-feature">
            <i class="fa-solid fa-dumbbell"></i>
            <span>Тренировки</span>
        </div>
        <div class="welcome-feature">
            <i class="fa-solid fa-user-group"></i>
            <span>Друзья</span>
        </div>
    </div>
`;

            action('Начнём', () => move('offer'));
        } else if (route === 'offer') {
            title.className = 'modal-title';
            title.style.textAlign = 'center';
            title.textContent = 'Настроим Ваш профиль?';

            desc.className = 'modal-text';
            desc.textContent =
                'Расскажите немного о себе, чтобы приложение могло лучше подбирать тренировки и отслеживать Ваш прогресс.';

            body.innerHTML = `
        <div class="welcome-features" style="grid-template-columns: repeat(2, 1fr);">
            <div class="welcome-feature">
                <i class="fa-solid fa-venus-mars"></i>
                <span>Пол</span>
            </div>
            <div class="welcome-feature">
                <i class="fa-solid fa-dumbbell"></i>
                <span>Инвентарь</span>
            </div>
        </div>
    `;

            action('Настроить профиль', () => move('gender'));

            const skip = () => move('body', { skippedProfile: true });
            action('Не сейчас', skip, true);
        } else if (step) {
            const values = {};

            if (route === 'gender') {
                values.gender = normalizeGender(session.profile.gender);

                title.className = 'modal-title';
                title.style.textAlign = 'center';
                title.textContent = 'Укажите свой пол';

                desc.className = 'modal-text';
                desc.textContent =
                    'Укажите Ваш пол, чтобы SportApp мог точнее подбирать тренировки и учитывать Ваши индивидуальные особенности при составлении рекомендаций.';

                const grid = element(body, 'div', '', 'gender-choices');

                for (const [value, name, img] of [
                    ['male', 'Мужской', 'avatar-men'],
                    ['female', 'Женский', 'avatar-woman']
                ]) {
                    const b = element(grid, 'button', '', 'gender-choice');
                    b.type = 'button';

                    const image = element(b, 'img');
                    image.src = 'images/' + img + '.png';
                    image.alt = '';

                    element(b, 'span', name);

                    const check = element(b, 'i');
                    check.className = 'fa-solid fa-circle-check gender-check';

                    b.setAttribute('aria-pressed', String(values.gender === value));

                    b.onclick = () => {
                        values.gender = value;

                        grid.querySelectorAll('button').forEach((item) => {
                            item.setAttribute('aria-pressed', String(item === b));
                        });
                    };
                }
            } else if (route === 'inventory') {
                title.className = 'modal-title';
                title.style.textAlign = 'center';
                title.textContent = 'Какой инвентарь у Вас есть?';

                desc.className = 'modal-text';
                desc.textContent =
                    'Выберите инвентарь, который Вы можете использовать во время тренировок, чтобы SportApp мог подбирать подходящие для Вас упражнения.';

                const selected = new Set(normalizeInventory(session.profile.inventory));
                values.inventory = [...selected];
                const grid = element(body, 'div', '', 'inventory-choices');

                const icons = {
                    none: 'fa-solid fa-person',
                    dumbbells: 'fa-solid fa-dumbbell',
                    mat: 'fa-solid fa-rug',
                    pullup: 'pullup-icon'
                };

                function refresh() {
                    for (const b of grid.children) {
                        b.setAttribute('aria-pressed', String(selected.has(b.value)));
                    }
                }

                for (const [key, label] of Object.entries(options)) {
                    const b = element(grid, 'button', '', 'inventory-choice');
                    b.type = 'button';
                    b.value = key;

                    const icon = element(b, 'i');
                    icon.className = icons[key] + ' inventory-icon';

                    element(b, 'span', label);

                    const check = element(b, 'i');
                    check.className = 'fa-solid fa-circle-check inventory-check';

                    b.onclick = () => {
                        if (selected.has(key)) {
                            selected.delete(key);
                        } else {
                            if (key === 'none') {
                                selected.clear();
                            } else {
                                selected.delete('none');
                            }

                            selected.add(key);
                        }

                        if (!selected.size) selected.add('none');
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
            title.className = 'modal-title';
            title.style.textAlign = 'center';
            title.textContent = 'Заполните параметры тела';

            desc.className = 'modal-text';
            desc.textContent =
                'Добавьте свои текущие параметры, чтобы отслеживать изменения тела, сравнивать результаты и наблюдать за своим прогрессом.';

            body.innerHTML = `
        <div class="welcome-features">
            <div class="welcome-feature">
                <i class="fa-solid fa-ruler-vertical"></i>
                <span>Рост</span>
            </div>
            <div class="welcome-feature">
                <i class="fa-solid fa-weight-scale"></i>
                <span>Вес</span>
            </div>
            <div class="welcome-feature">
                <i class="fa-solid fa-ruler"></i>
                <span>Объёмы</span>
            </div>
        </div>
    `;

            action('Заполнить параметры', () => {
                const original = document.querySelector('#addMeasurementModal .modal-content');

                const form = original.cloneNode(true);

                const formTitle = form.querySelector('.modal-title');
                formTitle.id = 'firstTitle';
                formTitle.style.textAlign = 'center';
                formTitle.textContent = 'Ваши параметры';

                form.querySelector('.modal-text').textContent =
                    'Укажите известные Вам параметры. Остальные Вы сможете заполнить позднее в разделе «Статистика».';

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
                save.textContent = 'Сохранить';

                skip.onclick = () => operate(() => move('learn'));

                save.onclick = () =>
                    operate(() => {
                        const params = {};

                        for (const input of inputs) {
                            if (!input.reportValidity()) return;

                            if (input.value !== '') {
                                params[input.name] = input.valueAsNumber;
                            }
                        }

                        return move('learn', {}, {}, params);
                    });

                modal.replaceChildren(...form.childNodes, status);
                animateFirstRunStep();
                modal.scrollTop = 0;
            });

            action('Пропустить', () => move('learn'), true);
        } else if (route === 'learn') {
            title.className = 'modal-title';
            title.style.textAlign = 'center';
            title.textContent = 'Познакомимся со SportApp?';

            desc.className = 'modal-text';
            desc.textContent =
                'Пройдите небольшое обучение, чтобы узнать, как создавать тренировки, зарабатывать опыт и отслеживать свои результаты.';

            body.innerHTML = `
        <div class="welcome-features">
            <div class="welcome-feature">
                <i class="fa-solid fa-dumbbell"></i>
                <span>Тренировки</span>
            </div>
            <div class="welcome-feature">
                <i class="fa-solid fa-trophy"></i>
                <span>Достижения</span>
            </div>
            <div class="welcome-feature">
                <i class="fa-solid fa-chart-bar"></i>
                <span>Статистика</span>
            </div>
        </div>
    `;

            action('Пройти обучение', () => move('tutorial'));

            action('Начать самостоятельно', () => move('rules', { skippedTutorial: true }), true);
        } else if (route === 'returning') {
            const name = session.name;
            const user = firebase.auth().currentUser;

            const lastVisit = session.prior?.toMillis?.() ?? Date.parse(session.prior);

            const days = Number.isFinite(lastVisit)
                ? Math.max(0, Math.floor((Date.now() - lastVisit) / 86400000))
                : 0;

            title.className = 'modal-title';
            title.style.textAlign = 'center';
            desc.className = 'modal-text';

            if (days < 1) {
                title.textContent = `С возвращением, ${name}!`;

                desc.textContent =
                    'Рады снова видеть Вас в SportApp! Продолжайте тренироваться и достигать новых результатов.';
            } else if (days < 4) {
                title.textContent = 'Рады снова видеть Вас!';

                desc.textContent =
                    'Продолжайте двигаться к своим целям. Каждая тренировка приближает Вас к желаемому результату.';
            } else if (days < 8) {
                title.textContent = 'Давно не виделись!';

                desc.textContent =
                    'Сегодня отличный день, чтобы вернуться к тренировкам и продолжить работу над собой.';
            } else if (days <= 30) {
                title.textContent = `${name}, мы скучали!`;

                desc.textContent =
                    'Ваш прогресс сохранён. Продолжайте с того места, где остановились, и ставьте новые цели.';
            } else {
                title.textContent = 'Время вернуться в форму!';

                desc.textContent =
                    'Рады Вашему возвращению в SportApp! Начните в комфортном темпе и постепенно возвращайтесь к тренировкам.';
            }

            body.innerHTML = `
        <div class="welcome-features">

            <div class="welcome-feature">
                <i class="fa-solid fa-dumbbell"></i>
                <strong class="welcome-stat" id="welcomeWorkouts">
                    …
                </strong>
                <span>Тренировки</span>
            </div>

            <div class="welcome-feature">
                <i class="fa-solid fa-star"></i>
                <strong class="welcome-stat" id="welcomeXP">
                    …
                </strong>
                <span>Опыт XP</span>
            </div>

            <div class="welcome-feature">
                <i class="fa-solid fa-trophy"></i>
                <strong class="welcome-stat" id="welcomeAchievements">
                    …
                </strong>
                <span>Достижения</span>
            </div>

        </div>
    `;

            const workoutsEl = body.querySelector('#welcomeWorkouts');
            const xpEl = body.querySelector('#welcomeXP');
            const achievementsEl = body.querySelector('#welcomeAchievements');

            async function loadWelcomeStats() {
                if (!user) {
                    workoutsEl.textContent = '—';
                    xpEl.textContent = '—';
                    achievementsEl.textContent = '—';
                    return;
                }

                const [profileResult, workoutsResult] = await Promise.allSettled([
                    getUserProfile(user.uid, { force: true }),
                    getUserWorkoutsFromFirestore(user.uid, {
                        force: true
                    })
                ]);

                if (!body.isConnected) return;

                // Тренировки
                if (workoutsResult.status === 'fulfilled' && workoutsResult.value.success) {
                    const workouts = workoutsResult.value.data;

                    workoutsEl.textContent = workouts.filter(countsAsWorkout).length.toLocaleString('ru-RU');
                } else {
                    workoutsEl.textContent = '—';
                    console.error('Ошибка загрузки тренировок', workoutsResult);
                }

                // Опыт и достижения
                if (profileResult.status === 'fulfilled' && profileResult.value.success) {
                    const profile = profileResult.value.data;

                    const xp = Number(profile.totalXp ?? 0);

                    xpEl.textContent = xp.toLocaleString('ru-RU');

                    const achievements = profile.achievements || {};

                    const unlocked = ACHIEVEMENTS_CONFIG.filter((item) => achievements[item.id] === true).length;

                    achievementsEl.textContent = `${unlocked}/${ACHIEVEMENTS_CONFIG.length}`;
                } else {
                    xpEl.textContent = '—';
                    achievementsEl.textContent = '—';

                    console.error('Ошибка загрузки профиля', profileResult);
                }
            }

            loadWelcomeStats();

            action('Продолжить', () => {
                if (typeof previewMode !== 'undefined' && previewMode) {
                    window.sportAppPreview.close();
                    return;
                }

                session.returnGreeting = false;
                session.returningFinished = true;

                render();
            });
        } else {
            const template = document.getElementById('originalRules');

            modal.replaceChildren(template.content.cloneNode(true), status);

            const accept = modal.querySelector('#rulesAcceptBtn');

            accept.onclick = () =>
                operate(async () => {
                    if (modal.querySelector('.rule-checkbox:not(:checked)')) {
                        showToast('⚠️ Примите все правила, чтобы продолжить');
                        return;
                    }

                    await move('done', {
                        rulesVersion: VERSION,
                        acceptedAt: stamp()
                    });

                    showToast('✅ Спасибо за честность! Приятных тренировок!');
                });
        }

        if (!modal.open) {
            modal.showModal();
        } else {
            animateFirstRunStep();
        }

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
        if (previewMode) {
            Object.assign(session.profile, profile);
            Object.assign(session.params, params);
            Object.assign(session.state, patch);

            session.returnGreeting = false;

            if (next === 'done') {
                window.sportAppPreview.close();
                return;
            }

            session.state.stage = next;
            render();
            return;
        }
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
                if (profile.inventory) applyInventory(uid, profile.inventory);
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
    let previewMode = false;
    let originalSession = null;

    window.sportAppPreview = {
        newUser() {
            this.show('welcome');
        },

        returningUser() {
            this.show('returning');
        },

        show(stage) {
            if (!owns(session) || busy || tutorialActive) return;

            if (!previewMode) {
                originalSession = session;

                session = {
                    ...session,
                    state: { ...session.state },
                    profile: { ...session.profile },
                    params: { ...session.params }
                };

                previewMode = true;
            }

            session.returningFinished = false;
            session.returnGreeting = stage === 'returning';
            session.state.stage = stage;
            render();
        },

        close() {
            if (!previewMode) return;

            session = originalSession;
            originalSession = null;
            previewMode = false;

            if (modal.open) modal.close();
            if (owns(session)) render();
        }
    };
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
