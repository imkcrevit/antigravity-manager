import * as vscode from 'vscode';
import { ConversationService } from './services';
import {
  ConversationTreeProvider,
  QuickActionsProvider,
  GeminiConversationTreeProvider,
  GeminiDataExplorerProvider,
  ConversationDetailsProvider
} from './providers';
import { registerCommands } from './commands';

let conversationTreeProvider: ConversationTreeProvider;
let geminiConversationTreeProvider: GeminiConversationTreeProvider;
let geminiDataExplorerProvider: GeminiDataExplorerProvider;
let conversationDetailsProvider: ConversationDetailsProvider;
let quickActionsProvider: QuickActionsProvider;

console.log('[Antigravity Manager] Extension module loading...');

/**
 * Extension activation
 */
export async function activate(context: vscode.ExtensionContext): Promise<void> {
  console.log('[Antigravity Manager] Activating extension...');
  try {
    console.log('Antigravity Conversation Manager is now active!');

    // Initialize services
    const conversationService = ConversationService.getInstance();
    await conversationService.initialize();

    // Create tree view providers
    conversationTreeProvider = new ConversationTreeProvider();
    geminiConversationTreeProvider = new GeminiConversationTreeProvider();
    geminiDataExplorerProvider = new GeminiDataExplorerProvider();
    conversationDetailsProvider = new ConversationDetailsProvider();
    quickActionsProvider = new QuickActionsProvider();

    console.log('[Antigravity Manager] All providers created successfully');

    // Register tree views
    // Projects view: project -> conversation -> data files
    const projectsTreeView = vscode.window.createTreeView('antigravity.projectsExplorer', {
      treeDataProvider: geminiDataExplorerProvider,
      showCollapseAll: true,
      canSelectMany: true
    });

    // 2. All Conversations View (GeminiConversationTreeProvider)
    // REMOVED: Duplicate with conversation detail, commented out
    // const conversationTreeView = vscode.window.createTreeView('antigravity.conversationExplorer', {
    //   treeDataProvider: geminiConversationTreeProvider, // Corrected: Use the flat list provider
    //   showCollapseAll: true,
    //   canSelectMany: true
    // });

    // 3. Conversation Details View
    const conversationDetailsTreeView = vscode.window.createTreeView('antigravity.conversationDetails', {
      treeDataProvider: conversationDetailsProvider,
      showCollapseAll: true,
      canSelectMany: false
    });

    // 4. Quick Actions View
    const quickActionsTreeView = vscode.window.createTreeView('antigravity.quickActions', {
      treeDataProvider: quickActionsProvider
    });

    // Register all commands
    registerCommands(context, conversationTreeProvider, geminiDataExplorerProvider, conversationDetailsProvider);

    // Add tree views to subscriptions
    context.subscriptions.push(projectsTreeView);
    // context.subscriptions.push(conversationTreeView); // REMOVED: Duplicate view
    context.subscriptions.push(conversationDetailsTreeView);
    context.subscriptions.push(quickActionsTreeView);
    context.subscriptions.push(geminiConversationTreeProvider);
    context.subscriptions.push(geminiDataExplorerProvider);
    context.subscriptions.push(conversationDetailsProvider);

    // Listen for configuration changes
    context.subscriptions.push(
      vscode.workspace.onDidChangeConfiguration(e => {
        if (e.affectsConfiguration('antigravity')) {
          conversationTreeProvider.refresh();
          quickActionsProvider.refresh();
        }
      })
    );

    // Show welcome message on first activation
    const hasShownWelcome = context.globalState.get<boolean>('hasShownWelcome');
    if (!hasShownWelcome) {
      showWelcomeMessage();
      context.globalState.update('hasShownWelcome', true);
    }

    // Initial refresh
    conversationTreeProvider.refresh();
    console.log('[Antigravity Manager] Activation successful');
  } catch (error) {
    console.error('[Antigravity Manager] Activation failed:', error);
    vscode.window.showErrorMessage(`Antigravity Manager failed to activate: ${error}`);
  }
}

/**
 * Extension deactivation
 */
export function deactivate(): void {
  console.log('Antigravity Conversation Manager is now deactivated');

  // Cleanup
  if (conversationTreeProvider) {
    conversationTreeProvider.dispose();
  }
  if (geminiConversationTreeProvider) {
    geminiConversationTreeProvider.dispose();
  }
  if (geminiDataExplorerProvider) {
    geminiDataExplorerProvider.dispose();
  }
  if (conversationDetailsProvider) {
    conversationDetailsProvider.dispose();
  }

  const conversationService = ConversationService.getInstance();
  conversationService.dispose();
}

/**
 * Show welcome message
 */
function showWelcomeMessage(): void {
  vscode.window.showInformationMessage(
    'Welcome to Antigravity Conversation Manager! Click the sidebar icon to get started.',
    'Open Dashboard',
    'Configure'
  ).then(selection => {
    if (selection === 'Open Dashboard') {
      vscode.commands.executeCommand('antigravity.openDashboard');
    } else if (selection === 'Configure') {
      vscode.commands.executeCommand('workbench.action.openSettings', 'antigravity');
    }
  });
}
