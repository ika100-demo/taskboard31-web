import { logger } from "@/lib/logger";
import { API_TIMEOUT_MS, SAVE_FAILED } from "./types";
import type { CreateInput, CreateState, FieldErrors, Task } from "./types";

export type ListResult = { ok: true; tasks: Task[] } | { ok: false };

function baseUrl(): string | null {
  const url = process.env.API_URL;
  if (!url) {
    logger.error("API_URL is not set");
    return null;
  }
  return url.replace(/\/+$/, "");
}

function isTask(value: unknown): value is Task {
  if (typeof value !== "object" || value === null) return false;
  const t = value as Record<string, unknown>;
  return (
    typeof t.id === "string" &&
    t.id !== "" &&
    typeof t.title === "string" &&
    (typeof t.due_date === "string" || t.due_date === null)
  );
}

function warn(op: string, fields: { status?: number; error?: string }): void {
  logger.warn("task api request failed", { op, ...fields });
}

function errName(e: unknown): string {
  return e instanceof Error ? e.name : "unknown";
}

export async function listTasks(): Promise<ListResult> {
  const base = baseUrl();
  if (base === null) return { ok: false };
  try {
    const res = await fetch(`${base}/tasks`, {
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
      cache: "no-store",
    });
    if (res.status !== 200) {
      warn("list", { status: res.status });
      return { ok: false };
    }
    const data: unknown = await res.json();
    if (!Array.isArray(data) || !data.every(isTask)) {
      warn("list", { status: res.status, error: "unexpected body" });
      return { ok: false };
    }
    return { ok: true, tasks: data };
  } catch (e) {
    warn("list", { error: errName(e) });
    return { ok: false };
  }
}

const failed: CreateState = { kind: "failed", form: SAVE_FAILED };

export async function createTask(input: CreateInput): Promise<CreateState> {
  const base = baseUrl();
  if (base === null) return failed;
  try {
    const res = await fetch(`${base}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: input.title, due_date: input.due_date }),
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
      cache: "no-store",
    });
    if (res.status === 201) {
      const data: unknown = await res.json();
      if (isTask(data)) return { kind: "created", task: data };
      warn("create", { status: 201, error: "unexpected body" });
      return failed;
    }
    if (res.status === 422) {
      const data: unknown = await res.json();
      const result = parseInvalid(data);
      if (result) return result;
      warn("create", { status: 422, error: "unexpected body" });
      return failed;
    }
    warn("create", { status: res.status });
    return failed;
  } catch (e) {
    warn("create", { error: errName(e) });
    return failed;
  }
}

function parseInvalid(data: unknown): CreateState | null {
  if (typeof data !== "object" || data === null) return null;
  const detail = (data as Record<string, unknown>).detail;
  if (!Array.isArray(detail) || detail.length === 0) return null;
  const fields: FieldErrors = {};
  let form: string | undefined;
  for (const entry of detail) {
    if (typeof entry !== "object" || entry === null) continue;
    const { msg, loc } = entry as Record<string, unknown>;
    if (typeof msg !== "string") continue;
    const field = Array.isArray(loc) ? loc[loc.length - 1] : loc;
    if (field === "title" || field === "due_date") {
      if (!(field in fields)) fields[field] = msg;
    } else if (form === undefined) {
      form = msg;
    }
  }
  if (Object.keys(fields).length === 0 && form === undefined) return null;
  return form === undefined ? { kind: "invalid", fields } : { kind: "invalid", fields, form };
}
