# Backend v1.0.0 · срез от 15 декабря 2026

Проверены 15 репозиториев организации. Для 13 сервисов, библиотек и документации с тегом `v1.0.0` тег указывает на HEAD `main` и `dev` на момент проверки. Срез описывает исходники релиза. Доступность стенда и фактические версии образов проверяются в FE-24.

| Репозиторий | Проверенные ревизии | Что берёт Frontend |
|---|---|---|
| frontend | [main · 156db65](https://github.com/AI-Incident-Investigation-Platform/frontend/tree/156db65) | Готовая моковая вёрстка, существующий роутер и тесты. План подключения в [dev · 2a150b1](https://github.com/AI-Incident-Investigation-Platform/frontend/tree/2a150b1) |
| auth | [v1.0.0 · a984ecf](https://github.com/AI-Incident-Investigation-Platform/auth/tree/a984ecf) | OTP без пароля, HttpOnly-сессия, refresh, смена почты |
| users | [v1.0.0 · b25a6a6](https://github.com/AI-Incident-Investigation-Platform/users/tree/b25a6a6) | Профиль, аватары, постраничный поиск и пакетный lookup |
| projects | [v1.0.0 · ce55080](https://github.com/AI-Incident-Investigation-Platform/projects/tree/ce55080) | Проекты, права, окружения, каталог, выкатки, правила, бюджеты и удаление |
| incidents | [v1.0.0 · b819b6e](https://github.com/AI-Incident-Investigation-Platform/incidents/tree/b819b6e) | Overview, инциденты, попытки, Evidence/RCA, Review и квитанции |
| realtime | [v1.0.0 · c55a8c0](https://github.com/AI-Incident-Investigation-Platform/realtime/tree/c55a8c0) | WebSocket, replay из incidents, права на live-доставку |
| integrations | [v1.0.0 · 536bd4c](https://github.com/AI-Incident-Investigation-Platform/integrations/tree/536bd4c) | Источники, репозитории и Explorer |
| ingest | [v1.0.0 · ed12507](https://github.com/AI-Incident-Investigation-Platform/ingest/tree/ed12507) | Три API приёма для внешних отправителей. Браузер управляет ключами и читает квитанции через incidents |
| content | [v1.0.0 · 3493c24](https://github.com/AI-Incident-Investigation-Platform/content/tree/3493c24) | Документы, файлы и PDF. Cookie и Origin |
| notifications | [v1.0.0 · 9b2ba96](https://github.com/AI-Incident-Investigation-Platform/notifications/tree/9b2ba96) | Inbox, предпочтения inbox/email, webhooks. Cookie и Origin |
| email | [v1.0.0 · 8a28df6](https://github.com/AI-Incident-Investigation-Platform/email/tree/8a28df6) | Асинхронная доставка. Браузер обращается к auth, projects и notifications |
| ai_agent | [main · 89f7833](https://github.com/AI-Incident-Investigation-Platform/ai_agent/tree/89f7833), [dev · 29ad6b4](https://github.com/AI-Incident-Investigation-Platform/ai_agent/tree/29ad6b4) | Тег `v1.0.0` отсутствует. Для сквозного прогона согласуйте отдельный образ. Браузер читает проекцию из incidents |
| infra | [v1.0.0 · 40759da](https://github.com/AI-Incident-Investigation-Platform/infra/tree/40759da) | k3d и Traefik. Манифесты маршрутов лежат в сервисных репозиториях |
| aiip-kit | [v1.0.0 · c5d0621](https://github.com/AI-Incident-Investigation-Platform/aiip-kit/tree/c5d0621) | Служебные токены, ACL, события и ошибки для серверных клиентов |
| docs | [v1.0.0 · 5ba0981](https://github.com/AI-Incident-Investigation-Platform/docs/tree/5ba0981) | Сводный публичный OpenAPI, WS, auth и ingest |

Рабочий профиль для подключения — релизные SHA из таблицы. Прежде чем подключать живой UI, сверяйте образ каждого сервиса и gateway на целевом стенде. Публичные URL сохраняют префикс `/api/v1`, а WebSocket — адрес `/ws/v1/events`.

## Что изменилось в v1.0.0

- Роутеры и [сводный OpenAPI релиза](https://github.com/AI-Incident-Investigation-Platform/docs/blob/5ba0981/contracts/openapi/main-public.openapi.yaml) совпадают по набору **138 публичных HTTP-операций**, включая три операции приёма сигналов для внешних отправителей. В предыдущем инвентаре была 141 операция. WebSocket остаётся один.
- Notifications убрал `GET /api/v1/channels`, `POST /api/v1/channels/telegram/link` и `DELETE /api/v1/channels/{channel_id}`, а также внутренний Telegram webhook. В запросах предпочтений допустимы только `inbox` и `email`. Inbox, предпочтения и webhooks остаются в FE-23. [Роутеры и модели notifications](https://github.com/AI-Incident-Investigation-Platform/notifications/tree/9b2ba96/src/api).
- Свежий OpenAPI убрал устаревшее описание `GET /api/v1/settings`, которого уже не было в роутерах. Настройки собираются из API их владельцев. Схемы теперь описывают документы, экспорт, Inbox, webhooks и другие существующие маршруты. Постраничные списки users/projects используют `page/per_page`; у incidents и остальных коллекций сохраняются собственные курсоры.
- Ingest публикует алерты Alertmanager параллельно внутри группы. Успешный `receipt_ids` идёт в порядке входа. На `429/503` часть пачки уже может быть принята. Договор для внешнего отправителя и экран квитанции разделены в FE-20. [Контракт ingest](https://github.com/AI-Incident-Investigation-Platform/docs/blob/5ba0981/contracts/INGESTION.md).
- Projects добавил `GET /internal/v1/acl/recipients` для актуального списка получателей уведомлений. Выбор получателей остаётся внутри backend. Изменения производительности auth, users, incidents, realtime, integrations, content, email и notifications не требуют новых клиентских маршрутов. [Внутренний роутер projects](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/acl/v1/router.py).

## Важные расхождения и владельцы

| Условие | Что видно в коде | Что закрывает разрыв |
|---|---|---|
| Browser auth в incidents | Релиз читает HttpOnly-cookie на публичных ручках, мутации проверяют Origin | FE-09/12/24 проверяют cookie и Origin на одном профиле стенда, без клиентской подстановки токена |
| Browser auth в content/notifications | Content, notifications и integrations принимают cookie и проверяют Origin для cookie-мутаций | FE-17/22/23/24 проверяют защищённые чтения и записи на целевых SHA через gateway |
| Страницы списков | Projects/users используют `page/per_page` на соответствующих постраничных списках. Members, roles, invitations, lookup имеют собственные обёртки | FE-09/11 закрепляют профиль по SHA, контрактные тесты на каждый реально выбранный формат |
| Топология и конфигурация | Релиз projects регистрирует топологию, health, deployments, config, alert-rules, budgets и deletion; сводный OpenAPI обновлён | FE-16/20/21 подключают существующие маршруты и сверяют DTO владельца. В budgets есть лимиты, поля модели и runtime отсутствуют |
| Зависимость Overview от каталога | incidents запрашивает сервисы и топологию из projects. Неуспех upstream может вернуть 503 | Стенд с нужными projects-роутами; UI оставляет ошибку блока KPI и запрашивает реестр независимо |
| Проекция прогресса | ai_agent dev отправляет `data.step`, incidents читает `data.current_step`; счётчик инструментов меняется на tool-событиях. Наличие детальной ленты нельзя выводить из схемы | Владельцы AI/incidents сверяют producer и projection на стенде. FE-14 делает reconciliation; отображает бюджет, счётчик и события только из подтверждённых полей |
| Доступ к материалам | `project.read` даёт только технические вехи timeline. Полный timeline, GET Review, события, гипотезы, Evidence и RCA требуют `report.read`. `review.write` разрешает POST отдельно | FE-11/12/14/15 очищают кэш и видимые артефакты после отзыва прав, переподписываются и повторно читают доступные данные |
| Дедлайн и поздний итог | Main Backend ведёт свой дедлайн от создания, AI — свой от принятого запуска. Терминальный результат может прийти после закрытия и не опубликовать новый отчёт. Терминальное событие может опередить запись отчёта | Владельцы AI/incidents проверяют совместимый дедлайн и семантику позднего результата. FE-15 поддерживает исход без RCA и ограниченное ожидание отчёта |
| Контекст и доставка | релиз projects имеет внутренний investigation-context. Доступ AI к нему через incidents, OAuth service scopes, MCP, источники и совместимость outbox проверяются только вместе | Backend/infra предоставляют рабочий стенд с зафиксированными SHA и тестовым инцидентом; терминальное демо ai_agent отдельно от браузерной приёмки |
| Постановка в очередь | Auth возвращает `delivery_status` о постановке письма; ingest возвращает `queued` и квитанцию | Показывать «запрос принят»; доставку письма подтверждает получение кода, исход ingest — квитанция |

## Инвентарь маршрутов

Маршруты ниже получены из зарегистрированных публичных роутеров в выбранных SHA. Имена placeholder взяты из кода. `/api/v1` включён в каждый путь. Endpoint сам по себе не подтверждает права, сетевую доступность или готовность потребителя события.

### auth · 9 HTTP · FE-10

| Метод | Путь | Роутер |
|---|---|---|
| POST | `/api/v1/auth/email/change` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/a984ecf/src/api/auth/v1/router.py#L65) |
| POST | `/api/v1/auth/email/change/verify` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/a984ecf/src/api/auth/v1/router.py#L75) |
| POST | `/api/v1/auth/login` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/a984ecf/src/api/auth/v1/router.py#L38) |
| POST | `/api/v1/auth/logout` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/a984ecf/src/api/auth/v1/router.py#L95) |
| GET | `/api/v1/auth/me` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/a984ecf/src/api/auth/v1/router.py#L105) |
| POST | `/api/v1/auth/otp/resend` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/a984ecf/src/api/auth/v1/router.py#L59) |
| POST | `/api/v1/auth/otp/verify` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/a984ecf/src/api/auth/v1/router.py#L44) |
| POST | `/api/v1/auth/refresh` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/a984ecf/src/api/auth/v1/router.py#L85) |
| POST | `/api/v1/auth/register` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/a984ecf/src/api/auth/v1/router.py#L30) |

### users · 9 HTTP · FE-10 / FE-19

| Метод | Путь | Роутер |
|---|---|---|
| GET | `/api/v1/users` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/b25a6a6/src/api/users/v1/router.py#L98) |
| GET | `/api/v1/users/lookup` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/b25a6a6/src/api/users/v1/router.py#L86) |
| GET | `/api/v1/users/me` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/b25a6a6/src/api/users/v1/router.py#L26) |
| PATCH | `/api/v1/users/me` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/b25a6a6/src/api/users/v1/router.py#L34) |
| DELETE | `/api/v1/users/me/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/b25a6a6/src/api/users/v1/router.py#L69) |
| PUT | `/api/v1/users/me/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/b25a6a6/src/api/users/v1/router.py#L58) |
| GET | `/api/v1/users/username-availability` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/b25a6a6/src/api/users/v1/router.py#L76) |
| GET | `/api/v1/users/{user_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/b25a6a6/src/api/users/v1/router.py#L116) |
| GET | `/api/v1/users/{user_id}/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/b25a6a6/src/api/users/v1/router.py#L124) |

### projects · 49 HTTP · FE-11 / FE-16 / FE-19 / FE-20 / FE-21

| Метод | Путь | Роутер |
|---|---|---|
| GET | `/api/v1/deployments/{deployment_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/deployments/v1/router.py#L64) |
| DELETE | `/api/v1/environments/{environment_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/environments/v1/router.py#L74) |
| PATCH | `/api/v1/environments/{environment_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/environments/v1/router.py#L59) |
| GET | `/api/v1/invitations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/invitations/v1/router.py#L53) |
| POST | `/api/v1/invitations/{invitation_id}/accept` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/invitations/v1/router.py#L63) |
| POST | `/api/v1/invitations/{invitation_id}/decline` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/invitations/v1/router.py#L73) |
| GET | `/api/v1/projects` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/projects/v1/router.py#L23) |
| POST | `/api/v1/projects` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/projects/v1/router.py#L42) |
| DELETE | `/api/v1/projects/{project_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/project_deletion/v1/router.py#L14) |
| GET | `/api/v1/projects/{project_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/projects/v1/router.py#L54) |
| PATCH | `/api/v1/projects/{project_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/projects/v1/router.py#L64) |
| GET | `/api/v1/projects/{project_id}/alert-rules` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/project_config/v1/router.py#L25) |
| POST | `/api/v1/projects/{project_id}/alert-rules` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/project_config/v1/router.py#L42) |
| DELETE | `/api/v1/projects/{project_id}/alert-rules/{rule_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/project_config/v1/router.py#L63) |
| GET | `/api/v1/projects/{project_id}/alert-rules/{rule_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/project_config/v1/router.py#L32) |
| PATCH | `/api/v1/projects/{project_id}/alert-rules/{rule_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/project_config/v1/router.py#L52) |
| GET | `/api/v1/projects/{project_id}/api-tokens` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/api_tokens/v1/router.py#L25) |
| POST | `/api/v1/projects/{project_id}/api-tokens` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/api_tokens/v1/router.py#L47) |
| DELETE | `/api/v1/projects/{project_id}/api-tokens/{token_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/api_tokens/v1/router.py#L72) |
| DELETE | `/api/v1/projects/{project_id}/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/projects/v1/router.py#L89) |
| GET | `/api/v1/projects/{project_id}/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/projects/v1/router.py#L98) |
| PUT | `/api/v1/projects/{project_id}/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/projects/v1/router.py#L79) |
| GET | `/api/v1/projects/{project_id}/budgets` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/project_config/v1/router.py#L73) |
| PUT | `/api/v1/projects/{project_id}/budgets` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/project_config/v1/router.py#L80) |
| GET | `/api/v1/projects/{project_id}/config` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/project_config/v1/router.py#L17) |
| GET | `/api/v1/projects/{project_id}/deletion` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/project_deletion/v1/router.py#L26) |
| GET | `/api/v1/projects/{project_id}/deployments` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/deployments/v1/router.py#L16) |
| GET | `/api/v1/projects/{project_id}/environments` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/environments/v1/router.py#L22) |
| POST | `/api/v1/projects/{project_id}/environments` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/environments/v1/router.py#L44) |
| GET | `/api/v1/projects/{project_id}/invitations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/invitations/v1/router.py#L29) |
| POST | `/api/v1/projects/{project_id}/invitations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/invitations/v1/router.py#L18) |
| DELETE | `/api/v1/projects/{project_id}/invitations/{invitation_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/invitations/v1/router.py#L43) |
| GET | `/api/v1/projects/{project_id}/members` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/members/v1/router.py#L22) |
| DELETE | `/api/v1/projects/{project_id}/members/{user_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/members/v1/router.py#L44) |
| PATCH | `/api/v1/projects/{project_id}/members/{user_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/members/v1/router.py#L32) |
| GET | `/api/v1/projects/{project_id}/my-permissions` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/members/v1/router.py#L54) |
| GET | `/api/v1/projects/{project_id}/roles` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/members/v1/router.py#L74) |
| GET | `/api/v1/projects/{project_id}/services` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/monitored_services/v1/router.py#L26) |
| POST | `/api/v1/projects/{project_id}/services` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/monitored_services/v1/router.py#L47) |
| GET | `/api/v1/projects/{project_id}/topology` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/monitored_services/v1/router.py#L142) |
| POST | `/api/v1/projects/{project_id}/transfer` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/members/v1/router.py#L64) |
| DELETE | `/api/v1/services/{service_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/monitored_services/v1/router.py#L102) |
| GET | `/api/v1/services/{service_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/monitored_services/v1/router.py#L69) |
| PATCH | `/api/v1/services/{service_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/monitored_services/v1/router.py#L79) |
| GET | `/api/v1/services/{service_id}/dependencies` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/monitored_services/v1/router.py#L111) |
| DELETE | `/api/v1/services/{service_id}/dependencies/{to_service_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/monitored_services/v1/router.py#L132) |
| PUT | `/api/v1/services/{service_id}/dependencies/{to_service_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/monitored_services/v1/router.py#L121) |
| GET | `/api/v1/services/{service_id}/deployments` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/deployments/v1/router.py#L42) |
| GET | `/api/v1/services/{service_id}/health` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/ce55080/src/api/monitored_services/v1/router.py#L153) |

### incidents · 22 HTTP · FE-12–15 / FE-20

| Метод | Путь | Роутер |
|---|---|---|
| GET | `/api/v1/evidence/{evidence_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/reports/router.py#L53) |
| GET | `/api/v1/incidents` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/incidents/router.py#L65) |
| POST | `/api/v1/incidents` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/incidents/router.py#L53) |
| GET | `/api/v1/incidents/{incident_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/incidents/router.py#L100) |
| PATCH | `/api/v1/incidents/{incident_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/incidents/router.py#L106) |
| GET | `/api/v1/incidents/{incident_id}/alerts` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/reports/router.py#L59) |
| GET | `/api/v1/incidents/{incident_id}/investigations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/investigations/router.py#L32) |
| POST | `/api/v1/incidents/{incident_id}/investigations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/investigations/router.py#L21) |
| GET | `/api/v1/incidents/{incident_id}/reviews` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/incidents/router.py#L177) |
| POST | `/api/v1/incidents/{incident_id}/reviews` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/incidents/router.py#L161) |
| PATCH | `/api/v1/incidents/{incident_id}/status` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/incidents/router.py#L123) |
| GET | `/api/v1/incidents/{incident_id}/timeline` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/incidents/router.py#L147) |
| GET | `/api/v1/ingest/receipts/{receipt_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/receipts/router.py#L14) |
| GET | `/api/v1/investigations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/investigations/router.py#L40) |
| GET | `/api/v1/investigations/{investigation_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/investigations/router.py#L54) |
| POST | `/api/v1/investigations/{investigation_id}/cancel` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/investigations/router.py#L62) |
| GET | `/api/v1/investigations/{investigation_id}/events` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/reports/router.py#L25) |
| GET | `/api/v1/investigations/{investigation_id}/evidence` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/reports/router.py#L43) |
| GET | `/api/v1/investigations/{investigation_id}/hypotheses` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/reports/router.py#L37) |
| GET | `/api/v1/investigations/{investigation_id}/report` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/reports/router.py#L16) |
| POST | `/api/v1/investigations/{investigation_id}/retry` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/investigations/router.py#L70) |
| GET | `/api/v1/overview` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/src/api/incidents/router.py#L37) |

### integrations · 17 HTTP · FE-17 / FE-18

| Метод | Путь | Роутер |
|---|---|---|
| GET | `/api/v1/integration-types` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/integrations/router.py#L21) |
| GET | `/api/v1/integrations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/integrations/router.py#L49) |
| POST | `/api/v1/integrations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/integrations/router.py#L41) |
| DELETE | `/api/v1/integrations/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/integrations/router.py#L81) |
| GET | `/api/v1/integrations/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/integrations/router.py#L64) |
| PATCH | `/api/v1/integrations/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/integrations/router.py#L72) |
| GET | `/api/v1/integrations/{id}/checks` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/integrations/router.py#L94) |
| POST | `/api/v1/integrations/{id}/test` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/integrations/router.py#L86) |
| GET | `/api/v1/repositories` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/repositories/router.py#L23) |
| POST | `/api/v1/repositories` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/repositories/router.py#L15) |
| DELETE | `/api/v1/repositories/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/repositories/router.py#L51) |
| GET | `/api/v1/repositories/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/repositories/router.py#L34) |
| PATCH | `/api/v1/repositories/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/repositories/router.py#L42) |
| POST | `/api/v1/telemetry/logs/search` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/telemetry/router.py#L17) |
| POST | `/api/v1/telemetry/metrics/query` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/telemetry/router.py#L22) |
| GET | `/api/v1/telemetry/traces` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/telemetry/router.py#L29) |
| GET | `/api/v1/telemetry/traces/{trace_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/536bd4c/src/api/telemetry/router.py#L43) |

### ingest · 3 HTTP · FE-20 · внешний отправитель

| Метод | Путь | Роутер |
|---|---|---|
| POST | `/api/v1/ingest/alertmanager` | [исходник](https://github.com/AI-Incident-Investigation-Platform/ingest/blob/ed12507/src/api/ingest/router.py#L22) |
| POST | `/api/v1/ingest/alerts` | [исходник](https://github.com/AI-Incident-Investigation-Platform/ingest/blob/ed12507/src/api/ingest/router.py#L14) |
| POST | `/api/v1/ingest/deployments` | [исходник](https://github.com/AI-Incident-Investigation-Platform/ingest/blob/ed12507/src/api/ingest/router.py#L32) |

### content · 17 HTTP · FE-22

| Метод | Путь | Роутер |
|---|---|---|
| DELETE | `/api/v1/attachments/{target_type}/{target_id}/{file_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/files/v1/router.py#L73) |
| PUT | `/api/v1/attachments/{target_type}/{target_id}/{file_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/files/v1/router.py#L60) |
| DELETE | `/api/v1/documents/{document_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/documents/v1/router.py#L95) |
| GET | `/api/v1/documents/{document_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/documents/v1/router.py#L63) |
| PATCH | `/api/v1/documents/{document_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/documents/v1/router.py#L75) |
| DELETE | `/api/v1/documents/{document_id}/links/{target_type}/{target_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/documents/v1/router.py#L141) |
| PUT | `/api/v1/documents/{document_id}/links/{target_type}/{target_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/documents/v1/router.py#L128) |
| GET | `/api/v1/documents/{document_id}/versions` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/documents/v1/router.py#L104) |
| GET | `/api/v1/documents/{document_id}/versions/{version}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/documents/v1/router.py#L114) |
| GET | `/api/v1/exports/{export_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/exports/v1/router.py#L28) |
| DELETE | `/api/v1/files/{file_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/files/v1/router.py#L51) |
| GET | `/api/v1/files/{file_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/files/v1/router.py#L41) |
| GET | `/api/v1/projects/{project_id}/documents` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/documents/v1/router.py#L25) |
| POST | `/api/v1/projects/{project_id}/documents` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/documents/v1/router.py#L43) |
| POST | `/api/v1/projects/{project_id}/exports` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/exports/v1/router.py#L15) |
| POST | `/api/v1/uploads` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/files/v1/router.py#L15) |
| POST | `/api/v1/uploads/{file_id}/complete` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/files/v1/router.py#L31) |

### notifications · 12 HTTP · FE-23

| Метод | Путь | Роутер |
|---|---|---|
| GET | `/api/v1/inbox` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9b2ba96/src/api/inbox/router.py#L15) |
| POST | `/api/v1/inbox/read` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9b2ba96/src/api/inbox/router.py#L33) |
| GET | `/api/v1/inbox/unread-count` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9b2ba96/src/api/inbox/router.py#L28) |
| DELETE | `/api/v1/inbox/{item_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9b2ba96/src/api/inbox/router.py#L40) |
| GET | `/api/v1/notification-preferences` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9b2ba96/src/api/preferences/router.py#L12) |
| PUT | `/api/v1/notification-preferences` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9b2ba96/src/api/preferences/router.py#L20) |
| GET | `/api/v1/projects/{project_id}/webhooks` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9b2ba96/src/api/webhooks/router.py#L22) |
| POST | `/api/v1/projects/{project_id}/webhooks` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9b2ba96/src/api/webhooks/router.py#L30) |
| DELETE | `/api/v1/projects/{project_id}/webhooks/{hook_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9b2ba96/src/api/webhooks/router.py#L50) |
| PATCH | `/api/v1/projects/{project_id}/webhooks/{hook_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9b2ba96/src/api/webhooks/router.py#L38) |
| GET | `/api/v1/webhooks/{hook_id}/deliveries` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9b2ba96/src/api/webhooks/router.py#L66) |
| POST | `/api/v1/webhooks/{hook_id}/test` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9b2ba96/src/api/webhooks/router.py#L58) |

### WebSocket, служебные и внешние границы

- [realtime](https://github.com/AI-Incident-Investigation-Platform/realtime/blob/c55a8c0/docs/endpoints.md) — один браузерный WebSocket `/ws/v1/events`, темы `investigation`, `project`, `inbox`. [Команды и форматы кадров](https://github.com/AI-Incident-Investigation-Platform/docs/blob/5ba0981/contracts/WEBSOCKET.md).
- [ai_agent](https://github.com/AI-Incident-Investigation-Platform/ai_agent/blob/29ad6b4/src/ai_agent/api/routes/investigations.py) — внутренние `POST /internal/v1/investigations`, `GET /internal/v1/investigations/{investigation_id}`, `POST …/cancel`, `GET …/result`. [Адаптер incidents и результаты](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/b819b6e/docs/endpoints.md). OAuth, JWKS, metrics, ready, RabbitMQ, MCP, LLM и базы не имеют мест в браузерном клиенте.
- [email](https://github.com/AI-Incident-Investigation-Platform/email/blob/5e45b22/docs/endpoints.md) — очереди urgent/transactional/bulk и пробы здоровья. Browser API отсутствует.
- [Файлы](https://github.com/AI-Incident-Investigation-Platform/content/blob/3493c24/src/api/files/v1/router.py) — подтверждённое исключение к запросам на общий origin: presigned PUT или скачивание по ссылке, выданной content, после проверки схемы и origin хранилища. Без cookie или bearer платформы на этом origin.
