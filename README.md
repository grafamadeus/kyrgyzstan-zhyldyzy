# Кыргызстан жылдызы — зрительское голосование

Сайт голосования зрителей за финалистов проекта «Кыргызстан жылдызы» (УТРК).
Основан на ветке `thrd-stage` репозитория `echoofthenomads.com`: тот же бэкенд
(Fastify + Postgres + Redis, вход через Google, один голос на аккаунт), новый дизайн
по макету из Photoshop. Жюри нет, голосуют только зрители.

## Страницы

| Файл | Что это |
|---|---|
| `index.html` | Лендинг: шапка, отсчёт, 8 карточек финалистов, живой рейтинг, «как голосовать» |
| `live-vote.html` | Экран для ТВ/LED 16:9 — рейтинг в реальном времени |
| `privacy.html` | Политика конфиденциальности (ru / ky), нужна для Google OAuth |
| `server/` | API голосования, см. `server/README.md` |

Добавьте `?demo` к адресу (`index.html?demo`, `live-vote.html?demo`), чтобы увидеть сайт со
случайными голосами без сервера.

## Ассеты из макета

`assets/media/` — экспорт из PSD:

- `logo.webp`, `utrk.webp`, `gerb.webp` — логотипы;
- `bg-lines.webp`, `bg-waves.webp` — слои фона (линии и волны), основа фона сделана CSS-градиентом;
- `card-bg.webp` — бирюзовая подложка карточки;
- `members/<slug>.webp` — финалисты без фона, обрезанные по карточке;
  `members/<slug>-card.webp` — готовая карточка с фоном.

Шрифт — Montserrat (`assets/fonts/`, сабсет латиница + кириллица).

## Что заполнить перед запуском

Всё помечено `TODO` / `CHANGE_ME`:

- `assets/voting.js` — `API_BASE`, `GOOGLE_CLIENT_ID`, запасные даты `VOTE_OPEN` / `VOTE_CLOSE`;
- `live-vote.html` — `API`;
- `privacy.html` — контактная почта;
- `server/.env` — см. `server/.env.example`.

Список финалистов живёт в двух местах, `slug` должен совпадать:
`assets/voting.js` (`PARTICIPANTS`) и `server/data/participants.json`.
