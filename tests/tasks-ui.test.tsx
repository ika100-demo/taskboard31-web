import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SAVE_FAILED = "The task could not be saved. Please try again.";
const LOAD_FAILED = "Tasks could not be loaded. Please try again later.";

function reply(status: number, body: unknown) {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  process.env.API_URL = "http://api.test";
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function renderPage() {
  const { default: HomePage } = await import("@/app/page");
  const ui = (await HomePage()) as ReactElement;
  return render(ui);
}

function fill(title: string, date = "") {
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: title } });
  if (date) fireEvent.change(screen.getByLabelText("Due date (optional)"), { target: { value: date } });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: /add task|adding/i }));
}

describe("start page list", () => {
  it("AC-001.1 lists every task in API order with title and YYYY-MM-DD or no date", async () => {
    fetchMock.mockResolvedValue(
      reply(200, [
        { id: "1", title: "Buy milk", due_date: "2026-12-24" },
        { id: "2", title: "Call the plumber", due_date: null },
        { id: "3", title: "  padded  ", due_date: "2027-01-02" },
      ]),
    );
    await renderPage();
    const list = screen.getByRole("region", { name: "All tasks" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Buy milk");
    expect(items[1]).toHaveTextContent("Call the plumber");
    expect(items[2]).toHaveTextContent("padded");
    const time = items[0].querySelector("time");
    expect(time).toHaveAttribute("datetime", "2026-12-24");
    expect(time).toHaveTextContent("2026-12-24");
    expect(items[1].querySelector("time")).toBeNull();
    expect(items[1]).not.toHaveTextContent(/\d{4}-\d{2}-\d{2}/);
    expect(screen.queryByText("No tasks yet.")).not.toBeInTheDocument();
  });

  it("AC-001.2 shows 'No tasks yet.' and the form with title and optional date fields for []", async () => {
    fetchMock.mockResolvedValue(reply(200, []));
    await renderPage();
    expect(screen.getByText("No tasks yet.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Tasks" })).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveAttribute("name", "title");
    expect(screen.getByLabelText("Due date (optional)")).toHaveAttribute("type", "date");
    expect(screen.getByRole("button", { name: "Add task" })).toBeInTheDocument();
    expect(screen.queryByText(LOAD_FAILED)).not.toBeInTheDocument();
  });

  it("AC-001.6 renders the page with the load message and the form when the API answers 503", async () => {
    fetchMock.mockResolvedValue(reply(503, { detail: "Database unavailable" }));
    await renderPage();
    expect(screen.getByRole("status")).toHaveTextContent(LOAD_FAILED);
    expect(screen.queryByText("No tasks yet.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add task" })).toBeInTheDocument();
  });

  it("AC-001.6 renders the page with the load message on a network error or timeout", async () => {
    fetchMock.mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    await renderPage();
    expect(screen.getByText(LOAD_FAILED)).toBeInTheDocument();
  });

  it("AC-001.6 renders the page with the load message when the body is not an array", async () => {
    fetchMock.mockResolvedValue(reply(200, { oops: true }));
    await renderPage();
    expect(screen.getByText(LOAD_FAILED)).toBeInTheDocument();
  });

  it("AC-001.8 loads tasks from API_URL on the server and the page is dynamic", async () => {
    fetchMock.mockResolvedValue(reply(200, []));
    const mod = await import("@/app/page");
    expect(mod.dynamic).toBe("force-dynamic");
    await renderPage();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe("http://api.test/tasks");
  });
});

describe("create form", () => {
  async function renderForm(action?: (i: { title: string; due_date: string | null }) => Promise<unknown>) {
    const { TaskForm } = await import("@/app/_components/task-form");
    const onCreated = vi.fn();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test double for the injected action prop
    render(<TaskForm onCreated={onCreated} action={action as any} />);
    return onCreated;
  }

  it("AC-001.4 shows 'Title is required' for an empty title, sends nothing, focuses the title", async () => {
    const action = vi.fn();
    await renderForm(action);
    submit();
    const title = screen.getByLabelText("Title");
    await waitFor(() => expect(document.getElementById("title-error")).toHaveTextContent("Title is required"));
    expect(title).toHaveAttribute("aria-invalid", "true");
    expect(title).toHaveAttribute("aria-describedby", expect.stringContaining("title-error"));
    expect(title).toHaveFocus();
    expect(action).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.4 treats a whitespace-only title as required and keeps the values", async () => {
    const action = vi.fn();
    await renderForm(action);
    fill("   ", "2026-12-24");
    submit();
    await waitFor(() => expect(document.getElementById("title-error")).toHaveTextContent("Title is required"));
    expect(screen.getByLabelText("Title")).toHaveValue("   ");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2026-12-24");
    expect(action).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.5 shows the too-long message for 201 characters, keeps values, sends nothing", async () => {
    const action = vi.fn();
    await renderForm(action);
    const long = "a".repeat(201);
    fill(long);
    submit();
    await waitFor(() =>
      expect(document.getElementById("title-error")).toHaveTextContent("Title must be at most 200 characters"),
    );
    expect(screen.getByLabelText("Title")).toHaveValue(long);
    expect(screen.getByLabelText("Title")).not.toHaveAttribute("maxlength");
    expect(action).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.5 shows each 422 msg at the field named by loc and keeps the values", async () => {
    const action = vi.fn().mockResolvedValue({
      kind: "invalid",
      fields: { title: "Server says title bad", due_date: "Server says date bad" },
    });
    await renderForm(action);
    fill("Buy milk", "2026-12-24");
    submit();
    await waitFor(() => expect(document.getElementById("title-error")).toHaveTextContent("Server says title bad"));
    expect(document.getElementById("due_date-error")).toHaveTextContent("Server says date bad");
    expect(screen.getByLabelText("Title")).toHaveValue("Buy milk");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2026-12-24");
    expect(screen.getByLabelText("Title")).toHaveFocus();
  });

  it("AC-001.7 shows the save failure message and keeps the values when the action fails", async () => {
    const action = vi.fn().mockResolvedValue({ kind: "failed", form: SAVE_FAILED });
    await renderForm(action);
    fill("Buy milk", "2026-12-24");
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_FAILED);
    expect(screen.getByLabelText("Title")).toHaveValue("Buy milk");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2026-12-24");
  });

  it("AC-001.7 treats a throwing action as a failed save", async () => {
    const action = vi.fn().mockRejectedValue(new Error("server unreachable"));
    await renderForm(action);
    fill("Buy milk");
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_FAILED);
    expect(screen.getByLabelText("Title")).toHaveValue("Buy milk");
  });

  it("AC-001.3 sends the entered values, empties the form and reports the created task", async () => {
    const task = { id: "9", title: "Buy milk", due_date: "2026-12-24" };
    const action = vi.fn().mockResolvedValue({ kind: "created", task });
    const onCreated = await renderForm(action);
    fill("Buy milk", "2026-12-24");
    submit();
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(task));
    expect(action).toHaveBeenCalledWith({ title: "Buy milk", due_date: "2026-12-24" });
    expect(screen.getByLabelText("Title")).toHaveValue("");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("");
    expect(screen.getByLabelText("Title")).toHaveFocus();
  });

  it("AC-001.3 sends an empty date as null", async () => {
    const action = vi.fn().mockResolvedValue({ kind: "created", task: { id: "1", title: "x", due_date: null } });
    await renderForm(action);
    fill("x");
    submit();
    await waitFor(() => expect(action).toHaveBeenCalledWith({ title: "x", due_date: null }));
  });
});

describe("task board", () => {
  it("AC-001.3 appends the created task at the end of the list without a reload and empties the form", async () => {
    const { TaskBoard } = await import("@/app/_components/task-board");
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === "POST") return reply(201, { id: "3", title: "Buy milk", due_date: "2026-12-24" });
      return reply(200, []);
    });
    render(
      <TaskBoard
        initialTasks={[
          { id: "1", title: "First", due_date: null },
          { id: "2", title: "Second", due_date: null },
        ]}
        loadFailed={false}
      />,
    );
    fill("Buy milk", "2026-12-24");
    submit();
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(3));
    const items = screen.getAllByRole("listitem");
    expect(items[2]).toHaveTextContent("Buy milk");
    expect(items[2]).toHaveTextContent("2026-12-24");
    expect(screen.getByLabelText("Title")).toHaveValue("");
    const post = fetchMock.mock.calls.find((c) => (c[1] as RequestInit | undefined)?.method === "POST");
    expect(JSON.parse(String((post?.[1] as RequestInit).body))).toEqual({
      title: "Buy milk",
      due_date: "2026-12-24",
    });
  });

  it("AC-001.3 replaces 'No tasks yet.' with the list after the first create", async () => {
    const { TaskBoard } = await import("@/app/_components/task-board");
    fetchMock.mockResolvedValue(reply(201, { id: "1", title: "Buy milk", due_date: null }));
    render(<TaskBoard initialTasks={[]} loadFailed={false} />);
    expect(screen.getByText("No tasks yet.")).toBeInTheDocument();
    fill("Buy milk");
    submit();
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(1));
    expect(screen.queryByText("No tasks yet.")).not.toBeInTheDocument();
  });

  it("AC-001.7 shows the save failure when the API answers 503 and keeps the values", async () => {
    const { TaskBoard } = await import("@/app/_components/task-board");
    fetchMock.mockResolvedValue(reply(503, { detail: "Database unavailable" }));
    render(<TaskBoard initialTasks={[]} loadFailed={false} />);
    fill("Buy milk", "2026-12-24");
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_FAILED);
    expect(screen.getByLabelText("Title")).toHaveValue("Buy milk");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2026-12-24");
    expect(screen.getByText("No tasks yet.")).toBeInTheDocument();
  });

  it("AC-001.7 shows the save failure when the API is unreachable", async () => {
    const { TaskBoard } = await import("@/app/_components/task-board");
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    render(<TaskBoard initialTasks={[]} loadFailed={false} />);
    fill("Buy milk");
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_FAILED);
  });

  it("AC-001.5 shows the API's 422 msg at the title field and creates nothing", async () => {
    const { TaskBoard } = await import("@/app/_components/task-board");
    fetchMock.mockResolvedValue(
      reply(422, { detail: [{ loc: ["body", "title"], msg: "Nope from API", type: "value_error" }] }),
    );
    render(<TaskBoard initialTasks={[]} loadFailed={false} />);
    fill("Buy milk");
    submit();
    await waitFor(() => expect(document.getElementById("title-error")).toHaveTextContent("Nope from API"));
    expect(screen.getByLabelText("Title")).toHaveValue("Buy milk");
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });

  it("AC-001.6 keeps the load error and shows a task created after it under the message", async () => {
    const { TaskBoard } = await import("@/app/_components/task-board");
    fetchMock.mockResolvedValue(reply(201, { id: "1", title: "Buy milk", due_date: null }));
    render(<TaskBoard initialTasks={[]} loadFailed />);
    expect(screen.getByRole("status")).toHaveTextContent(LOAD_FAILED);
    fill("Buy milk");
    submit();
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(1));
    expect(screen.getByRole("status")).toHaveTextContent(LOAD_FAILED);
  });

  it("AC-001.8 client components never fetch or know the API: no direct call, no API_URL, no api import", async () => {
    const { readFileSync } = await import("node:fs");
    const { TaskForm } = await import("@/app/_components/task-form");
    const action = vi.fn().mockResolvedValue({ kind: "created", task: { id: "1", title: "x", due_date: null } });
    render(<TaskForm onCreated={() => {}} action={action} />);
    fill("x");
    submit();
    await waitFor(() => expect(action).toHaveBeenCalled());
    expect(fetchMock).not.toHaveBeenCalled();
    for (const file of ["task-form", "task-board", "task-list"]) {
      const src = readFileSync(`${process.cwd()}/app/_components/${file}.tsx`, "utf8");
      expect(src, file).not.toMatch(/API_URL/);
      expect(src, file).not.toMatch(/lib\/tasks\/api/);
      expect(src, file).not.toMatch(/\bfetch\s*\(/);
    }
  });
});
