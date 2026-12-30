import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import {
  LucideCheck,
  LucideInbox,
  LucideMoon,
  LucidePencil,
  LucidePlus,
  LucideSun,
  LucideX,
  provideLucideConfig,
} from '@lucide/angular';
import { Autofocus } from './autofocus';
import {
  STORAGE_KEY,
  THEME_KEY,
  Task,
  loadDarkMode,
  loadTasks,
  parseTasks,
  saveDarkMode,
  saveTasks,
} from './task-storage';

// сколько миллисекунд можно отменить удаление
export const UNDO_TIME = 8000;

// как часто проверять время: от него зависят дата в шапке и «Overdue»
const CLOCK_TICK = 30_000;

@Component({
  selector: 'my-app',
  imports: [
    Autofocus,
    DatePipe,
    LucideCheck,
    LucideInbox,
    LucideMoon,
    LucidePencil,
    LucidePlus,
    LucideSun,
    LucideX,
  ],
  // один размер и одна толщина линии для всех иконок
  providers: [provideLucideConfig({ size: 16, strokeWidth: 1.5 })],
  host: {
    // событие storage приходит, когда данные изменила другая вкладка
    '(window:storage)': 'syncFromStorage($event)',
    '(document:visibilitychange)': 'refreshClock()',
  },
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  tasks = signal<Task[]>(loadTasks());
  activeCount = computed(() => this.tasks().filter((task) => !task.completed).length);
  completedCount = computed(() => this.tasks().length - this.activeCount());

  newTask = signal('');
  newDate = signal('');
  newTime = signal('');

  editingId = signal<number | null>(null);
  editTitle = signal('');
  editDate = signal('');
  editTime = signal('');

  // последняя удалённая задача и место, где она стояла
  removed = signal<{ task: Task; index: number } | null>(null);
  private undoTimer?: ReturnType<typeof setTimeout>;

  now = signal(new Date());
  maxDate = `${new Date().getFullYear() + 10}-12-31`;
  isDarkMode = signal(loadDarkMode());
  filter = signal<'all' | 'active' | 'completed'>('all');

  filteredTasks = computed(() => {
    const tasks = this.tasks();

    switch (this.filter()) {
      case 'active':
        return tasks.filter((task) => !task.completed);
      case 'completed':
        return tasks.filter((task) => task.completed);
      default:
        return tasks;
    }
  });

  constructor() {
    effect(() => saveTasks(this.tasks()));

    const clock = setInterval(() => this.refreshClock(), CLOCK_TICK);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(clock);
      clearTimeout(this.undoTimer);
    });
  }

  addTask(): void {
    const title = this.newTask().trim();

    if (!title || !this.isDateAllowed(this.newDate())) {
      return;
    }

    // время создания не повторяется, даже после удаления или в двух вкладках
    const id = Math.max(Date.now(), ...this.tasks().map((task) => task.id + 1));

    const task: Task = {
      id,
      title,
      completed: false,
      dueDate: this.newDate() || undefined,
      dueTime: this.newTime() || undefined,
    };

    this.tasks.update((tasks) => [...tasks, task]);
    this.newTask.set('');
    this.newDate.set('');
    this.newTime.set('');
  }

  toggleTask(id: number): void {
    this.tasks.update((tasks) =>
      tasks.map((task) => (task.id === id ? { ...task, completed: !task.completed } : task)),
    );
  }

  removeTask(id: number): void {
    const index = this.tasks().findIndex((task) => task.id === id);

    if (index === -1) {
      return;
    }

    this.removed.set({ task: this.tasks()[index], index });
    this.tasks.update((tasks) => tasks.filter((task) => task.id !== id));

    clearTimeout(this.undoTimer);
    this.undoTimer = setTimeout(() => this.removed.set(null), UNDO_TIME);

    if (this.editingId() === id) {
      this.cancelEdit();
    }
  }

  undoRemove(): void {
    const removed = this.removed();

    if (!removed) {
      return;
    }

    this.tasks.update((tasks) => [
      ...tasks.slice(0, removed.index),
      removed.task,
      ...tasks.slice(removed.index),
    ]);
    this.removed.set(null);
    clearTimeout(this.undoTimer);
  }

  startEdit(task: Task): void {
    this.editingId.set(task.id);
    this.editTitle.set(task.title);
    this.editDate.set(task.dueDate ?? '');
    this.editTime.set(task.dueTime ?? '');
  }

  saveEdit(): void {
    const id = this.editingId();
    const title = this.editTitle().trim();
    const dueDate = this.editDate() || undefined;
    const dueTime = this.editTime() || undefined;

    if (id === null || !title || !this.isDateAllowed(this.editDate())) {
      return;
    }

    this.tasks.update((tasks) =>
      tasks.map((task) => (task.id === id ? { ...task, title, dueDate, dueTime } : task)),
    );

    this.cancelEdit();
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.editTitle.set('');
    this.editDate.set('');
    this.editTime.set('');
  }

  setNewDate(value: string): void {
    this.newDate.set(value);
    if (!value) {
      this.newTime.set('');
    }
  }

  setEditDate(value: string): void {
    this.editDate.set(value);
    if (!value) {
      this.editTime.set('');
    }
  }

  isDateAllowed(date: string): boolean {
    // срок необязателен
    if (!date) {
      return true;
    }

    const maxDate = new Date(this.maxDate);
    const inputDate = new Date(date);
    return inputDate <= maxDate;
  }

  isOverdue(task: Task): boolean {
    if (task.completed || !task.dueDate) {
      return false;
    }

    // без времени у задачи есть весь день
    const deadline = new Date(`${task.dueDate}T${task.dueTime ?? '23:59:59'}`);
    return deadline < this.now();
  }

  toggleTheme(): void {
    this.isDarkMode.update((value) => !value);
    saveDarkMode(this.isDarkMode());
  }

  refreshClock(): void {
    this.now.set(new Date());
  }

  syncFromStorage(event: StorageEvent): void {
    if (event.key === STORAGE_KEY) {
      this.tasks.set(parseTasks(event.newValue).tasks);
    }

    if (event.key === THEME_KEY) {
      this.isDarkMode.set(event.newValue === 'dark');
    }
  }
}
