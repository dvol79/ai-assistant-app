# ai-assistent-app — личный AI-ассистент (Android / iOS) на n8n

Мобильное приложение на **Expo (React Native, TypeScript)** и набор **workflow n8n** для стека
[`n8n-ai-stack`](../n8n-ai-stack). Мозг ассистента — n8n: приложение только отправляет сообщения
на webhook и показывает ответы, поэтому промпты, модель и логика живут в n8n и меняются без пересборки.

```
┌──────────────────────────┐   POST /webhook/ai-assistant-chat        ┌──────────────────────────────┐
│ Приложение (Expo SDK 58) │ ───────────────────────────────────────▶ │ n8n: «AI-ассистент — Чат»    │
│ категории, история,      │   Bearer-токен                           │   категория → промпт          │
│ голосовый ввод           │ ◀─────────────────────────────────────── │   AI Agent + LiteLLM         │
│                          │   { output, reminders_created }          │   Postgres Chat Memory       │
│ push-токен ──────────────┼ ── /webhook/ai-assistant-push-register ▶ │ «Регистрация push-токена»    │
│                          │                                          │ «Напоминания» (раз в минуту) │
│      ▲                   │ ◀─────────────────────────────────────── │   → Expo push service ───────┼──▶ exp.host
└──────────┼───────────────┘        push (напоминания, рассылки)      └──────────────────────────────┘
           └──────────────────────────────────────────────────────────────────┘
```

## Содержание

1. [Возможности](#возможности)
2. [Состав репозитория](#состав-репозитория)
3. [Требования](#требования)
4. [Быстрый старт — часть 1: n8n](#быстрый-старт--часть-1-n8n)
5. [Быстрый старт — часть 2: приложение](#быстрый-старт--часть-2-приложение)
6. [Как пользоваться](#как-пользоваться)
7. [Контракт приложения с n8n](#контракт-приложения-с-n8n)
8. [Разработка и сборка](#разработка-и-сборка)
9. [Обслуживание](#обслуживание)
10. [Устранение проблем](#устранение-проблем)
11. [Безопасность](#безопасность)

## Возможности

- **Чат с историей.** У каждой категории свой диалог; он сохраняется на устройстве (AsyncStorage) и
  открывается при следующем запуске. Контекст в n8n хранится в Postgres Chat Memory (`n8n_chat_histories`),
  поэтому ассистент помнит диалог и после переустановки приложения. «Новый диалог» (⊕) очищает историю
  и начинает новую ветку памяти.
- **Голосовой ввод.** Кнопка микрофона — распознавание на устройстве (Android SpeechRecognizer / iOS
  SFSpeechRecognizer), по умолчанию `ru-RU`; распознанная фраза попадает в поле ввода, её можно поправить.
- **Категории с контекстом.** Здоровье, Семья, Финансы, Саморазвитие, Отдых, Дом и ремонт — у каждой свой
  системный промпт в workflow и своя память. Неизвестная категория попадает на общий профиль.
- **Push-уведомления.** Приложение регистрирует Expo push-токен в n8n; любой workflow может отправить
  уведомление. Готовые примеры: «Тест push» и «Утреннее сообщение».
- **Напоминания из чата.** «Напомни завтра в 9 позвонить маме» → LLM извлекает текст и время, напоминание
  пишется в `app.ai_assistant_reminders`, workflow «Напоминания» раз в минуту отправляет подошедшие.
- **Markdown в ответах** (списки, жирный, код), понятные ошибки сети/авторизации, повтор отправки.

## Состав репозитория

```text
ai-assistent-app/
├── app.config.ts            # Конфигурация Expo: плагины (роутер, уведомления, речь), Android/iOS, http(s)
├── eas.json                 # Профили сборки: development / preview (APK) / production (AAB)
├── package.json             # Expo SDK 58, RN 0.88, React 19.3; Node ≥ 22.13
├── tsconfig.json, jest.config.js, eslint.config.js
├── .env.example             # EXPO_PUBLIC_*: адрес n8n и токен по умолчанию, разрешение http://
├── assets/                  # Иконки (icon, adaptive-icon, splash, notification)
├── src/
│   ├── app/                 # Экраны (Expo Router): _layout, index, categories, chat/[category], settings
│   ├── categories.ts        # ★ Единый список категорий (id, название, цвет, подсказки)
│   ├── chat/                # chatSession (чистая логика), n8nClient, chatStorage, useChat, types
│   ├── push/                # pushService (каналы, токены), pushData (разбор data), usePushRegistration
│   ├── voice/               # useSpeechInput (expo-speech-recognition)
│   ├── settings/            # settingsStorage (токен в SecureStore), SettingsContext
│   ├── device/deviceId.ts   # UUID устройства
│   ├── utils/time.ts, storage/types.ts, theme.ts, services.ts
│   └── components/          # CategoryCard, MessageBubble, Composer
├── __tests__/               # Jest: логика чата, клиент n8n, хранилища, время, push, синхронизация с n8n
└── n8n/
    ├── workflows/           # 5 workflow для импорта в n8n (Workflow → ⋯ → Import from file)
    └── sql/001_ai_assistant.sql   # Таблицы app.ai_assistant_devices и app.ai_assistant_reminders
```

| Workflow | Триггер | Что делает | Активировать |
|---|---|---|---|
| AI-ассистент — Чат | `POST /webhook/ai-assistant-chat` | Категория → промпт → ответ LLM с памятью; ветка напоминаний | да |
| AI-ассистент — Регистрация push-токена | `POST /webhook/ai-assistant-push-register` | Upsert токена устройства | да |
| AI-ассистент — Напоминания | каждые 60 с | Отправляет подошедшие напоминания через Expo push service | да |
| AI-ассистент — Тест push | вручную | Push на все зарегистрированные устройства | нет (кнопкой) |
| AI-ассистент — Утреннее сообщение | 08:00 daily | Пример LLM-рассылки; шаблон для своих | по желанию |

## Требования

- **n8n-ai-stack** запущен (n8n, LiteLLM, Postgres). Проверено на n8n **3.6.6** (образ `n8nio/n8n:latest`
  на 2026-12-30; в AGENTS.md стека ещё указана 2.49.7 — обновите при случае).
- **Node.js ≥ 22.13** для сборки и проверок (на хосте `n8n-gaz1635` стоит 20.20 — команды ниже даны
  в варианте «через Docker»).
- **Аккаунт Expo** (бесплатный) для EAS Build: 15 сборок Android в месяц, очередь низкого приоритета.
- Для push: **проект Firebase** (бесплатно) — push на Android идёт только через FCM v1.
- Android-телефон с Google Play services (для голосового ввода и push); для iOS — сборка на macOS или через EAS
  и аккаунт Apple Developer.

## Быстрый старт — часть 1: n8n

1. **Таблицы.** Один раз, из каталога проекта (пользователь и база — `POSTGRES_USER`/`POSTGRES_DB` из `.env` стека):

   ```bash
   docker exec -i n8n_ai_postgres psql -U n8n -d n8n -v ON_ERROR_STOP=1 < n8n/sql/001_ai_assistant.sql
   ```

   Свои таблицы лежат в схеме `app` базы n8n — их снимает `backup.sh` стека.

2. **Токен приложения** — длинная случайная строка, она же в Header Auth вебхуков и в настройках приложения:

   ```bash
   openssl rand -hex 24
   ```

3. **Credentials** (n8n → Credentials → Add). Два последних, скорее всего, уже есть:

   | Имя (как в workflow) | Тип | Значения |
   |---|---|---|
   | `AI-ассистент (Bearer)` | Header Auth | Name `Authorization`, Value `Bearer <токен из п.2>` |
   | `LiteLLM (n8n stack)` | OpenAI | API Key = `LITELLM_MASTER_KEY` из `.env`, Base URL `http://litellm:4000` |
   | `Postgres (n8n stack)` | Postgres | host `postgres`, база/пользователь/пароль из `.env` |

4. **Импорт workflow**: Workflow → ⋯ → *Import from file* — все пять JSON из `n8n/workflows/`.
   В каждой ноде с предупреждением о credential выберите свой из таблицы выше (названия совпадают).

5. **Активируйте** три workflow с триггерами: «Чат», «Регистрация push-токена», «Напоминания».
   Регистрация вебхуков в n8n 3.x асинхронная — подождите несколько секунд.

6. **Проверка** с хоста (токен — из п.2):

   ```bash
   TOKEN=вставьте_токен
   # Пустое сообщение → {pong:true}: проверка адреса и токена без вызова LLM
   curl -s -X POST http://localhost:5678/webhook/ai-assistant-chat -H "Authorization: Bearer $TOKEN" \
     -H 'Content-Type: application/json' -d '{"message":""}'
   # Настоящий вопрос
   curl -s -X POST http://localhost:5678/webhook/ai-assistant-chat -H "Authorization: Bearer $TOKEN" \
     -H 'Content-Type: application/json' \
     -d '{"message":"Привет!","session_id":"ai-assistant:health:curl-test","category":"health","client":{"device_id":"curl","now":"2026-12-30T14:00:00+03:00","timezone":"Europe/Moscow"}}'
   ```

   `403 Authorization data is wrong` — токен не совпадает с credential; `404 … is not registered` — workflow не активен.

## Быстрый старт — часть 2: приложение

1. **Установите зависимости** (Node ≥ 22.13; `.env` скопируйте из `.env.example` и заполните):

   ```bash
   npm install
   cp .env.example .env
   ```

   Вариант без установки Node 22 на хост — делать всё через Docker (см. [Разработка и сборка](#разработка-и-сборка)).

2. **Подключите EAS** (спрашивает логин Expo, создаёт проект и вписывает `extra.eas.projectId` в `app.config.ts`):

   ```bash
   npx eas-cli@latest init
   ```

3. **Firebase для push.** В консоли Firebase создайте проект, добавьте Android-приложение с именем пакета
   `ru.agat.aiassistant` и положите `google-services.json` в корень проекта (файл не в `.gitignore`: EAS Build
   должен получить его для сборки; по документации Expo он содержит только публичные идентификаторы проекта).
   Затем загрузите в EAS сервис-аккаунт FCM v1 (JSON с ролью *Firebase Cloud Messaging API Admin*):
   `npx eas-cli@latest credentials` → Android → production → Google Service Account → FCM V1.
   Вместо ручных шагов можно при первой `eas build` согласиться на автоматическую настройку FCM —
   EAS сгенерирует `google-services.json` из сервис-аккаунта.

4. **Соберите APK** и установите на телефон:

   ```bash
   npx eas-cli@latest build -p android --profile preview
   ```

   Итог сборки — ссылка на APK. Профиль `development` собирает dev-клиент для `npx expo start`,
   `production` — `.aab` для Google Play.

5. **В приложении**: откроется экран «Настройки» → укажите **адрес n8n** (с телефона — IP хоста,
   например `http://10.8.65.72:5678`; `localhost` не работает) и **токен** из шага n8n п.2 →
   «Проверить соединение» → «Сохранить» → «Разрешить уведомления».

6. **Проверьте push**: в n8n откройте «AI-ассистент — Тест push» → *Execute workflow*. Через несколько секунд
   придёт уведомление, тап по нему открывает чат категории.

## Как пользоваться

- **Категории.** Главный экран — шесть карточек; под карточкой — число сообщений в этом чате.
- **Чат.** Пустой чат показывает подсказки-примеры. Ответы ассистента — с Markdown; при ошибке сети
  появляется плашка с кнопкой «Повторить». ⊕ в шапке — новый диалог (очищает историю и память n8n).
- **Голос.** Нажмите микрофон, скажите фразу, дождитесь текста в поле, при необходимости поправьте и отправьте.
  Язык — в настройках.
- **Напоминания.** Формулировки: «напомни завтра в 9 позвонить маме», «через 20 минут выключить чайник»,
  «в пятницу вечером оплатить коммуналку». Под ответом появится плашка «🔔 … — завтра, 09:00»;
  push придёт в срок (±1 минута). Если ассистент не уверен во времени, он спросит.
- **Push из n8n.** Любой workflow: HTTP Request → `POST https://exp.host/--/api/v2/push/send` с токеном
  устройства из `app.ai_assistant_devices` (шаблоны — «Тест push», «Утреннее сообщение»). Поле `data.url`
  вида `aiassistant://chat/health` открывает нужный чат по тапу.

## Контракт приложения с n8n

Все запросы — `POST`, заголовок `Authorization: Bearer <токен>`, тело JSON.

**Чат** — `/webhook/ai-assistant-chat`:

```json
{
  "message": "текст сообщения (пустое → {pong:true})",
  "session_id": "ai-assistant:<категория>:<uuid диалога>",
  "category": "health | family | finances | growth | leisure | home",
  "client": { "device_id": "uuid", "now": "2026-12-30T14:05:00+03:00", "timezone": "Europe/Moscow",
              "platform": "android", "locale": "ru-RU", "app_version": "1.0.0" }
}
```

Ответ: `{"output": "...", "category": "health", "reminders_created": [{"text": "...", "due_at": "ISO-8601 UTC"}]}`.
`session_id` — ключ Postgres Chat Memory: пока он не меняется, ассистент помнит диалог.

**Регистрация push-токена** — `/webhook/ai-assistant-push-register`:

```json
{ "device_id": "uuid", "expo_push_token": "ExponentPushToken[...]", "device_push_token": "<FCM-токен>",
  "platform": "android", "app_version": "1.0.0", "timezone": "Europe/Moscow", "locale": "ru-RU" }
```

Ответ `{"ok": true}` либо `400 {"ok": false, "error": "..."}`. Повторная регистрация обновляет токен.

## Разработка и сборка

```bash
npm run check            # tsc --noEmit + expo lint + jest
npm test                 # только тесты
npm start                # expo start (нужен dev-клиент: профиль development или EAS build)
npm run build:preview    # eas build -p android --profile preview → APK
```

На хосте с Node 20 те же команды через Docker (файлы принадлежат вашему пользователю):

```bash
docker run --rm -it -v "$PWD":/app -w /app -u $(id -u):$(id -g) -e HOME=/tmp node:22-slim sh -c \
  'npm ci && npm run check'
```

Что проверено на этой машине: `tsc` и `expo lint` без замечаний, **51/51 юнит-тест**, `expo-doctor` 20/20,
`npx expo install --check` — зависимости соответствуют SDK 58. Сами workflow проверены на одноразовом стенде
(n8n 3.6.6 + Postgres + мок LLM): **33/33 сценария** — см. [AGENTS.md](AGENTS.md), раздел «Стенд».
Нативная сборка APK на хосте не выполнялась: нет JDK/Android SDK, а на диске свободно ~3,7 ГБ —
первую сборку делайте через EAS Build.

Смена имени пакета (`ru.agat.aiassistant`) — в `app.config.ts`, поля `android.package` и `ios.bundleIdentifier`;
имя пакета должно совпадать с тем, что зарегистрировано в Firebase.

`http://` разрешён плагином `expo-build-properties` (n8n в локальной сети без TLS). Если n8n опубликован за
nginx с сертификатом — соберите с `EXPO_PUBLIC_ALLOW_HTTP=0` и укажите в приложении `https://`-адрес.

## Обслуживание

- **Промпты.** Общие правила — нода «Контекст» workflow «Чат»; профиль категории — ноды «Категория: …».
  После правок активного workflow переопубликуйте его (в n8n 3.x вебхуки исполняют опубликованную версию).
- **Модель.** Как у всего стека — `DEFAULT_MODEL` / `PROVIDER_API_*` в `.env` n8n-ai-stack; workflow
  использует alias LiteLLM `universal-ai` и не меняется.
- **Новая категория** = запись в `src/categories.ts` + правило в ноде «Категория» + нода «Категория: …»
  в workflow «Чат». Тест `__tests__/categories.test.ts` сверяет списки и упадёт, если забыть одну из сторон.
- **Память диалогов** — таблица `n8n_chat_histories` (последние 20 обменов в контексте, поле
  `contextWindowLength` ноды «Память диалога (Postgres)»). Очистить память ассистента:
  `DELETE FROM n8n_chat_histories WHERE session_id LIKE 'ai-assistant:%';`
- **Напоминания**: `SELECT id, text, due_at, sent_at, last_error FROM app.ai_assistant_reminders ORDER BY id DESC LIMIT 20;`.
  Ошибка доставки видна в `last_error` (`DeviceNotRegistered` — переустановите приложение или нажмите
  «Перерегистрировать» в настройках). История чистится сама: отправленные — 90 дней, недоставленные — сутки.
- **Устройства**: `SELECT device_id, expo_push_token, platform, last_seen_at FROM app.ai_assistant_devices;`.
- **Логи** — Executions n8n. Успешные опросы «Напоминаний» не сохраняются (иначе 1440 записей в сутки), ошибки — сохраняются.

## Устранение проблем

| Симптом | Причина и решение |
|---|---|
| «Неверный токен (401/403)» | Токен в приложении ≠ credential «AI-ассистент (Bearer)», или в webhook-ноде не выбран credential |
| «Вебхук не найден (404)» | Workflow не активен или адрес без `/webhook/...`; после активации подождите 5–10 с |
| «n8n не ответил за N с» | LLM думает дольше таймаута (120 с по умолчанию) — смотрите Executions и LiteLLM |
| «n8n вернул пустой ответ» | Выполнение оборвалось до ноды «Ответ вебхуку» — откройте его в Executions |
| Push не приходит | По порядку: разрешение в приложении → строка в `app.ai_assistant_devices` с токеном → «Тест push» → в Executions ответ Expo (`DeviceNotRegistered` — токен устарел; `InvalidCredentials` — не загружен ключ FCM v1 в EAS). Эмулятор push не поддерживает |
| Нет кнопки микрофона | На устройстве нет распознавания речи (нет Google-сервисов) — `isRecognitionAvailable()` = false |
| «Речь не услышана» / «нужна сеть» | Говорите ближе к микрофону; на Android без офлайн-моделей нужно подключение |
| Адрес `localhost…` не принимается | С телефона это сам телефон; укажите IP хоста с n8n |
| `npm install` падает на Node 20 | Нужен Node ≥ 22.13 (`nvm install 22`) или вариант через Docker |

## Безопасность

- Токен приложения — единственный секрет в приложении; он хранится в SecureStore (Keystore/Keychain).
  Если задать его в `.env` (`EXPO_PUBLIC_API_TOKEN`), он попадёт в бандл — для личного приложения допустимо,
  но любой, кто получит APK, сможет им воспользоваться.
- `http://` в локальной сети передаёт токен открытым текстом. Для доступа извне используйте `https://` через nginx.
- Токен можно сменить в n8n (credential «AI-ассистент (Bearer)») и в приложении без пересборки.
- Ключ сервис-аккаунта FCM в репозиторий не попадает — только в EAS (`eas credentials`). `google-services.json`
  содержит публичные идентификаторы проекта и по документации Expo может храниться в репозитории.
- Ветка напоминаний в workflow «Чат» продолжает работать при ошибке (Continue on error): недоступный LLM-парсер
  не блокирует ответ.
