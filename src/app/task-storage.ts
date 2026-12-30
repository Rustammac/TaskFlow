// Всё, что связано с хранением задач и темы в браузере

export interface Task {
  id: number;
  title: string;
  completed: boolean;
  dueDate?: string; // 2026-12-31
  dueTime?: string; // 18:00
}

export const STORAGE_KEY = 'tasks';
export const BACKUP_KEY = 'tasks-backup';
export const THEME_KEY = 'theme';

const isDate = (value: unknown) =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

const isTime = (value: unknown) =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/**
 * Разбирает сохранённую строку. Испорченная запись не должна стирать остальные:
 * берём всё, что можно прочитать, а damaged говорит, что что-то пришлось отбросить.
 */
export function parseTasks(raw: string | null): { tasks: Task[]; damaged: boolean } {
  if (!raw) {
    return { tasks: [], damaged: false };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { tasks: [], damaged: true };
  }

  if (!Array.isArray(parsed)) {
    return { tasks: [], damaged: true };
  }

  const tasks: Task[] = [];
  let damaged = false;

  for (const item of parsed) {
    if (
      typeof item?.id !== 'number' ||
      typeof item.title !== 'string' ||
      typeof item.completed !== 'boolean'
    ) {
      damaged = true;
      continue;
    }

    const task: Task = { ...item };

    // плохая дата или время убираются, сама задача остаётся
    if (task.dueDate !== undefined && !isDate(task.dueDate)) {
      delete task.dueDate;
      damaged = true;
    }
    if (task.dueTime !== undefined && !isTime(task.dueTime)) {
      delete task.dueTime;
      damaged = true;
    }

    tasks.push(task);
  }

  return { tasks, damaged };
}

export function loadTasks(): Task[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const { tasks, damaged } = parseTasks(raw);

    // перед тем как перезаписать испорченные данные, сохраняем оригинал
    if (damaged && raw) {
      localStorage.setItem(BACKUP_KEY, raw);
    }

    return tasks;
  } catch (error) {
    console.error('Could not load the tasks:', error);
    return [];
  }
}

export function saveTasks(tasks: Task[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (error) {
    console.error('Could not save the tasks:', error);
  }
}

export function loadDarkMode(): boolean {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark';
  } catch {
    return false;
  }
}

export function saveDarkMode(dark: boolean): void {
  try {
    localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
  } catch (error) {
    console.error('Could not save the theme:', error);
  }
}
