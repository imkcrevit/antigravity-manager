import * as vscode from 'vscode';
import { GeminiDataService, GeminiConversation } from '../services/geminiDataService';
import { ProjectService, Project } from '../services/projectService';

type NodeType = 'project' | 'conversation' | 'metadata-group' | 'metadata-item';

/**
 * Tree item for conversation details view
 */
export class ConversationDetailsItem extends vscode.TreeItem {
  constructor(
    label: string,
    public readonly nodeType: NodeType,
    public readonly project?: Project,
    public readonly conversation?: GeminiConversation,
    public readonly metadataKey?: string,
    public readonly metadataValue?: string,
    collapsibleState: vscode.TreeItemCollapsibleState = vscode.TreeItemCollapsibleState.None
  ) {
    super(label, collapsibleState);
    this.setupItem();
  }

  private setupItem(): void {
    switch (this.nodeType) {
      case 'project':
        this.setupProjectNode();
        break;
      case 'conversation':
        this.setupConversationNode();
        break;
      case 'metadata-group':
        this.setupMetadataGroupNode();
        break;
      case 'metadata-item':
        this.setupMetadataItemNode();
        break;
    }
  }

  private setupProjectNode(): void {
    if (!this.project) return;

    this.iconPath = new vscode.ThemeIcon('files');
    this.contextValue = 'project';
    this.description = `(${this.project.conversationIds.length} conversations)`;

    if (this.project.icon) {
      this.label = `${this.project.icon} ${this.label}`;
    }
  }

  private setupConversationNode(): void {
    if (!this.conversation) return;

    this.iconPath = new vscode.ThemeIcon('comment-discussion');
    this.contextValue = 'conversation';

    // Show a shortened UUID in the description
    this.description = `${this.conversation.uuid.substring(0, 8)}...`;
  }

  private setupMetadataGroupNode(): void {
    this.iconPath = new vscode.ThemeIcon('info');
    this.contextValue = 'metadata-group';
  }

  private setupMetadataItemNode(): void {
    this.iconPath = new vscode.ThemeIcon('symbol-property');
    this.contextValue = 'metadata-item';

    // Show value in description
    if (this.metadataValue) {
      this.description = this.metadataValue;
    }
  }
}

/**
 * Tree data provider for conversation details view
 * Phase 1: Display project -> conversation -> metadata hierarchy
 */
export class ConversationDetailsProvider implements vscode.TreeDataProvider<ConversationDetailsItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<ConversationDetailsItem | undefined | null | void> =
    new vscode.EventEmitter<ConversationDetailsItem | undefined | null | void>();

  readonly onDidChangeTreeData: vscode.Event<ConversationDetailsItem | undefined | null | void> =
    this._onDidChangeTreeData.event;

  private geminiDataService: GeminiDataService;
  private projectService: ProjectService;
  private conversations: GeminiConversation[] = [];
  private detailsCache: Map<string, ConversationDetail> = new Map();
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  constructor() {
    this.geminiDataService = GeminiDataService.getInstance();
    this.projectService = ProjectService.getInstance();
    // Start loading conversations immediately but don't block
    this.loadConversations().catch(error => {
      console.error('[ConversationDetailsProvider] Constructor load failed:', error);
    });
  }

  private async loadConversations(): Promise<void> {
    try {
      console.log('[ConversationDetailsProvider] Loading conversations...');
      this.conversations = await this.geminiDataService.getConversations();
      this.conversations.sort((a, b) => a.title.localeCompare(b.title));
      console.log(`[ConversationDetailsProvider] Loaded ${this.conversations.length} conversations`);
      this._onDidChangeTreeData.fire();
    } catch (error) {
      console.error('[ConversationDetailsProvider] Error loading conversations:', error);
    }
  }

  refresh(): void {
    this.detailsCache.clear();
    this.loadConversations();
  }

  getTreeItem(element: ConversationDetailsItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: ConversationDetailsItem): Promise<ConversationDetailsItem[]> {
    if (!element) {
      // Root level - return all projects
      // If conversations haven't loaded yet, return empty and they'll appear when loaded
      if (this.conversations.length === 0) {
        console.log('[ConversationDetailsProvider] No conversations loaded yet, returning empty array');
      }
      return this.getProjects();
    }

    if (element.nodeType === 'project' && element.project) {
      // Project level - return conversations in this project
      return this.getConversationsInProject(element.project);
    }

    if (element.nodeType === 'conversation' && element.conversation) {
      // Conversation level - return metadata group
      return this.getConversationChildren(element.conversation);
    }

    if (element.nodeType === 'metadata-group' && element.conversation) {
      // Metadata group level - return metadata items
      return this.getMetadataItems(element.conversation);
    }

    return [];
  }

  /**
   * Get all projects
   */
  private getProjects(): ConversationDetailsItem[] {
    const projects = this.projectService.getAllProjects();
    return projects.map(project =>
      new ConversationDetailsItem(
        project.name,
        'project',
        project,
        undefined,
        undefined,
        undefined,
        vscode.TreeItemCollapsibleState.Collapsed
      )
    );
  }

  /**
   * Get conversations in a project
   */
  private getConversationsInProject(project: Project): ConversationDetailsItem[] {
    const convIds = project.conversationIds;
    let projectConversations = this.conversations.filter(c => convIds.includes(c.uuid));

    // Special handling for Uncategorized project
    if (project.id === 'proj-uncategorized') {
      const allAssigned = new Set<string>();
      this.projectService.getAllProjects().forEach(p =>
        p.conversationIds.forEach(id => allAssigned.add(id))
      );
      const unassigned = this.conversations.filter(c => !allAssigned.has(c.uuid));

      // Merge explicitly assigned + truly unassigned
      const mergedMap = new Map<string, GeminiConversation>();
      projectConversations.forEach(c => mergedMap.set(c.uuid, c));
      unassigned.forEach(c => mergedMap.set(c.uuid, c));
      projectConversations = Array.from(mergedMap.values());
    }

    return projectConversations.map(conv => {
      const customTitle = this.projectService.getConversationTitle(conv.uuid);
      return new ConversationDetailsItem(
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

  /**
   * Get children of a conversation node (metadata group)
   */
  private getConversationChildren(conversation: GeminiConversation): ConversationDetailsItem[] {
    // Phase 1: Only show metadata group, no turns/messages yet
    return [
      new ConversationDetailsItem(
        '📊 Metadata',
        'metadata-group',
        undefined,
        conversation,
        undefined,
        undefined,
        vscode.TreeItemCollapsibleState.Expanded
      )
    ];
  }

  /**
   * Get metadata items for a conversation
   */
  private getMetadataItems(conversation: GeminiConversation): ConversationDetailsItem[] {
    const items: ConversationDetailsItem[] = [];

    // UUID
    items.push(
      new ConversationDetailsItem(
        'UUID',
        'metadata-item',
        undefined,
        conversation,
        'uuid',
        conversation.uuid,
        vscode.TreeItemCollapsibleState.None
      )
    );

    // Title
    items.push(
      new ConversationDetailsItem(
        'Title',
        'metadata-item',
        undefined,
        conversation,
        'title',
        conversation.title,
        vscode.TreeItemCollapsibleState.None
      )
    );

    // File Size
    if (conversation.fileSize !== undefined) {
      const sizeInKB = (conversation.fileSize / 1024).toFixed(2);
      items.push(
        new ConversationDetailsItem(
          'File Size',
          'metadata-item',
          undefined,
          conversation,
          'fileSize',
          `${sizeInKB} KB`,
          vscode.TreeItemCollapsibleState.None
        )
      );
    }

    // Updated At
    if (conversation.updatedAt) {
      const date = new Date(conversation.updatedAt);
      items.push(
        new ConversationDetailsItem(
          'Updated At',
          'metadata-item',
          undefined,
          conversation,
          'updatedAt',
          date.toLocaleString(),
          vscode.TreeItemCollapsibleState.None
        )
      );
    }

    // Data Locations
    items.push(
      new ConversationDetailsItem(
        'Data Locations',
        'metadata-item',
        undefined,
        conversation,
        'dataLocations',
        this.formatDataLocations(conversation.dataLocations),
        vscode.TreeItemCollapsibleState.None
      )
    );

    return items;
  }

  /**
   * Format data locations for display
   */
  private formatDataLocations(dataLocations: GeminiConversation['dataLocations']): string {
    const locations: string[] = [];

    if (dataLocations.conversations === '✓') {
      locations.push('conversations');
    }
    if (dataLocations.brain === '✓') {
      locations.push('brain');
    }
    if (dataLocations.annotations === '✓') {
      locations.push('annotations');
    }
    if (dataLocations.browser_recordings === '✓') {
      locations.push('recordings');
    }

    return locations.length > 0 ? locations.join(', ') : 'none';
  }

  dispose(): void {
    this.detailsCache.clear();
  }
}

/**
 * Cached conversation details structure (for future Phase 2+)
 */
interface ConversationDetail {
  conversation: GeminiConversation;
  cachedAt: number;
  turns?: unknown[]; // For Phase 2+
}
