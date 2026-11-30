# Design — 001 Show and create tasks on the start page

The binding API contract (Task API `GET /tasks`, `POST /tasks`, error body, timeouts) is the spec's `## System context`; this design does not restate it. It fixes how this repo consumes it: the server-side API client, the server action, and the component and state contract the acceptance tests drive. Screens, texts, focus and ARIA come from [ux.md](ux.md).

## Decisions

- **Reads in the Server Component, writes through one Server Action.** `app/page.tsx` (async, `dynamic = "force-dynamic"`) calls `listTasks()`; the form calls the server action `createTaskAction`. Both use `lib/tasks/api.ts`, the only module that reads `API_URL` and calls `fetch`. The browser only talks to this Next.js server (AC-001.8). A route handler (`/api/tasks`) was not chosen: it would add a second public HTTP surface for the same thing.
- **The new task is appended client-side, not re-fetched.** `TaskBoard` (client) holds the list in state, seeded from the server render, and appends the `201` task (AC-001.3). No `revalidatePath`/`router.refresh()`: a re-fetch would cost a second API call and, after a load error, could not show "new task under the load error" as ux.md requires.
- **Title checks run twice from one function.** `validateTask` in `lib/tasks/validate.ts` (pure, no server imports) runs in the browser before submit, so an invalid title sends no request at all (AC-001.4, AC-001.5), and again in the server action as a guard. Lengths count code points (`[...title].length`); the title is never trimmed when sent.
- **Controlled inputs, no `<form action>`.** `TaskForm` handles `onSubmit` itself (`preventDefault`, validate, then `startTransition(() => action(input))`), because React 19 resets an uncontrolled form after a form action, and the values must stay on every error (AC-001.4, AC-001.5, AC-001.7).
- **5 s per request, no retry**: `fetch(..., { signal: AbortSignal.timeout(5000), cache: "no-store" })`. Timeout, connection error, missing `API_URL`, or a body that is not the documented JSON all map to the same failure as a `5xx` (AC-001.6, AC-001.7).
- **`/api/ready` does not check the Task API.** The page has to render while the API is down (AC-001.6); taking the web pod out of service would hide that message.
- **The injected `action` prop is there for testing.** `TaskForm` takes `action` (defaults to `createTaskAction`) so `tests/contract/adapter.ts` and unit tests can render it against the real response mapping with a stubbed `fetch`.
- No ADR: every choice here is local to this feature, and the server-only access rule comes from the system plan.

## Modules

| Module | Responsibility | New / changed |
|---|---|---|
| `lib/tasks/types.ts` | `Task`, `CreateInput`, `FieldErrors`, `CreateState`, message constants | new |
| `lib/tasks/validate.ts` | `validateTask(body)`: the website's own title checks | new |
| `lib/tasks/api.ts` | server-only API client: `listTasks()`, `createTask()`, 422 mapping, timeouts, logging | new |
| `app/actions.ts` | `"use server"` `createTaskAction(input)` | new |
| `app/_components/task-form.tsx` | `"use client"` create form: values, field/form messages, pending, focus, live region | new |
| `app/_components/task-list.tsx` | list rows, "No tasks yet.", load error | new |
| `app/_components/task-board.tsx` | `"use client"` holds the task list state; renders both sections | new |
| `app/page.tsx` | async page: `listTasks()` then `<TaskBoard>` | changed (template content removed) |
| `app/globals.css` | `--danger` token (light/dark), input, field error, form message, list row, visually-hidden classes | changed |
| `app/_components/feature-card.tsx`, `app/_components/icons.tsx` | no user left | deleted |
| `tests/contract/adapter.ts` | wires the contract check to `validateTask` and `TaskForm` | changed |
| `docs/env-vars.md` | documents `API_URL` | changed |

## Contract

### Types (`lib/tasks/types.ts`)

```ts
export type Task = { id: string; title: string; due_date: string | null };
export type CreateInput = { title: string; due_date: string | null };   // due_date "" from the date input is sent as null
export type FieldErrors = Record<string, string>;                       // field -> message; {} = valid (same as lib/contract/engine)

export type CreateState =
  | { kind: "created"; task: Task }
  | { kind: "invalid"; fields: FieldErrors; form?: string }  // 422 or the server-side guard; form = msg of an entry at an unknown field
  | { kind: "failed"; form: string };                        // form === SAVE_FAILED

export const TITLE_REQUIRED = "Title is required";
export const TITLE_TOO_LONG = "Title must be at most 200 characters";
export const LOAD_FAILED = "Tasks could not be loaded. Please try again later.";
export const SAVE_FAILED = "The task could not be saved. Please try again.";
export const NO_TASKS = "No tasks yet.";
export const TASK_ADDED = "Task added.";
export const TITLE_MAX = 200;
export const API_TIMEOUT_MS = 5000;
```

### Validation (`lib/tasks/validate.ts`)

```ts
export function validateTask(body: Record<string, unknown>): FieldErrors
// title not a string, "" or whitespace-only  -> { title: TITLE_REQUIRED }
// [...title].length > TITLE_MAX              -> { title: TITLE_TOO_LONG }
// otherwise                                  -> {}
```

### API client (`lib/tasks/api.ts`, server only: imported only by `app/page.tsx` and `app/actions.ts`)

```ts
export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export async function listTasks(): Promise<ListResult>;
export async function createTask(input: CreateInput): Promise<CreateState>;
```

- Base URL: `process.env.API_URL` read per call, trailing `/` stripped. Unset or empty: no request, logged with `logger.error("API_URL is not set")`, result as for unreachable.
- `listTasks`: `GET ${API_URL}/tasks`. `ok: true` only for `200` with a JSON array whose every item has a non-empty string `id`, a string `title` and `due_date` string or `null`; anything else (status, non-JSON, wrong shape, abort, network error) is `{ ok: false }`.
- `createTask`: `POST ${API_URL}/tasks`, `Content-Type: application/json`, body exactly `{"title": <as given>, "due_date": <string|null>}`.
  - `201` with a valid task body: `{ kind: "created", task }`. A `201` with an invalid body: `failed`.
  - `422`: `detail` must be a non-empty array; for each entry with a string `msg`, the field is the last element of `loc` when `loc` is an array, or `loc` itself when it is a string. `title`/`due_date` go into `fields` (first message per field wins); any other field's `msg` becomes `form` (first wins). Result `{ kind: "invalid", fields, form? }`. A `422` whose body yields neither a field nor a form message is `failed`.
  - Anything else (any other status, non-JSON, abort after 5 s, network error): `{ kind: "failed", form: SAVE_FAILED }`.
- Each failure logs one `logger.warn("task api request failed", { op: "list"|"create", status?, error? })`; never the title.

### Server action (`app/actions.ts`)

```ts
"use server";
export async function createTaskAction(input: CreateInput): Promise<CreateState>
// fields = validateTask(input); non-empty -> { kind: "invalid", fields } without calling the API
// else return createTask({ title: input.title, due_date: input.due_date || null })
```

### Components

```ts
// app/_components/task-list.tsx (no "use client"; rendered inside TaskBoard)
export function TaskList(props: { tasks: Task[]; loadFailed: boolean }): JSX.Element
// loadFailed: <p role="status"> LOAD_FAILED, then a <ul> of tasks only if tasks.length > 0 (tasks created after the failed load)
// else tasks.length === 0: <p> NO_TASKS
// else <ul>, one <li> per task in array order: title text; <time dateTime={d}>{d}</time> only when due_date !== null

// app/_components/task-form.tsx
"use client";
export function TaskForm(props: {
  onCreated: (task: Task) => void;
  action?: (input: CreateInput) => Promise<CreateState>;   // default createTaskAction
}): JSX.Element

// app/_components/task-board.tsx
"use client";
export function TaskBoard(props: { initialTasks: Task[]; loadFailed: boolean }): JSX.Element
// section "New task" (h2) with <TaskForm onCreated={t => setTasks(ts => [...ts, t])}/>
// section "All tasks" (h2) with <TaskList tasks={tasks} loadFailed={loadFailed}/>

// app/page.tsx
export const dynamic = "force-dynamic";
export default async function HomePage(): Promise<JSX.Element>
// const r = await listTasks();
// <main id="main-content"><h1 className="section-title">Tasks</h1>
//   <TaskBoard initialTasks={r.ok ? r.tasks : []} loadFailed={!r.ok}/></main>
```

DOM hooks the tests rely on (from ux.md): inputs labelled "Title" (`name="title"`, no `maxlength`/`required`) and "Due date (optional)" (`type="date"`, `name="due_date"`); `<form noValidate>`; button "Add task" (reads "Adding…" with `aria-disabled="true"` while pending); field errors in elements with ids `title-error` / `due_date-error`, linked by `aria-describedby` with `aria-invalid="true"` on the input; form message in `role="alert"`; "Task added." in a visually hidden `aria-live="polite"` region.

TaskForm submit sequence:

```
clear field errors and form message
errors = validateTask({ title, due_date })
if errors: show, focus title, stop                        (no server action, no API call)
if pending: ignore
pending = true; state = await action({ title, due_date: dueDate || null }); pending = false
created -> onCreated(state.task); clear both inputs; focus title; announce TASK_ADDED
invalid -> show fields + form; focus first errored field (title, then due_date), else keep focus on button
failed  -> show state.form; keep values and focus on button
a thrown action (server unreachable) is treated as failed with SAVE_FAILED
```

### Contract check wiring (`tests/contract/adapter.ts`)

- `base("POST /tasks")` returns `{ title: "Buy milk", due_date: null }`.
- `validate(_, body)` returns `validateTask(body)`.
- `showResponse(_, { status, body })`: set `process.env.API_URL = "http://api.test"`, stub `fetch` (`vi.stubGlobal`) to answer with `status` and `JSON.stringify(body)`, render `<TaskForm onCreated={() => {}} action={createTaskAction} />`, type a valid title, click "Add task", wait for the button to read "Add task" again, then return `{ fields: { title?: text of #title-error, due_date?: text of #due_date-error }, form?: text of the role="alert" message }` (only non-empty entries); unstub and `cleanup()` afterwards.

## Data

None in this repo; the Task API owns storage.

## Configuration

`API_URL` (no default; deployed value `http://taskboard31-api`, already wired by the system's gitops plan). Added to `docs/env-vars.md` under Core. Never `NEXT_PUBLIC_`.
