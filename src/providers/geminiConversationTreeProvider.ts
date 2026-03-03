import * as vscode from 'vscode';
import { GeminiDataService, GeminiConversation } from '../services/geminiDataService';

/**
 * Tree item representing a Gemini conversation
 */
export class GeminiConversationTreeItem extends vscode.TreeItem {
  constructor(
    public readonly conversation: GeminiConversation,
    public readonly label: string
  ) {
    super(label, vscode.TreeItemCollapsibleState.None);
    this.setupItem();
  }

  private setupItem(): void {
    this.contextValue = 'conversation';
    this.tooltip = this.createTooltip();

    // Use a chat icon
    this.iconPath = new vscode.ThemeIcon('comment');

    // Set description with data status
    const dataStatus: string[] = [];
    if (this.conversation.dataLocations.conversations === '✓') {
      dataStatus.push('conv');
    }
    if (this.conversation.dataLocations.brain === '✓') {
      dataStatus.push('brain');
    }
    if (this.conversation.dataLocations.annotations === '✓') {
      dataStatus.push('ann');
    }
    if (this.conversation.dataLocations.browser_recordings === '✓') {
      dataStatus.push('rec');
    }

    this.description = dataStatus.length > 0 ? `[${dataStatus.join(', ')}]` : 'no data';

    // Command to open conversation
    this.command = {
      command: 'antigravity.openGeminiConversation',
      title: 'Open Conversation',
      arguments: [this.conversation]
    };
  }

  private createTooltip(): vscode.MarkdownString {
    const md = new vscode.MarkdownString();
    md.appendMarkdown(`**${this.conversation.title}**\n\n`);
    md.appendMarkdown(`**UUID:** \`${this.conversation.uuid}\`\n\n`);
    md.appendMarkdown(`**Data Locations:**\n`);
    md.appendMarkdown(`- Conversations: ${this.conversation.dataLocations.conversations}\n`);
    md.appendMarkdown(`- Brain: ${this.conversation.dataLocations.brain}\n`);
    md.appendMarkdown(`- Annotations: ${this.conversation.dataLocations.annotations}\n`);
    md.appendMarkdown(`- Browser Recordings: ${this.conversation.dataLocations.browser_recordings}\n`);

    if (this.conversation.metadata) {
      md.appendMarkdown(`\n**Metadata:**\n`);
      if (this.conversation.metadata.artifactType) {
        md.appendMarkdown(`- Type: ${this.conversation.metadata.artifactType}\n`);
      }
      if (this.conversation.metadata.updatedAt) {
        md.appendMarkdown(`- Updated: ${this.conversation.metadata.updatedAt}\n`);
      }
    }

    return md;
  }
}

/**
 * Tree data provider for Gemini conversations
 */
export class GeminiConversationTreeProvider implements vscode.TreeDataProvider<GeminiConversationTreeItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<GeminiConversationTreeItem | undefined | null | void> =
    new vscode.EventEmitter<GeminiConversationTreeItem | undefined | null | void>();

  readonly onDidChangeTreeData: vscode.Event<GeminiConversationTreeItem | undefined | null | void> =
    this._onDidChangeTreeData.event;

  private geminiDataService: GeminiDataService;
  private conversations: GeminiConversation[] = [];
  private autoRefreshInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.geminiDataService = GeminiDataService.getInstance();
    this.setupAutoRefresh();
    // Start loading conversations immediately but don't block
    this.loadConversations().catch(error => {
      console.error('[GeminiConversationTreeProvider] Constructor load failed:', error);
    });
  }

  private async loadConversations(): Promise<void> {
    try {
      console.log('[GeminiConversationTreeProvider] Loading conversations...');
      this.conversations = await this.geminiDataService.getConversations();
      // Sort by title for better readability
      this.conversations.sort((a, b) => a.title.localeCompare(b.title));
      console.log(`[GeminiConversationTreeProvider] Loaded ${this.conversations.length} conversations`);
      this._onDidChangeTreeData.fire();
    } catch (error) {
      console.error('[GeminiConversationTreeProvider] Error loading conversations:', error);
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

  getTreeItem(element: GeminiConversationTreeItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: GeminiConversationTreeItem): Promise<GeminiConversationTreeItem[]> {
    if (element) {
      return [];
    }

    // Return all conversations
    return this.conversations.map(conv => new GeminiConversationTreeItem(
      conv,
      conv.title
    ));
  }

  dispose(): void {
    if (this.autoRefreshInterval) {
      clearInterval(this.autoRefreshInterval);
    }
  }
}
