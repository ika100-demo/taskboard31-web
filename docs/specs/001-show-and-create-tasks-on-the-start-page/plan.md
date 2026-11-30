---
spec_id: 001-show-and-create-tasks-on-the-start-page
shape: web-nextjs
spec_hash: bfe149e2c5c8
summary: Start page lists tasks from the Task API and creates new ones through a server action, with client-side title checks and error states
tasks:
  - id: t1
    title: Add task types, title validation and the server-side Task API client
    files: [lib/tasks/types.ts, lib/tasks/validate.ts, lib/tasks/api.ts, docs/env-vars.md]
    covers: [AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7, AC-001.8]
    parallel_safe: true
    depends_on: []
    done: true
  - id: t2
    title: Add the TaskList component and the board styles
    files: [app/_components/task-list.tsx, app/globals.css]
    covers: [AC-001.1, AC-001.2, AC-001.6]
    parallel_safe: true
    depends_on: [t1]
    done: true
  - id: t3
    title: Add the create server action, the TaskForm and the contract adapter
    files: [app/actions.ts, app/_components/task-form.tsx, tests/contract/adapter.ts]
    covers: [AC-001.3, AC-001.4, AC-001.5, AC-001.7, AC-001.8]
    parallel_safe: true
    depends_on: [t1]
    done: true
  - id: t4
    title: Turn the start page into the task board
    files: [app/_components/task-board.tsx, app/page.tsx, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, e2e/home.spec.ts]
    covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.6, AC-001.8]
    parallel_safe: false
    depends_on: [t2, t3]
    done: true
---

# Plan — 001 Show and create tasks on the start page

Contract, module boundaries and the TaskForm submit sequence: [design.md](design.md). Texts, layout, focus and ARIA: [ux.md](ux.md). Levels: t1 → t2, t3 → t4.

## t1 — Add task types, title validation and the server-side Task API client

**Files:** lib/tasks/types.ts, lib/tasks/validate.ts, lib/tasks/api.ts, docs/env-vars.md
**Covers:** AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7, AC-001.8
**Goal:** the pure building blocks every UI task imports: the types and message constants, `validateTask`, and `listTasks`/`createTask`, the only code that reads `API_URL` and calls the Task API.

**Implementation notes:**
- Types and constants exactly as in design.md "Types"; `FieldErrors` matches `lib/contract/engine.ts`.
- `validateTask`: non-string, empty or whitespace-only title gives `TITLE_REQUIRED`; more than 200 code points (`[...title].length`) gives `TITLE_TOO_LONG`. No trimming of the value.
- `api.ts`: `API_URL` read per call, trailing slash stripped; unset means no request plus `logger.error`, and the unreachable result.
- `fetch` with `AbortSignal.timeout(API_TIMEOUT_MS)` and `cache: "no-store"`, no retry.
- `listTasks`: `ok: true` only for `200` plus an array of well-formed tasks; everything else `{ ok: false }`.
- `createTask`: request body exactly `{title, due_date}`; map `201`/`422`/other per design.md, including `loc` as array (last element) or plain string, and unknown fields into `form`.
- One `logger.warn("task api request failed", {op, status?, error?})` per failure; never log the title.
- `docs/env-vars.md`: add `API_URL` to Core (no default, base URL of the Task API, server side only).

**Done when:** acceptance tests that exercise `validateTask`, `listTasks` and `createTask` directly (if any) pass; `devbox run typecheck` and `devbox run lint` are clean.

## t2 — Add the TaskList component and the board styles

**Files:** app/_components/task-list.tsx, app/globals.css
**Covers:** AC-001.1, AC-001.2, AC-001.6
**Goal:** the list area in its three states, and all CSS the board needs (the form's classes too, so t3 does not touch `globals.css`).

**Implementation notes:**
- `TaskList({ tasks, loadFailed })` per design.md: rows in array order, title as plain text, `<time dateTime>` only when `due_date` is not null; "No tasks yet." when empty; `role="status"` load error with an `aria-hidden` icon, followed by a list of tasks created after the failed load.
- No `"use client"`; it is rendered inside the client `TaskBoard`.
- `globals.css`: add `--danger` for light and dark (at least 4.5:1 on `--surface`); classes `.field`, `.input` (thicker border when `[aria-invalid="true"]`), `.field-error`, `.form-message`, `.task-form` (card look without hover lift), `.task-list` and `.task-row` (title wraps with `overflow-wrap: anywhere`, date muted, right-aligned on wide screens and below the title on narrow ones), `.visually-hidden`. Use the existing tokens only; no new animation.

**Done when:** acceptance tests that render `TaskList` directly (if any) pass; typecheck and lint clean. The page-level tests for AC-001.1, AC-001.2 and AC-001.6 pass after t4.

## t3 — Add the create server action, the TaskForm and the contract adapter

**Files:** app/actions.ts, app/_components/task-form.tsx, tests/contract/adapter.ts
**Covers:** AC-001.3, AC-001.4, AC-001.5, AC-001.7, AC-001.8
**Goal:** the create form with every state of ux.md "Create form", backed by a server action that calls the Task API; the contract check is wired and green.

**Implementation notes:**
- `app/actions.ts`: `"use server"`; `createTaskAction(input)` re-runs `validateTask`, returns `invalid` without an API call on failure, else `createTask({ title, due_date: due_date || null })`.
- `TaskForm({ onCreated, action = createTaskAction })`: `"use client"`, controlled `title` and `dueDate`, `<form noValidate onSubmit>`; follow the submit sequence in design.md (client check first, no action call when invalid).
- Pending: button text "Adding…", `aria-disabled="true"`, second submits ignored; `disabled` is not used so focus stays.
- Field errors under each input with ids `title-error` / `due_date-error`, `aria-invalid` and `aria-describedby` set only while an error shows; each error has an `aria-hidden` icon plus text.
- Form message in a `role="alert"` container above the button; `TASK_ADDED` in a visually hidden `aria-live="polite"` region.
- Focus: title on a client error or `201`; first errored field on `422`; button on `failed`. A thrown action counts as `failed`.
- `tests/contract/adapter.ts`: wire `base`, `validate`, `showResponse` exactly as design.md "Contract check wiring" (stubbed `fetch`, real `createTaskAction`).

**Done when:** `tests/contract.test.ts` passes in full, and the acceptance tests for AC-001.4, AC-001.5 and AC-001.7 that render `TaskForm` pass; the ones that need the full page pass after t4.

## t4 — Turn the start page into the task board

**Files:** app/_components/task-board.tsx, app/page.tsx, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, e2e/home.spec.ts
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.6, AC-001.8
**Goal:** `/` loads the tasks on the server and shows the board; created tasks appear at the end of the list without a reload.

**Implementation notes:**
- `TaskBoard({ initialTasks, loadFailed })`: `"use client"`; holds `tasks` in state; section "New task" (h2, `aria-labelledby`) with `TaskForm`, whose `onCreated` appends; section "All tasks" (h2, `aria-labelledby`) with `TaskList`.
- `app/page.tsx`: `export const dynamic = "force-dynamic"`; async; `listTasks()`; `<main id="main-content">` with h1 "Tasks" (`.section-title`) and `TaskBoard`. An API failure never throws to `app/error.tsx`.
- Remove the hero, feature grid and "Get started" sections; delete `feature-card.tsx` and `icons.tsx` (check nothing else imports them).
- `tests/page.test.tsx`: rewrite the template tests for the new page (`render(await HomePage())` with `fetch` stubbed): main landmark id, single h1 "Tasks", h2s "New task" and "All tasks".
- `e2e/home.spec.ts`: h1 is now "Tasks"; replace the "Check health" link test with a direct `/api/health` request check; keep the 404 and phone-overflow tests. Locally the app runs without `API_URL`, so the page shows the load error: assert nothing that needs the API.

**Done when:** all acceptance tests for AC-001.1 to AC-001.8 pass, `devbox run ci` is green (coverage at least 80% on `app/**`), and `devbox run e2e` passes.
