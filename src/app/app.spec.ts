import { TestBed } from '@angular/core/testing';
import { App, UNDO_TIME } from './app';
import { BACKUP_KEY, STORAGE_KEY, THEME_KEY, Task } from './task-storage';

// хранилище в памяти, чтобы тесты не зависели от браузера и Node
function fakeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, String(value)),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
    key: (index: number) => [...data.keys()][index] ?? null,
    get length() {
      return data.size;
    },
  };
}

const task = (id: number, extra: Partial<Task> = {}): Task => ({
  id,
  title: `Task ${id}`,
  completed: false,
  ...extra,
});

function create() {
  const fixture = TestBed.createComponent(App);
  TestBed.tick();
  return { fixture, app: fixture.componentInstance };
}

const stored = (): Task[] => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
const store = (tasks: unknown) => localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));

describe('App', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', fakeStorage());
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 30, 12, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('adds a task and saves it', () => {
    const { app } = create();

    app.newTask.set('  Купить кофе  ');
    app.addTask();
    TestBed.tick();

    expect(stored().map((t) => t.title)).toEqual(['Купить кофе']);
    expect(app.newTask()).toBe('');
  });

  it('ignores an empty title', () => {
    const { app } = create();

    app.newTask.set('   ');
    app.addTask();

    expect(app.tasks()).toEqual([]);
  });

  it('gives every task its own id', () => {
    const { app } = create();

    for (const title of ['one', 'two']) {
      app.newTask.set(title);
      app.addTask();
    }

    expect(new Set(app.tasks().map((t) => t.id)).size).toBe(2);
  });

  it('does not add a task with a date too far away', () => {
    const { app } = create();
    app.newTask.set('Покушать');

    for (const date of ['2250-12-19', '20266-12-19', '2037-01-01']) {
      app.newDate.set(date);
      app.addTask();
    }
    expect(app.tasks()).toEqual([]);

    app.newDate.set('2036-12-31');
    app.addTask();
    expect(app.tasks().length).toBe(1);
  });

  it('does not save an edit with a date too far away', () => {
    store([task(1)]);
    const { app } = create();

    app.startEdit(app.tasks()[0]);
    app.editDate.set('2250-12-19');
    app.saveEdit();

    expect(app.tasks()).toEqual([task(1)]);
    expect(app.editingId()).toBe(1);
  });

  it('explains why the date is not accepted', () => {
    const { fixture, app } = create();
    const page: HTMLElement = fixture.nativeElement;

    app.setNewDate('2250-12-19');
    TestBed.tick();

    expect(page.querySelector('.date-error')?.textContent).toContain('Dec 31, 2036');
  });

  it('knows which tasks are overdue', () => {
    const { app } = create();
    const overdue = (extra: Partial<Task>) => app.isOverdue(task(1, extra));

    expect(overdue({ dueDate: '2026-12-29' })).toBe(true);
    expect(overdue({ dueDate: '2026-12-30' })).toBe(false); // весь сегодняшний день
    expect(overdue({ dueDate: '2026-12-30', dueTime: '11:59' })).toBe(true);
    expect(overdue({ dueDate: '2026-12-30', dueTime: '12:01' })).toBe(false);
    expect(overdue({ dueDate: '2027-01-01' })).toBe(false);
    expect(overdue({ dueDate: '2026-12-29', completed: true })).toBe(false);
    expect(overdue({})).toBe(false);
  });

  it('notices that time has passed while the page stays open', () => {
    const { app } = create();
    const today = task(1, { dueDate: '2026-12-30' });

    vi.advanceTimersByTime(24 * 60 * 60 * 1000);

    expect(app.now().getDate()).toBe(31);
    expect(app.isOverdue(today)).toBe(true);
  });

  it('keeps good tasks when one record is broken, and saves a backup', () => {
    store([task(1), { id: 2, title: 'broken', completed: 'no' }, task(3)]);
    const original = localStorage.getItem(STORAGE_KEY);

    const { app } = create();

    expect(app.tasks().map((t) => t.id)).toEqual([1, 3]);
    expect(stored().length).toBe(2);
    expect(localStorage.getItem(BACKUP_KEY)).toBe(original);
  });

  it('drops a bad date but keeps the task', () => {
    store([task(1, { dueDate: 'tomorrow', dueTime: '99:99' })]);

    const { app } = create();

    expect(app.tasks()).toEqual([task(1)]);
  });

  it('backs up data that cannot be read at all', () => {
    localStorage.setItem(STORAGE_KEY, '{oops');

    const { app } = create();

    expect(app.tasks()).toEqual([]);
    expect(localStorage.getItem(BACKUP_KEY)).toBe('{oops');
  });

  it('restores a deleted task to the same place', () => {
    store([task(1), task(2), task(3)]);
    const { app } = create();

    app.removeTask(2);
    expect(app.tasks().map((t) => t.id)).toEqual([1, 3]);

    app.undoRemove();
    expect(app.tasks().map((t) => t.id)).toEqual([1, 2, 3]);
    expect(app.removed()).toBeNull();
  });

  it('stops offering undo after a while', () => {
    store([task(1)]);
    const { app } = create();

    app.removeTask(1);
    vi.advanceTimersByTime(UNDO_TIME);

    expect(app.removed()).toBeNull();
  });

  it('picks up changes made in another tab', () => {
    const { app } = create();

    app.syncFromStorage(
      new StorageEvent('storage', { key: STORAGE_KEY, newValue: JSON.stringify([task(7)]) }),
    );
    app.syncFromStorage(new StorageEvent('storage', { key: THEME_KEY, newValue: 'dark' }));

    expect(app.tasks()).toEqual([task(7)]);
    expect(app.isDarkMode()).toBe(true);
  });

  it('remembers the theme', () => {
    create().app.toggleTheme();

    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    expect(create().app.isDarkMode()).toBe(true);
  });

  it('shows the undo message on the page', () => {
    store([task(1)]);
    const { fixture } = create();
    const page: HTMLElement = fixture.nativeElement;

    page.querySelector<HTMLButtonElement>('.delete-button')!.click();
    TestBed.tick();
    expect(page.querySelector('.toast')?.textContent).toContain('Task 1');

    page.querySelector<HTMLButtonElement>('.toast button')!.click();
    TestBed.tick();
    expect(page.querySelector('.task-title')?.textContent).toBe('Task 1');
  });
});
