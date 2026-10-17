import { Component, signal, computed, afterNextRender } from '@angular/core';

interface Task {
  id: number;
  title: string;
  completed: boolean;
}

const STORAGE_KEY = 'tasks';

@Component({
  selector: 'my-app',
  imports: [],
  templateUrl: './app.html',
  styleUrl: './app.css'
})




export class App {
  private nextId = 1;
  tasks = signal<Task[]>(this.loadTasks());
  newTask = signal('');

  isDarkMode = signal(false);

  constructor(){
    afterNextRender(()=>{
      const savedTheme = localStorage.getItem('theme');
      this.isDarkMode.set(savedTheme === 'dark')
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
          typeof task.completed === 'boolean')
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
  private saveTasks(): void {
    try{
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.tasks()))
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
      completed: false
    };

    this.tasks.update(tasks => [...tasks, task]);
    this.saveTasks();
    this.newTask.set('');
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

    this.saveTasks();
  }


  // -----------------------
  removeTask(id: number) {
    this.tasks.update(tasks =>
      tasks.filter(task => task.id !== id)
    );

    this.saveTasks();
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

