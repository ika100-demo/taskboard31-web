import { TITLE_MAX, TITLE_REQUIRED, TITLE_TOO_LONG } from "./types";
import type { FieldErrors } from "./types";

export function validateTask(body: Record<string, unknown>): FieldErrors {
  const title = body.title;
  if (typeof title !== "string" || title.trim() === "") return { title: TITLE_REQUIRED };
  if ([...title].length > TITLE_MAX) return { title: TITLE_TOO_LONG };
  return {};
}
