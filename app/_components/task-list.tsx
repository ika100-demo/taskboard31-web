import { LOAD_FAILED, NO_TASKS } from "@/lib/tasks/types";
import type { Task } from "@/lib/tasks/types";

export type TaskListProps = { tasks: Task[]; loadFailed: boolean };

function Rows({ tasks }: { tasks: Task[] }) {
  return (
    <ul className="task-list">
      {tasks.map((task) => (
        <li key={task.id} className="task-row">
          <span className="task-title">{task.title}</span>
          {task.due_date !== null ? <time dateTime={task.due_date}>{task.due_date}</time> : null}
        </li>
      ))}
    </ul>
  );
}

export function TaskList({ tasks, loadFailed }: TaskListProps) {
  if (loadFailed) {
    return (
      <>
        <p role="status" className="field-error">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor" focusable="false">
            <path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm-.75 3.5h1.5v4.5h-1.5V4.5Zm0 6h1.5V12h-1.5v-1.5Z" />
          </svg>
          <span>{LOAD_FAILED}</span>
        </p>
        {tasks.length > 0 ? <Rows tasks={tasks} /> : null}
      </>
    );
  }
  if (tasks.length === 0) {
    return <p className="task-empty">{NO_TASKS}</p>;
  }
  return <Rows tasks={tasks} />;
}
