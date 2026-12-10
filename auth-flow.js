// Firebase Auth owns the session. Form drafts live only in this page's memory.
const AuthFlow = (() => {
    const auth = firebase.auth();
    auth.languageCode = 'ru';
    const root = document.getElementById('authForm');
    const status = document.getElementById('authStatus');
    const back = document.getElementById('authBack');
    const submit = document.getElementById('authSubmit');
    const content = document.getElementById('authFields');
    const network = 'Проверь подключение к интернету и попробуй снова.';
    const failedMail = 'Не удалось отправить письмо. Попробуй ещё раз.';
    const expired = 'Срок действия ссылки истёк. Запроси новое письмо.';
    const draft = {};
    let screen,
        busy = false,
        timer,
        changing = false,
        explicitLogin = false;
    let pendingLoginEmail = null;
    const params = new URLSearchParams(location.search);
    let linkMode = params.get('mode'),
        code = params.get('oobCode');
    let handlingLink = Boolean(linkMode);
    const el = (tag, text, parent = content) => {
        const node = document.createElement(tag);
        if (text) node.textContent = text;
        parent.append(node);
        return node;
    };
    const mailKey = (user) => 'sportapp.verify.' + user.uid;
    function mailRecord(user) {
        try {
            return JSON.parse(localStorage.getItem(mailKey(user))) || {};
        } catch {
            return {};
        }
    }
    function deadline() {
        if (screen === 'resetSent')
            return Number(sessionStorage.getItem('sportapp.reset.' + draft.email)) || 0;
        return auth.currentUser ? mailRecord(auth.currentUser).sent || 0 : 0;
    }
    function button(label, fn, parent = content) {
        const node = el('button', label, parent);
        node.type = 'button';
        node.className = 'auth-back';
        node.onclick = () => {
            if (!busy) fn();
        };
        return node;
    }
    function field(key, label, type, placeholder, autocomplete) {
        const wrap = el('label', '', content);
        wrap.className = 'auth-field';
        el('span', label, wrap);
        const row = el('span', '', wrap);
        row.className = 'auth-input-row';
        const input = el('input', '', row);
        Object.assign(input, {
            name: key,
            type,
            placeholder,
            autocomplete,
            value: draft[key] || '',
            className: 'form-input'
        });
        if (key === 'name') input.maxLength = 30;
        if (type === 'password') {
            const eye = button(
                '◉',
                () => {
                    const hide = input.type === 'text';
                    input.type = hide ? 'password' : 'text';
                    eye.setAttribute('aria-label', hide ? 'Показать пароль' : 'Скрыть пароль');
                    eye.setAttribute('aria-pressed', String(!hide));
                },
                row
            );
            eye.setAttribute('aria-label', 'Показать пароль');
            eye.innerHTML = '<i aria-hidden="true" class="fa-regular fa-eye"></i>';
        }
        input.oninput = () => {
            draft[key] = input.value;
            status.textContent = '';
            validate();
        };
        return input;
    }
    function requirements() {
        const list = el('ul');
        list.className = 'password-requirements';
        for (const label of ['Не менее 8 символов', 'Хотя бы одна буква', 'Хотя бы одна цифра'])
            el('li', label, list);
    }
    function consent() {
        const label = el('label');
        label.className = 'consent-row';
        const check = el('input', '', label);
        check.type = 'checkbox';
        check.checked = Boolean(draft.consent);
        check.onchange = () => {
            draft.consent = check.checked;
            validate();
        };
        const span = el('span', '', label);
        span.append('Я принимаю ');
        for (const [title, fn, suffix] of [
            ['условия использования', openTermsModal, ' и '],
            ['политику конфиденциальности', openPrivacyModal, '.']
        ]) {
            const link = el('a', title, span);
            link.href = '#';
            link.onclick = (event) => {
                event.preventDefault();
                fn();
            };
            span.append(suffix);
        }
    }
    const checks = (value) => [Array.from(value).length >= 8, /\p{L}/u.test(value), /[0-9]/.test(value)];
    function validate() {
        const password = screen === 'resetNew' ? draft.newPassword : draft.signupPassword;
        const passed = checks(password || '');
        content
            .querySelectorAll('.password-requirements li')
            .forEach((li, i) => li.classList.toggle('met', passed[i]));
        let ok = true;
        if (screen === 'name') ok = Boolean(draft.name?.trim());
        if (screen === 'loginPassword') ok = Boolean(draft.loginPassword);
        if (screen === 'password' || screen === 'resetNew')
            ok = passed.every(Boolean) && (screen === 'resetNew' || draft.consent);
        submit.disabled = busy || !ok;
    }
    function emailInput(key = 'email') {
        return field(key, 'Электронная почта', 'email', 'example@mail.com', 'email');
    }
    function emailValue(key = 'email') {
        const value = (draft[key] || '').trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
            throw new Error('Введи корректный адрес электронной почты.');
        }
        return (draft[key] = value);
    }
    function resend() {
        const btn = button('Отправить письмо повторно', () =>
            run(async () => {
                if (deadline() + 60000 > Date.now()) return;
                if (screen === 'resetSent') await resetEmail();
                else await sendVerification(true);
                status.textContent = 'Письмо отправлено повторно.';
            })
        );
        function tick() {
            const seconds = Math.max(0, Math.ceil((deadline() + 60000 - Date.now()) / 1000));
            btn.disabled = busy || seconds > 0;
            btn.textContent = 'Отправить письмо повторно' + (seconds ? ' (' + seconds + ')' : '');
        }
        tick();
        timer = setInterval(tick, 300);
    }
    function openMailbox(address) {
        const domain = (address || '').split('@').pop().toLowerCase();
        const inbox = {
            'gmail.com': 'https://mail.google.com/',
            'mail.ru': 'https://e.mail.ru/inbox/',
            'inbox.ru': 'https://e.mail.ru/inbox/',
            'bk.ru': 'https://e.mail.ru/inbox/',
            'list.ru': 'https://e.mail.ru/inbox/',
            'yandex.ru': 'https://mail.yandex.ru/',
            'ya.ru': 'https://mail.yandex.ru/',
            'outlook.com': 'https://outlook.live.com/mail/',
            'hotmail.com': 'https://outlook.live.com/mail/',
            'icloud.com': 'https://www.icloud.com/mail/'
        };
        if (inbox[domain]) {
            const link = el('a', 'Открыть почту');
            Object.assign(link, {
                href: inbox[domain],
                target: '_blank',
                rel: 'noopener noreferrer',
                className: 'auth-back'
            });
        }
    }
    function mailTools(address, change) {
        openMailbox(address);
        el('p', 'Не пришло письмо? Проверь папку „Спам“.');
        resend();
        button('Изменить электронную почту', change);
    }
    const registerLink = () => button('Уже есть аккаунт? Войти', () => show('login'));
    const loginLink = () => button('Нет аккаунта? Зарегистрироваться', () => show('name'));
    const backLogin = () => show('loginPassword');
    const changeMail = () => {
        draft.targetEmail ??= mailRecord(auth.currentUser).target || auth.currentUser.email;
        show('change');
    };
    const pages = {
        name: [
            1,
            4,
            'Как тебя зовут?',
            'Это имя будет отображаться в твоём профиле.',
            'Продолжить',
            () => showHero(),
            () => field('name', 'Имя', 'text', 'Введи своё имя', 'nickname'),
            () => show('email'),
            registerLink
        ],
        email: [
            2,
            4,
            'Укажи свою почту',
            'Она понадобится для входа в аккаунт и восстановления пароля.',
            'Продолжить',
            () => show('name'),
            emailInput,
            () => {
                emailValue();
                if (!navigator.onLine) throw new Error(network);
                show('password');
            },
            registerLink
        ],
        password: [
            3,
            4,
            'Создай пароль',
            'Придумай надёжный пароль для защиты своего аккаунта.',
            'Создать аккаунт',
            () => show('email'),
            () => {
                field('signupPassword', 'Пароль', 'password', 'Введи пароль', 'new-password');
                requirements();
                consent();
            },
            signup
        ],
        exists: [
            2,
            4,
            'Аккаунт уже существует',
            'С этой электронной почтой уже связан аккаунт SportApp. Войди в него или используй другую почту.',
            'Войти в аккаунт',
            () => show('email'),
            null,
            () => show('login'),
            () => button('Использовать другую почту', () => show('email'))
        ],
        verify: [
            4,
            4,
            'Подтверди почту',
            '',
            'Я подтвердил почту',
            changeMail,
            () => {
                const user = auth.currentUser,
                    record = mailRecord(user);
                if (record.sent) el('p', 'Мы отправили письмо со ссылкой для подтверждения на адрес:');
                el('strong', record.target || user.email);
                if (record.sent) el('p', 'Перейди по ссылке в письме, чтобы завершить регистрацию.');
            },
            checkVerified,
            () => {
                mailTools(mailRecord(auth.currentUser).target || auth.currentUser.email, changeMail);
                button('Вернуться на экран входа', () => run(leaveVerification));
            }
        ],
        change: [
            4,
            4,
            'Изменить электронную почту',
            '',
            'Отправить письмо',
            () => show('verify'),
            () => {
                emailInput('targetEmail');
                if (draft.reauth)
                    field('reauthPassword', 'Пароль', 'password', 'Введи свой пароль', 'current-password');
            },
            changeEmail
        ],
        login: [
            1,
            2,
            'С возвращением!',
            'Введи электронную почту, чтобы войти в свой аккаунт.',
            'Продолжить',
            () => showHero(),
            emailInput,
            () => {
                emailValue();
                show('loginPassword');
            },
            loginLink
        ],
        loginPassword: [
            2,
            2,
            'Введи пароль',
            'Войди в свой аккаунт SportApp.',
            'Войти',
            () => show('login'),
            () => {
                el('span', 'Электронная почта');
                el('strong', draft.email);
                button('Изменить', () => show('login'));
                field('loginPassword', 'Пароль', 'password', 'Введи свой пароль', 'current-password');
                button('Забыли пароль?', () => show('reset'));
            },
            login
        ],
        missing: [
            1,
            2,
            'Аккаунт не найден',
            'Аккаунт с этой электронной почтой не найден. Создай новый аккаунт или проверь правильность адреса.',
            'Создать аккаунт',
            () => show('login'),
            null,
            () => show('name'),
            () => button('Изменить почту', () => show('login'))
        ],
        reset: [
            1,
            2,
            'Забыли пароль?',
            'Укажи электронную почту своего аккаунта. Мы отправим ссылку для создания нового пароля.',
            'Отправить письмо',
            backLogin,
            emailInput,
            async () => {
                emailValue();
                await resetEmail();
                show('resetSent');
            },
            () => button('Вернуться ко входу', backLogin)
        ],
        resetSent: [
            2,
            2,
            'Проверь почту',
            'Если аккаунт с этой почтой существует, мы отправили ссылку для восстановления пароля на адрес:',
            'Вернуться ко входу',
            () => show('reset'),
            () => {
                el('strong', draft.email);
                el('p', 'Перейди по ссылке в письме и создай новый пароль.');
                openMailbox(draft.email);
            },
            backLogin,
            () => {
                el('p', 'Не пришло письмо? Проверь папку „Спам“.');
                resend();
                button('Изменить электронную почту', () => show('reset'));
            }
        ],
        resetNew: [
            0,
            0,
            'Создай новый пароль',
            'Придумай новый пароль для своего аккаунта.',
            'Сохранить пароль',
            null,
            () => {
                field('newPassword', 'Новый пароль', 'password', 'Введи новый пароль', 'new-password');
                requirements();
            },
            async () => {
                await auth.confirmPasswordReset(code, draft.newPassword);
                delete draft.newPassword;
                clearLink();
                show('resetDone');
            }
        ],
        resetDone: [
            0,
            0,
            'Пароль изменён',
            'Теперь ты можешь войти в свой аккаунт с новым паролем.',
            'Войти в аккаунт',
            null,
            null,
            linkLogin
        ],
        linkError: [
            0,
            0,
            'Проверь почту',
            '',
            'Отправить письмо повторно',
            null,
            null,
            async () => {
                const reset = linkMode === 'resetPassword';
                clearLink();
                handlingLink = false;
                if (reset) show('reset');
                else if (auth.currentUser && !auth.currentUser.emailVerified) show('verify');
                else await linkLogin();
            }
        ],
        retryLink: [0, 0, 'Проверь почту', network, 'Продолжить', null, null, handleLink],
        retry: [
            0,
            0,
            'SportApp',
            '',
            'Продолжить',
            null,
            null,
            () => initializeAccount(auth.currentUser),
            () => button('Выйти из аккаунта', () => run(leaveVerification))
        ]
    };
    function show(key, message = '') {
        clearInterval(timer);
        screen = key;
        switchToPage('page-login');
        const [step, total, title, description, label, previous, fields, , footer] = pages[key];
        document.getElementById('authTitle').textContent = title;
        document.getElementById('authDescription').textContent = description;
        document.getElementById('authNumber').textContent = total ? step + '/' + total : '';
        const bars = document.getElementById('authProgress');
        bars.replaceChildren();
        for (let i = 0; i < total; i++)
            el('span', '', bars).className = 'step-dot' + (i < step ? ' active' : '');
        back.hidden = !previous;
        back.onclick = () => {
            if (!busy) previous();
        };
        content.replaceChildren();
        const foot = document.getElementById('authFooter');
        foot.replaceChildren();
        fields?.();
        submit.textContent = label;
        if (footer) {
            const count = content.children.length;
            footer();
            while (content.children.length > count) foot.append(content.children[count]);
        }
        status.textContent = message;
        validate();
        document.getElementById('authTitle').focus({ preventScroll: true });
    }
    function errorText(error) {
        if (!error.code) return error.message || network;
        if (error.code === 'auth/network-request-failed' || error.code === 'unavailable') return network;
        if (['auth/expired-action-code', 'auth/invalid-action-code'].includes(error.code)) return expired;
        if (error.code === 'auth/invalid-email') return 'Введи корректный адрес электронной почты.';
        if (screen === 'loginPassword') {
            if (error.code === 'auth/too-many-requests')
                return 'Слишком много попыток входа. Попробуй позже.';
            if (
                ['auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/wrong-password'].includes(
                    error.code
                )
            )
                return 'Неверная почта или пароль. Попробуй ещё раз.';
            return 'Не удалось войти. Попробуй ещё раз.';
        }
        if (['verify', 'reset', 'resetSent', 'change'].includes(screen)) return failedMail;
        return 'Не удалось выполнить запрос. Попробуй ещё раз.';
    }
    async function run(fn) {
        if (busy) return;
        busy = true;
        const before = screen;
        root.inert = true;
        back.disabled = true;
        if (screen === 'password') submit.textContent = 'Создаём аккаунт…';
        if (screen === 'loginPassword') submit.textContent = 'Входим…';
        validate();
        try {
            await fn();
        } catch (error) {
            if (error.code === 'auth/user-not-found' && before === 'loginPassword') show('missing');
            else if (['auth/invalid-action-code', 'auth/expired-action-code'].includes(error.code))
                show('linkError', expired);
            else status.textContent = errorText(error);
        } finally {
            busy = false;
            root.inert = false;
            back.disabled = false;
            if (pages[screen]) {
                submit.textContent = pages[screen][4];
                validate();
            }
        }
    }
    root.onsubmit = (event) => {
        event.preventDefault();
        if (!submit.disabled) run(pages[screen][7]);
    };
    async function signup() {
        changing = true;
        try {
            const { user } = await auth.createUserWithEmailAndPassword(draft.email, draft.signupPassword);
            delete draft.signupPassword;
            localStorage.setItem('sportapp.new.' + user.uid, draft.name.trim());
            show('verify');
            await persistSignup(user);
            await sendVerification(false);
        } catch (error) {
            if (error.code === 'auth/email-already-in-use') show('exists');
            else throw error;
        } finally {
            changing = false;
        }
    }
    async function persistSignup(user) {
        const key = 'sportapp.new.' + user.uid;
        const name = localStorage.getItem(key);
        if (!name) return;
        await FirstRun.register(user, name);
        await user.updateProfile({ displayName: name });
        localStorage.removeItem(key);
    }
    async function sendVerification(repeated) {
        const user = auth.currentUser;
        await persistSignup(user);
        const record = mailRecord(user);
        if (record.target) await user.verifyBeforeUpdateEmail(record.target);
        else await user.sendEmailVerification();
        localStorage.setItem(mailKey(user), JSON.stringify({ ...record, sent: Date.now() }));
        show('verify', repeated ? 'Письмо отправлено повторно.' : '');
    }
    async function checkVerified() {
        const user = auth.currentUser;
        const target = mailRecord(user).target;
        try {
            await user.reload();
        } catch (error) {
            if (!target || !['auth/user-token-expired', 'auth/invalid-user-token'].includes(error.code))
                throw error;
            pendingLoginEmail = target;
            await auth.signOut();
            draft.email = target;
            show('login');
            return;
        }
        if (!user.emailVerified) throw new Error('Почта ещё не подтверждена. Перейди по ссылке в письме.');
        await user.getIdToken(true);
        await persistSignup(user);
        localStorage.removeItem(mailKey(user));
        explicitLogin = true;
        await initializeAccount(user);
    }
    async function changeEmail() {
        const user = auth.currentUser,
            target = emailValue('targetEmail');
        if (draft.reauth) {
            await user.reauthenticateWithCredential(
                firebase.auth.EmailAuthProvider.credential(user.email, draft.reauthPassword || '')
            );
            delete draft.reauthPassword;
        }
        try {
            await persistSignup(user);
            if (target === user.email) await user.sendEmailVerification();
            else await user.verifyBeforeUpdateEmail(target);
        } catch (error) {
            if (error.code !== 'auth/requires-recent-login') throw error;
            draft.reauth = true;
            show('change', 'Введи пароль для подтверждения.');
            return;
        }
        localStorage.setItem(
            mailKey(user),
            JSON.stringify({ target: target === user.email ? null : target, sent: Date.now() })
        );
        delete draft.reauth;
        show('verify');
    }
    async function login() {
        changing = true;
        explicitLogin = true;
        try {
            const result = await auth.signInWithEmailAndPassword(draft.email, draft.loginPassword);
            delete draft.loginPassword;
            await initializeAccount(result.user);
        } catch (error) {
            explicitLogin = false;
            throw error;
        } finally {
            changing = false;
        }
    }
    async function resetEmail() {
        const previous = Number(sessionStorage.getItem('sportapp.reset.' + draft.email)) || 0;
        if (Date.now() - previous < 60000) return;
        try {
            await auth.sendPasswordResetEmail(draft.email);
        } catch (error) {
            if (error.code !== 'auth/user-not-found') throw error;
        }
        sessionStorage.setItem('sportapp.reset.' + draft.email, String(Date.now()));
    }
    async function leaveVerification() {
        pendingLoginEmail = auth.currentUser?.email || draft.email || '';
        await auth.signOut();
    }
    function clearLink() {
        const url = new URL(location.href);
        for (const key of ['mode', 'oobCode', 'apiKey', 'continueUrl', 'lang', 'tenantId'])
            url.searchParams.delete(key);
        history.replaceState(null, '', url);
        code = null;
    }
    async function linkLogin() {
        handlingLink = false;
        if (auth.currentUser) {
            pendingLoginEmail = draft.email || '';
            await auth.signOut();
        } else show('login');
    }
    async function handleLink() {
        try {
            if (!code) throw Object.assign(new Error(), { code: 'auth/invalid-action-code' });
            if (linkMode === 'resetPassword') {
                draft.email = await auth.verifyPasswordResetCode(code);
                show('resetNew');
            } else {
                if (!['verifyEmail', 'verifyAndChangeEmail', 'recoverEmail'].includes(linkMode))
                    throw Object.assign(new Error(), { code: 'auth/invalid-action-code' });
                const action = await auth.checkActionCode(code);
                const email = action.data.email;
                await auth.applyActionCode(code);
                clearLink();
                handlingLink = false;
                const user = auth.currentUser;
                if (user) {
                    try {
                        await user.reload();
                        await user.getIdToken(true);
                    } catch {
                        pendingLoginEmail = email;
                        await auth.signOut();
                        return;
                    }
                    if (user.email === email && user.emailVerified) {
                        await initializeAccount(user);
                        return;
                    }
                    pendingLoginEmail = email;
                    await auth.signOut();
                } else {
                    draft.email = email;
                    show('login');
                }
            }
        } catch (error) {
            show(error.code === 'auth/network-request-failed' ? 'retryLink' : 'linkError', errorText(error));
        }
    }
    function clear() {
        for (const key of Object.keys(draft)) delete draft[key];
        content.replaceChildren();
        clearInterval(timer);
    }
    return {
        show,
        clear,
        persistSignup,
        get changing() {
            return changing;
        },
        get handlingLink() {
            return handlingLink;
        },
        handleLink,
        takeLogin() {
            const value = explicitLogin;
            explicitLogin = false;
            return value;
        },
        signedOut() {
            clear();
            explicitLogin = false;
            if (pendingLoginEmail !== null) {
                draft.email = pendingLoginEmail;
                pendingLoginEmail = null;
                show('login');
            } else showHero();
        }
    };
})();
function showLogin() {
    AuthFlow.show('login');
}
function showRegister() {
    AuthFlow.show('name');
}
