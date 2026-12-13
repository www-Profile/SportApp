// Firebase Auth owns the session. Form drafts live only in this page's memory.
const AuthFlow = (() => {
    const auth = firebase.auth();
    auth.languageCode = 'ru';
    // Store event codes only. No account IDs, addresses, tokens or URLs.
    function recordSession(event) {
        try {
            const key = 'sportapp.sessionEvents';
            const previous = JSON.parse(localStorage.getItem(key) || '[]');
            const events = Array.isArray(previous) ? previous.slice(-19) : [];
            events.push({time: new Date().toISOString(), event});
            localStorage.setItem(key, JSON.stringify(events));
        } catch { /* Diagnostics must never block login. */ }
    }
    const persistenceReady = auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL)
        .catch(() => {
            recordSession('persistence-unavailable');
            console.warn('Не удалось включить постоянное хранение входа.');
        });
    let wasSignedIn = false;
    auth.onAuthStateChanged(user => {
        if (!user && wasSignedIn) recordSession('auth-session-ended');
        else if (!user && !wasSignedIn) recordSession('startup-no-session');
        else if (user) recordSession('session-active');
        wasSignedIn = Boolean(user);
    });
    const root = document.getElementById('authForm');
    const status = document.getElementById('authStatus');
    const back = document.getElementById('authBack');
    const submit = document.getElementById('authSubmit');
    const content = document.getElementById('authFields');
    const network = 'Проверьте подключение к интернету и попробуйте снова.';
    const failedMail = 'Не удалось отправить письмо. Попробуйте ещё раз.';
    const expired = 'Срок действия ссылки истёк. Запросите новое письмо.';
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
        input.setAttribute('aria-label', label);
        if (key === 'name') input.maxLength = 30;
        if (type === 'password') {
            const eye = button(
                '◉',
                () => {
                    const hide = input.type === 'text';
                    input.type = hide ? 'password' : 'text';
                    eye.setAttribute('aria-label', hide ? 'Показать пароль' : 'Скрыть пароль');
                    eye.setAttribute('aria-pressed', String(!hide));
                    eye.firstElementChild.className = hide ? 'fa-regular fa-eye' : 'fa-regular fa-eye-slash';
                },
                row
            );
            eye.setAttribute('aria-label', 'Показать пароль');
            eye.setAttribute('aria-pressed', 'false');
            eye.innerHTML = '<i aria-hidden="true" class="fa-regular fa-eye"></i>';
        }
        if (key === 'signupPassword' || key === 'newPassword') {
            input.onblur = () => {
                if (input.value && !checks(input.value).every(Boolean))
                    status.textContent = 'Используйте минимум 8 символов, включая букву и цифру.';
            };
        }
        input.oninput = () => {
            draft[key] = input.value;
            status.textContent = '';
            validate();
        };
        return input;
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
            throw new Error('Введите корректный адрес электронной почты.');
        }
        return (draft[key] = value);
    }
    function resend(parent) {
        const btn = button('Отправить письмо повторно', () =>
            run(async () => {
                if (deadline() + 60000 > Date.now()) return;
                if (screen === 'resetSent') await resetEmail();
                else await sendVerification(true);
                status.textContent = 'Письмо отправлено повторно.';
            }), parent
        );
        function tick() {
            const seconds = Math.max(0, Math.ceil((deadline() + 60000 - Date.now()) / 1000));
            btn.disabled = busy || seconds > 0;
            btn.textContent = 'Отправить письмо повторно' + (seconds ? ' (' + seconds + ')' : '');
        }
        tick();
        timer = setInterval(tick, 300);
    }
    function openMailbox(address, parent = content, label = 'Открыть почту') {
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
        if (Object.hasOwn(inbox, domain)) {
            const link = el('a', label, parent);
            Object.assign(link, {
                href: inbox[domain],
                target: '_blank',
                rel: 'noopener noreferrer',
                className: 'auth-back'
            });
        } else if (screen === 'verify') {
            button(label, () => {
                status.textContent = 'Откройте свой почтовый сервис и проверьте папки «Входящие» и «Спам».';
            }, parent);
        }
    }
    function mailTools(address, change) {
        openMailbox(address);
        const help = el('details');
        help.className = 'auth-mail-help';
        el('summary', 'Не пришло письмо?', help);
        el('p', 'Проверьте папку „Спам“.', help);
        resend(help);
        button('Изменить электронную почту', change, help);
    }
    function verificationTools(address) {
        const row = el('div');
        row.className = 'auth-verification-links';
        const help = el('div');
        help.id = 'authVerificationHelp';
        help.hidden = true;
        openMailbox(address, row);
        const toggle = button('Не пришло письмо?', () => {
            help.hidden = !help.hidden;
            toggle.setAttribute('aria-expanded', String(!help.hidden));
        }, row);
        toggle.setAttribute('aria-controls', help.id);
        toggle.setAttribute('aria-expanded', 'false');
        openMailbox(address, help, 'Проверьте папку «Спам»');
        resend(help);
        button('Вернуться на экран входа', () => run(leaveVerification), help);
    }
    const registerLink = () => button('Уже есть аккаунт? Войти', () => show('login'));
    const loginLink = () => button('Нет аккаунта? Зарегистрироваться', () => show('name'));
    const backLogin = () => show('loginPassword');
    const changeMail = () => {
        draft.targetEmail ??= mailRecord(auth.currentUser).target || auth.currentUser.email;
        show('change');
    };
    function showAddress(address, edit) {
        const row = el('div');
        row.className = 'auth-address';
        el('strong', address, row);
        if (edit) button('Изменить', edit, row);
    }
    const pages = {
        name: [
            1,
            4,
            'Как Вас зовут?',
            '',
            'Продолжить',
            () => showHero(),
            () => field('name', 'Имя', 'text', 'Введите своё имя', 'nickname'),
            () => show('email'),
            registerLink
        ],
        email: [
            2,
            4,
            'Укажите свою почту',
            '',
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
            'Создайте пароль',
            '',
            'Создать аккаунт',
            () => show('email'),
            () => {
                field('signupPassword', 'Пароль', 'password', 'Введите пароль', 'new-password');
                consent();
            },
            signup
        ],
        exists: [
            2,
            4,
            'Аккаунт уже существует',
            '',
            'Войти в аккаунт',
            () => show('email'),
            () => showAddress(draft.email),
            () => show('login'),
            () => button('Использовать другую почту', () => show('email'))
        ],
        verify: [
            4,
            4,
            'Подтвердите почту',
            '',
            'Я подтвердил почту',
            changeMail,
            () => {
                const user = auth.currentUser,
                    record = mailRecord(user);
                showAddress(record.target || user.email, changeMail);
            },
            checkVerified,
            () => verificationTools(mailRecord(auth.currentUser).target || auth.currentUser.email)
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
                    field('reauthPassword', 'Пароль', 'password', 'Введите свой пароль', 'current-password');
            },
            changeEmail
        ],
        login: [
            1,
            2,
            'С возвращением!',
            '',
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
            'Введите пароль',
            '',
            'Войти',
            () => show('login'),
            () => {
                showAddress(draft.email, () => show('login'));
                field('loginPassword', 'Пароль', 'password', 'Введите свой пароль', 'current-password');
            },
            login,
            () => button('Забыли пароль?', () => show('reset'))
        ],
        missing: [
            1,
            2,
            'Аккаунт не найден',
            '',
            'Создать аккаунт',
            () => show('login'),
            () => showAddress(draft.email),
            () => show('name'),
            () => button('Изменить почту', () => show('login'))
        ],
        reset: [
            1,
            2,
            'Забыли пароль?',
            'Отправим ссылку для смены пароля.',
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
            'Проверьте почту',
            'Если аккаунт существует, ссылка для смены пароля придёт на эту почту.',
            'Вернуться ко входу',
            () => show('reset'),
            () => showAddress(draft.email),
            backLogin,
            () => mailTools(draft.email, () => show('reset'))
        ],
        resetNew: [
            0,
            0,
            'Создайте новый пароль',
            '',
            'Сохранить пароль',
            null,
            () => {
                field('newPassword', 'Новый пароль', 'password', 'Введите новый пароль', 'new-password');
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
            '',
            'Войти в аккаунт',
            null,
            null,
            linkLogin
        ],
        linkError: [
            0,
            0,
            'Проверьте почту',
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
                else if (auth.currentUser) await initializeAccount(auth.currentUser);
                else await linkLogin();
            }
        ],
        retryLink: [0, 0, 'Проверьте почту', network, 'Продолжить', null, null, handleLink],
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
        if (error.code === 'auth/invalid-email') return 'Введите корректный адрес электронной почты.';
        if (screen === 'loginPassword') {
            if (error.code === 'auth/too-many-requests')
                return 'Слишком много попыток входа. Попробуйте позже.';
            if (
                ['auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/wrong-password'].includes(
                    error.code
                )
            )
                return 'Неверная почта или пароль. Попробуйте ещё раз.';
            return 'Не удалось войти. Попробуйте ещё раз.';
        }
        if (['verify', 'reset', 'resetSent', 'change'].includes(screen)) return failedMail;
        return 'Не удалось выполнить запрос. Попробуйте ещё раз.';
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
            await persistenceReady;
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
            recordSession('verification-token-invalid');
            pendingLoginEmail = target;
            await auth.signOut();
            draft.email = target;
            show('login');
            return;
        }
        if (!user.emailVerified) throw new Error('Почта ещё не подтверждена. Перейдите по ссылке в письме.');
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
            show('change', 'Введите пароль для подтверждения.');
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
            await persistenceReady;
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
        recordSession('user-left-auth-screen');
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
            recordSession('user-requested-link-login');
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
                    } catch (error) {
                        // The email code is consumed. Retry loading the account, not the code.
                        if (auth.currentUser?.uid !== user.uid) return;
                        recordSession('email-refresh-failed');
                        show('retry', errorText(error));
                        return;
                    }
                    if (auth.currentUser?.uid !== user.uid) return;
                    // A link for another account must not terminate the active one.
                    await initializeAccount(user);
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
        recordSession,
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

