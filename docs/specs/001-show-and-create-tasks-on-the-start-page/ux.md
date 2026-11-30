---
spec_id: 001-show-and-create-tasks-on-the-start-page
spec_hash: bfe149e2c5c8
---

# UX — 001 Show and create tasks on the start page

The start page `/` becomes the task board and is the site's only page. It replaces the template's hero, "What's included" and "Get started" sections. The root layout stays as it is: skip link, `SiteHeader`, `SiteFooter`, `.container.content`. All text is in English.

## Flows

The spec has no stories, so the flows below come from the criteria.

### F1 — See the tasks

1. The person opens `/`. The server calls `GET /tasks` at `API_URL` and renders the page; the browser never calls the API itself. (AC-001.8)
2. On `200` with a non-empty array: the page shows the heading, the create form and the task list, in the order the API returned the tasks. Each task shows its title and its due date as `YYYY-MM-DD`, or no date. (AC-001.1)
3. On `200 []`: the page shows "No tasks yet." where the list would be, and the create form. (AC-001.2)
4. When the API is unreachable, takes longer than 5 s, or answers with anything but `200` and a JSON array, the page still loads with status `200`. It shows "Tasks could not be loaded. Please try again later." where the list would be, and the create form stays. (AC-001.6)

### F2 — Create a task

1. The person types a title (for example "Buy milk") and can pick a due date (for example 2026-12-24). (AC-001.3)
2. The person presses "Add task", or Enter in a field. The page checks the title first:
   - The title is empty or only whitespace: "Title is required" appears at the title field. Both values stay and nothing is sent. Focus goes to the title field. (AC-001.4)
   - The title is longer than 200 characters, counted in code points: "Title must be at most 200 characters" appears at the title field. Both values stay and nothing is sent. Focus goes to the title field. (AC-001.5)
3. When the title is valid, the server sends `POST /tasks` with `{"title": <as typed, not trimmed>, "due_date": "<YYYY-MM-DD>" | null}`. An empty date is sent as `null`. While the request runs, the button reads "Adding…" and does not accept a second press. (AC-001.3, AC-001.8)
4. On `201`: the returned task is added at the end of the list without a reload. If "No tasks yet." was showing, it is replaced by the list. Both fields are emptied, focus goes back to the title field, and a screen reader hears "Task added.". (AC-001.3)
5. On `422`: the `msg` of each `detail` entry appears at the field named by the last element of its `loc` (`title` or `due_date`). A plain string `loc` is read as the field name. The values stay, and focus goes to the first field with an error. (AC-001.5)
6. On any other answer (`503`, other `5xx`, a body that is not the documented JSON, a network error, or more than 5 s): "The task could not be saved. Please try again." appears above the button. The values stay and focus stays on the button. Nothing is retried automatically. (AC-001.7)
7. The person can fix the input and press "Add task" again. Every new submit first clears the earlier field and form messages.

## Screens

### S1 — Start page (task board)

- **Route:** `/` (Server Component page with a small client form component). This is the only screen.
- **Purpose:** show every task and create new ones. (AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7, AC-001.8)

```
+------------------------------------------------------------+
| [T] taskboard31-web                Health  Ready  Metrics   |  SiteHeader (unchanged)
+------------------------------------------------------------+
|  Tasks                                              (h1)   |
|                                                            |
|  +-- New task (h2) -------------------------------------+  |
|  | Title                                                |  |
|  | [______________________________________________]     |  |
|  | ! Title is required              (field error slot)  |  |
|  | Due date (optional)                                  |  |
|  | [ yyyy-mm-dd  ]                                      |  |
|  | ! <due_date msg>                 (field error slot)  |  |
|  | ! The task could not be saved... (form message slot) |  |
|  | [ Add task ]                                         |  |
|  +------------------------------------------------------+  |
|                                                            |
|  All tasks (h2)                                            |
|  +------------------------------------------------------+  |
|  | Buy milk                                 2026-12-24  |  |
|  |------------------------------------------------------|  |
|  | Call the plumber                                     |  |  (no date: nothing shown)
|  +------------------------------------------------------+  |
|   - or - "No tasks yet."                                   |
|   - or - "Tasks could not be loaded. Please try again      |
|           later."                                          |
+------------------------------------------------------------+
| SiteFooter (unchanged)                                     |
+------------------------------------------------------------+
```

What the person sees, top to bottom:

1. `SiteHeader` and the skip link, unchanged from the layout.
2. `<main id="main-content">`, which holds a page heading `h1` "Tasks". It uses the `.section-title` style; the template's gradient `.hero` is not used.
3. A **create form** section, `<section aria-labelledby>`, with the heading `h2` "New task". It is styled like `.card` but without the hover lift, because the form is not a link.
   - The label "Title" and a text input (`name="title"`). The input has no `maxlength` and no `required` attribute, and the form has `noValidate`. Native checks would cut the text off at 200 or show the browser's own message instead of the spec's texts. (AC-001.4, AC-001.5)
   - Under the title input, a field error slot that is empty until an error is shown.
   - The label "Due date (optional)" and `<input type="date" name="due_date">`. It produces `YYYY-MM-DD` or an empty value. (AC-001.2, AC-001.3)
   - Under the date input, a field error slot, used only by a `422` at `due_date`. (AC-001.5)
   - A form message slot for "The task could not be saved. Please try again.". If a `422` entry names a field other than `title` or `due_date`, its `msg` also appears here. (AC-001.7)
   - The submit button "Add task" (`.btn .btn-primary`, `type="submit"`).
4. A **task list** section, `<section aria-labelledby>`, with the heading `h2` "All tasks". It holds exactly one of these:
   - `<ul>` with one `<li>` per task, in API order. Each item shows the title as plain text, which wraps (`overflow-wrap: anywhere`) and is shown exactly as stored, not trimmed. When there is a due date, it is shown as `<time dateTime="YYYY-MM-DD">YYYY-MM-DD</time>`, in the muted colour and aligned right on wide screens, below the title on narrow ones. When `due_date` is `null`, nothing is rendered in the date slot. (AC-001.1)
   - The empty message "No tasks yet." (AC-001.2)
   - The load error message "Tasks could not be loaded. Please try again later." (AC-001.6)
5. `SiteFooter`, unchanged.

**Reused:** `RootLayout`, `SiteHeader`, `SiteFooter`, the skip link, the `.container`, `.section`, `.section-head`, `.section-title`, `.card`, `.btn`, `.btn-primary` and `.state` styles, and the design tokens in `app/globals.css`. **New:** a client `TaskForm` with its field and form messages, and a `TaskList` for the items, empty message and load error. New CSS classes for inputs, field errors and list rows must use the existing tokens (`--border`, `--surface`, `--muted`, `--radius-sm`, `--s-*`). For the error colour, add a token for light and dark mode with at least 4.5:1 contrast. **Removed from `/`:** the hero, `FeatureCard` grid and "Get started" steps. `FeatureCard` and `icons.tsx` then have no user and may be deleted.

`app/error.tsx` stays the boundary for unexpected render errors. It is not used for an API failure, because AC-001.6 needs the full page with `200`.

## States

### S1 — List area

| State | When | What the person reads |
|---|---|---|
| Loading | server render | No loading UI and no `loading.tsx`. The server waits up to 5 s for `GET /tasks`, then sends the full page, so a list never flashes empty. |
| Success | `200`, non-empty array | Heading "All tasks", then one row per task: the title, plus `YYYY-MM-DD` when it has a due date. |
| Empty | `200 []` | Heading "All tasks", then "No tasks yet." (muted text). The form above is shown as usual. |
| Error | unreachable, more than 5 s, non-`200`, or not a JSON array | Heading "All tasks", then "Tasks could not be loaded. Please try again later." with an error icon (`aria-hidden`) and error colour. The form stays usable. If a create then answers `201`, the new task is shown in a list under this message. The message stays, because the other tasks are still unknown. |

### S1 — Create form

| State | When | What the person reads |
|---|---|---|
| Empty | first view, and after a `201` | "Title" with an empty input, "Due date (optional)" with an empty date input, and the button "Add task". No messages. |
| Loading | after submit, until the answer arrives (5 s at most) | The button reads "Adding…", has `aria-disabled="true"` and ignores presses, so a task is never sent twice. The inputs keep their values. |
| Error: title required | the title is empty or only whitespace | "Title is required" under the title input. Values stay. |
| Error: title too long | the title is longer than 200 code points | "Title must be at most 200 characters" under the title input. Values stay. |
| Error: `422` | the API rejects the input | Each entry's `msg`, exactly as sent, under the field its `loc` names. Values stay. |
| Error: not saved | any answer other than `201` or `422`, including a network error or timeout | "The task could not be saved. Please try again." above the button. Values stay. |
| Success | `201` | The fields are emptied and the new task appears as the last row of the list. A screen reader hears "Task added." through a visually hidden live region; the person sees the new row. |

## Accessibility

- **Headings:** one `h1` "Tasks", then `h2` "New task" and `h2` "All tasks". No levels are skipped, and each section is `aria-labelledby` its heading.
- **Landmarks:** the existing header, `nav "Primary"`, `main#main-content` and footer. The skip link goes to `main`.
- **Keyboard order:** skip link, brand, Health, Ready, Metrics, Title input, Due date input, "Add task", then on to the footer. Task rows are not focusable, since they have no actions. Enter in either input submits the form.
- **Labels:** each input has a visible `<label for>`: "Title" and "Due date (optional)". The button text is "Add task". There is no placeholder-only labelling.
- **Field errors:** each field error has an id. The input gets `aria-invalid="true"` and `aria-describedby` pointing at that id, and both are removed when the error clears. Every error starts with an error icon (`aria-hidden`) and the text itself, so the message is never told by colour alone. The input border also gets thicker, not just red.
- **Form message:** "The task could not be saved. Please try again." sits in a container with `role="alert"`, so it is announced when it appears.
- **List load error:** "Tasks could not be loaded. Please try again later." is plain text in the list area, with `role="status"`. It is part of the first render, so it is read in page order, and an icon and text carry it, not colour.
- **Focus after each action:**
  - Client-side title error: focus goes to the title input.
  - `422`: focus goes to the first field with an error, title before due date. If only the form message area holds the error, focus stays on the button.
  - Unlisted error or timeout: focus stays on "Add task", and the `role="alert"` message is announced.
  - `201`: focus goes back to the empty title input, ready for the next task. A polite live region (`aria-live="polite"`, visually hidden) announces "Task added.".
  - While "Adding…" shows: the button keeps focus. It uses `aria-disabled`, not `disabled`, so focus is not lost.
- **Dates:** each due date is `<time dateTime>`, with the `YYYY-MM-DD` text shown and read as is. A task with no date has no empty element that a screen reader would read.
- **Motion and contrast:** the existing `prefers-reduced-motion` rules apply, and no new animation is added. Text, error and focus-ring colours keep at least 4.5:1 contrast, and the focus ring uses the existing `:focus-visible` style.
