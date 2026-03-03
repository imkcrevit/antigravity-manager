import * as vscode from 'vscode';
import {
  Conversation,
  ConversationStatus,
  ConversationSummary
} from '../models';
import { ConversationService } from '../services';
import { TokenCounterService } from '../services/tokenCounterService';

/**
 * Tree item representing a conversation or category
 */
export class ConversationTreeItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly collapsibleState: vscode.TreeItemCollapsibleState,
    public readonly itemType: 'category' | 'conversation',
    public readonly status?: ConversationStatus,
    public readonly conversation?: Conversation
  ) {
    super(label, collapsibleState);
    this.setupItem();
  }

  private setupItem(): void {
    if (this.itemType === 'category') {
      this.setupCategoryItem();
    } else {
      this.setupConversationItem();
    }
  }

  private setupCategoryItem(): void {
    this.contextValue = 'category';
    
    switch (this.status) {
      case ConversationStatus.Hot:
        this.iconPath = new vscode.ThemeIcon('flame', new vscode.ThemeColor('antigravity.hotBadge'));
        this.description = 'Active now';
        break;
      case ConversationStatus.Usually:
        this.iconPath = new vscode.ThemeIcon('clock', new vscode.ThemeColor('antigravity.usuallyBadge'));
        this.description = 'Recent';
        break;
      case ConversationStatus.Done:
        this.iconPath = new vscode.ThemeIcon('archive', new vscode.ThemeColor('antigravity.doneBadge'));
        this.description = 'Inactive';
        break;
      case ConversationStatus.QuickTime:
        this.iconPath = new vscode.ThemeIcon('zap', new vscode.ThemeColor('antigravity.quickTimeBadge'));
        this.description = 'Quick chats';
        break;
    }
  }

  private setupConversationItem(): void {
    if (!this.conversation) return;

    this.contextValue = 'conversation';
    this.tooltip = this.createTooltip();
    
    const tokenService = TokenCounterService.getInstance();
    const config = vscode.workspace.getConfiguration('antigravity');
    const showTokens = config.get<boolean>('showTokenCount', true);

    // Description with stats
    const parts: string[] = [];
    parts.push(`${this.conversation.totalTurns} turns`);
    if (showTokens) {
      parts.push(`${tokenService.formatTokenCount(this.conversation.totalTokens)} tokens`);
    }
    this.description = parts.join(' • ');

    // Icon based on status
    switch (this.conversation.status) {
      case ConversationStatus.Hot:
        this.iconPath = new vscode.ThemeIcon('comment-discussion', new vscode.ThemeColor('antigravity.hotBadge'));
        break;
      case ConversationStatus.Usually:
        this.iconPath = new vscode.ThemeIcon('comment', new vscode.ThemeColor('antigravity.usuallyBadge'));
        break;
      case ConversationStatus.Done:
        this.iconPath = new vscode.ThemeIcon('comment-unresolved', new vscode.ThemeColor('antigravity.doneBadge'));
        break;
      case ConversationStatus.QuickTime:
        this.iconPath = new vscode.ThemeIcon('comment-draft', new vscode.ThemeColor('antigravity.quickTimeBadge'));
        break;
    }

    // Command to open conversation
    this.command = {
      command: 'antigravity.openConversation',
      title: 'Open Conversation',
      arguments: [this.conversation]
    };
  }

  private createTooltip(): vscode.MarkdownString {
    if (!this.conversation) return new vscode.MarkdownString();

    const md = new vscode.MarkdownString();
    md.appendMarkdown(`**${this.conversation.title}**\n\n`);
    md.appendMarkdown(`📊 **Stats**\n`);
    md.appendMarkdown(`- Turns: ${this.conversation.totalTurns}\n`);
    md.appendMarkdown(`- Tokens: ${this.conversation.totalTokens.toLocaleString()}\n`);
    md.appendMarkdown(`- Size: ${this.formatFileSize(this.conversation.fileSize)}\n\n`);
    md.appendMarkdown(`📅 **Dates**\n`);
    md.appendMarkdown(`- Created: ${this.conversation.createdAt.toLocaleDateString()}\n`);
    md.appendMarkdown(`- Last used: ${this.conversation.lastAccessedAt.toLocaleDateString()}\n`);
    
    return md;
  }

  private formatFileSize(bytes: number): string {
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    } else if (bytes >= 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${bytes} B`;
  }
}

/**
 * Tree data provider for conversation explorer
 */
export class ConversationTreeProvider implements vscode.TreeDataProvider<ConversationTreeItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<ConversationTreeItem | undefined | null | void> = new vscode.EventEmitter<ConversationTreeItem | undefined | null | void>();
  readonly onDidChangeTreeData: vscode.Event<ConversationTreeItem | undefined | null | void> = this._onDidChangeTreeData.event;

  private conversationService: ConversationService;
  private autoRefreshInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.conversationService = ConversationService.getInstance();
    this.setupAutoRefresh();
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
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: ConversationTreeItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: ConversationTreeItem): Promise<ConversationTreeItem[]> {
    if (!element) {
      // Root level - return status categories
      return this.getStatusCategories();
    }

    if (element.itemType === 'category' && element.status) {
      // Category level - return conversations with this status
      return this.getConversationsForStatus(element.status);
    }

    return [];
  }

  private async getStatusCategories(): Promise<ConversationTreeItem[]> {
    const grouped = await this.conversationService.getConversationsByStatus();
    const categories: ConversationTreeItem[] = [];

    // Order: Hot, Usually, QuickTime, Done
    const statusOrder = [
      ConversationStatus.Hot,
      ConversationStatus.Usually,
      ConversationStatus.QuickTime,
      ConversationStatus.Done
    ];

    const statusLabels: Record<ConversationStatus, string> = {
      [ConversationStatus.Hot]: '🔥 Hot',
      [ConversationStatus.Usually]: '📅 Usually',
      [ConversationStatus.QuickTime]: '⚡ QuickTime',
      [ConversationStatus.Done]: '📦 Done'
    };

    for (const status of statusOrder) {
      const conversations = grouped.get(status) || [];
      const label = `${statusLabels[status]} (${conversations.length})`;
      
      const item = new ConversationTreeItem(
        label,
        conversations.length > 0 
          ? vscode.TreeItemCollapsibleState.Expanded 
          : vscode.TreeItemCollapsibleState.None,
        'category',
        status
      );
      
      categories.push(item);
    }

    return categories;
  }

  private async getConversationsForStatus(status: ConversationStatus): Promise<ConversationTreeItem[]> {
    const grouped = await this.conversationService.getConversationsByStatus();
    const conversations = grouped.get(status) || [];

    // Sort by last accessed date (most recent first)
    const sorted = [...conversations].sort((a, b) => 
      b.lastAccessedAt.getTime() - a.lastAccessedAt.getTime()
    );

    return sorted.map(conv => new ConversationTreeItem(
      conv.title,
      vscode.TreeItemCollapsibleState.None,
      'conversation',
      status,
      conv
    ));
  }

  dispose(): void {
    if (this.autoRefreshInterval) {
      clearInterval(this.autoRefreshInterval);
    }
  }
}
