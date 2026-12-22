# MediaBot для Telegram

Пришли боту ссылку на открытую публикацию и выбери, что сохранить. Бот умеет отправлять фотографии, видео и альбомы. Фотографию можно запросить файлом, чтобы Telegram не сжимал её повторно.

**[Скачать проект в ZIP](https://github.com/MrLordFax/tg-bot/archive/refs/heads/main.zip)** · [Установка с телефона](#phone) · [Установка с компьютера](#desktop) · [Условия использования](LICENSE)

Работает на [Telegram Serverless](https://core.telegram.org/bots/serverless/). Для основной версии достаточно своего бота в Telegram. VPS, постоянно включённый телефон и ключи платных сервисов не нужны. В меню есть русский, английский и узбекский языки.

**Скачивание и запуск своего бота бесплатны.** Разрешение не распространяется на продажу копий и публикацию изменённых версий. Подробности и условия GitHub указаны в [LICENSE](LICENSE).

<details>
<summary>English · Quick start</summary>

1. [Download the ZIP](https://github.com/MrLordFax/tg-bot/archive/refs/heads/main.zip), extract it and open `MediaBot_Setup.html` locally. The page never needs a bot token.
2. Create a new bot in [@BotFather](https://t.me/BotFather) and enable **Serverless**. Copy the four modules in the order shown below. Use the files in [compact](compact) for the mobile editor.
3. Open your bot, send `/start`, select English with `/lang`, then send `/test` and tap the video button.

Only download material you own or have permission to save. Instagram, X and Pinterest worked in live tests. YouTube and TikTok video delivery is unreliable. [Free download and operation terms](LICENSE).

</details>

<details>
<summary>O‘zbekcha · Tez boshlash</summary>

1. [ZIP arxivini yuklab ol](https://github.com/MrLordFax/tg-bot/archive/refs/heads/main.zip), uni och va `MediaBot_Setup.html` faylini brauzerda ishga tushir. Bu sahifaga bot tokenini kiritma.
2. [@BotFather](https://t.me/BotFather) orqali yangi bot yarat va **Serverless** bo‘limini yoq. [compact](compact) papkasidagi to‘rtta modulni quyidagi tartibda saqla.
3. O‘z botingga `/start` yubor. `/lang` orqali o‘zbek tilini tanla. `/test` yubor va video tugmasini bos.

Faqat o‘zingga tegishli yoki yuklab olishga ruxsat berilgan materiallarni saqla. YouTube va TikTok videolari har doim ham yuklanmaydi. Botni bepul yuklab olish va ishga tushirish [shartlari](LICENSE).

</details>

## Что можно скачать

Результаты проверки в Telegram 22 декабря 2026 года относятся к конкретным публикациям. Сайт может ограничить доступ к другим файлам.

| Площадка | Что удалось проверить |
| --- | --- |
| Instagram | Два Reels со звуком пришли отдельными видео. Бот также умеет разбирать фотографии и карусели. |
| X | Получены фотография, GIF и JPG в виде документа. |
| Pinterest | Оригинал изображения получен файлом JPG. |
| YouTube и Shorts | Работали встроенный просмотр и загрузка обложки. Отдельный MP4 со звуком на проверенных ссылках получить не удалось. |
| TikTok | Бот нашёл варианты качества, но площадка не отдала видео. |
| Pixiv, Reddit, Facebook | Разбор публикаций проверен на тестовых данных. Доставка файлов на реальных ссылках не подтверждена. |

Используй свои материалы или те, которые разрешено скачивать. Бот не входит в аккаунты соцсетей. Закрытые публикации и материалы с обнаруженными возрастными ограничениями не поддерживаются.

<a id="phone"></a>
## Установка с телефона

1. [Скачай архив](https://github.com/MrLordFax/tg-bot/archive/refs/heads/main.zip) и распакуй его. Открой **[MediaBot_Setup.html](MediaBot_Setup.html)** из распакованной папки в браузере. Это локальная страница с кнопками копирования. Токен на ней вводить не нужно.
2. Открой [@BotFather](https://t.me/BotFather), отправь `/newbot`, создай своего бота и включи **Serverless** в его карточке.
3. Сохрани модули по таблице. Если BotFather добавляет расширение `.js` автоматически, введи только имя. Если в новом боте уже есть демонстрационный обработчик, замени его содержимое.
4. Проверь, что в **Handlers** активны `message` и `callback_query` и отображается **In sync**.
5. Открой своего бота, отправь `/start`, затем `/test` и нажми **Видео**. Должен прийти [короткий ролик с цветком](https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4). Теперь можно отправлять по одной ссылке на публикацию.

| Шаг | Раздел | Имя | Код для копирования |
| --- | --- | --- | --- |
| 1 | Library | `sources` | [sources.js](compact/lib/sources.js) |
| 2 | Library | `bot` | [bot.js](compact/lib/bot.js) |
| 3 | Handlers | `message` | [message.js](compact/handlers/message.js) |
| 4 | Handlers | `callback_query` | [callback_query.js](compact/handlers/callback_query.js) |

В папке [compact](compact) модули записаны в одну строку для редактора BotFather. Если редактор обрезал текст, попробуй установку с компьютера. В папке [tgcloud](tgcloud) лежат читаемые исходники.

## Доступ и команды

По умолчанию бот отвечает всем в личных сообщениях. Администратор не назначен. Отправь своему боту `/id`, укажи число в разделе «Личный режим и админка» локальной страницы установки и повторно сохрани **только** модуль `bot` у себя в BotFather. Чтобы ограничить доступ своим аккаунтом, поставь галочку «Отвечать только мне».

| Команда | Действие |
| --- | --- |
| `/start` | Главное меню |
| `/help` | Подсказка по ссылкам |
| `/lang` | Выбор языка |
| `/test` | Проверка отправки видео |
| `/id` | Твой числовой Telegram ID |
| `/admin` | Статистика и пауза для остальных пользователей. Доступно только назначенному владельцу |
| `/forget` | Сброс языка и отключение старых кнопок. История чата остаётся в Telegram |

<a id="desktop"></a>
## Установка с компьютера

Понадобятся Node.js 18 или новее и новый бот с включённым Serverless. Распакуй ZIP и открой терминал в папке с `package.json`. Для основной версии Python не требуется. Корневой файл `requirements.txt` остался от предыдущей реализации.

```sh
npm ci
npm test
npm run check:mobile
npx tgcloud login
npx tgcloud status
npx tgcloud diff
```

Для входа в CLI используй отдельный токен из **BotFather → Serverless → CLI Access → Access token**. Проверь выбранного бота и список изменений. Для новой установки нужны два модуля и два обработчика. Когда всё готово, выполни команду в той же папке.

```sh
npx tgcloud push
```

Для назначения владельца при установке с компьютера измени `settings.owner` в своей локальной копии [tgcloud/lib/bot.js](tgcloud/lib/bot.js) и повторно загрузи модуль. Сборка для телефона командой `npm run build:mobile` использует только исходные публичные настройки.

## Данные и ограничения

- Не публикуй токены, папку `.tgcloud`, свой ID или экземпляр с секретами. В репозитории нет готового аккаунта бота.
- Для X бот передаёт номер публикации в [FxEmbed](https://docs.fxembed.com/api/twitter/operations/2statusid/). Остальные ссылки обрабатываются через соответствующие площадки. Дополнительный видеосервис отключён по умолчанию.
- Бот хранит язык пользователя, состояние паузы и общие счётчики. Кнопки и адреса файлов кэшируются на срок до 10 минут. Повторная отправка в том же чате может использовать Telegram `file_id`.
- На одну публикацию доступно до 20 вложений, по 5 за раз. Если не отправляется альбом, попробуй выбрать номер отдельного файла. Действуют [ограничения Telegram на отправку файлов](https://core.telegram.org/bots/api#sending-files).
- Плеер в сообщении и отдельный файл MP4 — разные способы показа. Когда YouTube не предоставляет готовый MP4 со звуком, для собственных загрузок доступна [Творческая студия YouTube](https://support.google.com/youtube/answer/56100?hl=ru).

[Дополнительный видеомодуль](optional/video/README.md) запускается отдельно и требует хостинга. Его использование может повлечь расходы и не гарантирует доступ к видео. Для установки основного бота он не нужен.
