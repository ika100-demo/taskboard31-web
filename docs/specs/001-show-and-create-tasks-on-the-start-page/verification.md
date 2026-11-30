# Verification — 001 Show and create tasks on the start page

**Result:** pass
**Commit:** 9115506 · **Base:** 051285a · **Trace:** 8/8 criteria named by tests (`tests/tasks-lib.test.ts`, `tests/tasks-ui.test.tsx`)

| Criterion | Verdict | Tests | Implementation | Notes |
|---|---|---|---|---|
| AC-001.1 | met | `tests/tasks-ui.test.tsx::AC-001.1 lists every task in API order with title and YYYY-MM-DD or no date`; `tests/tasks-lib.test.ts::AC-001.1 returns the tasks in the order the API returned them, calling API_URL/tasks` | `app/_components/task-list.tsx:6-16`, `lib/tasks/api.ts:35-57`, `app/page.tsx:7-11` | asserts 3 rows in API order, `<time datetime="2026-12-24">2026-12-24</time>`, no `<time>` and no date text for `null` |
| AC-001.2 | met | `tests/tasks-ui.test.tsx::AC-001.2 shows 'No tasks yet.' and the form ...`; `tests/tasks-lib.test.ts::AC-001.2 returns an empty list for []` | `app/_components/task-list.tsx:33-35`, `app/_components/task-form.tsx:104-133` | text "No tasks yet.", title input `name="title"`, date input `type="date"` labelled "Due date (optional)" |
| AC-001.3 | met | `tests/tasks-ui.test.tsx::AC-001.3 appends the created task at the end of the list ...`, `::AC-001.3 sends the entered values, empties the form ...`, `::AC-001.3 sends an empty date as null`, `::AC-001.3 replaces 'No tasks yet.' ...`; `tests/tasks-lib.test.ts::AC-001.3 POSTs {title, due_date} as JSON ...`, `::AC-001.3 sends an empty date string as null` | `lib/tasks/api.ts:61-71`, `app/actions.ts:10`, `app/_components/task-form.tsx:74,81-86`, `app/_components/task-board.tsx:21` | POST body asserted as `{"title":"Buy milk","due_date":"2026-12-24"}`; new task is `items[2]` (last); both fields emptied |
| AC-001.4 | met | `tests/tasks-ui.test.tsx::AC-001.4 shows 'Title is required' for an empty title ...`, `::AC-001.4 treats a whitespace-only title as required and keeps the values`; `tests/tasks-lib.test.ts::AC-001.4 rejects ...` (x2), `::AC-001.4 returns invalid for a blank title without calling the API` | `lib/tasks/validate.ts:6`, `app/_components/task-form.tsx:63-68,117` | message at `#title-error`, values kept, `action` and `fetch` not called |
| AC-001.5 | met | `tests/tasks-ui.test.tsx::AC-001.5 shows the too-long message for 201 characters ...`, `::AC-001.5 shows each 422 msg at the field named by loc ...`, `::AC-001.5 shows the API's 422 msg at the title field and creates nothing`; `tests/tasks-lib.test.ts::AC-001.5 rejects 201 ... accepts exactly 200`, `::counts code points`, `::maps a 422 ... last element of loc`, `::accepts loc as a plain string ...`, `::returns invalid for 201 characters without calling the API` | `lib/tasks/validate.ts:7`, `lib/tasks/api.ts:78-84,93-112`, `app/_components/task-form.tsx:87-92,117,132` | 200/201 boundary and code-point count asserted; 422 `msg` shown at `title`/`due_date`, values stay |
| AC-001.6 | met | `tests/tasks-ui.test.tsx::AC-001.6 renders the page with the load message ... 503`, `::... on a network error or timeout`, `::... when the body is not an array`; `tests/tasks-lib.test.ts::AC-001.6 fails on 503, non-array JSON, non-JSON, bad item shape and network error`, `::passes a 5 s abort signal and does not retry`, `::fails without a request when API_URL is unset` | `lib/tasks/api.ts:39-56`, `app/page.tsx:7-11`, `app/_components/task-list.tsx:20-31` | "status 200" is asserted through its unit-level equivalent: `HomePage()` resolves and renders (an App Router page leaves 200 only by throwing, `notFound()` or `redirect()`, all of which would fail the render). See Unresolved test-review findings |
| AC-001.7 | met | `tests/tasks-ui.test.tsx::AC-001.7 shows the save failure when the API answers 503 and keeps the values`, `::... when the API is unreachable`, `::... when the action fails`, `::treats a throwing action as a failed save`; `tests/tasks-lib.test.ts::AC-001.7 treats 503, 500, non-JSON, empty 422 detail and network errors as failed`, `::never retries and passes a 5 s abort signal` | `lib/tasks/api.ts:59,85-90`, `app/_components/task-form.tsx:73-77,93-96,134-139` | `role="alert"` text exact; both values kept |
| AC-001.8 | met | `tests/tasks-ui.test.tsx::AC-001.8 loads tasks from API_URL on the server and the page is dynamic`, `::AC-001.8 client components never fetch or know the API ...`; `tests/tasks-lib.test.ts::AC-001.8 strips a trailing slash from API_URL` | `lib/tasks/api.ts:7-14`, `app/actions.ts:1`, `app/page.tsx:4` | only `lib/tasks/api.ts` reads `API_URL`; called from the server page and the `"use server"` action; client components import neither `API_URL` nor the api module and call no `fetch` |

## Non-goals

The spec lists no non-goals. Template-owned layout is unchanged: `app/layout.tsx`, `SiteHeader` and `SiteFooter` are not in the diff, and `e2e/home.spec.ts` still asserts banner and contentinfo. The removed hero, feature grid and "Get started" sections are asked for by `ux.md` ("Removed from `/`"). ✔

## Deviations from the plan

- `contract/001-persistent-tasks-in-postgres-with-web-ui.json`, `docs/backlog.md`, `docs/specs/001-*/{spec,plan,design,ux}.md` are in no task's `files`: written by `/component:spec --from-plan`, `cplat spec index` and the spec/plan steps, not by the build. Acceptable.
- `tests/tasks-lib.test.ts`, `tests/tasks-ui.test.tsx` are in no task's `files`: the acceptance tests written before the build. Acceptable.
- All tasks t1..t4 are `done: true`. Every `ux.md` screen and state (list success, empty, error with tasks created after it; form empty, loading "Adding…" with `aria-disabled`, required, too long, 422, not saved, success with "Task added." live region) is present in `task-list.tsx`, `task-form.tsx`, `task-board.tsx`.

## Contract

Matches `design.md` and the contract copy: `GET /tasks` accepts only `200` plus an array of well-formed tasks; `POST /tasks` sends exactly `{title, due_date}`, maps `201`/`422` (array or string `loc`, unknown fields to the form message) and treats everything else as unlisted; 5 s `AbortSignal.timeout`, no retry. `tests/contract/adapter.ts` is wired to `validateTask` and the real `createTaskAction`. ✔

## Unresolved test-review findings

| Test | Criterion | Finding |
|---|---|---|
| `tests/tasks-ui.test.tsx` AC-001.6 page tests | AC-001.6 | HTTP 200 status not asserted; page rendered directly, minor. Judged: the render resolving is the unit-level proof of 200 (see table); not a TEST LOOSER. |
| `tests/tasks-ui.test.tsx` network error title | AC-001.6 | page-level test uses only `TimeoutError`; network error covered at lib level (`tests/tasks-lib.test.ts` `TypeError("fetch failed")`) and at page level in `tests/page.test.tsx` (thrown `Error`). Minor, no gap. |

## Mutation check (report only)

Skipped: no mutation check for shape web-nextjs yet.
