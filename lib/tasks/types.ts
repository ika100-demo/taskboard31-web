export type Task = { id: string; title: string; due_date: string | null };
export type CreateInput = { title: string; due_date: string | null }; // due_date "" from the date input is sent as null
export type FieldErrors = Record<string, string>; // field -> message; {} = valid

export type CreateState =
  | { kind: "created"; task: Task }
  | { kind: "invalid"; fields: FieldErrors; form?: string } // 422 or the server-side guard
  | { kind: "failed"; form: string }; // form === SAVE_FAILED

export const TITLE_REQUIRED = "Title is required";
export const TITLE_TOO_LONG = "Title must be at most 200 characters";
export const LOAD_FAILED = "Tasks could not be loaded. Please try again later.";
export const SAVE_FAILED = "The task could not be saved. Please try again.";
export const NO_TASKS = "No tasks yet.";
export const TASK_ADDED = "Task added.";
export const TITLE_MAX = 200;
export const API_TIMEOUT_MS = 5000;
