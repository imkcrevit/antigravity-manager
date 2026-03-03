import * as vscode from 'vscode';
import { GeminiDataService, GeminiConversation } from '../services/geminiDataService';
import { ProjectService, Project } from '../services/projectService';
import { categorizeFile, getFileDisplayName, getRelativePath, scanDirectory, FileCategory } from '../utils';

type ItemType = 'project' | 'conversation' | 'dataFolder' | 'file';
type DataType = 'conversations' | 'brain' | 'annotations' | 'browser_recordings';

export class GeminiDataExplorerItem extends vscode.TreeItem {
  constructor(
    label: string,
    public readonly itemType: ItemType,
    public readonly dataType?: DataType,
    public readonly conversation?: GeminiConversation,
    public readonly filePath?: string,
    public readonly fileCategory?: FileCategory,
    collapsibleState: vscode.TreeItemCollapsibleState = vscode.TreeItemCollapsibleState.None,
    public readonly project?: Project
  ) {
    super(label, collapsibleState);
    this.setupItem();
  }

  private setupItem(): void {
    if (this.itemType === 'project' && this.project) {
      this.iconPath = this.project.icon ? undefined : new vscode.ThemeIcon('files'); // Use emoji in label if setup properly?
      // Actually VS Code TreeItem label can be string or TreeItemLabel.
      // If we passed name as label.
      this.contextValue = 'project';
      this.description = `(${this.project.conversationIds.length})`;
      if (this.project.icon) {
        // We can't easily use emoji as IconPath, so we prepend it to label?
        // But label is readonly in constructor (passed to super).
        this.label = `${this.project.icon} ${this.label}`;
      }
    } else if (this.itemType === 'conversation' && this.conversation) {
      this.iconPath = new vscode.ThemeIcon('comment');

      const locations: string[] = [];
      if (this.conversation.dataLocations.conversations === '✓') {
        locations.push('pb');
      }
      if (this.conversation.dataLocations.brain === '✓') {
        locations.push('brain');
      }
      if (this.conversation.dataLocations.annotations === '✓') {
        locations.push('annotations');
      }
      if (this.conversation.dataLocations.browser_recordings === '✓') {
        locations.push('recordings');
      }

      this.description = `UUID: ${this.conversation.uuid.substring(0, 8)}... [${locations.join(', ')}]`;
      this.contextValue = 'conversation';
      this.command = {
        command: 'antigravity.openGeminiConversation',
        title: 'Open Conversation',
        arguments: [this.conversation]
      };
    } else if (this.itemType === 'dataFolder') {
      // Data container nodes (brain / browser_recordings)
      switch (this.dataType) {
        case 'brain':
          this.iconPath = new vscode.ThemeIcon('folder');
          this.description = 'brain data';
          break;
        case 'browser_recordings':
          this.iconPath = new vscode.ThemeIcon('device-camera-video');
          this.description = 'recordings';
          break;
      }
      this.contextValue = 'dataFolder';
    } else if (this.itemType === 'file') {
      // Concrete file nodes
      switch (this.fileCategory) {
        case 'text':
          this.iconPath = new vscode.ThemeIcon('file-text');
          break;
        case 'image':
          this.iconPath = new vscode.ThemeIcon('file-media');
          break;
        case 'binary':
          this.iconPath = new vscode.ThemeIcon('file-binary');
          break;
        default:
          this.iconPath = new vscode.ThemeIcon('file');
      }

      this.contextValue = `file-${this.fileCategory ?? 'unknown'}`;

      if (this.filePath) {
        if (this.fileCategory === 'text' || this.fileCategory === 'image') {
          this.command = {
            command: 'antigravity.openFileInEditor',
            title: 'Open File',
            arguments: [this.filePath]
          };
        } else {
          this.command = {
            command: 'antigravity.showFileInfo',
            title: 'Show File Info',
            arguments: [this.filePath]
          };
        }
      }
    }
  }
}

export class GeminiDataExplorerProvider implements vscode.TreeDataProvider<GeminiDataExplorerItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<GeminiDataExplorerItem | undefined | null | void> =
    new vscode.EventEmitter<GeminiDataExplorerItem | undefined | null | void>();

  readonly onDidChangeTreeData: vscode.Event<GeminiDataExplorerItem | undefined | null | void> =
    this._onDidChangeTreeData.event;

  private geminiDataService: GeminiDataService;
  private projectService: ProjectService;
  private conversations: GeminiConversation[] = [];
  private autoRefreshInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.geminiDataService = GeminiDataService.getInstance();
    this.projectService = ProjectService.getInstance();
    this.setupAutoRefresh();
    // Start loading conversations immediately but don't block
    this.loadConversations().catch(error => {
      console.error('[GeminiDataExplorerProvider] Constructor load failed:', error);
    });
  }

  private async loadConversations(): Promise<void> {
    try {
      console.log('[GeminiDataExplorerProvider] Loading conversations...');
      this.conversations = await this.geminiDataService.getConversations();
      this.conversations.sort((a, b) => a.title.localeCompare(b.title));
      console.log(`[GeminiDataExplorerProvider] Loaded ${this.conversations.length} conversations`);
      this._onDidChangeTreeData.fire();
    } catch (error) {
      console.error('[GeminiDataExplorerProvider] Error loading conversations:', error);
    }
  }

  private setupAutoRefresh(): void {
    const config = vscode.workspace.getConfiguration('antigravity');
    const interval = config.get<number>('autoRefreshInterval', 30);

    if (this.autoRefreshInterval) {
      clearInterval(this.autoRefreshInterval);
      this.autoRefreshInterval = null;
    }

    if (interval > 0) {
      this.autoRefreshInterval = setInterval(() => {
        this.refresh();
      }, interval * 1000);
    }
  }

  refresh(): void {
    this.loadConversations();
  }

  getTreeItem(element: GeminiDataExplorerItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: GeminiDataExplorerItem): Promise<GeminiDataExplorerItem[]> {
    if (!element) {
      // Root level - return projects
      const projects = this.projectService.getAllProjects();

      // Also find conversations that are NOT in any project
      // (This duplicates logic from backend dashboard, maybe ProjectService should handle "Uncategorized" implicitly?)
      // ProjectService already seeds "Uncategorized" project but doesn't auto-assign at loading time unless we tell it to.
      // For now, we trust ProjectService's state.

      return projects.map(proj =>
        new GeminiDataExplorerItem(
          proj.name,
          'project',
          undefined,
          undefined,
          undefined,
          undefined,
          vscode.TreeItemCollapsibleState.Collapsed,
          proj
        )
      );
    }

    // Project level - return conversations in this project
    if (element.itemType === 'project' && element.project) {
      const projId = element.project.id;
      const convIds = element.project.conversationIds;

      // If "Uncategorized", also find any dangling conversations?
      // Actually ProjectService logic in Dashboard does auto-assign.
      // Here we largely trust the ProjectStore.

      // Filter conversations that match the IDs
      // Warning: O(N*M) lookups if naive. Projects have ID list.
      const projectConversations = this.conversations.filter(c => convIds.includes(c.uuid));

      // Special handling for Uncategorized to catch any NEW conversations not yet assigned?
      if (projId === 'proj-uncategorized') {
        const allAssigned = new Set<string>();
        this.projectService.getAllProjects().forEach(p => p.conversationIds.forEach(id => allAssigned.add(id)));
        const unassigned = this.conversations.filter(c => !allAssigned.has(c.uuid));

        // Merge explicitly assigned to Uncategorized + truly unassigned
        // Use a Map to deduplicate by UUID
        const mergedMap = new Map<string, GeminiConversation>();
        projectConversations.forEach(c => mergedMap.set(c.uuid, c));
        unassigned.forEach(c => mergedMap.set(c.uuid, c));

        return Array.from(mergedMap.values()).map(conv => {
          const customTitle = this.projectService.getConversationTitle(conv.uuid);
          return new GeminiDataExplorerItem(
            customTitle || conv.title,
            'conversation',
            undefined,
            conv,
            undefined,
            undefined,
            vscode.TreeItemCollapsibleState.Collapsed
          );
        });
      }

      return projectConversations.map(conv => {
        const customTitle = this.projectService.getConversationTitle(conv.uuid);
        return new GeminiDataExplorerItem(
          customTitle || conv.title,
          'conversation',
          undefined,
          conv,
          undefined,
          undefined,
          vscode.TreeItemCollapsibleState.Collapsed
        );
      });
    }

    // Conversation level - return its associated data containers/files

    // Conversation level - return its associated data containers/files
    if (element.itemType === 'conversation' && element.conversation) {
      const conv = element.conversation;
      const items: GeminiDataExplorerItem[] = [];

      if (conv.dataLocations.conversations === '✓') {
        items.push(
          new GeminiDataExplorerItem(
            '📁 Conversation File (.pb)',
            'file',
            'conversations',
            conv,
            this.geminiDataService.getConversationPath(conv.uuid),
            'binary',
            vscode.TreeItemCollapsibleState.None
          )
        );
      }

      if (conv.dataLocations.brain === '✓') {
        const brainPath = this.geminiDataService.getBrainPath(conv.uuid);
        // Count files immediately for display
        const brainFileCount = await this.countFilesInDirectory(brainPath);
        const brainFolderItem = new GeminiDataExplorerItem(
          `🧠 Brain Data (${brainFileCount} files)`,
          'dataFolder',
          'brain',
          conv,
          brainPath,
          undefined,
          vscode.TreeItemCollapsibleState.Collapsed
        );
        items.push(brainFolderItem);
      }

      if (conv.dataLocations.annotations === '✓') {
        items.push(
          new GeminiDataExplorerItem(
            '📝 Annotations (.pbtxt)',
            'file',
            'annotations',
            conv,
            this.geminiDataService.getAnnotationsPath(conv.uuid),
            'text',
            vscode.TreeItemCollapsibleState.None
          )
        );
      }

      if (conv.dataLocations.browser_recordings === '✓') {
        const recPath = this.geminiDataService.getBrowserRecordingsPath(conv.uuid);
        // Count files immediately for display
        const recFileCount = await this.countFilesInDirectory(recPath);
        const recFolderItem = new GeminiDataExplorerItem(
          `📹 Browser Recordings (${recFileCount} files)`,
          'dataFolder',
          'browser_recordings',
          conv,
          recPath,
          undefined,
          vscode.TreeItemCollapsibleState.Collapsed
        );
        items.push(recFolderItem);
      }

      return items;
    }

    // Data folder level - list files inside brain or browser_recordings
    if (element.itemType === 'dataFolder' && element.conversation && element.dataType && element.filePath) {
      // Update label with file count for brain and recordings
      if (element.dataType === 'brain' || element.dataType === 'browser_recordings') {
        const count = await this.countFilesInDirectory(element.filePath);
        if (element.dataType === 'brain') {
          element.label = `🧠 Brain Data (${count} files)`;
        } else if (element.dataType === 'browser_recordings') {
          element.label = `📹 Browser Recordings (${count} files)`;
        }
      }
      return this.getFilesInDataFolder(element.conversation, element.dataType, element.filePath);
    }

    return [];
  }

  private async getFilesInDataFolder(
    conv: GeminiConversation,
    dataType: DataType,
    folderPath: string
  ): Promise<GeminiDataExplorerItem[]> {
    const files = await scanDirectory(folderPath);
    if (files.length === 0) {
      return [];
    }

    // Sort by relative path for stable display
    const sorted = files.slice().sort((a, b) => {
      const relA = getRelativePath(a, folderPath);
      const relB = getRelativePath(b, folderPath);
      return relA.localeCompare(relB);
    });

    const items: GeminiDataExplorerItem[] = [];
    const MAX_FILES = 200;

    const limited = sorted.slice(0, MAX_FILES);

    for (const filePath of limited) {
      const category = categorizeFile(filePath);
      const relativeLabel = getRelativePath(filePath, folderPath);

      items.push(
        new GeminiDataExplorerItem(
          getFileDisplayName(relativeLabel),
          'file',
          dataType,
          conv,
          filePath,
          category,
          vscode.TreeItemCollapsibleState.None
        )
      );
    }

    if (sorted.length > MAX_FILES) {
      const moreCount = sorted.length - MAX_FILES;
      items.push(
        new GeminiDataExplorerItem(
          `… and ${moreCount} more files (open folder to browse all)`,
          'file',
          dataType,
          conv,
          folderPath,
          'unknown',
          vscode.TreeItemCollapsibleState.None
        )
      );
    }

    return items;
  }

  private async countFilesInDirectory(dirPath: string): Promise<number> {
    try {
      const files = await scanDirectory(dirPath);
      return files.length;
    } catch {
      return 0;
    }
  }

  dispose(): void {
    if (this.autoRefreshInterval) {
      clearInterval(this.autoRefreshInterval);
    }
  }
}
