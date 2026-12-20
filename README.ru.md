# WhatchaSay?

[English](README.md) | **Русский**

![Клик по слову в субтитрах: видео встаёт на паузу, карточка объясняет, что это значит в этой сцене](docs/media/hero-ru.gif)

Расширение для Chrome и Firefox, чтобы учить английский по фильмам, сериалам и YouTube. Субтитры стоят внизу любого
HTML5 `<video>`, как обычные; кликните слово или реплику (или выделите фрагмент) — видео встанет на паузу, а короткая
карточка покажет **дословный перевод, что это на самом деле значит в этой сцене и почему** — сленг, идиомы, игру слов,
отсылки, без спойлеров. Пробел — смотреть дальше, S — сохранить фразу. Сохранённые фразы возвращаются на интервальное
повторение со ссылкой на сцену и уходят в Anki одной кнопкой. На YouTube и во многих плеерах субтитры включаются сами.

**Оно знает, что вы смотрите.** Нейросеть получает название фильма или серии и субтитры вокруг реплики, поэтому ответ —
про эту сцену, а не статья из словаря. Вот как это выглядит на Sintel, записано с настоящим ответом Gemini: название и
предыдущая реплика попадают в объяснение.

![На Sintel: карточка объясняет «kindred», название и предыдущая реплика подсвечиваются в ответе](docs/media/context-ru.gif)

Первый запуск: выберите нейросеть (бесплатный ключ Google Gemini за минуту, или OpenRouter, Groq, OpenAI, Anthropic,
DeepSeek, Mistral, xAI, Ollama, LM Studio, любой OpenAI-совместимый сервер), получите ключ по короткой анимированной
инструкции, попробуйте демо-сцену.

| Сохранённые фразы возвращаются на повторение и уходят в Anki                               | Вставьте любой ключ: провайдер определится и проверится сам                                   |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| ![Повторение сохранённой фразы, потом отправка всех фраз в Anki](docs/media/review-ru.gif) | ![Вставка ключа: расширение само выбирает провайдера и подключается](docs/media/setup-ru.gif) |

<details>
<summary>Промо на 17 секунд</summary>

![Промо WhatchaSay: выделите фразу, узнайте, что она значит и почему, сохраните, повторите, отправьте в Anki](docs/media/promo-ru.gif)

</details>

Эти ролики, промо и фильм на 39 секунд с музыкой (расширение на трёх открытых фильмах) пересобираются из
[brand/motion](brand/motion/README.md).

**Лицензия: MIT** — пользуйтесь, меняйте, выпускайте свою версию; см. [LICENSE](LICENSE) и
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Изменения: [CHANGELOG.md](CHANGELOG.md).

ТЗ: [docs/TZ.md](docs/TZ.md) · решения: [docs/decisions.md](docs/decisions.md) · отложенные идеи:
[docs/proposals.md](docs/proposals.md) · приватность: [docs/privacy.md](docs/privacy.md) · страница в Chrome Web Store:
[store/chrome-web-store.md](store/chrome-web-store.md).

## Требования

- Node.js 24, pnpm 12, Chrome ≥ 116 или Firefox ≥ 140 (десктоп).

## Команды

| команда                         | что делает                                                                                                |
| ------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `pnpm install`                  | зависимости (+ `wxt prepare`)                                                                             |
| `pnpm dev` / `pnpm dev:firefox` | dev-сборка с перезагрузкой в Chrome / Firefox                                                             |
| `pnpm build`                    | боевые сборки → `.output/chrome-mv3` и `.output/firefox-mv3`                                              |
| `pnpm zip`                      | `.output/whatchasay-<version>-chrome.zip` и `-firefox.zip` (для загрузки в магазины)                      |
| `pnpm sign`                     | подпись у Mozilla (unlisted) для постоянной установки, см. ниже                                           |
| `pnpm lint`                     | ESLint + проверка Prettier + svelte-check                                                                 |
| `pnpm test`                     | модульные и компонентные тесты Vitest                                                                     |
| `pnpm web-ext:lint`             | `web-ext lint` по боевой сборке                                                                           |
| `pnpm fixtures:media`           | генерирует тестовые медиа (`test/fixtures/media`, не в git)                                               |
| `pnpm fixtures`                 | раздаёт `test/fixtures` на http://localhost:5555                                                          |
| `pnpm web-ext:run`              | открывает Firefox с собранным расширением на тестовом плеере (запустите и `pnpm fixtures`)                |
| `pnpm e2e [prefix…]`            | собирает e2e-вариант и гоняет сценарии WebDriver в настоящем Firefox, скриншоты в `.e2e/`                 |
| `pnpm e2e:chrome`               | то же в Chrome for Testing, плюс сценарии приветствия, настроек и попапа (`ui-*`)                         |
| `pnpm e2e m4b`                  | сторонние плееры: cross-origin iframe, shadow DOM, слои, полный экран, серии                              |
| `pnpm e2e live`                 | живые проверки на легальных сайтах (Commons Sintel, встраивания Vimeo/archive.org, CC-BY); нужен интернет |
| `pnpm eval`                     | оценка качества промпта, см. ниже                                                                         |
| `pnpm motion <scene> <lang>`    | пересобирает гифки и видео из `brand/motion` (`hero`, `review`, `setup`, `promo`, `film`; `en`, `ru`)     |

## Как попробовать

**Быстрее всего: `pnpm try`.** Открывает Chrome for Testing с новым профилем и установленным расширением — так, как его
получает новый пользователь (страница приветствия откроется сама), плюс страницу с тестовыми видео на
http://localhost:5555/try.html и ИИ-заглушку на http://localhost:5556/v1 (модели `ok`, `scene`), чтобы проверять без
ключа. Каждый запуск начинается с чистого листа; `pnpm try --keep` сохраняет профиль в `.try-profile`. Закройте окно,
чтобы остановить.

**Chrome:** `pnpm build:chrome`, откройте `chrome://extensions`, включите режим разработчика, **Загрузить
распакованное расширение** (Load unpacked) → `.output/chrome-mv3`. Страница приветствия откроется сама.

**Firefox:** `pnpm build:firefox`, затем `about:debugging` → Этот Firefox → Загрузить временное дополнение → любой
файл в `.output/firefox-mv3` (или `pnpm sign` для постоянной установки, ниже).

Локальный тестовый плеер: `pnpm fixtures:media`, затем `pnpm fixtures` и откройте http://localhost:5555/player.html;
перетащите `test/fixtures/sample.srt` на видео и кликните слово.

Горячие клавиши (настраиваются): `Alt+L` — панель, `E` — объяснить текущую реплику, `S` — сохранить открытое
объяснение, `R` — повторить реплику, `[` / `]` — сдвиг ±100 мс (с Shift: ±1 с). Пробел — смотреть дальше, Esc
закрывает карточку.

## Ручные проверки перед релизом

То, что не покрывает автоматика (см. docs/decisions.md):

1. Новый профиль Chrome → загрузить `.output/chrome-mv3` → открывается страница приветствия.
2. Выбрать Google Gemini → **Получить ключ** → создать ключ → вставить: «Подключено · gemini-…-flash-lite · ответ за … с».
3. Открыть видео на YouTube с английскими субтитрами в обычном (не автоматизированном) окне: панель заполняется сама,
   собственные субтитры YouTube прячутся. Под WebDriver YouTube отдаёт пустые субтитры (D-020).
4. Кликнуть слово → карточка объясняет его; **S** сохраняет; на значке расширения появляется 1; Повторение → «К сцене»
   открывает видео на этом моменте.
5. **Войти через OpenRouter**: если OpenRouter отклоняет адрес возврата расширения, записать это (D-022).
6. Повторить 1–4 в Firefox с `.output/firefox-mv3`.

## Постоянная установка (с подписью)

Релизный Firefox оставляет только дополнения, подписанные Mozilla. Для самостоятельного распространения (unlisted)
страница в магазине не нужна:

1. Войдите на addons.mozilla.org, откройте **Tools → Manage API Keys**
   (https://addons.mozilla.org/developers/addon/api/key/) и создайте ключи.
2. Положите их в `.env` в корне проекта (он в `.gitignore` и не попадает в архив исходников):
   ```
   WEB_EXT_API_KEY=user:12345:67
   WEB_EXT_API_SECRET=…
   ```
3. `pnpm sign` собирает, проверяет, загружает дополнение и архив исходников и ждёт автоматической проверки (обычно
   несколько минут). Подписанный `.xpi` появится в `web-ext-artifacts/`.
4. Если загружена временная копия, удалите её в `about:debugging`, затем перетащите `.xpi` в Firefox (или
   `about:addons` → ⚙ → Установить дополнение из файла) и подтвердите.

Каждой подписанной сборке нужна новая `version` в `package.json`. Обновления ставятся так же, поверх старой версии.

## Структура

```
src/
  entrypoints/   background.ts, content.ts, youtube-bridge.content.ts, welcome/, options/, popup/, upload/
  core/
    subtitles/   decode, parse (SRT/VTT), normalize, word-timing, media-info, track
    player/      find-video, video-watcher, clock (активная реплика), hotkeys, page-tracks
    ai/          catalog (все провайдеры), connection (проверка, выбор модели), providers, provider-{gemini,openai-compat,
                 anthropic}, oauth, types, prompt, context, sse, response-parser, queue, explain-service, cache-key
    storage/     settings, secrets, idb, library, cache, phrases, review (интервальное повторение), expr
    messaging/   типизированные сообщения content ↔ background, router
  adapters/      youtube/ (единственная часть под конкретный сайт: мост в MAIN world, парсер json3, клиент)
  ui/            Overlay, Panel, Line, Card, Launcher, MediaForm, Toast, CompactBar, host (shadow DOM), app
  i18n/          ru.json, en.json (оверлей), pages.ts (настройки и попап)
test/            модульные и компонентные тесты, фикстуры (все тексты выдуманы)
eval/            cases.json (43 выдуманных случая), run.ts
scripts/         сервер и медиа для фикстур, ИИ-заглушка, WebDriver E2E
brand/           логотип, маскот, иконки; motion/ — сцены гифок и фильма, рендер, запись и звук
```

## Приватность

Никакой телеметрии и своего сервера. API-ключи хранятся в `browser.storage.local`, и читает их только фоновый скрипт.
Когда вы просите объяснение, выбранный ИИ-провайдер получает сведения о сериале, текст субтитров до этой реплики (или
окно вокруг неё) и выделенные слова. Видео не отправляется никогда; около 20 с звука уходят в Gemini, только когда вы
нажимаете «Подогнать по звуку». Полная политика: [docs/privacy.md](docs/privacy.md).

## Участие

Issues и pull requests приветствуются. Перед pull request должны проходить `pnpm lint` и `pnpm test`; если меняется
оверлей или страницы, запустите `pnpm e2e:chrome` (и `pnpm e2e` для Firefox). Решения по дизайну и продукту записаны в
[docs/decisions.md](docs/decisions.md) — добавьте запись, когда меняете поведение. Тексты в тестах держите
выдуманными (без диалогов, защищённых авторским правом).

## Лицензия

[MIT](LICENSE). Встроенные шрифты и иконки сохраняют свои лицензии, они перечислены в
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Eval

```
GEMINI_API_KEY=… pnpm eval                 # Gemini, модель по умолчанию
EVAL_PROVIDER=openai OPENAI_BASE_URL=http://localhost:11434/v1 OPENAI_MODEL=llama3.2 pnpm eval
pnpm eval --mock                           # прогон без сети
```

Печатает таблицу (формат соблюдён, длина, нет утечек спойлеров и инъекций, тип, уверенность) и пишет
`eval/reports/<time>.md`, где каждый ответ стоит рядом с ожидаемым смыслом для ручной проверки.
