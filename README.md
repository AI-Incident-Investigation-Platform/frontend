# AI Incident Investigator

React, TypeScript, Vite и React Router. FE-01–FE-08 описывают демо-экраны. В FE-09–FE-24 фронтендер готовит интерфейс и адаптеры REST/WS по [контрактам Backend v1.0.0](docs/tasks/BACKEND_BASELINE.md) и проверяет их локально на моках. Подключение сборки к живому бэкенду, настройка gateway и проверка на стенде закреплены за отдельным исполнителем в [FE-24](docs/tasks/release/FE-24_DELIVERY.md).

## Начало работы над задачей

1. Откройте [план подключения](docs/tasks/INTEGRATION_ROADMAP.md) и выберите первую доступную задачу по её зависимостям. FE-01–FE-08 описывают этап вёрстки и остаются справочником по интерфейсу.
2. Прочитайте карточку задачи, [инструкцию исполнителя](docs/tasks/IMPLEMENTATION_GUIDE.md), [срез API](docs/tasks/BACKEND_BASELINE.md) и указанные в карточке исходники. Зафиксируйте SHA контракта и проверьте запросы и ответы на локальном моке HTTP/WS.
3. Выполните локальные шаги карточки. В PR укажите ID задачи, что изменилось, версии контрактов, как воспроизвести сценарии на моках и результаты команд. Параметры запуска, расхождения и сценарии для стенда передайте исполнителю FE-24.
4. Обновляйте этот README, если изменились команды запуска, параметры окружения, структура точек входа или проверка проекта. Указывайте фактически поддержанные режимы и команды. Подробные API и критерии храните в карточках и срезе, чтобы избежать копий меняющихся контрактов.

## Ветки, коммиты и ревью

Следуем [Git-флоу ai_agent](https://github.com/AI-Incident-Investigation-Platform/ai_agent/blob/29ad6b46e7dbf59eb9b3d611d084429d05a096d5/docs/GITFLOW.md). Рабочую ветку создавайте от актуальной `dev`: `feature/<short-kebab-case>`, `fix/…`, `docs/…`, `refactor/…`, `chore/…` или `test/…`. План подключения находится в `frontend/dev`. Цель рабочих PR — `dev`.

- Один логический набор изменений на PR. Прямых коммитов в `main` и `dev` нет. Релиз в `main` — отдельным PR из `dev` после проверки и согласования.
- Все сообщения коммитов целиком на английском, включая тело, squash, merge и revert. Формат Conventional Commits — `<type>(<scope>): <imperative description>` или форма без scope. Описание со строчной буквы, без точки. Примеры: `feat(auth): restore cookie sessions after reload`, `fix(realtime): replay events after reconnect`, `docs(frontend): add integration backlog`.
- Заголовок PR на английском в том же формате. В описании можно писать по-русски. Перед публикацией проверьте staged diff и выполните проверки ниже. Для merge требуется ревью участника команды. Автоматически предложенные squash-сообщения также проверьте на английский.

## Requirements

- Node.js 22.x (22.12 or later within Node 22)
- npm

## Getting started

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. With no environment variables the app uses the local `demo` fixtures.

## Backend mode for the integration owner

Frontend contributors verify this mode locally using mocked HTTP and WebSocket responses. The separate integration owner supplies the live gateway and runs the staging checks below.

Use a confirmed test gateway origin in `AIIP_DEV_GATEWAY`. In PowerShell, replace the example origin with the address supplied by the gateway owner.

```powershell
$env:VITE_APP_MODE = 'backend'
$env:AIIP_DEV_GATEWAY = 'https://gateway.example.test'
npm run dev -- --host 127.0.0.1
```

Open `/settings` at the local address printed by Vite. With no valid cookie session, the app opens `/login`. Choose **Sign in** for an existing test account or **Create account** for a new one. Use the six-digit code from the test mailbox at `/verify-email-otp`. Keep that tab open while retrieving the code. After checking the session and loading the profile, the app returns to the requested route. The header displays **Backend**. Reload restores the cookie session. **Sign out** clears the local account and shows a warning if the server outcome is unknown.

In backend mode choose a project and environment in the header. The app verifies the project, permissions and environment before opening scoped pages. Share links with `project_id` and `environment_id` UUIDs. Use Settings to inspect permissions, create a project or respond to invitations. The account profile remains available without project access.

On **Profile**, save account details, upload or remove an avatar, or request an email change. Email change requires a code from each mailbox. If the profile still shows the previous email after verification, use **Refresh profile** to check whether the update has reached the users service. The browser uses its own origin for REST and WebSocket requests. Vite forwards `/api/v1` and `/ws/v1` to the server-side gateway during local development.

`VITE_APP_MODE` is public and accepts `demo` or `backend`. Keep credentials out of build variables and use the gateway allowlist for the dev browser origin. For a backend build set `VITE_APP_MODE=backend` and serve the assets through the configured same-origin gateway. Use a fresh PowerShell session to return to the default demo, or run `Remove-Item Env:VITE_APP_MODE, Env:AIIP_DEV_GATEWAY -ErrorAction SilentlyContinue` before restarting Vite.

## Demo routes

The root URL redirects to `/overview`. Click incident `INC-1042` to open Incident Detail. Service links open the selected node on Service Map via the `serviceId` query parameter. At 768 px and below, open the navigation menu and press Escape to close it. An unmatched address displays a 404 with a link back to Overview.

## Overview demo fixtures

- `/overview` displays the default UTC snapshot. Incident and service KPI counts come from the full demo inventory. The table displays the five most recent incidents. The workspace p95 is a fixed snapshot of 892 ms versus 709 ms one hour earlier.
- `/overview?demo=loading` displays the loading state.
- `/overview?demo=empty` displays an empty incident dataset while retaining the service signals.
- `/overview?demo=error` displays a local fixture error with a link to the default demo.
- `/overview?demo=long` adds an incident with a long ID for testing the table.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Use `npm run preview` to serve the production build locally.

## Structure

```text
src/
  main.tsx                Browser entry point and local Inter font
  App.tsx                 Route tree and root redirect
  App.test.tsx            Navigation, redirect, deep link, and 404 smoke tests
  styles.css              Shared base styles
  app/
    AppShell.tsx          Sidebar, workspace header, navigation drawer
    navigation.ts         Named paths and sidebar destinations
    shell.css             Layout and responsive styles
  pages/
    PlaceholderPage.tsx   Future feature placeholders
    NotFoundPage.tsx      Unmatched-route page
    overview/             Operational metrics, incident table, and service signals
    incident-detail/      Investigation tabs, evidence and RCA review
    investigations/      Run selection, progress and chronological tool activity
  features/
    run-viewer/          Run progress and tool event projection
  shared/
    styles/tokens.css     Color, typography, spacing, and sizing tokens
    ui/
      controls.tsx        Button, TextInput, Select
      badges.tsx          StatusBadge, SeverityBadge
      surfaces.tsx        Panel, MetricCard, DataTable, EmptyState, LoadingState, ErrorState
      Tabs.tsx            Keyboard-operable tab list and panels
      ui.css              Shared component styles
  entities/
    investigation.ts      Local incident, investigation, and telemetry models
  mocks/
    investigation.ts      Linked INC-1042 / payment-service demo fixture in UTC
    incidentDetail.ts     Investigation, timeline and RCA snapshots
    runs.ts               Recorded runs and deterministic playback scenarios
    overview.ts           Typed inventory, demo states, and derived Overview metrics
```

## Incidents demo

Open `/incidents` to review all 13 records of the shared Overview and Incidents snapshot. Detected times and relative ranges use the workspace snapshot in UTC.

1. Search for `inc-1042`. The registry displays the canonical payment incident.
2. Search for `PAYMENT`, or search by title with `HTTP 500`. Both find the same incident.
3. Clear search, choose **Critical** and **Investigating**, then select **E-commerce**. The combined filters show `INC-1042`.
4. Reset, then choose **Last 6 hours**. Five records remain. Use the **Detected UTC** column to toggle sort direction.
5. Search for `no matching incident`. The empty result offers filter reset. **Reset filters** restores all records and focuses search.

Click `INC-1042` to open Incident Detail. Use `?demo=loading`, `?demo=empty`, `?demo=error`, and `?demo=long` to check additional registry states.

## Incident Detail demo

1. Open `/overview`, choose **Incidents** in the sidebar, find `INC-1042` and open it. The same incident also opens directly from Overview.
2. In **Hypotheses**, follow an evidence reference. The URL retains the Evidence tab and selected record after reload. Open **Source excerpt** on the log record to inspect the stack trace.
3. Open **RCA report** to check the default pending state. At `/incidents/INC-1042?tab=rca&demo=awaiting-review&role=admin`, **Approve** and **Reject** switch between local review snapshots.

The `demo` parameter accepts `failed`, `cancelled`, `completed`, `awaiting-review`, `approved`, `rejected`, or `no-evidence`. The default is the running snapshot. A demo Developer or Admin can use Retry and Cancel when the run state allows it. Set `role=viewer` to check read-only access. In an incident without a linked run, the record and detection timeline remain available.

## Live Investigations demo

Open `/investigations` to inspect four runs and their tool results. Choose **Pending (queued)**, **Running**, and **Awaiting review** in **Demo scenario** to follow `RUN-1042-01` from step 0 to 12 to 20. **Open INC-1042** retains the selected scenario on Incident Detail. Choosing another run in **Recent Agent Runs** switches the activity in place.

Choose **Failed tool call**, **No live runs**, **Empty run list**, or **Repeated event / long outcome** to inspect those fixtures. The projector in `src/features/run-viewer/projectRuns.ts` accepts a typed run snapshot and additional tool events for the same run. All playback uses local fixtures.

## Observability Explorer demo

1. Open `/incidents/INC-1042` and follow **payment-service on Service Map**. The six read-only nodes use a 24-hour window. The selected payment node shows 12.8% errors, 1.48 s p95, two restarts and four dependencies.
2. Follow **View service logs**. Submit `service:payment-service level:ERROR keyword:"connection timeout"` with **Run query**. Expand the matching log, check metadata and use **Copy log excerpt**. The demo accepts `service`, `level` and `keyword` terms and combines them with the time range.
3. Click **Open trace** and select **postgres / acquire connection** in the waterfall. The span starts 131 ms into the 1480 ms trace and lasts 1310 ms. The same trace opens from the Incident Detail Evidence record `EVD-1042-TRACE`.

Metrics are a fixed six-hour snapshot for `payment-service` as of 14:40 UTC. CPU usage (host) and the process CPU measurements in Incident Detail describe separate metrics. Use `/logs-metrics?demo=loading`, `?demo=error` or `?demo=no-metrics` to inspect those states. Use `/traces?demo=loading`, `?demo=empty` or `?demo=many` for the trace fixtures. Enter a minimum duration above 1480 ms to get no trace matches in the default dataset.

## Administration demo

1. On `/integrations`, choose **Configure** for Elasticsearch. Enter an invalid URL to see the error next to **Endpoint URL**. **Reset** restores the last saved configuration. **Cancel** and Escape discard unsaved edits.
2. Use an example host such as `https://logs-qa.example:9200` and choose **Save (demo)**. The row shows the new endpoint as **Disconnected**. **+ Add integration** opens a local form for another source.
3. On `/settings`, select **Admin**, change the workspace name or incident retention (1–365 whole days), and choose **Save settings (demo)**. Navigate away and back to see the session value. **Reset** restores the last saved values.
4. Switch to **Developer** or **Viewer** to inspect read-only settings. Investigation limits and the AI runtime are read-only for every role. The workspace settings editor uses its own demo role selection.

Use `?demo=empty`, `?demo=loading`, or `?demo=error` on either page. On Integrations, `?demo=long` shows a deliberately long example endpoint. Changes are held in memory and reset on reload. Sources, statuses, and role choices are local fixtures.

## Login and Email OTP demo

1. Open `/login` or choose **Demo sign-in** in the product header. Use `analyst@example.test` and any non-empty sample password. **Show** and **Hide** toggle password visibility.
2. Select **Sign in**. The active flow goes to `/verify-email-otp` and requires six digits. Type or paste the code shown under **Development demo**, then select **Verify** to open `/overview`.
3. Try an incorrect code three times to exercise the attempt limit. A fresh code has a five-minute lifetime and a 30-second resend cooldown. **Back to login** discards the challenge. Refresh clears the challenge from memory. Opening the verification URL in a fresh page returns to Login.

Use `/login?demo=expired` to start with an expired code and try **Resend**. Use `?demo=login-error`, `?demo=verify-error`, and `?demo=resend-error` to simulate a retryable error at each stage. The demo creates challenges in memory. Product routes remain available as independent demo entry points.

Backend mode uses the passwordless flow above. Both modes use the same sign-in and verification routes.
