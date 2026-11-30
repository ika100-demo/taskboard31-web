// Project-owned: wires the contract check (tests/contract.test.ts) to the task form (spec 110).
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { expect, vi } from "vitest";
import { createTaskAction } from "@/app/actions";
import { TaskForm } from "@/app/_components/task-form";
import type { ContractAdapter } from "@/lib/contract/engine";
import { validateTask } from "@/lib/tasks/validate";

const text = (id: string): string => document.getElementById(id)?.textContent?.trim() ?? "";

export const adapter: ContractAdapter = {
  base: () => ({ title: "Buy milk", due_date: null }),
  validate: (_, body) => validateTask(body),
  showResponse: async (_, response) => {
    process.env.API_URL = "http://api.test";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(response.body), { status: response.status })),
    );
    try {
      render(createElement(TaskForm, { onCreated: () => {}, action: createTaskAction }));
      fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Buy milk" } });
      fireEvent.click(screen.getByRole("button", { name: "Add task" }));
      await waitFor(() => expect(screen.getByRole("button")).toHaveTextContent("Adding…"));
      await waitFor(() => expect(screen.getByRole("button")).toHaveTextContent("Add task"));
      const fields: Record<string, string> = {};
      const title = text("title-error");
      const due = text("due_date-error");
      if (title) fields.title = title;
      if (due) fields.due_date = due;
      const form = screen.queryByRole("alert")?.textContent?.trim();
      return form ? { fields, form } : { fields };
    } finally {
      vi.unstubAllGlobals();
      cleanup();
    }
  },
};
