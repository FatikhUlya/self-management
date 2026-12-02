'use client';


import { useLifeOS, Task } from './useLifeOSState';
import { useCollection } from './useCollection';
import type { GoalTarget } from '@/lib/lifeGoals';

export const isTaskDone = (t?: Pick<Task, 'status'> | null) => !!t && (t.status === 'done' || t.status === 'completed');

type Targets = ReturnType<typeof useCollection<GoalTarget>>;

/**
 * Goal target ↔ task. Turning a day target into a task stores the task id;
 * ticking the target ticks the task (old screens; the new Goals module syncs both ways).
 */
export function useGoalTargetLinks(targets: Targets) {
  const { state, addTask, updateTaskStatus } = useLifeOS();
  const taskOf = (t: GoalTarget) => (t.taskId ? state.tasks.find((x) => x.id === t.taskId) : undefined);

  const toggle = async (t: GoalTarget) => {
    const done = !t.done;
    await targets.update(t.id, { done });
    const task = taskOf(t);
    if (task && isTaskDone(task) !== done) await updateTaskStatus(task.id, done ? 'done' : 'todo');
  };

  const makeTask = async (t: GoalTarget) => {
    if (taskOf(t)) return;
    const taskId = await addTask({ title: t.title, due: t.periodStart, priority: 'Medium', projectId: '' });
    await targets.update(t.id, { taskId });
  };

  return { toggle, makeTask, taskOf };
}
