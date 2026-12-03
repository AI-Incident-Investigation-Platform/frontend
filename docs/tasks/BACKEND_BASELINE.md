# Срез Backend · 4 декабря 2026

Просмотрены 15 репозиториев организации. Ниже зафиксированы SHA, маршруты из исходников и известные точки расхождения. Срез получен из Git, доступность развёрнутых сервисов и секреты стенда не проверялись. Полные SHA доступны по ссылкам.

| Репозиторий | Проверенные ревизии | Что берёт Frontend |
|---|---|---|
| frontend | [main · 156db65](https://github.com/AI-Incident-Investigation-Platform/frontend/tree/156db65) | Готовая моковая вёрстка, существующий роутер и тесты |
| auth | [main · 0d0edbb](https://github.com/AI-Incident-Investigation-Platform/auth/tree/0d0edbb), [dev · 2b6ddef](https://github.com/AI-Incident-Investigation-Platform/auth/tree/2b6ddef) | OTP без пароля, HttpOnly-сессия, смена почты. У dev переработана доставка |
| users | [main · a03523a](https://github.com/AI-Incident-Investigation-Platform/users/tree/a03523a), [dev · f72d172](https://github.com/AI-Incident-Investigation-Platform/users/tree/f72d172) | Профиль, аватары, поиск и lookup. В dev страничный поиск и внутренний lookup почты |
| projects | [main · 146a248](https://github.com/AI-Incident-Investigation-Platform/projects/tree/146a248), [dev · e00d2f9](https://github.com/AI-Incident-Investigation-Platform/projects/tree/e00d2f9) | Проекты, ACL, каталог, выкатки, правила, бюджеты и удаление. Новые возможности требуют версии с dev |
| incidents | [d5ba6ad](https://github.com/AI-Incident-Investigation-Platform/incidents/tree/d5ba6ad) | Overview, инциденты, попытки, Evidence/RCA, Review, квитанции |
| realtime | [bf7f682](https://github.com/AI-Incident-Investigation-Platform/realtime/tree/bf7f682) | Browser WS, replay из incidents, live-события |
| integrations | [1d2abae](https://github.com/AI-Incident-Investigation-Platform/integrations/tree/1d2abae) | Источники, репозитории и Explorer; cookie и Origin реализованы |
| ingest | [e387109](https://github.com/AI-Incident-Investigation-Platform/ingest/tree/e387109) | Внешние отправители используют три ingest API; в UI только управление ключом и просмотр квитанции |
| content | [8306a77](https://github.com/AI-Incident-Investigation-Platform/content/tree/8306a77) | Документы, файлы и PDF. Клиенту нужен подтверждённый cookie-доступ |
| notifications | [9e83552](https://github.com/AI-Incident-Investigation-Platform/notifications/tree/9e83552) | Inbox, предпочтения, Telegram, webhooks. Клиенту нужен подтверждённый cookie-доступ |
| email | [main · b65e2ee](https://github.com/AI-Incident-Investigation-Platform/email/tree/b65e2ee), [dev · 5e45b22](https://github.com/AI-Incident-Investigation-Platform/email/tree/5e45b22) | Асинхронная доставка. Браузер работает с auth, projects и notifications |
| ai_agent | [main · 89f7833](https://github.com/AI-Incident-Investigation-Platform/ai_agent/tree/89f7833), [dev · 3d31ddc](https://github.com/AI-Incident-Investigation-Platform/ai_agent/tree/3d31ddc) | Внутренние Start/Status/Cancel/Result, callbacks, LangGraph/PostgreSQL/outbox. Браузер читает проекцию из incidents |
| infra | [a5ab65e](https://github.com/AI-Incident-Investigation-Platform/infra/tree/a5ab65e) | k3d/Traefik и зависимости. Ingress конкретных API находится в репозиториях сервисов |
| aiip-kit | [078a1be](https://github.com/AI-Incident-Investigation-Platform/aiip-kit/tree/078a1be) | Внутренние сервисные токены, ACL, события и ошибки. SDK для браузера здесь нет |
| docs | [5db1cad](https://github.com/AI-Incident-Investigation-Platform/docs/tree/5db1cad) | Сводный OpenAPI, WS, auth и ingest; сверять с owner-кодом для целевого SHA |

Для репозиториев с одним SHA `main` и `dev` совпадают на этом срезе. У frontend опубликованной `dev` нет.

## Важные расхождения и владельцы

| Условие | Что видно в коде | Что закрывает разрыв |
|---|---|---|
| Browser auth в incidents | Overview принимает cookie; списки, карточка, расследования, отчёты и квитанции принимают Authorization. Ingress incidents не добавляет заголовок | Владелец incidents и gateway подтверждают единый cookie-путь, проверку Origin для мутаций и проход тестового пользователя от Overview до Review |
| Browser auth в content/notifications | Публичные роутеры в проверенных SHA используют Bearer. Integrations принимает cookie и проверяет Origin на POST/PUT/PATCH/DELETE | Владельцы content/notifications и gateway закрывают маршрут отдельно; успешный вход в auth этого не доказывает |
| Страницы списков | projects/users main использовали курсоры; dev использует `page/per_page` на соответствующих списках. Members, roles, invitations, lookup имеют собственные обёртки | FE-09/11 закрепляют профиль по SHA, контрактные тесты на каждый реально выбранный формат |
| Топология и конфигурация | Projects dev регистрирует топологию, health, deployments, config, alert-rules, budgets и deletion. OpenAPI и docs/endpoints отстают для config/deletion | Проверить gateway и серверный SHA, затем FE-16/20/21. В budgets есть ограничения расследования; модель и runtime в DTO отсутствуют |
| Зависимость Overview от каталога | incidents запрашивает сервисы и топологию из projects. Неуспех upstream может вернуть 503 | Стенд с нужными projects-роутами; UI оставляет ошибку блока KPI и запрашивает реестр независимо |
| Проекция прогресса | ai_agent dev отправляет `data.step`, incidents читает `data.current_step`; счётчик инструментов меняется на tool-событиях. Наличие детальной ленты нельзя выводить из схемы | Владельцы AI/incidents сверяют producer и projection на стенде. FE-14 делает reconciliation; отображает бюджет, счётчик и события только из подтверждённых полей |
| Дедлайн и поздний итог | Main Backend ведёт свой дедлайн от создания, AI — свой от принятого запуска. Терминальный результат может прийти после закрытия и не опубликовать новый отчёт. Терминальное событие может опередить запись отчёта | Владельцы AI/incidents проверяют совместимый дедлайн и семантику позднего результата. FE-15 поддерживает исход без RCA и ограниченное ожидание отчёта |
| Контекст и доставка | projects dev имеет внутренний investigation-context. Доступ AI к нему через incidents, OAuth service scopes, MCP, источники и совместимость outbox проверяются только вместе | Backend/infra предоставляют рабочий стенд с зафиксированными SHA и тестовым инцидентом; терминальное демо ai_agent отдельно от браузерной приёмки |
| Постановка в очередь | Auth dev возвращает `delivery_status` о постановке письма; ingest возвращает `queued` и квитанцию | Показывать «запрос принят»; доставку письма подтверждает получение кода, исход ingest — квитанция |

## Инвентарь маршрутов

Маршруты ниже получены из зарегистрированных публичных роутеров в выбранных SHA. Имена placeholder взяты из кода. `/api/v1` включён в каждый путь. Endpoint сам по себе не подтверждает права, сетевую доступность или готовность потребителя события.

### auth · 9 HTTP · FE-10

| Метод | Путь | Роутер |
|---|---|---|
| POST | `/api/v1/auth/email/change` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/2b6ddef/src/api/auth/v1/router.py#L65) |
| POST | `/api/v1/auth/email/change/verify` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/2b6ddef/src/api/auth/v1/router.py#L75) |
| POST | `/api/v1/auth/login` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/2b6ddef/src/api/auth/v1/router.py#L38) |
| POST | `/api/v1/auth/logout` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/2b6ddef/src/api/auth/v1/router.py#L95) |
| GET | `/api/v1/auth/me` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/2b6ddef/src/api/auth/v1/router.py#L105) |
| POST | `/api/v1/auth/otp/resend` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/2b6ddef/src/api/auth/v1/router.py#L59) |
| POST | `/api/v1/auth/otp/verify` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/2b6ddef/src/api/auth/v1/router.py#L44) |
| POST | `/api/v1/auth/refresh` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/2b6ddef/src/api/auth/v1/router.py#L85) |
| POST | `/api/v1/auth/register` | [исходник](https://github.com/AI-Incident-Investigation-Platform/auth/blob/2b6ddef/src/api/auth/v1/router.py#L30) |

### users · 9 HTTP · FE-10 / FE-19

| Метод | Путь | Роутер |
|---|---|---|
| GET | `/api/v1/users` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/f72d172/src/api/users/v1/router.py#L98) |
| GET | `/api/v1/users/lookup` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/f72d172/src/api/users/v1/router.py#L86) |
| GET | `/api/v1/users/me` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/f72d172/src/api/users/v1/router.py#L26) |
| PATCH | `/api/v1/users/me` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/f72d172/src/api/users/v1/router.py#L34) |
| DELETE | `/api/v1/users/me/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/f72d172/src/api/users/v1/router.py#L69) |
| PUT | `/api/v1/users/me/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/f72d172/src/api/users/v1/router.py#L58) |
| GET | `/api/v1/users/username-availability` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/f72d172/src/api/users/v1/router.py#L76) |
| GET | `/api/v1/users/{user_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/f72d172/src/api/users/v1/router.py#L116) |
| GET | `/api/v1/users/{user_id}/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/users/blob/f72d172/src/api/users/v1/router.py#L124) |

### projects · 49 HTTP · FE-11 / FE-16 / FE-19 / FE-20 / FE-21

| Метод | Путь | Роутер |
|---|---|---|
| GET | `/api/v1/deployments/{deployment_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/deployments/v1/router.py#L64) |
| DELETE | `/api/v1/environments/{environment_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/environments/v1/router.py#L74) |
| PATCH | `/api/v1/environments/{environment_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/environments/v1/router.py#L59) |
| GET | `/api/v1/invitations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/invitations/v1/router.py#L53) |
| POST | `/api/v1/invitations/{invitation_id}/accept` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/invitations/v1/router.py#L63) |
| POST | `/api/v1/invitations/{invitation_id}/decline` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/invitations/v1/router.py#L73) |
| GET | `/api/v1/projects` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/projects/v1/router.py#L23) |
| POST | `/api/v1/projects` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/projects/v1/router.py#L42) |
| DELETE | `/api/v1/projects/{project_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/project_deletion/v1/router.py#L14) |
| GET | `/api/v1/projects/{project_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/projects/v1/router.py#L54) |
| PATCH | `/api/v1/projects/{project_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/projects/v1/router.py#L64) |
| GET | `/api/v1/projects/{project_id}/alert-rules` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/project_config/v1/router.py#L29) |
| POST | `/api/v1/projects/{project_id}/alert-rules` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/project_config/v1/router.py#L46) |
| DELETE | `/api/v1/projects/{project_id}/alert-rules/{rule_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/project_config/v1/router.py#L67) |
| GET | `/api/v1/projects/{project_id}/alert-rules/{rule_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/project_config/v1/router.py#L36) |
| PATCH | `/api/v1/projects/{project_id}/alert-rules/{rule_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/project_config/v1/router.py#L56) |
| GET | `/api/v1/projects/{project_id}/api-tokens` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/api_tokens/v1/router.py#L25) |
| POST | `/api/v1/projects/{project_id}/api-tokens` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/api_tokens/v1/router.py#L47) |
| DELETE | `/api/v1/projects/{project_id}/api-tokens/{token_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/api_tokens/v1/router.py#L72) |
| DELETE | `/api/v1/projects/{project_id}/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/projects/v1/router.py#L89) |
| GET | `/api/v1/projects/{project_id}/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/projects/v1/router.py#L98) |
| PUT | `/api/v1/projects/{project_id}/avatar` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/projects/v1/router.py#L79) |
| GET | `/api/v1/projects/{project_id}/budgets` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/project_config/v1/router.py#L77) |
| PUT | `/api/v1/projects/{project_id}/budgets` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/project_config/v1/router.py#L84) |
| GET | `/api/v1/projects/{project_id}/config` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/project_config/v1/router.py#L22) |
| GET | `/api/v1/projects/{project_id}/deletion` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/project_deletion/v1/router.py#L26) |
| GET | `/api/v1/projects/{project_id}/deployments` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/deployments/v1/router.py#L16) |
| GET | `/api/v1/projects/{project_id}/environments` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/environments/v1/router.py#L22) |
| POST | `/api/v1/projects/{project_id}/environments` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/environments/v1/router.py#L44) |
| GET | `/api/v1/projects/{project_id}/invitations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/invitations/v1/router.py#L29) |
| POST | `/api/v1/projects/{project_id}/invitations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/invitations/v1/router.py#L18) |
| DELETE | `/api/v1/projects/{project_id}/invitations/{invitation_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/invitations/v1/router.py#L43) |
| GET | `/api/v1/projects/{project_id}/members` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/members/v1/router.py#L22) |
| DELETE | `/api/v1/projects/{project_id}/members/{user_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/members/v1/router.py#L44) |
| PATCH | `/api/v1/projects/{project_id}/members/{user_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/members/v1/router.py#L32) |
| GET | `/api/v1/projects/{project_id}/my-permissions` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/members/v1/router.py#L54) |
| GET | `/api/v1/projects/{project_id}/roles` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/members/v1/router.py#L74) |
| GET | `/api/v1/projects/{project_id}/services` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/monitored_services/v1/router.py#L26) |
| POST | `/api/v1/projects/{project_id}/services` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/monitored_services/v1/router.py#L47) |
| GET | `/api/v1/projects/{project_id}/topology` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/monitored_services/v1/router.py#L141) |
| POST | `/api/v1/projects/{project_id}/transfer` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/members/v1/router.py#L64) |
| DELETE | `/api/v1/services/{service_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/monitored_services/v1/router.py#L102) |
| GET | `/api/v1/services/{service_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/monitored_services/v1/router.py#L69) |
| PATCH | `/api/v1/services/{service_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/monitored_services/v1/router.py#L79) |
| GET | `/api/v1/services/{service_id}/dependencies` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/monitored_services/v1/router.py#L111) |
| DELETE | `/api/v1/services/{service_id}/dependencies/{to_service_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/monitored_services/v1/router.py#L131) |
| PUT | `/api/v1/services/{service_id}/dependencies/{to_service_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/monitored_services/v1/router.py#L120) |
| GET | `/api/v1/services/{service_id}/deployments` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/deployments/v1/router.py#L42) |
| GET | `/api/v1/services/{service_id}/health` | [исходник](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/src/api/monitored_services/v1/router.py#L151) |

### incidents · 22 HTTP · FE-12–15 / FE-20

| Метод | Путь | Роутер |
|---|---|---|
| GET | `/api/v1/evidence/{evidence_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/reports/router.py#L53) |
| GET | `/api/v1/incidents` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/incidents/router.py#L53) |
| POST | `/api/v1/incidents` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/incidents/router.py#L47) |
| GET | `/api/v1/incidents/{incident_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/incidents/router.py#L83) |
| PATCH | `/api/v1/incidents/{incident_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/incidents/router.py#L89) |
| GET | `/api/v1/incidents/{incident_id}/alerts` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/reports/router.py#L59) |
| GET | `/api/v1/incidents/{incident_id}/investigations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/investigations/router.py#L35) |
| POST | `/api/v1/incidents/{incident_id}/investigations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/investigations/router.py#L26) |
| GET | `/api/v1/incidents/{incident_id}/reviews` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/incidents/router.py#L124) |
| POST | `/api/v1/incidents/{incident_id}/reviews` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/incidents/router.py#L116) |
| PATCH | `/api/v1/incidents/{incident_id}/status` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/incidents/router.py#L99) |
| GET | `/api/v1/incidents/{incident_id}/timeline` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/incidents/router.py#L107) |
| GET | `/api/v1/ingest/receipts/{receipt_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/receipts/router.py#L13) |
| GET | `/api/v1/investigations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/investigations/router.py#L41) |
| GET | `/api/v1/investigations/{investigation_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/investigations/router.py#L53) |
| POST | `/api/v1/investigations/{investigation_id}/cancel` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/investigations/router.py#L59) |
| GET | `/api/v1/investigations/{investigation_id}/events` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/reports/router.py#L27) |
| GET | `/api/v1/investigations/{investigation_id}/evidence` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/reports/router.py#L44) |
| GET | `/api/v1/investigations/{investigation_id}/hypotheses` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/reports/router.py#L38) |
| GET | `/api/v1/investigations/{investigation_id}/report` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/reports/router.py#L21) |
| POST | `/api/v1/investigations/{investigation_id}/retry` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/investigations/router.py#L65) |
| GET | `/api/v1/overview` | [исходник](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/src/api/incidents/router.py#L34) |

### integrations · 17 HTTP · FE-17 / FE-18

| Метод | Путь | Роутер |
|---|---|---|
| GET | `/api/v1/integration-types` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L52) |
| GET | `/api/v1/integrations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L75) |
| POST | `/api/v1/integrations` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L71) |
| DELETE | `/api/v1/integrations/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L89) |
| GET | `/api/v1/integrations/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L81) |
| PATCH | `/api/v1/integrations/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L85) |
| GET | `/api/v1/integrations/{id}/checks` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L97) |
| POST | `/api/v1/integrations/{id}/test` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L93) |
| GET | `/api/v1/repositories` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L105) |
| POST | `/api/v1/repositories` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L101) |
| DELETE | `/api/v1/repositories/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L117) |
| GET | `/api/v1/repositories/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L109) |
| PATCH | `/api/v1/repositories/{id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L113) |
| POST | `/api/v1/telemetry/logs/search` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L121) |
| POST | `/api/v1/telemetry/metrics/query` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L125) |
| GET | `/api/v1/telemetry/traces` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L129) |
| GET | `/api/v1/telemetry/traces/{trace_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/integrations/blob/1d2abae/src/api/router.py#L143) |

### ingest · 3 HTTP · FE-20 · внешний отправитель

| Метод | Путь | Роутер |
|---|---|---|
| POST | `/api/v1/ingest/alertmanager` | [исходник](https://github.com/AI-Incident-Investigation-Platform/ingest/blob/e387109/src/api/ingest/router.py#L17) |
| POST | `/api/v1/ingest/alerts` | [исходник](https://github.com/AI-Incident-Investigation-Platform/ingest/blob/e387109/src/api/ingest/router.py#L11) |
| POST | `/api/v1/ingest/deployments` | [исходник](https://github.com/AI-Incident-Investigation-Platform/ingest/blob/e387109/src/api/ingest/router.py#L21) |

### content · 17 HTTP · FE-22

| Метод | Путь | Роутер |
|---|---|---|
| DELETE | `/api/v1/attachments/{target_type}/{target_id}/{file_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L125) |
| PUT | `/api/v1/attachments/{target_type}/{target_id}/{file_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L117) |
| DELETE | `/api/v1/documents/{document_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L73) |
| GET | `/api/v1/documents/{document_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L52) |
| PATCH | `/api/v1/documents/{document_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L58) |
| DELETE | `/api/v1/documents/{document_id}/links/{target_type}/{target_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L93) |
| PUT | `/api/v1/documents/{document_id}/links/{target_type}/{target_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L85) |
| GET | `/api/v1/documents/{document_id}/versions` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L77) |
| GET | `/api/v1/documents/{document_id}/versions/{version}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L81) |
| GET | `/api/v1/exports/{export_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L137) |
| DELETE | `/api/v1/files/{file_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L113) |
| GET | `/api/v1/files/{file_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L109) |
| GET | `/api/v1/projects/{project_id}/documents` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L31) |
| POST | `/api/v1/projects/{project_id}/documents` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L46) |
| POST | `/api/v1/projects/{project_id}/exports` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L133) |
| POST | `/api/v1/uploads` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L101) |
| POST | `/api/v1/uploads/{file_id}/complete` | [исходник](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/src/api/router.py#L105) |

### notifications · 15 HTTP · FE-23

| Метод | Путь | Роутер |
|---|---|---|
| GET | `/api/v1/channels` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9e83552/src/main.py#L104) |
| POST | `/api/v1/channels/telegram/link` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9e83552/src/main.py#L100) |
| DELETE | `/api/v1/channels/{channel_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9e83552/src/main.py#L108) |
| GET | `/api/v1/inbox` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9e83552/src/main.py#L68) |
| POST | `/api/v1/inbox/read` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9e83552/src/main.py#L82) |
| GET | `/api/v1/inbox/unread-count` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9e83552/src/main.py#L78) |
| DELETE | `/api/v1/inbox/{item_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9e83552/src/main.py#L86) |
| GET | `/api/v1/notification-preferences` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9e83552/src/main.py#L92) |
| PUT | `/api/v1/notification-preferences` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9e83552/src/main.py#L96) |
| GET | `/api/v1/projects/{project_id}/webhooks` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9e83552/src/main.py#L114) |
| POST | `/api/v1/projects/{project_id}/webhooks` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9e83552/src/main.py#L118) |
| DELETE | `/api/v1/projects/{project_id}/webhooks/{hook_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9e83552/src/main.py#L139) |
| PATCH | `/api/v1/projects/{project_id}/webhooks/{hook_id}` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9e83552/src/main.py#L127) |
| GET | `/api/v1/webhooks/{hook_id}/deliveries` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9e83552/src/main.py#L151) |
| POST | `/api/v1/webhooks/{hook_id}/test` | [исходник](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9e83552/src/main.py#L145) |

### WebSocket, служебные и внешние границы

- [realtime](https://github.com/AI-Incident-Investigation-Platform/realtime/blob/bf7f682/docs/endpoints.md) — один браузерный WebSocket `/ws/v1/events`, темы `investigation`, `project`, `inbox`. [Команды и форматы кадров](https://github.com/AI-Incident-Investigation-Platform/docs/blob/5db1cad/contracts/WEBSOCKET.md).
- [ai_agent](https://github.com/AI-Incident-Investigation-Platform/ai_agent/blob/3d31ddc/src/ai_agent/api/routes/investigations.py) — внутренние `POST /internal/v1/investigations`, `GET /internal/v1/investigations/{investigation_id}`, `POST …/cancel`, `GET …/result`. [Адаптер incidents и результаты](https://github.com/AI-Incident-Investigation-Platform/incidents/blob/d5ba6ad/docs/endpoints.md). OAuth, JWKS, metrics, ready, RabbitMQ, MCP, LLM и базы не имеют мест в браузерном клиенте.
- [email](https://github.com/AI-Incident-Investigation-Platform/email/blob/5e45b22/docs/endpoints.md) — очереди urgent/transactional/bulk и пробы здоровья. Browser API отсутствует.
- [Telegram callback](https://github.com/AI-Incident-Investigation-Platform/notifications/blob/9e83552/src/main.py#L157) — серверный вход. Пользователь работает с каналами в FE-23.
- [Файлы](https://github.com/AI-Incident-Investigation-Platform/content/blob/8306a77/docs/endpoints.md) — подтверждённое исключение к запросам на общий origin: presigned PUT или скачивание по ссылке, выданной content, после проверки схемы и origin хранилища. Без cookie или bearer платформы на этом origin.
