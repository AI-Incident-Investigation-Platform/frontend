# Срез Backend · 13 декабря 2026

Просмотрены 15 репозиториев организации. Ниже зафиксированы SHA, маршруты из исходников и известные точки расхождения. Срез получен из Git, доступность развёрнутых сервисов и секреты стенда не проверялись. Полные SHA доступны по ссылкам.

| Репозиторий | Проверенные ревизии | Что берёт Frontend |
|---|---|---|
| frontend | [main · 156db65](https://github.com/AI-Incident-Investigation-Platform/frontend/tree/156db65) | Готовая моковая вёрстка, существующий роутер и тесты. План подключения в [dev · 17c1fad](https://github.com/AI-Incident-Investigation-Platform/frontend/tree/17c1fad) |
| auth | [main · 0d0edbb](https://github.com/AI-Incident-Investigation-Platform/auth/tree/0d0edbb), [dev · 319584b](https://github.com/AI-Incident-Investigation-Platform/auth/tree/319584b) | OTP без пароля, HttpOnly-сессия, смена почты. У dev переработана доставка |
| users | [main · a03523a](https://github.com/AI-Incident-Investigation-Platform/users/tree/a03523a), [dev · 97aeb7b](https://github.com/AI-Incident-Investigation-Platform/users/tree/97aeb7b) | Профиль, аватары, поиск и lookup. В dev страничный поиск и внутренний lookup почты |
| projects | [main · 146a248](https://github.com/AI-Incident-Investigation-Platform/projects/tree/146a248), [dev · 0879150](https://github.com/AI-Incident-Investigation-Platform/projects/tree/0879150) | Проекты, ACL, каталог, выкатки, правила, бюджеты и удаление. Новые возможности требуют версии с dev |
| incidents | [main · d5ba6ad](https://github.com/AI-Incident-Investigation-Platform/incidents/tree/d5ba6ad), [dev · 30f2195](https://github.com/AI-Incident-Investigation-Platform/incidents/tree/30f2195) | Overview, инциденты, попытки, Evidence/RCA, Review, квитанции |
| realtime | [main · bf7f682](https://github.com/AI-Incident-Investigation-Platform/realtime/tree/bf7f682), [dev · 116232f](https://github.com/AI-Incident-Investigation-Platform/realtime/tree/116232f) | Browser WS, replay из incidents, live-события |
| integrations | [main · 1d2abae](https://github.com/AI-Incident-Investigation-Platform/integrations/tree/1d2abae), [dev · e049b24](https://github.com/AI-Incident-Investigation-Platform/integrations/tree/e049b24) | Источники, репозитории и Explorer; cookie и Origin реализованы |
| ingest | [main · e387109](https://github.com/AI-Incident-Investigation-Platform/ingest/tree/e387109), [dev · 923060a](https://github.com/AI-Incident-Investigation-Platform/ingest/tree/923060a) | Внешние отправители используют три ingest API; в UI только управление ключом и просмотр квитанции |
| content | [main · 8306a77](https://github.com/AI-Incident-Investigation-Platform/content/tree/8306a77), [dev · 30e5e71](https://github.com/AI-Incident-Investigation-Platform/content/tree/30e5e71) | Документы, файлы и PDF. В dev реализованы HttpOnly-cookie и проверка Origin |
| notifications | [main · 9e83552](https://github.com/AI-Incident-Investigation-Platform/notifications/tree/9e83552), [dev · acb4ba4](https://github.com/AI-Incident-Investigation-Platform/notifications/tree/acb4ba4) | Inbox, предпочтения, Telegram, webhooks. В dev реализованы HttpOnly-cookie и проверка Origin |
| email | [main · b65e2ee](https://github.com/AI-Incident-Investigation-Platform/email/tree/b65e2ee), [dev · a26c08c](https://github.com/AI-Incident-Investigation-Platform/email/tree/a26c08c) | Асинхронная доставка. Браузер работает с auth, projects и notifications |
| ai_agent | [main · 89f7833](https://github.com/AI-Incident-Investigation-Platform/ai_agent/tree/89f7833), [dev · 29ad6b4](https://github.com/AI-Incident-Investigation-Platform/ai_agent/tree/29ad6b4) | Внутренние Start/Status/Cancel/Result, callbacks, LangGraph/PostgreSQL/outbox. Браузер читает проекцию из incidents |
| infra | [main · a5ab65e](https://github.com/AI-Incident-Investigation-Platform/infra/tree/a5ab65e), [dev · f1b689f](https://github.com/AI-Incident-Investigation-Platform/infra/tree/f1b689f) | k3d/Traefik и зависимости. Ingress конкретных API находится в репозиториях сервисов |
| aiip-kit | [main · 078a1be](https://github.com/AI-Incident-Investigation-Platform/aiip-kit/tree/078a1be), [dev · c5d0621](https://github.com/AI-Incident-Investigation-Platform/aiip-kit/tree/c5d0621) | Внутренние сервисные токены, ACL, события и ошибки. SDK для браузера здесь нет |
| docs | [main · 5db1cad](https://github.com/AI-Incident-Investigation-Platform/docs/tree/5db1cad), [dev · fe922e1](https://github.com/AI-Incident-Investigation-Platform/docs/tree/fe922e1) | Сводный OpenAPI, WS, auth и ingest; сверять с owner-кодом для целевого SHA |

Рабочий профиль для подключения — зафиксированный набор `dev` (включая соответствующие версии gateway и зависимостей). `main` у большинства сервисов остался на старых ревизиях. Для стенда отдельно проверьте фактически развёрнутые SHA. Ссылки инвентаря ведут к роутерам `dev`.

## Изменения после среза 9 декабря

Сравнили `main`, текущий `dev` и предыдущие ревизии всех 15 репозиториев. Состав зарегистрированных маршрутов `dev` совпал со старым инвентарём: **141 HTTP-операция и один WebSocket**. Изменились авторизация, права, обработка повторных запросов и схемы ответов. Статический [публичный OpenAPI](https://github.com/AI-Incident-Investigation-Platform/docs/blob/fe922e1/contracts/openapi/main-public.openapi.yaml) теперь описывает ранее реализованные операции projects, меняет старое описание `GET /api/v1/deployments` на `GET /api/v1/projects/{project_id}/deployments` и отражает страничную пагинацию projects/users. На устаревшие маршруты из `main` спецификации не ориентироваться.

- [Incidents](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/docs/endpoints.md) — публичное API использует cookie, мутации проверяют Origin, Review и Resolve/Reopen поддерживают необязательный `Idempotency-Key`. Ошибки содержат `error.request_id` и `X-Request-ID`, валидация полей использует `error.details.errors[]`.
- [Realtime](https://github.com/AI-Incident-Investigation-Platform/realtime/blob/116232f/docs/endpoints.md) — replay с cookie, повторные проверки `report.read` и REST-сверка для тем project/inbox, где пропуски возможны при открытом соединении.
- [Content](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/security.py) и [notifications](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/security.py) — cookie и Origin. Для DTO проверяйте новые роутеры и схемы соответствующего модуля, даже если локальный `docs/endpoints.md` ещё описывает старую версию.
- [AI](https://github.com/AI-Incident-Investigation-Platform/ai_agent/tree/29ad6b4) не менялся с 9 декабря. Терминальное демо с несколькими файлами помогает подготовить Evidence/RCA для FE-15 и FE-24. `POST /payments` относится к тестовому сервису и находится вне API платформы.
- Auth, users, projects, integrations, ingest и email также меняли внутренние зависимости, конфигурацию либо валидацию и сериализацию DTO. Infra отключила трассировку самого gateway: её наличие не использовать как критерий сквозной приёмки. Проверка маршрутизации, логов и трейсов прикладных сервисов остаётся отдельной.

## Важные расхождения и владельцы

| Условие | Что видно в коде | Что закрывает разрыв |
|---|---|---|
| Browser auth в incidents | Dev использует HttpOnly-cookie на всех публичных ручках, мутации проверяют Origin. У main большая часть ручек ожидает Bearer | FE-09/12/24 проверяют cookie и Origin на одном профиле стенда, без клиентской подстановки токена |
| Browser auth в content/notifications | Dev принимает cookie и проверяет Origin; на старом main требуется Bearer. Integrations принимает cookie | FE-17/22/23/24 проверяют защищённые чтения и записи на целевых SHA через gateway |
| Страницы списков | projects/users main использовали курсоры; dev использует `page/per_page` на соответствующих списках. Members, roles, invitations, lookup имеют собственные обёртки | FE-09/11 закрепляют профиль по SHA, контрактные тесты на каждый реально выбранный формат |
| Топология и конфигурация | Projects dev регистрирует топологию, health, deployments, config, alert-rules, budgets и deletion; сводный OpenAPI обновлён | FE-16/20/21 подключают существующие маршруты и сверяют DTO владельца. В budgets есть лимиты, поля модели и runtime отсутствуют |
| Зависимость Overview от каталога | incidents запрашивает сервисы и топологию из projects. Неуспех upstream может вернуть 503 | Стенд с нужными projects-роутами; UI оставляет ошибку блока KPI и запрашивает реестр независимо |
| Проекция прогресса | ai_agent dev отправляет `data.step`, incidents читает `data.current_step`; счётчик инструментов меняется на tool-событиях. Наличие детальной ленты нельзя выводить из схемы | Владельцы AI/incidents сверяют producer и projection на стенде. FE-14 делает reconciliation; отображает бюджет, счётчик и события только из подтверждённых полей |
| Доступ к материалам | `project.read` даёт только технические вехи timeline. Полный timeline, GET Review, события, гипотезы, Evidence и RCA требуют `report.read`. `review.write` разрешает POST отдельно | FE-11/12/14/15 очищают кэш и видимые артефакты после отзыва прав, переподписываются и повторно читают доступные данные |
| Дедлайн и поздний итог | Main Backend ведёт свой дедлайн от создания, AI — свой от принятого запуска. Терминальный результат может прийти после закрытия и не опубликовать новый отчёт. Терминальное событие может опередить запись отчёта | Владельцы AI/incidents проверяют совместимый дедлайн и семантику позднего результата. FE-15 поддерживает исход без RCA и ограниченное ожидание отчёта |
| Контекст и доставка | projects dev имеет внутренний investigation-context. Доступ AI к нему через incidents, OAuth service scopes, MCP, источники и совместимость outbox проверяются только вместе | Backend/infra предоставляют рабочий стенд с зафиксированными SHA и тестовым инцидентом; терминальное демо ai_agent отдельно от браузерной приёмки |
| Постановка в очередь | Auth dev возвращает `delivery_status` о постановке письма; ingest возвращает `queued` и квитанцию | Показывать «запрос принят»; доставку письма подтверждает получение кода, исход ingest — квитанция |

## Инвентарь маршрутов

Маршруты ниже получены из зарегистрированных публичных роутеров в выбранных SHA. Имена placeholder взяты из кода. `/api/v1` включён в каждый путь. Endpoint сам по себе не подтверждает права, сетевую доступность или готовность потребителя события.

### auth · 9 HTTP · FE-10

| Метод | Путь | Роутер |
|---|---|---|
| POST | `/api/v1/auth/email/change` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/319584b/src/api/auth/v1/router.py#L65) |
| POST | `/api/v1/auth/email/change/verify` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/319584b/src/api/auth/v1/router.py#L75) |
| POST | `/api/v1/auth/login` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/319584b/src/api/auth/v1/router.py#L38) |
| POST | `/api/v1/auth/logout` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/319584b/src/api/auth/v1/router.py#L95) |
| GET | `/api/v1/auth/me` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/319584b/src/api/auth/v1/router.py#L105) |
| POST | `/api/v1/auth/otp/resend` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/319584b/src/api/auth/v1/router.py#L59) |
| POST | `/api/v1/auth/otp/verify` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/319584b/src/api/auth/v1/router.py#L44) |
| POST | `/api/v1/auth/refresh` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/319584b/src/api/auth/v1/router.py#L85) |
| POST | `/api/v1/auth/register` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/319584b/src/api/auth/v1/router.py#L30) |

### users · 9 HTTP · FE-10 / FE-19

| Метод | Путь | Роутер |
|---|---|---|
| GET | `/api/v1/users` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/97aeb7b/src/api/users/v1/router.py#L98) |
| GET | `/api/v1/users/lookup` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/97aeb7b/src/api/users/v1/router.py#L86) |
| GET | `/api/v1/users/me` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/97aeb7b/src/api/users/v1/router.py#L26) |
| PATCH | `/api/v1/users/me` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/97aeb7b/src/api/users/v1/router.py#L34) |
| DELETE | `/api/v1/users/me/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/97aeb7b/src/api/users/v1/router.py#L69) |
| PUT | `/api/v1/users/me/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/97aeb7b/src/api/users/v1/router.py#L58) |
| GET | `/api/v1/users/username-availability` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/97aeb7b/src/api/users/v1/router.py#L76) |
| GET | `/api/v1/users/{user_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/97aeb7b/src/api/users/v1/router.py#L116) |
| GET | `/api/v1/users/{user_id}/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/97aeb7b/src/api/users/v1/router.py#L124) |

### projects · 49 HTTP · FE-11 / FE-16 / FE-19 / FE-20 / FE-21

| Метод | Путь | Роутер |
|---|---|---|
| GET | `/api/v1/deployments/{deployment_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/deployments/v1/router.py#L64) |
| DELETE | `/api/v1/environments/{environment_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/environments/v1/router.py#L74) |
| PATCH | `/api/v1/environments/{environment_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/environments/v1/router.py#L59) |
| GET | `/api/v1/invitations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/invitations/v1/router.py#L53) |
| POST | `/api/v1/invitations/{invitation_id}/accept` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/invitations/v1/router.py#L63) |
| POST | `/api/v1/invitations/{invitation_id}/decline` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/invitations/v1/router.py#L73) |
| GET | `/api/v1/projects` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/projects/v1/router.py#L23) |
| POST | `/api/v1/projects` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/projects/v1/router.py#L42) |
| DELETE | `/api/v1/projects/{project_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/project_deletion/v1/router.py#L14) |
| GET | `/api/v1/projects/{project_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/projects/v1/router.py#L54) |
| PATCH | `/api/v1/projects/{project_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/projects/v1/router.py#L64) |
| GET | `/api/v1/projects/{project_id}/alert-rules` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/project_config/v1/router.py#L25) |
| POST | `/api/v1/projects/{project_id}/alert-rules` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/project_config/v1/router.py#L42) |
| DELETE | `/api/v1/projects/{project_id}/alert-rules/{rule_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/project_config/v1/router.py#L63) |
| GET | `/api/v1/projects/{project_id}/alert-rules/{rule_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/project_config/v1/router.py#L32) |
| PATCH | `/api/v1/projects/{project_id}/alert-rules/{rule_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/project_config/v1/router.py#L52) |
| GET | `/api/v1/projects/{project_id}/api-tokens` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/api_tokens/v1/router.py#L25) |
| POST | `/api/v1/projects/{project_id}/api-tokens` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/api_tokens/v1/router.py#L47) |
| DELETE | `/api/v1/projects/{project_id}/api-tokens/{token_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/api_tokens/v1/router.py#L72) |
| DELETE | `/api/v1/projects/{project_id}/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/projects/v1/router.py#L89) |
| GET | `/api/v1/projects/{project_id}/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/projects/v1/router.py#L98) |
| PUT | `/api/v1/projects/{project_id}/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/projects/v1/router.py#L79) |
| GET | `/api/v1/projects/{project_id}/budgets` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/project_config/v1/router.py#L73) |
| PUT | `/api/v1/projects/{project_id}/budgets` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/project_config/v1/router.py#L80) |
| GET | `/api/v1/projects/{project_id}/config` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/project_config/v1/router.py#L17) |
| GET | `/api/v1/projects/{project_id}/deletion` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/project_deletion/v1/router.py#L26) |
| GET | `/api/v1/projects/{project_id}/deployments` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/deployments/v1/router.py#L16) |
| GET | `/api/v1/projects/{project_id}/environments` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/environments/v1/router.py#L22) |
| POST | `/api/v1/projects/{project_id}/environments` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/environments/v1/router.py#L44) |
| GET | `/api/v1/projects/{project_id}/invitations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/invitations/v1/router.py#L29) |
| POST | `/api/v1/projects/{project_id}/invitations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/invitations/v1/router.py#L18) |
| DELETE | `/api/v1/projects/{project_id}/invitations/{invitation_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/invitations/v1/router.py#L43) |
| GET | `/api/v1/projects/{project_id}/members` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/members/v1/router.py#L22) |
| DELETE | `/api/v1/projects/{project_id}/members/{user_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/members/v1/router.py#L44) |
| PATCH | `/api/v1/projects/{project_id}/members/{user_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/members/v1/router.py#L32) |
| GET | `/api/v1/projects/{project_id}/my-permissions` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/members/v1/router.py#L54) |
| GET | `/api/v1/projects/{project_id}/roles` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/members/v1/router.py#L74) |
| GET | `/api/v1/projects/{project_id}/services` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/monitored_services/v1/router.py#L26) |
| POST | `/api/v1/projects/{project_id}/services` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/monitored_services/v1/router.py#L47) |
| GET | `/api/v1/projects/{project_id}/topology` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/monitored_services/v1/router.py#L142) |
| POST | `/api/v1/projects/{project_id}/transfer` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/members/v1/router.py#L64) |
| DELETE | `/api/v1/services/{service_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/monitored_services/v1/router.py#L102) |
| GET | `/api/v1/services/{service_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/monitored_services/v1/router.py#L69) |
| PATCH | `/api/v1/services/{service_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/monitored_services/v1/router.py#L79) |
| GET | `/api/v1/services/{service_id}/dependencies` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/monitored_services/v1/router.py#L111) |
| DELETE | `/api/v1/services/{service_id}/dependencies/{to_service_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/monitored_services/v1/router.py#L132) |
| PUT | `/api/v1/services/{service_id}/dependencies/{to_service_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/monitored_services/v1/router.py#L121) |
| GET | `/api/v1/services/{service_id}/deployments` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/deployments/v1/router.py#L42) |
| GET | `/api/v1/services/{service_id}/health` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/0879150/src/api/monitored_services/v1/router.py#L153) |

### incidents · 22 HTTP · FE-12–15 / FE-20

| Метод | Путь | Роутер |
|---|---|---|
| GET | `/api/v1/evidence/{evidence_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/reports/router.py#L53) |
| GET | `/api/v1/incidents` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/incidents/router.py#L65) |
| POST | `/api/v1/incidents` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/incidents/router.py#L53) |
| GET | `/api/v1/incidents/{incident_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/incidents/router.py#L100) |
| PATCH | `/api/v1/incidents/{incident_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/incidents/router.py#L106) |
| GET | `/api/v1/incidents/{incident_id}/alerts` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/reports/router.py#L59) |
| GET | `/api/v1/incidents/{incident_id}/investigations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/investigations/router.py#L32) |
| POST | `/api/v1/incidents/{incident_id}/investigations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/investigations/router.py#L21) |
| GET | `/api/v1/incidents/{incident_id}/reviews` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/incidents/router.py#L177) |
| POST | `/api/v1/incidents/{incident_id}/reviews` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/incidents/router.py#L161) |
| PATCH | `/api/v1/incidents/{incident_id}/status` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/incidents/router.py#L123) |
| GET | `/api/v1/incidents/{incident_id}/timeline` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/incidents/router.py#L147) |
| GET | `/api/v1/ingest/receipts/{receipt_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/receipts/router.py#L14) |
| GET | `/api/v1/investigations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/investigations/router.py#L40) |
| GET | `/api/v1/investigations/{investigation_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/investigations/router.py#L54) |
| POST | `/api/v1/investigations/{investigation_id}/cancel` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/investigations/router.py#L62) |
| GET | `/api/v1/investigations/{investigation_id}/events` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/reports/router.py#L25) |
| GET | `/api/v1/investigations/{investigation_id}/evidence` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/reports/router.py#L43) |
| GET | `/api/v1/investigations/{investigation_id}/hypotheses` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/reports/router.py#L37) |
| GET | `/api/v1/investigations/{investigation_id}/report` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/reports/router.py#L16) |
| POST | `/api/v1/investigations/{investigation_id}/retry` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/investigations/router.py#L70) |
| GET | `/api/v1/overview` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/src/api/incidents/router.py#L37) |

### integrations · 17 HTTP · FE-17 / FE-18

| Метод | Путь | Роутер |
|---|---|---|
| GET | `/api/v1/integration-types` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/integrations/router.py#L21) |
| GET | `/api/v1/integrations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/integrations/router.py#L49) |
| POST | `/api/v1/integrations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/integrations/router.py#L41) |
| DELETE | `/api/v1/integrations/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/integrations/router.py#L81) |
| GET | `/api/v1/integrations/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/integrations/router.py#L64) |
| PATCH | `/api/v1/integrations/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/integrations/router.py#L72) |
| GET | `/api/v1/integrations/{id}/checks` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/integrations/router.py#L94) |
| POST | `/api/v1/integrations/{id}/test` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/integrations/router.py#L86) |
| GET | `/api/v1/repositories` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/repositories/router.py#L23) |
| POST | `/api/v1/repositories` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/repositories/router.py#L15) |
| DELETE | `/api/v1/repositories/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/repositories/router.py#L51) |
| GET | `/api/v1/repositories/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/repositories/router.py#L34) |
| PATCH | `/api/v1/repositories/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/repositories/router.py#L42) |
| POST | `/api/v1/telemetry/logs/search` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/telemetry/router.py#L17) |
| POST | `/api/v1/telemetry/metrics/query` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/telemetry/router.py#L22) |
| GET | `/api/v1/telemetry/traces` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/telemetry/router.py#L29) |
| GET | `/api/v1/telemetry/traces/{trace_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/e049b24/src/api/telemetry/router.py#L43) |

### ingest · 3 HTTP · FE-20 · внешний отправитель

| Метод | Путь | Роутер |
|---|---|---|
| POST | `/api/v1/ingest/alertmanager` | [исходник](https://github.com/AI-Incident-Investigation-Platform/ingest/blob/923060a/src/api/ingest/router.py#L22) |
| POST | `/api/v1/ingest/alerts` | [исходник](https://github.com/AI-Incident-Investigation-Platform/ingest/blob/923060a/src/api/ingest/router.py#L14) |
| POST | `/api/v1/ingest/deployments` | [исходник](https://github.com/AI-Incident-Investigation-Platform/ingest/blob/923060a/src/api/ingest/router.py#L32) |

### content · 17 HTTP · FE-22

| Метод | Путь | Роутер |
|---|---|---|
| DELETE | `/api/v1/attachments/{target_type}/{target_id}/{file_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/files/v1/router.py#L73) |
| PUT | `/api/v1/attachments/{target_type}/{target_id}/{file_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/files/v1/router.py#L60) |
| DELETE | `/api/v1/documents/{document_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/documents/v1/router.py#L95) |
| GET | `/api/v1/documents/{document_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/documents/v1/router.py#L63) |
| PATCH | `/api/v1/documents/{document_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/documents/v1/router.py#L75) |
| DELETE | `/api/v1/documents/{document_id}/links/{target_type}/{target_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/documents/v1/router.py#L141) |
| PUT | `/api/v1/documents/{document_id}/links/{target_type}/{target_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/documents/v1/router.py#L128) |
| GET | `/api/v1/documents/{document_id}/versions` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/documents/v1/router.py#L104) |
| GET | `/api/v1/documents/{document_id}/versions/{version}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/documents/v1/router.py#L114) |
| GET | `/api/v1/exports/{export_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/exports/v1/router.py#L28) |
| DELETE | `/api/v1/files/{file_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/files/v1/router.py#L51) |
| GET | `/api/v1/files/{file_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/files/v1/router.py#L41) |
| GET | `/api/v1/projects/{project_id}/documents` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/documents/v1/router.py#L25) |
| POST | `/api/v1/projects/{project_id}/documents` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/documents/v1/router.py#L43) |
| POST | `/api/v1/projects/{project_id}/exports` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/exports/v1/router.py#L15) |
| POST | `/api/v1/uploads` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/files/v1/router.py#L15) |
| POST | `/api/v1/uploads/{file_id}/complete` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/files/v1/router.py#L31) |

### notifications · 15 HTTP · FE-23

| Метод | Путь | Роутер |
|---|---|---|
| GET | `/api/v1/channels` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/channels/router.py#L21) |
| POST | `/api/v1/channels/telegram/link` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/channels/router.py#L15) |
| DELETE | `/api/v1/channels/{channel_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/channels/router.py#L27) |
| GET | `/api/v1/inbox` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/inbox/router.py#L15) |
| POST | `/api/v1/inbox/read` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/inbox/router.py#L33) |
| GET | `/api/v1/inbox/unread-count` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/inbox/router.py#L28) |
| DELETE | `/api/v1/inbox/{item_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/inbox/router.py#L40) |
| GET | `/api/v1/notification-preferences` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/preferences/router.py#L12) |
| PUT | `/api/v1/notification-preferences` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/preferences/router.py#L20) |
| GET | `/api/v1/projects/{project_id}/webhooks` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/webhooks/router.py#L22) |
| POST | `/api/v1/projects/{project_id}/webhooks` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/webhooks/router.py#L30) |
| DELETE | `/api/v1/projects/{project_id}/webhooks/{hook_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/webhooks/router.py#L50) |
| PATCH | `/api/v1/projects/{project_id}/webhooks/{hook_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/webhooks/router.py#L38) |
| GET | `/api/v1/webhooks/{hook_id}/deliveries` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/webhooks/router.py#L66) |
| POST | `/api/v1/webhooks/{hook_id}/test` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/webhooks/router.py#L58) |

### WebSocket, служебные и внешние границы

- [realtime](https://github.com/AI-Incident-Investigation-Platform/realtime/blob/116232f/docs/endpoints.md) — один браузерный WebSocket `/ws/v1/events`, темы `investigation`, `project`, `inbox`. [Команды и форматы кадров](https://github.com/AI-Incident-Investigation-Platform/docs/blob/fe922e1/contracts/WEBSOCKET.md).
- [ai_agent](https://github.com/AI-Incident-Investigation-Platform/ai_agent/blob/29ad6b4/src/ai_agent/api/routes/investigations.py) — внутренние `POST /internal/v1/investigations`, `GET /internal/v1/investigations/{investigation_id}`, `POST …/cancel`, `GET …/result`. [Адаптер incidents и результаты](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/30f2195/docs/endpoints.md). OAuth, JWKS, metrics, ready, RabbitMQ, MCP, LLM и базы не имеют мест в браузерном клиенте.
- [email](https://github.com/AI-Incident-Investigation-Platform/email/blob/5e45b22/docs/endpoints.md) — очереди urgent/transactional/bulk и пробы здоровья. Browser API отсутствует.
- [Telegram callback](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/acb4ba4/src/api/telegram/router.py) — серверный вход. Пользователь работает с каналами в FE-23.
- [Файлы](https://github.com/AI-Incident-Investigation-Platform/content/blob/30e5e71/src/api/files/v1/router.py) — подтверждённое исключение к запросам на общий origin: presigned PUT или скачивание по ссылке, выданной content, после проверки схемы и origin хранилища. Без cookie или bearer платформы на этом origin.
