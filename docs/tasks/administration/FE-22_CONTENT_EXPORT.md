# FE-22 · Документы, версии, вложения и PDF

**Зависит от:** FE-11/12/15, content v1.0.0 с cookie/Origin и доступный файловый/PDF backend. **Код:** отдельный раздел документов в scope проекта, вложения карточки/Review и кнопка экспорта в RCA. [Документы](https://github.com/AI-Incident-Investigation-Platform/content/tree/3493c24/src/api/documents/v1) · [Файлы](https://github.com/AI-Incident-Investigation-Platform/content/tree/3493c24/src/api/files/v1) · [PDF](https://github.com/AI-Incident-Investigation-Platform/content/tree/3493c24/src/api/exports/v1).

1. `GET/POST /api/v1/projects/{id}/documents` с kind и cursor. `target_type` и `target_id` передавать вместе. Список возвращает краткие записи, за телом документа обращаться к detail. `GET/PATCH/DELETE /api/v1/documents/{id}`; сохранять ETag ответа для If-Match, при 412 сохранять черновик пользователя и показывать актуальную серверную версию. Markdown рендерить безопасно, без исполнения HTML. `GET /documents/{id}/versions[/{version}]` для истории; версии доступны для просмотра.
2. Для связей `PUT/DELETE /api/v1/documents/{id}/links/{target_type}/{target_id}` (service/incident). Использовать проверенный scope. Валидация `document.write`, читатели видят только доступные записи. Удаление требует явного подтверждения в UI.
3. Файл: `POST /api/v1/uploads` с project_id, file_name, mime, size в байтах (1–26 214 400 по схеме), SHA-256 и допустимым target. Отправить байты только на `upload_url`, с полученными `headers` и проверкой `expires_at`, без cookies/токенов платформы. После успеха — `POST /api/v1/uploads/{file_id}/complete`. Найти origin из конфигурации окружения и проверить CORS. Не сохранять URL в лог/кеш; при истечении показать явный повтор всей операции. `GET/DELETE /api/v1/files/{id}`, связь `PUT/DELETE /api/v1/attachments/{target_type}/{target_id}/{file_id}`; права и допустимые target types из DTO/роутера. До complete не сообщать об успешном прикреплении.
4. PDF: `POST /api/v1/projects/{id}/exports` с `{kind:"document"|"investigation_report",target_id,format:"pdf"}`. 202 выдаёт export ID. `GET /api/v1/exports/{id}` со статусами queued/rendering/ready/failed. Запустить ограниченное обновление, остановить на terminal, logout и смене scope, при `ready` взять `file_id`, затем вызвать `GET /api/v1/files/{file_id}` и открыть свежий `url` из ответа. Проверить разрешения на export и download отдельно. Удаляемый проект может отклонять новые записи: перечитайте видимый scope, не повторяйте создание бесконечно. Ошибка PDF не ломает чтение RCA. Проверить разрешения и работу воркера через incidents.

**Приёмка:** документ и версия, stale 412, ссылка на сервис и инцидент, файл с неверным размером и истёкшим URL, successful complete и чтение, 403 во вложениях, PDF ready и failed, обработка reload без повторного POST. На стенде применяются только тестовые файлы.

## Реализация по шагам

- [ ] **Документы.** Добавьте маршрут списка и detail в scope проекта по существующему React Router. Модель списка использует краткую запись, Markdown загружайте по detail. Историю версий запрашивайте при открытии вкладки. Для обновления используйте ETag ответа detail в исходном формате, на 412 храните текущий ввод и предложите сравнить с новой версией.
- [ ] **Связи.** Целевой объект выбирается из текущего проекта, API получает UUID и type. После PUT/DELETE обновите детали документа и список связей. Отказ по праву или отсутствующая цель не меняют локальное состояние связи.
- [ ] **Загрузка файла.** Сначала проверить тип и размер, вычислить SHA-256 и отправить метаданные. После 201 контролировать, что storage URL соответствует разрешённой конфигурации, отправить байты с выданными заголовками и `credentials: 'omit'`. Вызывать complete только после успеха PUT. Не запускать вторую операцию загрузки из-за случайного reload. При просроченной ссылке показать явный повтор со свежим reservation.
- [ ] **Вложения.** После complete покажите готовый файл, свяжите attachment с выбранной целью через соответствующий endpoint. Если привязка пришла уже в complete, сверить результат перед повторным PUT. Приватность вложений Review/Incident проверяет owner; известный file ID не заменяет ACL. Готовые неизменяемые вложения обрабатывайте по серверному отказу.
- [ ] **PDF.** Одна кнопка создаёт export и сохраняет его ID для восстановления наблюдения. При `ready` получите `file_id` и запросите актуальную download-ссылку на download click. Не использовать сам `export_id` как file ID. По 403 отменить polling, по failed показать статус и разрешить новое явное действие.

| Вход теста | Ожидаемое поведение |
|---|---|
| PATCH с устаревшим ETag | 412 и сохранённый локальный черновик |
| Presigned PUT отклонён или истёк | Complete не вызывается, пользователь может начать повтор явно |
| Экспорт ready с `file_id` | Скачать через `GET /files/{file_id}`; cookie уходит только на origin API |
| Reload с активным export ID | Возобновляется GET статуса, нового POST нет |
| 403 чтения вложения и несовместимый origin storage | Данные и ссылка недоступны, приватные URL не пишутся в логи |
