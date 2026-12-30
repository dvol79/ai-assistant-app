-- ============================================================
--  AI-ассистент (мобильное приложение): таблицы для push-уведомлений и напоминаний
--
--  База: POSTGRES_DB стека n8n-ai-stack (по умолчанию n8n). Свои таблицы — только
--  в схеме app (грабля 15 в AGENTS.md стека): backup.sh и restore.sh работают
--  с одной базой и снимают эту схему вместе с данными n8n.
--
--  Запустить один раз (пользователь и база — из .env стека):
--    docker exec -i n8n_ai_postgres psql -U n8n -d n8n -v ON_ERROR_STOP=1 \
--      < n8n/sql/001_ai_assistant.sql
--  или вставить текст в pgAdmin (сервер «n8n stack») и выполнить.
--  Повторный запуск безопасен (IF NOT EXISTS).
-- ============================================================

CREATE SCHEMA IF NOT EXISTS app;

-- ------------------------------------------------------------
--  1. Устройства: push-токены
--     Пишет workflow «AI-ассистент — Регистрация push-токена»
--     (приложение регистрируется при каждом запуске).
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app.ai_assistant_devices (
    device_id          text PRIMARY KEY,              -- UUID, который приложение генерирует при первом запуске
    expo_push_token    text,                          -- ExponentPushToken[...]; NULL — токен отозван
    device_push_token  text,                          -- «сырой» FCM/APNs-токен (запас: слать мимо Expo push service)
    platform           text,                          -- android | ios
    app_version        text,
    timezone           text,                          -- IANA, например Europe/Moscow
    locale             text,                          -- например ru-RU
    created_at         timestamptz NOT NULL DEFAULT now(),
    last_seen_at       timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
--  2. Напоминания
--     Пишет workflow «AI-ассистент — Чат» (ветка «напомни …»),
--     отправляет «AI-ассистент — Напоминания» (опрос раз в минуту).
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app.ai_assistant_reminders (
    id          bigserial PRIMARY KEY,
    device_id   text NOT NULL,                        -- какому устройству слать (JOIN с ai_assistant_devices)
    session_id  text,                                 -- нить памяти диалога, в которой создали напоминание
    category    text,                                 -- категория чата: health, family, finances, growth, leisure, home
    text        text NOT NULL,                        -- о чём напомнить
    due_at      timestamptz NOT NULL,                 -- когда напомнить
    created_at  timestamptz NOT NULL DEFAULT now(),
    sent_at     timestamptz,                          -- когда push отправлен (NULL — ещё не пора или не отправлено)
    last_error  text                                  -- ошибка доставки: токен отозван, Expo недоступен и т.п.
);

-- Опов опроса читает только неотправленные строки
CREATE INDEX IF NOT EXISTS ai_assistant_reminders_due_idx
    ON app.ai_assistant_reminders (due_at)
    WHERE sent_at IS NULL;

COMMENT ON TABLE app.ai_assistant_devices   IS 'AI-ассистент: push-токены устройств (workflow «Регистрация push-токена»)';
COMMENT ON TABLE app.ai_assistant_reminders IS 'AI-ассистент: напоминания из чата (workflow «Чат» → «Напоминания»)';
