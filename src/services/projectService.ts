import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { GeminiDataService } from './geminiDataService';

export interface Project {
  id: string;
  name: string;
  description?: string;
  color?: string;
  icon?: string;
  conversationIds: string[];
  order: number;
  createdAt: number;
  updatedAt: number;
  archived?: boolean;
  metadata?: Record<string, unknown>;
}

export interface ProjectStore {
  version: string;
  projects: Project[];
  defaultProjectId?: string;
  lastModified: number;
  customTitles?: Record<string, string>;
}

export class ProjectService {
  private static instance: ProjectService;
  private projectStorePath: string;
  private projects: Map<string, Project> = new Map();
  private conversationToProject: Map<string, string> = new Map();
  private customTitles: Map<string, string> = new Map();

  private constructor() {
    const homeDir = os.homedir();
    const basePath = path.join(homeDir, '.gemini', 'antigravity');
    this.projectStorePath = path.join(basePath, 'project_store.json');
    this.loadFromFile();
  }

  public static getInstance(): ProjectService {
    if (!ProjectService.instance) {
      ProjectService.instance = new ProjectService();
    }
    return ProjectService.instance;
  }

  public getProject(id: string): Project | undefined {
    return this.projects.get(id);
  }

  public createProject(data: Partial<Project>): Project {
    const id = this.generateId();
    const now = Date.now();

    const project: Project = {
      id,
      name: data.name ?? 'New Project',
      description: data.description,
      color: data.color,
      icon: data.icon ?? '📁',
      conversationIds: [],
      order: this.projects.size,
      createdAt: now,
      updatedAt: now,
      archived: data.archived ?? false,
      metadata: data.metadata
    };

    this.projects.set(id, project);
    this.saveToFile();
    return project;
  }

  public updateProject(id: string, data: Partial<Project>): void {
    const existing = this.projects.get(id);
    if (!existing) return;

    const updated: Project = {
      ...existing,
      ...data,
      id: existing.id,
      order: data.order ?? existing.order,
      createdAt: existing.createdAt,
      updatedAt: Date.now()
    };

    this.projects.set(id, updated);
    this.saveToFile();
  }

  public deleteProject(id: string): void {
    const project = this.projects.get(id);
    if (!project) return;

    // Don't allow deleting the Uncategorized project
    if (id === 'proj-uncategorized') {
      console.warn('Cannot delete Uncategorized project');
      return;
    }

    // Move all conversations to Uncategorized instead of orphaning them
    const uncategorizedProject = this.projects.get('proj-uncategorized');
    if (uncategorizedProject) {
      for (const convId of project.conversationIds) {
        // Add to Uncategorized if not already there
        if (!uncategorizedProject.conversationIds.includes(convId)) {
          uncategorizedProject.conversationIds.push(convId);
        }
        // Update mapping
        this.conversationToProject.set(convId, 'proj-uncategorized');
      }
      uncategorizedProject.updatedAt = Date.now();
      this.projects.set('proj-uncategorized', uncategorizedProject);
    } else {
      // Fallback: just remove mappings if Uncategorized doesn't exist
      for (const convId of project.conversationIds) {
        const mapped = this.conversationToProject.get(convId);
        if (mapped === id) {
          this.conversationToProject.delete(convId);
        }
      }
    }

    this.projects.delete(id);
    this.recalculateOrder();
    this.saveToFile();
  }

  public addConversationToProject(conversationId: string, projectId: string): void {
    const project = this.projects.get(projectId);
    if (!project) return;

    // Remove from previous project if any
    const prevProjectId = this.conversationToProject.get(conversationId);
    if (prevProjectId && this.projects.has(prevProjectId)) {
      const prevProject = this.projects.get(prevProjectId);
      if (prevProject) {
        prevProject.conversationIds = prevProject.conversationIds.filter(id => id !== conversationId);
        prevProject.updatedAt = Date.now();
        this.projects.set(prevProjectId, prevProject);
      }
    }

    if (!project.conversationIds.includes(conversationId)) {
      project.conversationIds.push(conversationId);
      project.updatedAt = Date.now();
      this.projects.set(projectId, project);
      this.conversationToProject.set(conversationId, projectId);
      this.saveToFile();
    }
  }

  public removeConversationFromProject(conversationId: string): void {
    const projectId = this.conversationToProject.get(conversationId);
    if (!projectId) return;

    const project = this.projects.get(projectId);
    if (!project) return;

    project.conversationIds = project.conversationIds.filter(id => id !== conversationId);
    project.updatedAt = Date.now();
    this.projects.set(projectId, project);
    this.conversationToProject.delete(conversationId);
    this.saveToFile();
  }

  public getProjectForConversation(conversationId: string): Project | undefined {
    const projectId = this.conversationToProject.get(conversationId);
    if (!projectId) return undefined;
    return this.projects.get(projectId);
  }

  public reorderProjects(projectIds: string[]): void {
    projectIds.forEach((id, index) => {
      const proj = this.projects.get(id);
      if (proj) {
        proj.order = index;
        proj.updatedAt = Date.now();
        this.projects.set(id, proj);
      }
    });
    this.saveToFile();
  }

  public setConversationTitle(conversationId: string, title: string): void {
    this.customTitles.set(conversationId, title);
    this.saveToFile();

    // Sync to title_cache.json
    try {
      const geminiDataService = GeminiDataService.getInstance();
      geminiDataService.updateTitleCache(conversationId, title);
    } catch (error) {
      console.error('[ProjectService] Failed to sync title to title_cache.json:', error);
    }
  }

  public getConversationTitle(conversationId: string): string | undefined {
    return this.customTitles.get(conversationId);
  }

  public removeConversationTitle(conversationId: string): void {
    this.customTitles.delete(conversationId);
    this.saveToFile();

    // Remove from title_cache.json
    try {
      const geminiDataService = GeminiDataService.getInstance();
      geminiDataService.removeTitleCache(conversationId);
    } catch (error) {
      console.error('[ProjectService] Failed to remove title from title_cache.json:', error);
    }
  }

  public cleanupOrphanedTitles(existingConversationIds: Set<string>): number {
    let removed = 0;
    const toRemove: string[] = [];

    // Find titles for conversations that no longer exist
    this.customTitles.forEach((title, uuid) => {
      if (!existingConversationIds.has(uuid)) {
        toRemove.push(uuid);
      }
    });

    // Remove orphaned titles
    toRemove.forEach(uuid => {
      this.customTitles.delete(uuid);
      removed++;
    });

    if (removed > 0) {
      this.saveToFile();
    }

    return removed;
  }

  public getAllProjects(): Project[] {
    return Array.from(this.projects.values()).sort((a, b) => a.order - b.order);
  }

  // ... existing methods ...

  private loadFromFile(): void {
    try {
      // Ensure directory exists
      const dir = path.dirname(this.projectStorePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      if (!fs.existsSync(this.projectStorePath)) {
        // Seed with a default "Uncategorized" project
        const uncategorized: Project = {
          id: 'proj-uncategorized',
          name: 'Uncategorized',
          icon: '📂',
          description: 'Conversations without a project',
          color: '#5f6368',
          conversationIds: [],
          order: 0,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          archived: false,
          metadata: {}
        };
        this.projects.set(uncategorized.id, uncategorized);
        this.saveToFile();
        return;
      }

      const raw = fs.readFileSync(this.projectStorePath, 'utf8');
      const store = JSON.parse(raw) as ProjectStore;
      this.projects.clear();
      this.conversationToProject.clear();
      this.customTitles.clear();

      for (const proj of store.projects) {
        this.projects.set(proj.id, proj);
        for (const convId of proj.conversationIds) {
          this.conversationToProject.set(convId, proj.id);
        }
      }

      if (store.customTitles) {
        Object.entries(store.customTitles).forEach(([id, title]) => {
          this.customTitles.set(id, title);
        });
      }
    } catch (error) {
      console.error('Failed to load project store:', error);
    }
  }

  private saveToFile(): void {
    try {
      const dir = path.dirname(this.projectStorePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      const customTitlesObj: Record<string, string> = {};
      this.customTitles.forEach((title, id) => {
        customTitlesObj[id] = title;
      });

      const store: ProjectStore = {
        version: '1.0.0',
        projects: this.getAllProjects(),
        lastModified: Date.now(),
        customTitles: customTitlesObj
      };

      fs.writeFileSync(this.projectStorePath, JSON.stringify(store, null, 2), 'utf8');
    } catch (error) {
      console.error('Failed to save project store:', error);
    }
  }

  // ... rest of class ...


  private recalculateOrder(): void {
    const ordered = this.getAllProjects();
    ordered.forEach((proj, index) => {
      proj.order = index;
      this.projects.set(proj.id, proj);
    });
  }

  private generateId(): string {
    return `proj-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 8)}`;
  }
}


