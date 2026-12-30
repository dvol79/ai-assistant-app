# AGENTS.md — проект ai-assistent-app (инструкция для ИИ-агентов)

> Документация для людей — `README.md`. Источник истины — код приложения (`src/`),
> файлы workflow (`n8n/workflows/*.json`), SQL (`n8n/sql/`) и этот файл.
> Проверено 2026-12-30: n8n **3.6.6** (образ `n8nio/n8n:latest`, тот же, что в работающем контейнере
> `n8n_ai_app`; в AGENTS.md стека `n8n-ai-stack` ещё указана 2.49.7), Expo SDK **58**.

## Что это за проект

Личный AI-ассистент: мобильное приложение (Expo / React Native / TypeScript) + workflow n8n для стека
`../n8n-ai-stack`. Отдельного backend нет — приложение ходит прямо в вебхуки n8n (Header Auth, Bearer-токен),
LLM — через LiteLLM (`universal-ai`), память диалогов — Postgres Chat Memory (`n8n_chat_histories`).

Пользователь выбрал: Expo + TypeScript; push — **удалённые из n8n** и **напоминания из чата**
(не локальные уведомления).

## Состав

| Часть | Файлы | Роль |
|---|---|---|
| Экраны | `src/app/` (Expo Router, `src/app` — корень маршрутов) | `index` (перенаправление на последний чат), `categories`, `chat/[category]`, `settings`, `_layout` (провайдер настроек, регистрация push, тап по уведомлению) |
| Категории | `src/categories.ts` | ★ Единый список: id, название, цвет, подсказки. Id = ключ профиля в n8n |
| Чат | `src/chat/` | `chatSession.ts` (чистая логика: сессии, payload, разбор ответа), `n8nClient.ts` (fetch + таймаут + классификация ошибок), `chatStorage.ts` (AsyncStorage), `useChat.ts` (хук), `types.ts` |
| Push | `src/push/` | `pushService.ts` (каналы, разрешения, токены, регистрация), `pushData.ts` (разбор `data` уведомления — чистый), `usePushRegistration.ts` |
| Голос | `src/voice/useSpeechInput.ts` | `expo-speech-recognition`, одна фраза за запуск, финальный текст — в поле ввода |
| Настройки | `src/settings/` | `settingsStorage.ts` (токен — SecureStore, остальное AsyncStorage), `SettingsContext.tsx` (клиент n8n, сведения об устройстве) |
| Прочее | `src/device/deviceId.ts`, `src/utils/time.ts`, `src/storage/types.ts`, `src/theme.ts`, `src/services.ts`, `src/components/` | UUID устройства, локальное ISO-время, интерфейсы хранилищ, темы, синглтоны, UI-блоки |
| n8n | `n8n/workflows/*.json`, `n8n/sql/001_ai_assistant.sql` | 5 workflow и таблицы `app.ai_assistant_devices`, `app.ai_assistant_reminders` |
| Тесты | `__tests__/*.test.ts` | чистая логика + **синхронизация с n8n** (`categories.test.ts` читает JSON workflow) |

Контракт запросов/ответов — в README, раздел «Контракт приложения с n8n». Кратко:

- `POST /webhook/ai-assistant-chat` → `{message, session_id, category, client}` → `{output, category, reminders_created[]}`; пустое `message` → `{pong:true}` (проверка связи из настроек).
- `POST /webhook/ai-assistant-push-register` → `{device_id, expo_push_token, …}` → `{ok:true}` / `400 {ok:false,error}`.
- `session_id` = `ai-assistant:<категория>:<uuid>` — ключ памяти; «Новый диалог» в приложении меняет uuid.

## Команды

Node на хосте — 20.20, а SDK 58 требует **≥ 22.13**: все команды ниже — через контейнер `node:22-slim`
(файлы остаются во владении пользователя):

```bash
docker run --rm -v "$PWD":/app -w /app -u $(id -u):$(id -g) -e HOME=/tmp -e CI=1 node:22-slim \
  sh -c 'npm ci && npm run check'      # tsc --noEmit + expo lint + jest — молчат при успехе
docker run --rm -v "$PWD":/app -w /app -u $(id -u):$(id -g) -e HOME=/tmp -e CI=1 node:22-slim \
  npx --yes expo-doctor@latest         # 20/20
docker run --rm -v "$PWD":/app -w /app -u $(id -u):$(id -g) -e HOME=/tmp -e CI=1 node:22-slim \
  npx expo install --check             # «Dependencies are up to date»
```

Результат на 2026-12-30: tsc чисто, lint чисто, **51/51 тест**, expo-doctor 20/20.
Нативная сборка APK на хосте не делалась и не планируется: нет JDK/Android SDK, на диске < 4 ГБ — сборка через EAS Build
(`npm run build:preview`, README). На реальном устройстве приложение не запускалось — проверено только статически и юнит-тестами.

## Стенд workflow

Скрипты лежат вне репозитория — `~/.cache/ai-assistent-stand/` (README там). Одноразовый n8n 3.6.6 из того же
образа + временный Postgres 16 + мок LLM/push (`172.17.0.1:18090`); продакшн-стек не участвует.

```bash
bash ~/.cache/ai-assistent-stand/stand/stand-up.sh "$PWD"     # пересоздать, импорт, публикация (~40 с)
bash ~/.cache/ai-assistent-stand/stand/stand-test.sh          # 33 проверки (~4 мин: ждёт опросы)
```

Последний прогон: **33/33** (`stand/last-test-run.log`). Любое изменение `n8n/workflows/*.json` или SQL —
прогоном стенда, а не «по виду». Стенд проверяет: авторизацию (403 без/с чужим токеном), ping, 6 категорий и fallback,
память (2-е сообщение видит 1-е, другая сессия чистая), напоминания (создание, мусор от парсера, отправка через минуту,
`last_error` при битом токене, очистка), upsert устройств, «Тест push», отсутствие упавших выполнений.

`gen_workflows.py` в том же каталоге — одноразовый генератор JSON; после правок в n8n JSON — источник истины,
генератор не актуализируется (переносите правки в n8n → Export from file).

## Ключевые грабли

1. **Node ≥ 22.13.** `engines` у `expo@58`; на Node 20 `npm install` ставит, но `expo` CLI откажется.
   Проверки — только в контейнере `node:22-slim` (команды выше).
2. **ESLint 9, не 10.** `eslint-config-expo@58` (eslint-plugin-react 7.37) падает на ESLint 10
   (`getFilename is not a function`). Версия зафиксирована `~9.39.5`.
3. **`eslint-import-resolver-typescript` в devDependencies обязателен.** Без него `import/namespace` не находит
   резолвер (лежит вложенно в `eslint-config-expo`) и lint падает с «typescript with invalid interface».
4. **`react-hooks/set-state-in-effect`** (react-hooks 7) — правило пресета: нельзя звать `setState` прямо в теле
   effect. В `useChat` loading — производное (`session === null`), в `useSpeechInput` — ленивый `useState`.
5. **Иконки — только `@react-native-vector-icons/material-design-icons`.** `@ronradtke/react-native-markdown-display`
   тянет scoped-иконки; вторая библиотека (`@expo/vector-icons`) даёт две нативные копии `common` и предупреждение
   expo-doctor. Имена глифов — Material Community (`arrow-left`, `cog-outline`, `plus-circle-outline`…),
   типизированы по glyphmap. `import/namespace` на `Notifications.AndroidImportance` — ложное срабатывание
   на `declare enum`; используйте именованные импорты enum'ов из `expo-notifications`.
6. **`android.usesCleartextTraffic` — поле плагина `expo-build-properties`**, не `app.config`. Включается через
   `EXPO_PUBLIC_ALLOW_HTTP` (по умолчанию разрешено: n8n в локальной сети без TLS).
7. **`google-services.json` не в `.gitignore`** — EAS Build должен получить его; файл появляется, только когда
   настроен Firebase (`app.config.ts` подключает его условно). Ключ сервис-аккаунта FCM — только в EAS.
8. **Каналы Android создаются до получения push-токена** (`createChannels()`): на Android 13+ иначе не показывается
   диалог разрешения. `channelId` в push-запросе workflow = `reminders` / `general` из `pushService.ts`.
9. **Push-регистрация — один раз за запуск процесса** (`registeredThisLaunch` в `usePushRegistration`); повторно —
   кнопкой в настройках. На эмуляторе и без Firebase токен `null`, чат работает.
10. **Время для напоминаний** — приложение шлёт `client.now` локальным ISO со смещением (`toLocalIsoString`),
    парсер в n8n отвечает `due_at` с тем же смещением, Code-нода приводит к UTC. Не менять порядок.
11. **n8n: Switch `fallbackOutput` по умолчанию `none`** (в 3.6.6) — сообщения неизвестной категории молча
    теряются. В ноде «Категория» явно стоит `extra` + имя `general`.
12. **n8n: Basic LLM Chain не имеет входа `ai_memory`** — память только у AI Agent. «Ответ ассистента» — AI Agent 3.1
    без инструментов (`output`), а не chainLlm (`text`).
13. **n8n: параметры Postgres — `options.queryReplacement`** (v2.8+): одно выражение = одно значение, массив
    раскрывается в `$1…$n`. Значения с клиента — только так, не конкатенацией в SQL.
14. **n8n: `$luxon` недоступен, `$dayjs().tz()`/`.locale('ru')` не работают** в выражениях 3.6.6. Работает
    `DateTime.fromISO(...).setLocale('ru')` (и `$now.setLocale`). `$env.*` в нодах заблокирован (как в стеке).
15. **n8n: регистрация вебхуков после публикации асинхронная** — до 5–10 с отвечает 404. CLI
    `import:workflow --activeState=fromJson` работает только в queue-режиме; в regular — `n8n publish:workflow --id`.
    Task Broker занимает порт **5679** по умолчанию — не назначать его приложению.
16. **Не запускать `npx expo lint`/`jest` на хосте** — Node 20: Jest 30 и TS 6 могут повести себя иначе.
    Не коммитить/не пушить без явной просьбы (каталог пока не git-репозиторий).

## Соглашения по правкам

- Стиль — как в окружении: документация, комментарии и UI-тексты на русском; сообщения коммитов короткие, на английском.
- Чистая логика (`chatSession.ts`, `n8nClient.ts`, `pushData.ts`, `utils/time.ts`, `storage/types.ts`) без React и
  нативных модулей — покрыта тестами; нативное (AsyncStorage, SecureStore, Expo Crypto, уведомления, речь) —
  тонкие обёртки с инъекцией зависимостей (`fetch`, хранилища, `newId`), чтобы тесты оставались в node-пресете jest-expo.
- Новая категория — три места: `src/categories.ts`, правило + нода в workflow «Чат», и тест `categories.test.ts`
  (упадёт, если списки разошлись). Новый канал push — `pushService.ts` + `channelId` в workflow (тест сверяет).
- Новая переменная `EXPO_PUBLIC_*` — сквозная правка: `app.config.ts` или модуль, `.env.example`, README.
- Перед сдачей: контейнерный прогон `npm run check` (+ `expo-doctor` при изменении зависимостей); изменения
  workflow/SQL — прогон стенда.
