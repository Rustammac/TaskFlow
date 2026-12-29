import { Component, signal, computed, effect, afterNextRender } from '@angular/core';
import { Autofocus } from './autofocus';
import { DatePipe } from '@angular/common';

interface Task {
  id: number;
  title: string;
  completed: boolean;
  dueDate?: string;
  dueTime?: string;
}

const STORAGE_KEY = 'tasks';

const pad = (n: number) => String(n).padStart(2, '0')

@Component({
  selector: 'my-app',
  imports: [Autofocus, DatePipe],
  templateUrl: './app.html',
  styleUrl: './app.css'
})




export class App {
  private nextId = 1;
  tasks = signal<Task[]>(this.loadTasks());
  activeCount = computed(()=> this.tasks().filter(task => !task.completed).length);
  completedCount = computed(() => this.tasks().length - this.activeCount())

  newTask = signal('');
  editingId = signal<number | null>(null);
  editTitle = signal('')

  newDate = signal('');
  newTime = signal('');

  editDate = signal('');
  editTime = signal('');
  today = new Date();
  isDarkMode = signal(false);

  constructor(){
    afterNextRender(()=>{
      const savedTheme = localStorage.getItem('theme');
      this.isDarkMode.set(savedTheme === 'dark')
    })
    effect(()=> {
      this.saveTasks(this.tasks())
    })
  }

  filter = signal<'all' | 'active' | 'completed'>('all')
  


  // Загрузка задач из localStorage
  private loadTasks(): Task[]{
    try{
      const saved = localStorage.getItem(STORAGE_KEY);
      if(!saved){
        return [];
      }

      const parsed: unknown = JSON.parse(saved);

      if(
        !Array.isArray(parsed) || 
        !parsed.every((task: any) =>
          task !== null && 
          typeof task.id === 'number' && 
          typeof task.title === 'string' && 
          typeof task.completed === 'boolean' &&
          (task.dueDate === undefined || typeof task.dueDate === 'string') &&
          (task.dueTime === undefined || typeof task.dueTime === 'string'))
      ){
        return []
      }

      const tasks = parsed as Task[];
      this.nextId = tasks.reduce((max, task) => Math.max(max, task.id), 0) +1;

      return tasks;
    } catch{
      return [];
    }
  }


  // Сохранение задач в LocalStorage
  private saveTasks(tasks: Task[]): void {
    try{
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks))
    } catch(error){
      console.error('Could not save the tasks: ', error)
    }
  }


// --------------------------------------
  addTask(): void {
    const title = this.newTask().trim();

    if (!title) {
      return;
    }

    const task: Task = {
      id: this.nextId++,
      title,
      completed: false,
      dueDate: this.newDate() || undefined,
      dueTime: this.newTime() || undefined
    };

    this.tasks.update(tasks => [...tasks, task]);
    this.newTask.set('');
    this.newDate.set('')
    this.newTime.set('')
  }


  // ----------------------------
  toggleTask(id: number): void {
    this.tasks.update(tasks =>
      tasks.map(task =>
        task.id === id
          ? { ...task, completed: !task.completed }
          : task
      )
    );

  }


  // -----------------------
  removeTask(id: number) {
    this.tasks.update(tasks =>
      tasks.filter(task => task.id !== id)
    );

    if(this.editingId() === id){
      this.cancelEdit();
    }

  }
  // ------------------------------------------

  startEdit(task: Task): void{
    this.editingId.set(task.id);
    this.editTitle.set(task.title);
    this.editDate.set(task.dueDate ?? '');
    this.editTime.set(task.dueTime ?? '');
  }

  saveEdit(): void{
    const id = this.editingId();
    const title = this.editTitle().trim();
    const dueDate = this.editDate() || undefined;
    const dueTime = this.editTime() || undefined;
 
    if(id === null || !title){
      return;
    }

    this.tasks.update(tasks => tasks.map(task => task.id === id ? {...task, title, dueDate, dueTime} : task));

    this.cancelEdit();

    
  }
  cancelEdit(): void{
    this.editingId.set(null);
    this.editTitle.set('');
    this.editDate.set('');
    this.editTime.set('');
  }
  // --------------------------------------

  setNewDate(value: string): void{
    this.newDate.set(value);
    if(!value){
      this.newTime.set('')
    }
  }

  setEditDate(value: string): void{
    this.editDate.set(value);
    if(!value){
      this.editTime.set('')
    }
  }

  private formatDate(date: Date): string {
    const now = new Date();
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  }

  isOverdue(task: Task): boolean {
    if(task.completed || !task.dueDate){
      return false;
    }

    const now = new Date();
    const today = `${now.getFullYear()} - ${pad(now.getMonth() + 1)} - ${pad(now.getDate())}`;
    return task.dueDate < today;
  }

  // --------------------------------------

    toggleTheme(): void{
    this.isDarkMode.update(value => !value);

    localStorage.setItem('theme', this.isDarkMode() ? 'dark' : 'light')
  }
  // ----------------------------------------

  filteredTasks = computed(() => {
    const tasks = this.tasks();
    const filter = this.filter();

    if(filter === 'active'){
      return tasks.filter(task => !task.completed)
    }

    if(filter === 'completed'){
      return tasks.filter(task => task.completed);
    }
    return tasks;
  }
 
)}

