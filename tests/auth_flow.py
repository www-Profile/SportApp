from playwright.sync_api import sync_playwright, expect
from pathlib import Path
from urllib.parse import urlparse, urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from datetime import datetime, timezone, timedelta
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
import os, uuid, json, urllib.request

BASE = "http://127.0.0.1:8123/"
EMU = "http://127.0.0.1:9099"
PROJECT = "demo-sportapp"
PASS = "Тестpass123"
modules = Path(os.environ.get("SPORTAPP_TEST_NODE_MODULES", "node_modules")).resolve()
sdk = modules / "firebase"


def launch(pw):
    return pw.chromium.launch(
        executable_path=os.environ.get("PLAYWRIGHT_CHROMIUM_EXECUTABLE"),
        args=["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
    )


def make_context(browser, dark=False, width=390):
    c = browser.new_context(
        viewport={"width": width, "height": 750},
        color_scheme="dark" if dark else "light",
        service_workers="block",
        locale="ru-RU",
    )

    def route(r):
        u = urlparse(r.request.url)
        if u.netloc == "www.gstatic.com" and u.path.endswith(".js"):
            return r.fulfill(
                path=sdk / u.path.split("/")[-1], content_type="application/javascript"
            )
        if u.netloc == "cdn.jsdelivr.net" and "Sortable" in u.path:
            return r.fulfill(
                path=modules / "sortablejs/Sortable.min.js",
                content_type="application/javascript",
            )
        if u.netloc == "127.0.0.1:8123" and u.path == "/firebase-config.js":
            return r.fulfill(
                body="""firebase.initializeApp({apiKey:'demo',projectId:'demo-sportapp',authDomain:'localhost',appId:'demo'});firebase.auth().useEmulator('http://127.0.0.1:9099',{disableWarnings:true});firebase.firestore().useEmulator('127.0.0.1',8080);""",
                content_type="application/javascript",
            )
        if u.hostname not in ["127.0.0.1", "localhost"]:
            return r.abort()
        return r.continue_()

    c.route("**/*", route)
    return c


def new_page(c, url=BASE):
    p = c.new_page()
    p.set_default_timeout(12000)
    p.on("pageerror", lambda e: print("PAGE ERROR", str(e), flush=True))
    p.goto(url, wait_until="domcontentloaded")
    return p


def bt(p, text):
    return p.get_by_role("button", name=text, exact=True)


def click(p, text):
    bt(p, text).click()


def title(p, text):
    expect(p.get_by_role("heading", name=text, exact=True).first).to_be_visible(
        timeout=18000
    )


def code_for(email, kind=None):
    j = json.load(
        urllib.request.urlopen(EMU + "/emulator/v1/projects/" + PROJECT + "/oobCodes")
    )
    return next(
        x["oobCode"]
        for x in reversed(j["oobCodes"])
        if x["email"] == email and (not kind or x["requestType"] == kind)
    )


def signup(p, email):
    click(p, "Зарегистрироваться")
    title(p, "Как тебя зовут?")
    assert bt(p, "Продолжить").is_disabled()
    p.get_by_placeholder("Введи своё имя").fill("Матвей")
    click(p, "Продолжить")
    p.get_by_placeholder("example@mail.com").fill("invalid")
    click(p, "Продолжить")
    expect(p.locator("#authStatus")).to_have_text(
        "Введи корректный адрес электронной почты."
    )
    p.get_by_placeholder("example@mail.com").fill(email)
    click(p, "Продолжить")
    p.get_by_placeholder("Введи пароль").fill("abc")
    assert bt(p, "Создать аккаунт").is_disabled()
    p.get_by_placeholder("Введи пароль").fill(PASS)
    p.get_by_role("checkbox").check()
    click(p, "Показать пароль")
    assert p.locator("[name=signupPassword]").get_attribute("type") == "text"
    click(p, "Назад")
    assert p.get_by_placeholder("example@mail.com").input_value() == email
    click(p, "Продолжить")
    assert p.get_by_placeholder("Введи пароль").input_value() == PASS
    click(p, "Создать аккаунт")
    title(p, "Подтверди почту")
    expect(
        p.get_by_text("Для подтверждения перейди по ссылке в письме.")
    ).to_be_visible()
    click(p, "Я подтвердил почту")
    expect(p.locator("#authStatus")).to_contain_text("Почта ещё не подтверждена")
    assert (
        p.locator("#authFooter button")
        .filter(has_text="Отправить письмо повторно")
        .is_disabled()
    )
    p.reload(wait_until="domcontentloaded")
    title(p, "Подтверди почту")
    print(
        "PASS signup validation, navigation, server confirmation, resend timer, reload",
        flush=True,
    )


def apply(c, email, mode="verifyEmail", kind="VERIFY_EMAIL"):
    link = new_page(
        c, BASE + "?" + urlencode({"mode": mode, "oobCode": code_for(email, kind)})
    )
    link.wait_for_function("!location.search.includes('oobCode')")
    return link


def brief(p):
    print(
        p.locator(".page-active").first.get_attribute("id"),
        p.locator("#authStatus").text_content(),
        p.locator("#firstRun").inner_text()[:250],
        flush=True,
    )


def verify(c, p, email):
    # Simulate opening the email in a separate browser without the SportApp session.
    other = make_context(c.browser)
    link = apply(other, email)
    title(link, "С возвращением!")
    other.close()
    click(p, "Я подтвердил почту")
    title(p, "Добро пожаловать, Матвей!")
    assert p.locator("#page-workouts").is_visible()


def first(p, skip=False, early=False):
    click(p, "Начнём")
    click(p, "Не сейчас" if skip else "Настроить профиль")
    if not skip:
        click(p, "Мужской")
        click(p, "Продолжить")
        click(p, "Гантели")
        click(p, "Турник")
        expect(p.get_by_text("Выбрано: 2")).to_be_visible()
        p.get_by_role("button", name="Без инвентаря").click()
        expect(p.get_by_text("Выбрано: 1")).to_be_visible()
        click(p, "Гантели")
        click(p, "Продолжить")
        p.get_by_placeholder("Укажи рост").fill("182")
        click(p, "Сохранить и продолжить")
    title(p, "Познакомимся со SportApp?")
    if early:
        click(p, "Пройти обучение")
        click(p, "Завершить обучение")
    else:
        click(p, "Начать самостоятельно")
    title(p, "Тренируйся безопасно")
    p.keyboard.press("Escape")
    assert p.locator("#firstRun").is_visible()
    p.reload(wait_until="domcontentloaded")
    title(p, "Тренируйся безопасно")
    assert (
        p.locator("#firstRun")
        .get_by_role("button", name="Продолжить", exact=True)
        .is_disabled()
    )
    p.locator("#firstRun input[type=checkbox]").check()
    p.locator("#firstRun").get_by_role("button", name="Продолжить", exact=True).click()
    expect(p.locator("#firstRun")).not_to_be_visible()
    p.reload(wait_until="domcontentloaded")
    expect(p.locator("#page-workouts")).to_be_visible(timeout=18000)
    assert not p.locator("#firstRun").is_visible()
    print("PASS onboarding, tutorial/skip, mandatory rules and refresh", flush=True)


def login(p, email, pw):
    click(p, "Войти")
    p.get_by_placeholder("example@mail.com").fill(email)
    click(p, "Продолжить")
    p.get_by_placeholder("Введи свой пароль").fill(pw)
    click(p, "Войти")


def run():
    with sync_playwright() as pw:
        b = launch(pw)
        c = make_context(b)
        p = new_page(c)
        email = "mat-" + uuid.uuid4().hex[:8] + "@example.com"
        try:
            signup(p, email)
            verify(c, p, email)
            first(p, early=True)
            p.evaluate("firebase.auth().signOut()")
            login(p, email, PASS)
            title(p, "С возвращением, Матвей!")
            click(p, "Продолжить")
            expect(p.locator("#firstRun")).not_to_be_visible()
            print("PASS repeat login", flush=True)
            p.evaluate("firebase.auth().signOut()")
            click(p, "Войти")
            p.get_by_placeholder("example@mail.com").fill(email)
            click(p, "Продолжить")
            click(p, "Забыли пароль?")
            click(p, "Отправить письмо")
            title(p, "Проверь почту")
            code = code_for(email, "PASSWORD_RESET")
            reset = new_page(c, BASE + "?mode=resetPassword&oobCode=" + code)
            title(reset, "Создай новый пароль")
            reset.get_by_placeholder("Введи новый пароль").fill("Newpass123")
            click(reset, "Сохранить пароль")
            title(reset, "Пароль изменён")
            click(reset, "Войти в аккаунт")
            click(reset, "Продолжить")
            reset.get_by_placeholder("Введи свой пароль").fill("Newpass123")
            click(reset, "Войти")
            title(reset, "С возвращением, Матвей!")
            print("PASS password reset and login with new password", flush=True)
        except Exception:
            brief(p)
            raise
        finally:
            b.close()


def req(url, body=None, token=None, method=None):
    data = None if body is None else json.dumps(body).encode()
    return json.load(
        urlopen(
            Request(
                url,
                data,
                {
                    "Content-Type": "application/json",
                    **({"Authorization": "Bearer " + token} if token else {}),
                },
                method=method,
            )
        )
    )


def doc(path, fields):
    vals = {}
    for k, v in fields.items():
        if isinstance(v, bool):
            val = {"booleanValue": v}
        elif isinstance(v, int):
            val = {"integerValue": str(v)}
        elif isinstance(v, datetime):
            val = {"timestampValue": v.isoformat()}
        else:
            val = {"stringValue": v}
        vals[k] = val
    return req(
        "http://127.0.0.1:8080/v1/projects/demo-sportapp/databases/(default)/documents/"
        + path,
        {"fields": vals},
        "owner",
        "PATCH",
    )


def getdoc(path, token="owner"):
    return req(
        "http://127.0.0.1:8080/v1/projects/demo-sportapp/databases/(default)/documents/"
        + path,
        token=token,
    )


def denied(path, token):
    try:
        getdoc(path, token)
    except HTTPError as e:
        assert e.code in (401, 403)
        return
    raise AssertionError("unexpected access " + path)


def staff(email):
    r = req(
        EMU + "/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo",
        {"email": email, "password": PASS, "returnSecureToken": True},
    )
    uid = r["localId"]
    req(
        EMU + "/identitytoolkit.googleapis.com/v1/accounts:update?key=demo",
        {"localId": uid, "emailVerified": True},
        "owner",
    )
    return uid


def accept(p, updated=False):
    p.locator("#firstRun input[type=checkbox]").check()
    p.locator("#firstRun").get_by_role(
        "button", name="Принять и продолжить" if updated else "Продолжить", exact=True
    ).click()
    expect(p.locator("#firstRun")).not_to_be_visible()


def run_extra():
    with sync_playwright() as pw:
        b = launch(pw)
        c = make_context(b, True, 320)
        p = new_page(c)
        email = "other@example.com"
        signup(p, email)
        unverified = p.evaluate("firebase.auth().currentUser.getIdToken()")
        uid = p.evaluate("firebase.auth().currentUser.uid")
        denied("users/" + uid, unverified)
        p.locator(".auth-mail-help summary").click()
        click(p, "Изменить электронную почту")
        p.locator("[name=targetEmail]").fill("changed@example.com")
        click(p, "Отправить письмо")
        expect(p.locator("#authFields strong")).to_have_text("changed@example.com")
        codes = json.load(
            urlopen(EMU + "/emulator/v1/projects/" + PROJECT + "/oobCodes")
        )["oobCodes"]

        change = next(x for x in reversed(codes) if "CHANGE" in x["requestType"])
        other = make_context(b)
        l = new_page(
            other, BASE + "?mode=verifyAndChangeEmail&oobCode=" + change["oobCode"]
        )
        title(l, "С возвращением!")
        other.close()
        # Firebase may invalidate the old session after a verified address change.
        click(p, "Я подтвердил почту")
        p.wait_for_timeout(900)
        if not p.locator("#firstRun").is_visible():
            if not bt(p, "Вернуться на экран входа").is_visible():
                if not p.get_by_role(
                    "heading", name="С возвращением!", exact=True
                ).is_visible():
                    click(p, "Войти")
            else:
                click(p, "Вернуться на экран входа")
            p.get_by_placeholder("example@mail.com").fill("changed@example.com")
            click(p, "Продолжить")
            p.get_by_placeholder("Введи свой пароль").fill(PASS)
            click(p, "Войти")
        title(p, "Добро пожаловать, Матвей!")
        assert p.evaluate("firebase.auth().currentUser.uid") == uid
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert p.locator("body").evaluate(
            "e => e.classList.contains('theme-dark-mode')"
        )
        first(p, skip=True)
        other_token = p.evaluate("firebase.auth().currentUser.getIdToken()")
        p.evaluate("firebase.auth().signOut()")
        # Existing verified account, public profile and history predate onboarding.
        email = "legacy@example.com"
        legacy = staff(email)
        doc(
            "users/" + legacy,
            {
                "displayName": "Ирина",
                "premium": True,
                "totalXp": 321,
                "lastSeenAt": datetime.now(timezone.utc) - timedelta(days=6),
            },
        )
        doc(
            "workouts/real",
            {
                "userId": legacy,
                "date": "2024-01-02",
                "icon": "crossfit",
                "durationSeconds": 90,
            },
        )
        doc(
            "workouts/single",
            {
                "userId": legacy,
                "date": "2024-01-02",
                "icon": "crossfit",
                "isSingle": True,
            },
        )
        doc(
            "workouts/warmup",
            {"userId": legacy, "date": "2024-01-02", "icon": "charging"},
        )
        doc(
            "measurements/previous",
            {"userId": legacy, "date": "2024-01-02", "height": 177},
        )
        login(p, email, PASS)
        title(p, "Давно не виделись!")
        expect(p.locator("#firstRun")).to_contain_text("321 XP")
        expect(p.locator("#firstRun")).to_contain_text("Тренировок: 1")
        click(p, "Закрыть")
        title(p, "Тренируйся безопасно")
        accept(p)
        assert getdoc("users/" + legacy)["fields"]["premium"]["booleanValue"]
        assert getdoc("users/" + legacy)["fields"]["totalXp"]["integerValue"] == "321"
        token = p.evaluate("firebase.auth().currentUser.getIdToken()")
        denied("accountOnboarding/" + uid, token)
        own = getdoc("measurements/previous", token)
        assert own["fields"]["height"]["integerValue"] == "177"
        denied("measurements/previous", other_token)
        denied("measurements/previous", None)
        denied("accountOnboarding/" + uid, None)
        p.evaluate("window.navigateTo('profile')")
        expect(p.locator("#profileReminder")).to_contain_text("20%")
        p.evaluate(
            'CHANGELOG.markSeen(); if (document.querySelector("#changelogModal.modal-overlay-visible")) closeChangelogModal()'
        )
        click(p, "Скрыть навсегда")
        expect(p.locator("#profileReminder")).not_to_be_visible()
        p.reload(wait_until="domcontentloaded")
        expect(p.locator("#page-workouts")).to_be_visible(timeout=18000)
        p.evaluate("window.navigateTo('profile')")
        assert p.locator("#profileReminder").is_hidden()
        p.evaluate("firebase.auth().signOut()")
        doc(
            "accountOnboarding/" + legacy,
            {
                "stage": "done",
                "rulesVersion": "previous",
                "acceptedAt": datetime.now(timezone.utc),
            },
        )
        login(p, email, PASS)
        title(p, "С возвращением, Ирина!")
        click(p, "Продолжить")
        title(p, "Мы обновили правила")
        click(p, "Ознакомиться с правилами")
        accept(p, True)
        for days, heading in [
            (1, "Рады снова видеть тебя!"),
            (3, "Рады снова видеть тебя!"),
            (7, "Давно не виделись!"),
            (8, "Ирина, с возвращением!"),
            (30, "Ирина, с возвращением!"),
            (31, "Как давно мы не виделись!"),
        ]:
            p.evaluate("firebase.auth().signOut()")
            doc(
                "users/" + legacy,
                {
                    "displayName": "Ирина",
                    "premium": True,
                    "totalXp": 321,
                    "lastSeenAt": datetime.now(timezone.utc)
                    - timedelta(days=days, minutes=1),
                },
            )
            login(p, email, PASS)
            title(p, heading)
            click(p, "Продолжить")
        p.evaluate("firebase.auth().signOut()")
        bad = new_page(c, BASE + "?mode=resetPassword&oobCode=expired-example")
        expect(bad.locator("#authStatus")).to_have_text(
            "Срок действия ссылки истёк. Запроси новое письмо."
        )
        print(
            "PASS dark mobile, verified email change same UID, skip all, legacy data + XP, privacy, hidden reminder, rules update, invalid link",
            flush=True,
        )
        b.close()


def test_errors():
    with sync_playwright() as pw:
        b = launch(pw)
        c = make_context(b, width=1280)
        p = new_page(c)
        mail = "fail@example.com"
        click(p, "Зарегистрироваться")
        p.get_by_placeholder("Введи своё имя").fill("Матвей")
        click(p, "Продолжить")
        p.get_by_placeholder("example@mail.com").fill(mail)
        click(p, "Продолжить")
        p.get_by_placeholder("Введи пароль").fill(PASS)
        p.locator("#authFields a").first.click()
        expect(p.locator("#termsModal")).to_be_visible()
        p.locator("#termsModal button").click()
        expect(p.locator("#termsModal")).not_to_be_visible()
        assert p.get_by_placeholder("Введи пароль").input_value() == PASS
        p.get_by_role("checkbox").check()
        blocked = "**/*accounts:sendOobCode*"
        p.route(
            blocked,
            lambda r: r.fulfill(
                status=503,
                content_type="application/json",
                body='{"error":{"message":"UNAVAILABLE"}}',
            ),
        )
        recorded = []
        p.on("request", lambda r: recorded.append(r.url))
        p.locator("#authSubmit").evaluate("(b)=>{b.click(); b.click()}")
        title(p, "Подтверди почту")
        expect(p.locator("#authStatus")).to_have_text(
            "Не удалось отправить письмо. Попробуй ещё раз."
        )
        assert "Для подтверждения перейди" not in p.locator("#authForm").inner_text()
        assert sum("accounts:signUp?" in u for u in recorded) == 1
        p.unroute(blocked)
        click(p, "Отправить письмо повторно")
        expect(p.locator("#authStatus")).to_have_text("Письмо отправлено повторно.")
        click(p, "Вернуться на экран входа")
        title(p, "С возвращением!")
        assert p.get_by_placeholder("example@mail.com").input_value() == mail
        click(p, "Нет аккаунта? Зарегистрироваться")
        p.get_by_placeholder("Введи своё имя").fill("Матвей")
        click(p, "Продолжить")
        assert p.get_by_placeholder("example@mail.com").input_value() == mail
        click(p, "Продолжить")
        p.get_by_placeholder("Введи пароль").fill(PASS)
        p.get_by_role("checkbox").check()
        click(p, "Создать аккаунт")
        title(p, "Аккаунт уже существует")
        click(p, "Войти в аккаунт")
        click(p, "Продолжить")
        p.get_by_placeholder("Введи свой пароль").fill("wrong123")
        click(p, "Войти")
        expect(p.locator("#authStatus")).to_have_text(
            "Неверная почта или пароль. Попробуй ещё раз."
        )
        sign = "**/*accounts:signInWithPassword*"
        p.route(sign, lambda r: r.abort("internetdisconnected"))
        click(p, "Войти")
        expect(p.locator("#authStatus")).to_have_text(
            "Проверь подключение к интернету и попробуй снова."
        )
        p.unroute(sign)
        p.route(
            sign,
            lambda r: r.fulfill(
                status=400,
                content_type="application/json",
                body='{"error":{"message":"TOO_MANY_ATTEMPTS_TRY_LATER"}}',
            ),
        )
        click(p, "Войти")
        expect(p.locator("#authStatus")).to_have_text(
            "Слишком много попыток входа. Попробуй позже."
        )
        p.unroute(sign)
        p.get_by_placeholder("Введи свой пароль").fill(PASS)
        click(p, "Войти")
        title(p, "Подтверди почту")
        verify(c, p, mail)
        click(p, "Начнём")
        click(p, "Настроить профиль")
        click(p, "Пропустить")
        click(p, "Пропустить")
        p.get_by_placeholder("Укажи вес").fill("71.5")
        p.reload(wait_until="domcontentloaded")
        title(p, "Твои параметры")
        assert p.get_by_placeholder("Укажи вес").input_value() == "71.5"
        click(p, "Закрыть")
        click(p, "Пройти обучение")
        for i in range(7):
            tip = p.locator("#tutorialTooltip.tutorial-tooltip-active")
            expect(tip).to_be_visible(timeout=12000)
            tip.locator("button.btn-primary").click()
            expect(tip).not_to_be_visible()
        title(p, "Тренируйся безопасно")
        assert p.evaluate("getAllExercises().length === EXERCISES_CATALOG.length")
        click(p, "Выйти из аккаунта")
        title(p, "SportApp")
        login(p, mail, PASS)
        title(p, "Тренируйся безопасно")
        p.locator("#firstRun input[type=checkbox]").check()
        p.locator("#firstRun .btn-primary").click()
        expect(p.locator("#firstRun")).not_to_be_visible()
        assert PASS not in p.evaluate(
            "JSON.stringify({...localStorage,...sessionStorage})"
        )
        print(
            "PASS failed letter/retry, duplicate submission, known account, network/throttling, partial draft reload, complete tutorial, rules logout/re-entry",
            flush=True,
        )
        b.close()


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]

    class QuietHandler(SimpleHTTPRequestHandler):
        def log_message(self, format, *args):
            pass

    with ThreadingHTTPServer(
        ("127.0.0.1", 8123), partial(QuietHandler, directory=str(root))
    ) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            run()
            run_extra()
            test_errors()
        finally:
            server.shutdown()
