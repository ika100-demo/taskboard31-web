"use client";

import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { createTaskAction } from "@/app/actions";
import type { CreateInput, CreateState, FieldErrors, Task } from "@/lib/tasks/types";
import { SAVE_FAILED, TASK_ADDED } from "@/lib/tasks/types";
import { validateTask } from "@/lib/tasks/validate";

export type TaskFormProps = {
  onCreated: (task: Task) => void;
  action?: (input: CreateInput) => Promise<CreateState>;
};

function ErrorIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v5M12 16h.01" />
    </svg>
  );
}

function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className="field-error">
      <ErrorIcon />
      <span>{message}</span>
    </p>
  );
}

export function TaskForm({ onCreated, action = createTaskAction }: TaskFormProps) {
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formMessage, setFormMessage] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current) return;
    setErrors({});
    setFormMessage("");
    setAnnouncement("");

    const clientErrors = validateTask({ title, due_date: dueDate });
    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      titleRef.current?.focus();
      return;
    }

    pendingRef.current = true;
    setPending(true);
    let state: CreateState;
    try {
      state = await action({ title, due_date: dueDate || null });
    } catch {
      state = { kind: "failed", form: SAVE_FAILED };
    }
    pendingRef.current = false;
    setPending(false);

    if (state.kind === "created") {
      onCreated(state.task);
      setTitle("");
      setDueDate("");
      setAnnouncement(TASK_ADDED);
      titleRef.current?.focus();
    } else if (state.kind === "invalid") {
      setErrors(state.fields);
      setFormMessage(state.form ?? "");
      if (state.fields.title) titleRef.current?.focus();
      else if (state.fields.due_date) dateRef.current?.focus();
      else buttonRef.current?.focus();
    } else {
      setFormMessage(state.form);
      buttonRef.current?.focus();
    }
  }

  const titleError = errors.title;
  const dateError = errors.due_date;

  return (
    <form className="task-form" noValidate onSubmit={onSubmit}>
      <div className="field">
        <label htmlFor="title">Title</label>
        <input
          ref={titleRef}
          id="title"
          name="title"
          type="text"
          className="input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={titleError ? "true" : undefined}
          aria-describedby={titleError ? "title-error" : undefined}
        />
        {titleError ? <FieldError id="title-error" message={titleError} /> : null}
      </div>
      <div className="field">
        <label htmlFor="due_date">Due date (optional)</label>
        <input
          ref={dateRef}
          id="due_date"
          name="due_date"
          type="date"
          className="input"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          aria-invalid={dateError ? "true" : undefined}
          aria-describedby={dateError ? "due_date-error" : undefined}
        />
        {dateError ? <FieldError id="due_date-error" message={dateError} /> : null}
      </div>
      {formMessage ? (
        <div role="alert" className="form-message">
          <ErrorIcon />
          <span>{formMessage}</span>
        </div>
      ) : null}
      <button
        ref={buttonRef}
        type="submit"
        className="btn btn-primary"
        aria-disabled={pending ? "true" : undefined}
      >
        {pending ? "Adding…" : "Add task"}
      </button>
      <div aria-live="polite" className="visually-hidden">
        {announcement}
      </div>
    </form>
  );
}
