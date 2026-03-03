import * as vscode from 'vscode';
import { ConversationService } from '../services';
import { ConversationStatus, StorageStats } from '../models';

/**
 * Webview provider for statistics panel
 */
export class StatisticsViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'antigravity.statistics';

  private _view?: vscode.WebviewView;
  private conversationService: ConversationService;

  constructor(private readonly _extensionUri: vscode.Uri) {
    this.conversationService = ConversationService.getInstance();
  }

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ): void {
    this._view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this._extensionUri]
    };

    this.updateView();
  }

  public async updateView(): Promise<void> {
    if (!this._view) return;

    const stats = await this.conversationService.getStorageStats();
    this._view.webview.html = this.getHtmlContent(stats);
  }

  private getHtmlContent(stats: StorageStats): string {
    const statusColors: Record<ConversationStatus, string> = {
      [ConversationStatus.Hot]: '#ff6b6b',
      [ConversationStatus.Usually]: '#feca57',
      [ConversationStatus.Done]: '#5f6368',
      [ConversationStatus.QuickTime]: '#48dbfb'
    };

    const statusLabels: Record<ConversationStatus, string> = {
      [ConversationStatus.Hot]: 'Hot',
      [ConversationStatus.Usually]: 'Usually',
      [ConversationStatus.Done]: 'Done',
      [ConversationStatus.QuickTime]: 'QuickTime'
    };

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body {
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size);
      color: var(--vscode-foreground);
      padding: 10px;
      margin: 0;
    }
    .stat-card {
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-panel-border);
      border-radius: 6px;
      padding: 12px;
      margin-bottom: 10px;
    }
    .stat-title {
      font-size: 11px;
      text-transform: uppercase;
      color: var(--vscode-descriptionForeground);
      margin-bottom: 4px;
    }
    .stat-value {
      font-size: 24px;
      font-weight: 600;
    }
    .stat-row {
      display: flex;
      justify-content: space-between;
      margin-bottom: 8px;
    }
    .status-bar {
      display: flex;
      height: 8px;
      border-radius: 4px;
      overflow: hidden;
      margin-top: 12px;
    }
    .status-segment {
      height: 100%;
      transition: width 0.3s ease;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 8px;
    }
    .legend-item {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
    }
    .legend-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
    }
    .mini-stat {
      display: flex;
      justify-content: space-between;
      padding: 6px 0;
      border-bottom: 1px solid var(--vscode-panel-border);
    }
    .mini-stat:last-child {
      border-bottom: none;
    }
  </style>
</head>
<body>
  <div class="stat-card">
    <div class="stat-title">Total Conversations</div>
    <div class="stat-value">${stats.totalConversations}</div>
    <div class="status-bar">
      ${Object.values(ConversationStatus).map(status => {
        const count = stats.byStatus[status].count;
        const percent = stats.totalConversations > 0 
          ? (count / stats.totalConversations) * 100 
          : 0;
        return `<div class="status-segment" style="width: ${percent}%; background: ${statusColors[status]};"></div>`;
      }).join('')}
    </div>
    <div class="legend">
      ${Object.values(ConversationStatus).map(status => `
        <div class="legend-item">
          <div class="legend-dot" style="background: ${statusColors[status]};"></div>
          <span>${statusLabels[status]}: ${stats.byStatus[status].count}</span>
        </div>
      `).join('')}
    </div>
  </div>

  <div class="stat-card">
    <div class="stat-title">Total Tokens</div>
    <div class="stat-value">${this.formatNumber(stats.totalTokens)}</div>
  </div>

  <div class="stat-card">
    <div class="stat-title">Storage Used</div>
    <div class="stat-value">${this.formatSize(stats.totalFileSize)}</div>
    <div style="margin-top: 8px;">
      ${Object.values(ConversationStatus).map(status => `
        <div class="mini-stat">
          <span>${statusLabels[status]}</span>
          <span>${this.formatSize(stats.byStatus[status].fileSize)}</span>
        </div>
      `).join('')}
    </div>
  </div>

  ${stats.oldestConversation ? `
  <div class="stat-card">
    <div class="stat-title">Date Range</div>
    <div class="mini-stat">
      <span>Oldest</span>
      <span>${stats.oldestConversation.toLocaleDateString()}</span>
    </div>
    <div class="mini-stat">
      <span>Newest</span>
      <span>${stats.newestConversation?.toLocaleDateString() || 'N/A'}</span>
    </div>
  </div>
  ` : ''}
</body>
</html>`;
  }

  private formatNumber(num: number): string {
    if (num >= 1000000) {
      return `${(num / 1000000).toFixed(1)}M`;
    } else if (num >= 1000) {
      return `${(num / 1000).toFixed(1)}K`;
    }
    return num.toString();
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
