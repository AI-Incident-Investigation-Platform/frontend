# FE-19 · Проект, участники, роли и приглашения

**Зависит от:** FE-10/11. **Код:** `src/pages/settings` и проектные адаптеры. [Projects dev](https://github.com/AI-Incident-Investigation-Platform/projects/blob/e00d2f9/docs/endpoints.md) · [Users dev](https://github.com/AI-Incident-Investigation-Platform/users/blob/f72d172/docs/endpoints.md).

1. Подключите `GET/PATCH /api/v1/projects/{id}` для имени, slug, description. Если подтверждены на целевой ревизии, используйте `GET/PUT/DELETE /api/v1/projects/{id}/avatar`. Upload — сырые байты с MIME. Показать дефолтный аватар на 404. При 204 обновить metadata/аватар.
2. Загрузите `GET /api/v1/projects/{id}/members|roles|my-permissions`. Имена и аватары участников — пакетный `GET /api/v1/users/lookup` с повторяющимися `ids` (до 100) при наличии состава; missing id показывать без падения. Поиск приглашённого — `GET /api/v1/users?q=…` с отменой и пагинацией версии пользователя, при необходимости `GET /users/{id}`.
3. При `member.manage` запросите `GET/POST /api/v1/projects/{id}/invitations`; тело POST `{user_id,role}`. Отзыв через `DELETE …/invitations/{invitation_id}`. Отобразить pending/expired и 409 уже приглашённого. Отправка приглашения и получение письма — разные факты. Входящая сторона — FE-11.
4. `PATCH /api/v1/projects/{id}/members/{user_id} {role}`, `DELETE` для удаления или выхода. Сервер определяет назначаемые роли; UI использует разрешения проекта и серверный каталог ролей. Не предлагать редактирование своей роли и назначение owner через PATCH. Запрет последнего owner отображать по кодам backend. После изменений обновить ACL и отключить устаревшие действия.
5. Отдельное подтверждение `POST /api/v1/projects/{id}/transfer {new_owner_user_id}` для текущего владельца с `ownership.manage`; после 204 обновить роли, права и проект. После выхода удалить из кеша весь scope и открыть выбор проекта.

**Приёмка:** три тестовых роли (owner/admin/пользователь с ограниченным доступом), выдача приглашения, accept, отзыв и конфликт, lookup с пропуском пользователя, ротация роли, выход, запрет последнего владельца и успешная передача на отдельном тестовом проекте. Сохранённые ранее права не открывают действие после смены роли.
