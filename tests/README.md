# Проверка авторизации SportApp

Браузерный тест запускает локальную копию SportApp, создаёт аккаунты в эмуляторе Auth и проверяет правила в эмуляторе Firestore. Фикстуры используют проект `demo-sportapp`. Запускайте с пустыми эмуляторами. Тест использует порты 8123, 9099 и 8080.

Для запуска нужны Python с Playwright и Chromium, Java для эмулятора Firestore, Firebase CLI и локальные копии тех же версий Firebase JS SDK и Sortable, что используются на сайте. Один вариант установки из корня репозитория:

```sh
python -m pip install playwright
python -m playwright install chromium
npm install --prefix /tmp/sportapp-auth-test firebase-tools@13.35.1 firebase@10.7.1 sortablejs@1.15.0
SPORTAPP_TEST_NODE_MODULES=/tmp/sportapp-auth-test/node_modules \
  /tmp/sportapp-auth-test/node_modules/.bin/firebase emulators:exec \
  --only auth,firestore --project demo-sportapp "python tests/auth_flow.py"
```

Переменная `PLAYWRIGHT_CHROMIUM_EXECUTABLE` позволяет использовать установленный Chromium. Тест подменяет конфигурацию Firebase и доставляет коды из локального почтового ящика эмулятора. Проверку доставки настоящих писем выполняют после настройки шаблонов рабочего проекта.

## Выпуск

Опубликуйте `firestore.rules` в проекте `sportapp-f3e54` перед переключением сайта на новую версию. Клиенту нужен доступ владельца к документу `accountOnboarding/{uid}`. Правила для профилей, тренировок и совместных функций основаны на действующих правилах проекта. Для данных приложения требуется подтверждённая почта. Прежняя очередь удаления неподтверждённых аккаунтов больше не даёт прав удалять чужие данные.

```sh
firebase deploy --only firestore:rules --project sportapp-f3e54
```

После публикации клиента установите пользовательский обработчик действий в **Firebase Authentication → Templates → Customize action URL**. Адрес обработчика — `https://www-profile.github.io/SportApp/`. Проверьте шаблоны подтверждения, изменения почты и восстановления пароля, а также наличие `www-profile.github.io` в Authorized domains. Пройдите по ссылкам из реальных писем. Статический сайт и настройки шаблонов Firebase публикуются отдельно.

Версия правил использования приложения задана в `first-run.js` и в проверке поля `rulesVersion` в `firestore.rules`. При выпуске новой редакции обновите обе версии согласованно.
