# Архитектура MoneyDash

MoneyDash — веб-дашборд для анализа доходов и расходов. Он принимает CSV, проверяет записи и показывает сводку по выбранному периоду и категории. Основной сценарий описан в [mvp.md](mvp.md).

## Структура проекта

Корневой `package.json` объединяет `frontend`, `server`, `ui-library` и `shared` через npm workspaces. У клиента и сервера собственные `package.json`, `tsconfig.json` и скрипты сборки и тестирования.

```text
moneydash/
  .gitignore
  README.md
  architecture.md
  mvp.md
  package.json
  package-lock.json
  eslint.config.js
  images/
    dashboard.png
    import.png
  frontend/
    package.json
    eslint.config.js
    jest.config.ts
    tsconfig.json
    index.html
    vite.config.ts
    src/
      api.ts
      main.tsx
      main.test.tsx
      money.ts
      router.tsx
      router.test.tsx
      setupTests.ts
      pages/
        ImportPage.tsx
        DashboardPage.tsx
        NotFoundPage.tsx
      components/
        AppLayout.tsx
        CsvUploadForm.tsx
        DashboardFilters.tsx
        TimelineChart.tsx
        SpendingByCategoryChart.tsx
        StatusMessage.tsx
      styles/
        dashboard.css
  server/
    package.json
    eslint.config.js
    jest.config.js
    tsconfig.json
    src/
      csv.ts
      index.ts
      index.test.ts
  shared/
    package.json
    eslint.config.js
    analytics.ts
  ui-library/
    package.json
    eslint.config.js
    jest.config.ts
    tsconfig.json
    vite.config.ts
    src/
      index.ts
      Chart/
        Chart.tsx
        Chart.css
      MetricCard/
        MetricCard.tsx
        MetricCard.css
      tests/
        Chart.test.tsx
        MetricCard.test.tsx
```

- `frontend` — браузерное приложение React. Vite собирает его в `frontend/dist`. В режиме разработки Vite перенаправляет запросы `/api` в отдельно запущенный Express.
- `server` — приложение Express. Оно отдаёт браузерную сборку из `frontend/dist`. Сервер проверяет CSV, хранит готовые наборы в памяти по `importId` и рассчитывает сводку по фильтрам.
- `shared` — пакет `@moneydash/shared` с типами операции, сводки, фильтров и ответов API. Клиент использует типы, а сервер также вызывает функции агрегации и получения списка категорий. Node.js 24 загружает этот рабочий пакет с поддержкой TypeScript.
- `ui-library` — библиотека `@moneydash/ui-library` с компонентами `MetricCard` и `Chart`. `src/index.ts` задаёт публичный экспорт. Библиотека собирается в ES-модуль с декларациями TypeScript и общим CSS. React и React DOM подключаются как peer-зависимости.

В дереве показаны файлы репозитория. Git игнорирует установленные зависимости `node_modules`, сборки `dist` и отчёты `coverage`.

## Список используемых библиотек

В таблице указаны диапазоны версий. Установленные версии зафиксированы в `package-lock.json`.

| Среда или пакет | Версия | Назначение |
| --- | --- | --- |
| Node.js | 24.x LTS | Запуск сервера и инструментов разработки |
| npm | 11.x | Установка зависимостей и управление workspaces |
| TypeScript | 5.9.x | Типизация приложения, сервера и библиотеки |
| React, React DOM | 19.3.x | Интерфейс и общие UI-компоненты |
| `react-router` | 7.x | Вложенные маршруты и параметры URL |
| Vite, `@vitejs/plugin-react` | 7.x, 5.x | Разработка и сборка приложения и UI-библиотеки |
| Express | 5.2.x | Выдача собранного интерфейса, импорт и сводка через HTTP API |
| Papa Parse | 5.5.x | Разбор CSV на сервере |
| `vite-plugin-dts` | 5.x | Генерация деклараций TypeScript для `ui-library` |
| ESLint, `@eslint/js`, `typescript-eslint`, `@typescript-eslint/eslint-plugin` | 9.x, 9.x, 8.x, 8.x | Базовые правила и проверка TypeScript |
| `eslint-plugin-import`, `eslint-plugin-react`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `globals` | 2.x, 7.x, 7.x, 0.5.x, 17.x | Проверка импортов, React и хуков, настройка глобальных переменных |
| Jest, `@jest/globals`, `jest-environment-jsdom`, `ts-jest`, `ts-node`, `identity-obj-proxy` | 30.x, 30.x, 30.x, 29.4.x, 10.9.x, 3.x | Тесты и покрытие, преобразование TS и TSX, загрузка TS-конфигурации Jest, обработка CSS-импортов в тестах |
| `@testing-library/react`, `@testing-library/dom`, `@testing-library/jest-dom` | 16.x, 10.x, 6.x | Тестирование поведения компонентов и проверка DOM |
| `@types/node`, `@types/react`, `@types/react-dom`, `@types/express`, `@types/papaparse`, `@types/jest` | 26.x, 19.x, 19.x, 5.x, 5.3.x, 30.x | Типы среды, зависимостей и тестов |

## Список разрабатываемых компонентов

| Компонент приложения | Назначение |
| --- | --- |
| `AppLayout` | Общий макет страниц и меню с переходами к импорту и дашборду |
| `ImportPage` | Подсказка о формате CSV и форма загрузки |
| `CsvUploadForm` | Выбор и отправка CSV, показ ошибки сервера с номером строки |
| `DashboardPage` | Сводка, карточки, фильтры и графики по загруженным операциям |
| `DashboardFilters` | Выбор периода и категории операций, сброс фильтров |
| `TimelineChart` | Доходы и расходы по дням, половинам месяца, сезонам или годам с горизонтальной прокруткой длинной оси |
| `SpendingByCategoryChart` | Горизонтальные полосы расходов по категориям с отдельной строкой для названия и суммы |
| `StatusMessage` | Сообщения о выборе файла, загрузке, ошибках и пустой выборке |
| `NotFoundPage` | Сообщение о неизвестном адресе и ссылка на импорт |

| Компонент `ui-library` | Назначение |
| --- | --- |
| `MetricCard` | Карточка с заголовком, значением и необязательным процентом изменения. В дашборде показывает суммы в рублях |
| `Chart` | Адаптивный SVG-график с двумя рядами и легендой для линейного режима, столбчатым режимом и подсказками по значениям |

## Структура роутинга

Все страницы вложены в корневой маршрут с макетом `AppLayout`.

| Путь | Страница | Поведение |
| --- | --- | --- |
| `/` | `ImportPage` | Индексный маршрут с формой импорта CSV |
| `/dashboard` | `DashboardPage` | Пустой дашборд с переходом к импорту |
| `/dashboard/:importId` | `DashboardPage` | Идентификатор открывает загруженный набор. Если набор недоступен, страница предлагает повторить импорт. Параметры `from`, `to` и `category` задают фильтры |
| `*` | `NotFoundPage` | Обработка неизвестных адресов |

Все маршруты доступны без авторизации.

## HTTP API

| Метод и путь | Запрос | Успешный ответ |
| --- | --- | --- |
| `POST /api/imports` | Содержимое CSV в UTF-8 в теле запроса. Заголовок `Content-Type: text/csv; charset=utf-8`. Столбцы и ограничения описаны в [mvp.md](mvp.md#формат-csv) | `201 Created` и JSON `{"importId":"b27f8c13-41c5-4645-8aec-bbc19fb49962"}` |
| `GET /api/imports/:importId/summary` | Идентификатор, полученный при импорте. Необязательные параметры `from`, `to` и `category` | `200 OK` и JSON со сводкой `SummaryResponse` |

Даты `from` и `to` задаются в формате `YYYY-MM-DD`. Обе границы входят в диапазон. `category` фильтрует операции по точному совпадению имени категории. Без параметров возвращается сводка по всему набору. Если фильтры не нашли операций, итоговые суммы равны нулю, а `monthly`, `timeline.points` и `spending` пусты.

Денежные значения в сводке передаются целыми числами в копейках. `balance` равен разнице доходов и расходов. В `monthly` месяц задаётся в формате `YYYY-MM`. В `timeline` передаются шаг группировки и точки с датой начала интервала в формате `YYYY-MM-DD`. Указанные даты фильтра задают границы графика, а отсутствующие границы берутся из первой и последней подходящей операции. Интервал без операций получает нулевые значения. Для пустой выборки `timeline.points` пуст. В `spending` входят суммы расходов по категориям. `categories` содержит все категории набора независимо от текущих фильтров.

```json
{
  "income": 150000,
  "expense": 42500,
  "balance": 107500,
  "monthly": [{ "month": "2026-01", "income": 150000, "expense": 42500 }],
  "timeline": { "scale": "day", "points": [{ "date": "2026-01-05", "income": 150000, "expense": 42500 }] },
  "spending": [{ "category": "Продукты", "amount": 42500 }],
  "categories": ["Зарплата", "Продукты"]
}
```

Формат ошибки — JSON с текстом `message` и необязательным целым числом `row`. Поле `row` содержит физический номер строки CSV, начиная с 1. Заголовок занимает строку 1. Если запись занимает несколько строк, указывается её первая строка. У ошибок, которые нельзя привязать к строке, поле отсутствует.

| Статус | Причина | Пример JSON |
| --- | --- | --- |
| `400 Bad Request` | Пустой CSV, ошибка заголовка или записи. При ошибке файл целиком отклоняется | `{"message":"Некорректная дата","row":3}` |
| `400 Bad Request` | Некорректные фильтры сводки | `{"message":"Дата начала позже даты окончания"}` |
| `404 Not Found` | Набор с таким `importId` отсутствует | `{"message":"Импорт не найден"}` |
| `404 Not Found` | Неизвестный маршрут API | `{"message":"Эндпоинт не найден"}` |
| `415 Unsupported Media Type` | Тело запроса передано с другим MIME-типом | `{"message":"Отправьте файл в формате text/csv"}` |

Маршруты зарегистрированы в `server/src/index.ts`, разбор и проверка записей находятся в `server/src/csv.ts`. При ошибке импорта набор не сохраняется. Ответы API не кэшируются браузером, поскольку данные набора хранятся до перезапуска сервера.

## Использование библиотеки общих компонентов в основном приложении

`frontend` подключает `@moneydash/ui-library` как зависимость и загружает её стили из `@moneydash/ui-library/style.css`. На `DashboardPage` компонент `MetricCard` показывает суммы доходов, расходов и разницу. Компонент `TimelineChart` передаёт данные для отрисовки в `Chart`.
