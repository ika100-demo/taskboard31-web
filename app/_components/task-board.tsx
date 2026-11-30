"use client";

import { useState } from "react";
import type { Task } from "@/lib/tasks/types";
import { TaskForm } from "./task-form";
import { TaskList } from "./task-list";

export type TaskBoardProps = { initialTasks: Task[]; loadFailed: boolean };

export function TaskBoard({ initialTasks, loadFailed }: TaskBoardProps) {
  const [tasks, setTasks] = useState<Task[]>(initialTasks);

  return (
    <>
      <section className="section" aria-labelledby="new-task-title">
        <div className="section-head">
          <h2 id="new-task-title" className="section-title">
            New task
          </h2>
        </div>
        <TaskForm onCreated={(task) => setTasks((current) => [...current, task])} />
      </section>
      <section className="section" aria-labelledby="all-tasks-title">
        <div className="section-head">
          <h2 id="all-tasks-title" className="section-title">
            All tasks
          </h2>
        </div>
        <TaskList tasks={tasks} loadFailed={loadFailed} />
      </section>
    </>
  );
}
