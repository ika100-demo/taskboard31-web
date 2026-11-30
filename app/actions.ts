"use server";

import { createTask } from "@/lib/tasks/api";
import type { CreateInput, CreateState } from "@/lib/tasks/types";
import { validateTask } from "@/lib/tasks/validate";

export async function createTaskAction(input: CreateInput): Promise<CreateState> {
  const fields = validateTask({ ...input });
  if (Object.keys(fields).length > 0) return { kind: "invalid", fields };
  return createTask({ title: input.title, due_date: input.due_date || null });
}
