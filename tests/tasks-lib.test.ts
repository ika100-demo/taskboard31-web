import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SAVE_FAILED = "The task could not be saved. Please try again.";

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
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("validateTask", () => {
  it("AC-001.4 rejects an empty title with 'Title is required'", async () => {
    const { validateTask } = await import("@/lib/tasks/validate");
    expect(validateTask({ title: "", due_date: null })).toEqual({ title: "Title is required" });
  });

  it("AC-001.4 rejects a whitespace-only title with 'Title is required'", async () => {
    const { validateTask } = await import("@/lib/tasks/validate");
    expect(validateTask({ title: "   ", due_date: null })).toEqual({ title: "Title is required" });
  });

  it("AC-001.5 rejects 201 characters and accepts exactly 200", async () => {
    const { validateTask } = await import("@/lib/tasks/validate");
    expect(validateTask({ title: "a".repeat(201), due_date: null })).toEqual({
      title: "Title must be at most 200 characters",
    });
    expect(validateTask({ title: "a".repeat(200), due_date: null })).toEqual({});
  });

  it("AC-001.5 counts code points, not UTF-16 units", async () => {
    const { validateTask } = await import("@/lib/tasks/validate");
    expect(validateTask({ title: "😀".repeat(200), due_date: null })).toEqual({});
    expect(validateTask({ title: "😀".repeat(201), due_date: null })).toEqual({
      title: "Title must be at most 200 characters",
    });
  });

  it("AC-001.3 accepts a valid title", async () => {
    const { validateTask } = await import("@/lib/tasks/validate");
    expect(validateTask({ title: "Buy milk", due_date: "2026-12-24" })).toEqual({});
  });
});

describe("listTasks", () => {
  it("AC-001.1 returns the tasks in the order the API returned them, calling API_URL/tasks", async () => {
    const tasks = [
      { id: "1", title: "First", due_date: "2026-12-24" },
      { id: "2", title: "Second", due_date: null },
    ];
    fetchMock.mockResolvedValue(reply(200, tasks));
    const { listTasks } = await import("@/lib/tasks/api");
    const result = await listTasks();
    expect(result).toEqual({ ok: true, tasks });
    expect(String(fetchMock.mock.calls[0][0])).toBe("http://api.test/tasks");
  });

  it("AC-001.2 returns an empty list for []", async () => {
    fetchMock.mockResolvedValue(reply(200, []));
    const { listTasks } = await import("@/lib/tasks/api");
    expect(await listTasks()).toEqual({ ok: true, tasks: [] });
  });

  it("AC-001.8 strips a trailing slash from API_URL", async () => {
    process.env.API_URL = "http://api.test/";
    fetchMock.mockResolvedValue(reply(200, []));
    const { listTasks } = await import("@/lib/tasks/api");
    await listTasks();
    expect(String(fetchMock.mock.calls[0][0])).toBe("http://api.test/tasks");
  });

  it("AC-001.6 fails on 503, non-array JSON, non-JSON, bad item shape and network error", async () => {
    const { listTasks } = await import("@/lib/tasks/api");
    fetchMock.mockResolvedValueOnce(reply(503, { detail: "Database unavailable" }));
    expect(await listTasks()).toEqual({ ok: false });
    fetchMock.mockResolvedValueOnce(reply(200, { tasks: [] }));
    expect(await listTasks()).toEqual({ ok: false });
    fetchMock.mockResolvedValueOnce(reply(200, "<html>nope</html>"));
    expect(await listTasks()).toEqual({ ok: false });
    fetchMock.mockResolvedValueOnce(reply(200, [{ id: "", title: "x", due_date: null }]));
    expect(await listTasks()).toEqual({ ok: false });
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("AC-001.6 fails without a request when API_URL is unset", async () => {
    delete process.env.API_URL;
    const { listTasks } = await import("@/lib/tasks/api");
    expect(await listTasks()).toEqual({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.6 passes a 5 s abort signal and does not retry", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    fetchMock.mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    const { listTasks } = await import("@/lib/tasks/api");
    expect(await listTasks()).toEqual({ ok: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(timeout).toHaveBeenCalledWith(5000);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
});

describe("createTask", () => {
  it("AC-001.3 POSTs {title, due_date} as JSON and returns the created task on 201", async () => {
    const task = { id: "9", title: "Buy milk", due_date: "2026-12-24" };
    fetchMock.mockResolvedValue(reply(201, task));
    const { createTask } = await import("@/lib/tasks/api");
    const state = await createTask({ title: "Buy milk", due_date: "2026-12-24" });
    expect(state).toEqual({ kind: "created", task });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(String(url)).toBe("http://api.test/tasks");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(String(init.body))).toEqual({ title: "Buy milk", due_date: "2026-12-24" });
  });

  it("AC-001.3 sends an empty date as null and never trims the title", async () => {
    fetchMock.mockResolvedValue(reply(201, { id: "9", title: "  pad  ", due_date: null }));
    const { createTask } = await import("@/lib/tasks/api");
    await createTask({ title: "  pad  ", due_date: null });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({ title: "  pad  ", due_date: null });
  });

  it("AC-001.5 maps a 422 to field messages by the last element of loc", async () => {
    fetchMock.mockResolvedValue(
      reply(422, {
        detail: [
          { loc: ["body", "title"], msg: "String should have at most 200 characters", type: "string_too_long" },
          { loc: ["body", "due_date"], msg: "Input should be a valid date", type: "date_parsing" },
        ],
      }),
    );
    const { createTask } = await import("@/lib/tasks/api");
    expect(await createTask({ title: "x", due_date: "2026-12-24" })).toEqual({
      kind: "invalid",
      fields: { title: "String should have at most 200 characters", due_date: "Input should be a valid date" },
    });
  });

  it("AC-001.5 accepts loc as a plain string and shows unknown fields as form message", async () => {
    fetchMock.mockResolvedValueOnce(reply(422, { detail: [{ loc: "title", msg: "bad title", type: "x" }] }));
    const { createTask } = await import("@/lib/tasks/api");
    expect(await createTask({ title: "x", due_date: null })).toEqual({
      kind: "invalid",
      fields: { title: "bad title" },
    });
    fetchMock.mockResolvedValueOnce(reply(422, { detail: [{ loc: ["body", "other"], msg: "odd", type: "x" }] }));
    expect(await createTask({ title: "x", due_date: null })).toEqual({
      kind: "invalid",
      fields: {},
      form: "odd",
    });
  });

  it("AC-001.7 treats 503, 500, non-JSON, empty 422 detail and network errors as failed", async () => {
    const { createTask } = await import("@/lib/tasks/api");
    const failed = { kind: "failed", form: SAVE_FAILED };
    fetchMock.mockResolvedValueOnce(reply(503, { detail: "Database unavailable" }));
    expect(await createTask({ title: "x", due_date: null })).toEqual(failed);
    fetchMock.mockResolvedValueOnce(reply(500, "boom"));
    expect(await createTask({ title: "x", due_date: null })).toEqual(failed);
    fetchMock.mockResolvedValueOnce(reply(422, { detail: [] }));
    expect(await createTask({ title: "x", due_date: null })).toEqual(failed);
    fetchMock.mockResolvedValueOnce(reply(201, "<html/>"));
    expect(await createTask({ title: "x", due_date: null })).toEqual(failed);
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await createTask({ title: "x", due_date: null })).toEqual(failed);
  });

  it("AC-001.7 never retries and passes a 5 s abort signal", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    fetchMock.mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    const { createTask } = await import("@/lib/tasks/api");
    expect(await createTask({ title: "x", due_date: null })).toEqual({ kind: "failed", form: SAVE_FAILED });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(timeout).toHaveBeenCalledWith(5000);
    expect((fetchMock.mock.calls[0][1] as RequestInit).signal).toBeInstanceOf(AbortSignal);
  });
});

describe("createTaskAction", () => {
  it("AC-001.4 returns invalid for a blank title without calling the API", async () => {
    const { createTaskAction } = await import("@/app/actions");
    expect(await createTaskAction({ title: "   ", due_date: null })).toEqual({
      kind: "invalid",
      fields: { title: "Title is required" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.5 returns invalid for 201 characters without calling the API", async () => {
    const { createTaskAction } = await import("@/app/actions");
    expect(await createTaskAction({ title: "a".repeat(201), due_date: null })).toEqual({
      kind: "invalid",
      fields: { title: "Title must be at most 200 characters" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.3 sends an empty date string as null", async () => {
    fetchMock.mockResolvedValue(reply(201, { id: "1", title: "Buy milk", due_date: null }));
    const { createTaskAction } = await import("@/app/actions");
    const state = await createTaskAction({ title: "Buy milk", due_date: "" as unknown as null });
    expect(state.kind).toBe("created");
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({ title: "Buy milk", due_date: null });
  });
});
