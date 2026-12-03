# FE-10 · Вход, регистрация, сессия и профиль

**Зависит от:** FE-09. **Точки входа:** `src/App.tsx`, `src/pages/auth`, `src/services/auth`, `src/features/auth`, `src/pages/settings`. Источники: [роутеры auth/users и SHA](../BACKEND_BASELINE.md#инвентарь-маршрутов).

## Шаги

1. Выберите backend-адаптер в режиме backend. Оставьте `/login` и `/verify-email-otp`. Login и Register — отдельные действия, оба отправляют только `{email}` в соответствующий `POST /auth/login|register` (все API в этой карточке под `/api/v1`). Уберите пароль и development code из backend UI. На `202` сохранить challenge в памяти, masked email и серверные интервалы; по прямой ссылке без challenge вернуться ко входу. `delivery_status=queued` означает принятие в очередь.
2. OTP — строка из шести цифр с ведущими нулями, поддерживает paste. Отправьте `POST /auth/otp/verify` с `{challenge_id,code}`. После `200 {user,account_created}` используйте cookies. Resend принимает `{challenge_id}`; обновить таймеры и challenge из ответа, не требовать masked_email от resend. Различать неверный код (401 с `details.attempts_left`), истёкший/исчерпанный challenge (410), resend cooldown/429, 404 login и 409 register. Не хранить OTP и challenge в storage или URL.
3. Перед shell выполните `GET /auth/me`; при истёкшем access используйте общий `POST /auth/refresh` с максимум одним повтором. Logout отправляет `POST /auth/logout`, очищает scoped данные и закрывает WS; при неизвестном исходе не обещать, что сервер завершил сессию. Возврат на исходную защищённую страницу только для проверенного локального маршрута. Тест гонки refresh/logout и двух вкладок без регистрации токена в JS.
4. `GET/PATCH /users/me`: по `onboarded_at=null` предложить завершить профиль, затем FE-11. Поля и nullable сверить с UserPatch: username, display name, timezone, working hours. Availability `GET /users/username-availability?username=…` с debounce/отменой является подсказкой, итоговый 409 решает PATCH. Для аватара `PUT /users/me/avatar` с сырым телом картинки и MIME, `DELETE` и выдача `GET /users/{id}/avatar`; обновить URL из ответа/профиля. Предел картинки берите из настроек сервиса и фактического 422.
5. Смена почты в профиле: `POST /auth/email/change {new_email}`, затем `/auth/email/change/verify {challenge_id,code,new_code}`. Отдельно подписать старый и новый адрес; обновить `auth/me` и профиль после успеха; при задержке asynch event показывать фактический профиль и возможность обновления. Профиль и язык интерфейса — разные настройки: язык может быть локальной настройкой, серверное поле добавляется только по договорённости.

## Приёмка

- В чистом браузере backend-OTP через реальный почтовый тестовый канал даёт авторизованный shell. При reload выходит тот же пользователь, при logout профиль скрывается, URL проверки без challenge ведёт ко входу.
- Покрыть ошибочную почту, занятый username, неверный OTP с ведущим нулём, resend после cooldown, двойную отправку, два конкурентных 401, смену почты, 422 аватара и отказ доставки. В PR приложить последовательность и коды без почтовых адресов, OTP и cookies.
