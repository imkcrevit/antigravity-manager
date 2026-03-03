import * as vscode from 'vscode';
import { ConversationService } from '../services';
import { ConversationStatus, StorageStats } from '../models';

/**
 * Tree item for quick actions
 */
export class QuickActionTreeItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly actionCommand: string,
    public readonly icon: string,
    public readonly description?: string
  ) {
    super(label, vscode.TreeItemCollapsibleState.None);
    this.iconPath = new vscode.ThemeIcon(icon);
    this.command = {
      command: actionCommand,
      title: label
    };
    if (description) {
      this.description = description;
    }
  }
}

/**
 * Quick actions panel provider
 */
export class QuickActionsProvider implements vscode.TreeDataProvider<QuickActionTreeItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<QuickActionTreeItem | undefined | null | void> = new vscode.EventEmitter<QuickActionTreeItem | undefined | null | void>();
  readonly onDidChangeTreeData: vscode.Event<QuickActionTreeItem | undefined | null | void> = this._onDidChangeTreeData.event;

  private conversationService: ConversationService;

  constructor() {
    this.conversationService = ConversationService.getInstance();
  }

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: QuickActionTreeItem): vscode.TreeItem {
    return element;
  }

  async getChildren(): Promise<QuickActionTreeItem[]> {
    const stats = await this.conversationService.getStorageStats();
    const actions: QuickActionTreeItem[] = [];

    // Dashboard action
    actions.push(new QuickActionTreeItem(
      'Open Dashboard',
      'antigravity.openDashboard',
      'dashboard',
      'View statistics'
    ));

    // Conversation Details action
    actions.push(new QuickActionTreeItem(
      'Conversation Details',
      'antigravity.openConversationDetails',
      'list-tree',
      'View details'
    ));

    // Refresh action
    actions.push(new QuickActionTreeItem(
      'Refresh',
      'antigravity.refreshConversations',
      'refresh'
    ));

    // Separator (using a disabled item)
    actions.push(new QuickActionTreeItem(
      '── Cleanup Actions ──',
      'antigravity.noop',
      'dash'
    ));

    // Delete Done conversations
    const doneCount = stats.byStatus[ConversationStatus.Done].count;
    const doneSize = this.formatSize(stats.byStatus[ConversationStatus.Done].fileSize);
    actions.push(new QuickActionTreeItem(
      `Delete All Done`,
      'antigravity.deleteAllDone',
      'trash',
      `${doneCount} items • ${doneSize}`
    ));

    // Delete QuickTime conversations
    const qtCount = stats.byStatus[ConversationStatus.QuickTime].count;
    const qtSize = this.formatSize(stats.byStatus[ConversationStatus.QuickTime].fileSize);
    actions.push(new QuickActionTreeItem(
      `Delete All QuickTime`,
      'antigravity.deleteAllQuickTime',
      'close-all',
      `${qtCount} items • ${qtSize}`
    ));

    // Storage cleanup
    actions.push(new QuickActionTreeItem(
      'Cleanup Storage',
      'antigravity.cleanupStorage',
      'database',
      this.formatSize(stats.totalFileSize)
    ));

    return actions;
  }

  private formatSize(bytes: number): string {
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    } else if (bytes >= 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${bytes} B`;
  }
}
