import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { GeminiDataService, GeminiConversation, ConversationDetails } from '../services/geminiDataService';
import { ConversationService, ProjectService } from '../services';
import { Conversation, ConversationStatus, ExportFormat, ExportOptions } from '../models';
import { ConversationTreeProvider } from '../providers';
import { GeminiDataExplorerItem, GeminiDataExplorerProvider } from '../providers/geminiDataExplorerProvider';
import { ConversationDetailsProvider } from '../providers/conversationDetailsProvider';

/**
 * Register all commands for the extension
 */
export function registerCommands(
  context: vscode.ExtensionContext,
  treeProvider: ConversationTreeProvider,
  geminiProvider: GeminiDataExplorerProvider,
  conversationDetailsProvider?: ConversationDetailsProvider
): void {
  const conversationService = ConversationService.getInstance();

  // Refresh conversations
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.refreshConversations', async () => {
      await conversationService.refresh();
      treeProvider.refresh();
      geminiProvider.refresh();
      vscode.window.showInformationMessage('Conversations refreshed');
    })
  );

  // Refresh Gemini Data only
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.refreshGeminiData', () => {
      geminiProvider.refresh();
    })
  );

  // Refresh Conversation Details
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.refreshConversationDetails', () => {
      if (conversationDetailsProvider) {
        conversationDetailsProvider.refresh();
        vscode.window.showInformationMessage('Conversation details refreshed');
      }
    })
  );

  // Open Conversation Details view
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.openConversationDetails', async () => {
      // Focus on the Conversation Details view
      await vscode.commands.executeCommand('antigravity.conversationDetails.focus');
    })
  );

  // Delete single conversation
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.deleteConversation', async (item: any) => {
      const conversation = item?.conversation as Conversation;
      if (!conversation) {
        vscode.window.showErrorMessage('No conversation selected');
        return;
      }

      const config = vscode.workspace.getConfiguration('antigravity');
      const confirm = config.get<boolean>('confirmBeforeDelete', true);

      if (confirm) {
        const result = await vscode.window.showWarningMessage(
          `Delete "${conversation.title}"?`,
          { modal: true },
          'Delete'
        );
        if (result !== 'Delete') return;
      }

      const deleteResult = await conversationService.deleteConversation(conversation.id);

      if (deleteResult.success) {
        vscode.window.showInformationMessage(
          `Deleted conversation. Freed ${formatSize(deleteResult.freedSpace)}`
        );
        treeProvider.refresh();
      } else {
        vscode.window.showErrorMessage(`Failed to delete: ${deleteResult.errors.join(', ')}`);
      }
    })
  );

  // Delete all Done conversations
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.deleteAllDone', async () => {
      const stats = await conversationService.getStorageStats();
      const count = stats.byStatus[ConversationStatus.Done].count;

      if (count === 0) {
        vscode.window.showInformationMessage('No Done conversations to delete');
        return;
      }

      const result = await vscode.window.showWarningMessage(
        `Delete ${count} Done conversations? This will free ${formatSize(stats.byStatus[ConversationStatus.Done].fileSize)}`,
        { modal: true },
        'Delete All'
      );

      if (result !== 'Delete All') return;

      const deleteResult = await conversationService.deleteByStatus(ConversationStatus.Done);

      vscode.window.showInformationMessage(
        `Deleted ${deleteResult.deletedCount} conversations. Freed ${formatSize(deleteResult.freedSpace)}`
      );
      treeProvider.refresh();
    })
  );

  // Delete all QuickTime conversations
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.deleteAllQuickTime', async () => {
      const stats = await conversationService.getStorageStats();
      const count = stats.byStatus[ConversationStatus.QuickTime].count;

      if (count === 0) {
        vscode.window.showInformationMessage('No QuickTime conversations to delete');
        return;
      }

      const result = await vscode.window.showWarningMessage(
        `Delete ${count} QuickTime conversations? This will free ${formatSize(stats.byStatus[ConversationStatus.QuickTime].fileSize)}`,
        { modal: true },
        'Delete All'
      );

      if (result !== 'Delete All') return;

      const deleteResult = await conversationService.deleteByStatus(ConversationStatus.QuickTime);

      vscode.window.showInformationMessage(
        `Deleted ${deleteResult.deletedCount} conversations. Freed ${formatSize(deleteResult.freedSpace)}`
      );
      treeProvider.refresh();
    })
  );

  // Open conversation details
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.openConversation', async (conversation: Conversation) => {
      if (!conversation) return;

      const panel = vscode.window.createWebviewPanel(
        'conversationDetail',
        conversation.title,
        vscode.ViewColumn.One,
        {
          enableScripts: true
        }
      );

      panel.webview.html = getConversationDetailHtml(conversation);
    })
  );



  // Open dashboard
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.openDashboard', async () => {
      const panel = vscode.window.createWebviewPanel(
        'antigravityDashboard',
        'Antigravity Dashboard',
        vscode.ViewColumn.One,
        {
          enableScripts: true,
          retainContextWhenHidden: true,
          enableCommandUris: true
        }
      );

      const geminiService = GeminiDataService.getInstance();
      const projectService = ProjectService.getInstance();
      // Always force refresh to get latest conversations
      let conversations: GeminiConversation[] = await geminiService.getConversations(true);
      let projects = projectService.getAllProjects();
      console.log(`[Dashboard] Loaded ${conversations.length} conversations and ${projects.length} projects`);

      // Cleanup orphaned custom titles (titles for deleted conversations)
      const existingUuids = new Set(conversations.map(c => c.uuid));
      const removed = projectService.cleanupOrphanedTitles(existingUuids);
      if (removed > 0) {
        console.log(`[Dashboard] Cleaned up ${removed} orphaned custom titles`);
      }

      // Auto-assign unassigned conversations to Uncategorized project
      let uncategorizedProject = projects.find(p => p.id === 'proj-uncategorized');
      if (uncategorizedProject) {
        const assignedConvIds = new Set<string>();
        projects.forEach(p => p.conversationIds.forEach(id => assignedConvIds.add(id)));

        console.log(`[Dashboard] Assigned conversations: ${assignedConvIds.size} out of ${conversations.length}`);

        const unassignedConvs = conversations.filter((c: GeminiConversation) => !assignedConvIds.has(c.uuid));
        if (unassignedConvs.length > 0) {
          console.log(`[Dashboard] Found ${unassignedConvs.length} unassigned conversations, auto-assigning to Uncategorized...`);
          unassignedConvs.forEach((c: GeminiConversation) => {
            console.log(`  - Assigning ${c.uuid.substring(0, 8)}: ${c.title}`);
            projectService.addConversationToProject(c.uuid, 'proj-uncategorized');
          });

          // Reload projects after auto-assignment to get updated data
          projects = projectService.getAllProjects();
          uncategorizedProject = projects.find(p => p.id === 'proj-uncategorized');
          console.log(`[Dashboard] After auto-assignment, Uncategorized has ${uncategorizedProject?.conversationIds.length || 0} conversations`);
        } else {
          console.log(`[Dashboard] All conversations are assigned to projects`);
        }
      } else {
        console.warn(`[Dashboard] WARNING: Uncategorized project not found!`);
      }

      // Apply custom titles
      conversations = conversations.map(c => {
        const customTitle = projectService.getConversationTitle(c.uuid);
        return customTitle ? { ...c, title: customTitle } : c;
      });

      // Debug: Log conversation details
      console.log(`[Dashboard] Total conversations loaded: ${conversations.length}`);
      console.log(`[Dashboard] Checking for specific UUID: 31a0ea88-4ec1-4bd4-9b31-ecb4f416c6f0`);
      const targetConv = conversations.find(c => c.uuid === '31a0ea88-4ec1-4bd4-9b31-ecb4f416c6f0');
      if (targetConv) {
        console.log(`[Dashboard] ✓ Found target conversation:`, {
          uuid: targetConv.uuid,
          title: targetConv.title,
          updatedAt: targetConv.updatedAt,
          fileSize: targetConv.fileSize
        });
      } else {
        console.log(`[Dashboard] ✗ Target conversation NOT found in loaded data`);
      }

      // Debug: Log projects and their conversation counts
      projects.forEach(p => {
        console.log(`[Dashboard] Project "${p.name}": ${p.conversationIds.length} conversations`);
        if (p.id === 'proj-uncategorized' && p.conversationIds.includes('31a0ea88-4ec1-4bd4-9b31-ecb4f416c6f0')) {
          console.log(`  ✓ Contains target conversation`);
        }
      });

      const storageBreakdown = geminiService.getStorageBreakdown();
      panel.webview.html = getDashboardHtml(conversations, geminiService.getBasePath(), projects, storageBreakdown);

      // Handle messages from webview
      panel.webview.onDidReceiveMessage(async (message: any) => {
        // Handle debug logs from webview
        if (message.command === 'debugLog') {
          console.log('[Dashboard Webview]', ...message.args);
          return;
        }
        console.log('[Dashboard Backend] Received message:', message.command, message);
        switch (message.command) {
          case 'refresh': {
            console.log('[Dashboard] Refreshing data...');
            conversations = await geminiService.getConversations(true);
            projects = projectService.getAllProjects();
            console.log(`[Dashboard] Refreshed: ${conversations.length} conversations, ${projects.length} projects`);

            // Auto-assign unassigned conversations to Uncategorized
            let uncategorizedProject = projects.find(p => p.id === 'proj-uncategorized');
            if (uncategorizedProject) {
              const assignedConvIds = new Set<string>();
              projects.forEach(p => p.conversationIds.forEach(id => assignedConvIds.add(id)));

              console.log(`[Dashboard Refresh] Assigned conversations: ${assignedConvIds.size} out of ${conversations.length}`);

              const unassignedConvs = conversations.filter((c: GeminiConversation) => !assignedConvIds.has(c.uuid));
              if (unassignedConvs.length > 0) {
                console.log(`[Dashboard Refresh] Found ${unassignedConvs.length} unassigned conversations, auto-assigning to Uncategorized...`);
                unassignedConvs.forEach((c: GeminiConversation) => {
                  console.log(`  - Assigning ${c.uuid.substring(0, 8)}: ${c.title}`);
                  projectService.addConversationToProject(c.uuid, 'proj-uncategorized');
                });

                // Reload projects after auto-assignment
                projects = projectService.getAllProjects();
                uncategorizedProject = projects.find(p => p.id === 'proj-uncategorized');
                console.log(`[Dashboard Refresh] After auto-assignment, Uncategorized has ${uncategorizedProject?.conversationIds.length || 0} conversations`);
              } else {
                console.log(`[Dashboard Refresh] All conversations are assigned to projects`);
              }
            } else {
              console.warn(`[Dashboard Refresh] WARNING: Uncategorized project not found!`);
            }

            // Apply custom titles
            conversations = conversations.map(c => {
              const customTitle = projectService.getConversationTitle(c.uuid);
              return customTitle ? { ...c, title: customTitle } : c;
            });

            panel.webview.html = getDashboardHtml(conversations, geminiService.getBasePath(), projects, geminiService.getStorageBreakdown());
            break;
          }
          case 'bulkDeleteGemini': {
            vscode.commands.executeCommand('antigravity.bulkDeleteGemini');
            break;
          }
          case 'copyPath': {
            if (message.path) {
              await vscode.env.clipboard.writeText(message.path);
              vscode.window.showInformationMessage(`Copied to clipboard: ${message.path}`);
            }
            break;
          }
          case 'requestConversationAction': {
            const uuid = message.uuid;
            if (!uuid) return;

            let actionId = message.action;

            if (!actionId) {
              const action = await vscode.window.showQuickPick(
                [
                  { label: '$(move) Move to Project', id: 'move' },
                  { label: '$(edit) Rename', id: 'rename' },
                  { label: '$(trash) Delete', id: 'delete' }
                ],
                { placeHolder: 'Select action' }
              );
              if (!action) return;
              actionId = action.id;
            }

            const projectService = ProjectService.getInstance();
            const geminiService = GeminiDataService.getInstance();

            if (actionId === 'move') {
              const projects = projectService.getAllProjects();
              const items = projects.map(p => ({
                label: p.icon + ' ' + p.name,
                description: p.description,
                id: p.id
              }));

              const selected = await vscode.window.showQuickPick(items, {
                placeHolder: 'Select target project'
              });

              if (selected) {
                projectService.addConversationToProject(uuid, selected.id);
                // Refresh both sidebar views
                await vscode.commands.executeCommand('antigravity.refreshConversations');
              }
            } else if (actionId === 'rename') {
              const currentTitle = projectService.getConversationTitle(uuid) ||
                conversations.find(c => c.uuid === uuid)?.title || '';
              const newTitle = await vscode.window.showInputBox({
                prompt: 'Enter new title',
                value: currentTitle
              });

              if (newTitle) {
                projectService.setConversationTitle(uuid, newTitle);
                // Refresh both sidebar views
                await vscode.commands.executeCommand('antigravity.refreshConversations');
              }
            } else if (actionId === 'delete') {
              const confirmed = await vscode.window.showWarningMessage(
                'Delete this conversation permanently?',
                { modal: true },
                'Delete'
              );

              if (confirmed === 'Delete') {
                // Delete logic (inline for now, matching bulkDeleteGemini)
                try {
                  const convPath = geminiService.getConversationPath(uuid);
                  const brainPath = geminiService.getBrainPath(uuid);
                  const annPath = path.join(os.homedir(), '.gemini/antigravity/annotations', `${uuid}.pbtxt`);
                  const recPath = path.join(os.homedir(), '.gemini/antigravity/browser_recordings', uuid);

                  if (fs.existsSync(convPath)) fs.unlinkSync(convPath);
                  if (fs.existsSync(brainPath)) fs.rmSync(brainPath, { recursive: true });
                  if (fs.existsSync(annPath)) fs.unlinkSync(annPath);
                  if (fs.existsSync(recPath)) fs.rmSync(recPath, { recursive: true });

                  // Remove from project if assigned
                  projectService.removeConversationFromProject(uuid);
                  // Remove custom title if exists
                  projectService.removeConversationTitle(uuid);

                  // Refresh both sidebar views
                  await vscode.commands.executeCommand('antigravity.refreshConversations');
                  vscode.window.showInformationMessage('Conversation deleted');
                } catch (e) {
                  vscode.window.showErrorMessage(`Failed to delete: ${e}`);
                }
              }
            }

            // Always refresh dashboard after action if needed (or just let commands handle it? no, Dashboard needs re-render)
            // But executeCommand('refreshGeminiData') only refreshes Sidebar.
            // We must update Dashboard view manually here.

            conversations = await geminiService.getConversations(true);
            projects = projectService.getAllProjects();
            conversations = conversations.map(c => {
              const customTitle = projectService.getConversationTitle(c.uuid);
              return customTitle ? { ...c, title: customTitle } : c;
            });
            panel.webview.html = getDashboardHtml(conversations, geminiService.getBasePath(), projects, geminiService.getStorageBreakdown());

            break;
          }
          case 'openExplorer': {
            if (message.path) {
              const uri = vscode.Uri.file(message.path);
              vscode.env.openExternal(uri);
            }
            break;
          }
          case 'requestCreateProject': {
            console.log('[Dashboard Backend] Creating new project...');
            try {
              const name = await vscode.window.showInputBox({
                prompt: 'Enter project name',
                placeHolder: 'My Project'
              });
              console.log('[Dashboard Backend] Project name:', name);
              if (!name) {
                console.log('[Dashboard Backend] Project creation cancelled (no name)');
                break;
              }

              const icon = await vscode.window.showInputBox({
                prompt: 'Enter project icon (emoji)',
                placeHolder: '📁',
                value: '📁'
              });
              console.log('[Dashboard Backend] Project icon:', icon);

              const color = await vscode.window.showInputBox({
                prompt: 'Enter project color (hex)',
                placeHolder: '#4A90E2',
                value: '#4A90E2'
              });
              console.log('[Dashboard Backend] Project color:', color);

              const newProject = projectService.createProject({
                name,
                icon: icon || '📁',
                color: color || '#4A90E2'
              });
              console.log('[Dashboard Backend] Project created:', newProject);

              // Refresh sidebar
              await vscode.commands.executeCommand('antigravity.refreshConversations');

              projects = projectService.getAllProjects();
              console.log('[Dashboard Backend] Total projects:', projects.length);

              panel.webview.html = getDashboardHtml(conversations, geminiService.getBasePath(), projects, geminiService.getStorageBreakdown());
              vscode.window.showInformationMessage(`Project "${name}" created successfully`);
            } catch (error) {
              console.error('[Dashboard Backend] Error creating project:', error);
              vscode.window.showErrorMessage(`Failed to create project: ${error}`);
            }
            break;
          }
          case 'moveConversation': {
            projectService.addConversationToProject(message.conversationId, message.targetProjectId);
            // Refresh sidebar
            await vscode.commands.executeCommand('antigravity.refreshConversations');
            projects = projectService.getAllProjects();
            panel.webview.html = getDashboardHtml(conversations, geminiService.getBasePath(), projects, geminiService.getStorageBreakdown());
            break;
          }
          case 'requestProjectAction': {
            const { id, action } = message;
            const projectService = ProjectService.getInstance();
            const geminiService = GeminiDataService.getInstance();

            if (action === 'rename') {
              const proj = projectService.getProject(id);
              if (proj) {
                const newName = await vscode.window.showInputBox({
                  prompt: 'Rename Project',
                  value: proj.name
                });
                if (newName) {
                  projectService.updateProject(id, { name: newName });
                }
              }
            } else if (action === 'delete') {
              const confirm = await vscode.window.showWarningMessage(
                'Delete this project? Conversations will be moved to Uncategorized.',
                { modal: true },
                'Delete'
              );
              if (confirm === 'Delete') {
                projectService.deleteProject(id);
              }
            } else if (action === 'moveUp' || action === 'moveDown') {
              const allProjs = projectService.getAllProjects();
              const index = allProjs.findIndex(p => p.id === id);
              if (index !== -1) {
                const newIndex = action === 'moveUp' ? index - 1 : index + 1;
                if (newIndex >= 0 && newIndex < allProjs.length) {
                  // Swap
                  const temp = allProjs[index];
                  allProjs[index] = allProjs[newIndex];
                  allProjs[newIndex] = temp;
                  projectService.reorderProjects(allProjs.map(p => p.id));
                }
              }
            }

            // Refresh sidebar
            await vscode.commands.executeCommand('antigravity.refreshConversations');

            projects = projectService.getAllProjects();
            panel.webview.html = getDashboardHtml(conversations, geminiService.getBasePath(), projects, geminiService.getStorageBreakdown());
            break;
          }
          case 'requestRemoveConversation': {
            const confirmed = await vscode.window.showWarningMessage(
              'Remove this conversation from its project?',
              { modal: true },
              'Remove'
            );
            if (confirmed === 'Remove') {
              projectService.removeConversationFromProject(message.conversationId);
              // Refresh sidebar
              await vscode.commands.executeCommand('antigravity.refreshConversations');
              projects = projectService.getAllProjects();
              panel.webview.html = getDashboardHtml(conversations, geminiService.getBasePath(), projects, geminiService.getStorageBreakdown());
              vscode.window.showInformationMessage('Conversation removed from project');
            }
            break;
          }
          case 'reorderProjects': {
            projectService.reorderProjects(message.projectOrder);
            // Refresh sidebar
            await vscode.commands.executeCommand('antigravity.refreshConversations');
            projects = projectService.getAllProjects();
            panel.webview.html = getDashboardHtml(conversations, geminiService.getBasePath(), projects, geminiService.getStorageBreakdown());
            break;
          }
        }
      });
    })
  );

  // Show file path for Gemini resources
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.openFilePath', async (filePath: string) => {
      if (!filePath) {
        vscode.window.showErrorMessage('No file path available');
        return;
      }

      const result = await vscode.window.showInformationMessage(
        `File location:\n${filePath}`,
        'Copy Path',
        'Open Folder'
      );

      if (result === 'Copy Path') {
        await vscode.env.clipboard.writeText(filePath);
        vscode.window.showInformationMessage('Path copied to clipboard');
      } else if (result === 'Open Folder') {
        const folderPath = path.dirname(filePath);
        vscode.env.openExternal(vscode.Uri.file(folderPath));
      }
    })
  );

  // Open Gemini-related file directly in editor (text/image)
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.openFileInEditor', async (filePath: string) => {
      if (!filePath) {
        vscode.window.showErrorMessage('No file path provided');
        return;
      }

      try {
        if (!fs.existsSync(filePath)) {
          vscode.window.showErrorMessage(`File not found: ${filePath}`);
          return;
        }

        const uri = vscode.Uri.file(filePath);
        const document = await vscode.workspace.openTextDocument(uri);
        await vscode.window.showTextDocument(document, {
          preview: false,
          preserveFocus: false
        });
      } catch (error) {
        vscode.window.showErrorMessage(`Failed to open file: ${error}`);
      }
    })
  );

  // Show file info for binary/unknown files
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.showFileInfo', async (filePath: string) => {
      if (!filePath) {
        vscode.window.showErrorMessage('No file path provided');
        return;
      }

      try {
        if (!fs.existsSync(filePath)) {
          vscode.window.showErrorMessage(`File not found: ${filePath}`);
          return;
        }

        const stats = fs.statSync(filePath);
        const fileName = path.basename(filePath);
        const size = formatSize(stats.size);
        const modified = stats.mtime.toLocaleString();

        const action = await vscode.window.showInformationMessage(
          `📦 ${fileName}\n\nSize: ${size}\nModified: ${modified}\n\nPath: ${filePath}`,
          { modal: true },
          'Copy Path',
          'Open Folder',
          'Open as Text'
        );

        if (action === 'Copy Path') {
          await vscode.env.clipboard.writeText(filePath);
          vscode.window.showInformationMessage('Path copied to clipboard');
        } else if (action === 'Open Folder') {
          const folderPath = path.dirname(filePath);
          vscode.env.openExternal(vscode.Uri.file(folderPath));
        } else if (action === 'Open as Text') {
          const uri = vscode.Uri.file(filePath);
          const document = await vscode.workspace.openTextDocument(uri);
          await vscode.window.showTextDocument(document, {
            preview: false,
            preserveFocus: false
          });
        }
      } catch (error) {
        vscode.window.showErrorMessage(`Failed to show file info: ${error}`);
      }
    })
  );

  // Cleanup storage
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.cleanupStorage', async () => {
      const stats = await conversationService.getStorageStats();

      const options = [
        {
          label: '$(trash) Delete Done conversations',
          description: `${stats.byStatus[ConversationStatus.Done].count} items, ${formatSize(stats.byStatus[ConversationStatus.Done].fileSize)}`,
          status: ConversationStatus.Done
        },
        {
          label: '$(close-all) Delete QuickTime conversations',
          description: `${stats.byStatus[ConversationStatus.QuickTime].count} items, ${formatSize(stats.byStatus[ConversationStatus.QuickTime].fileSize)}`,
          status: ConversationStatus.QuickTime
        },
        {
          label: '$(trash) Delete both Done and QuickTime',
          description: 'Maximum cleanup',
          status: 'both' as const
        }
      ];

      const selected = await vscode.window.showQuickPick(options, {
        placeHolder: 'Select cleanup option'
      });

      if (!selected) return;

      const confirm = await vscode.window.showWarningMessage(
        `Are you sure you want to proceed with cleanup?`,
        { modal: true },
        'Proceed'
      );

      if (confirm !== 'Proceed') return;

      let result;
      if (selected.status === 'both') {
        const result1 = await conversationService.deleteByStatus(ConversationStatus.Done);
        const result2 = await conversationService.deleteByStatus(ConversationStatus.QuickTime);
        result = {
          deletedCount: result1.deletedCount + result2.deletedCount,
          freedSpace: result1.freedSpace + result2.freedSpace
        };
      } else {
        result = await conversationService.deleteByStatus(selected.status);
      }

      vscode.window.showInformationMessage(
        `Cleanup complete! Deleted ${result.deletedCount} conversations, freed ${formatSize(result.freedSpace)}`
      );
      treeProvider.refresh();
    })
  );



  // Bulk delete
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.bulkDelete', async () => {
      const conversations = await conversationService.getAllConversations();

      const items = conversations.map(c => ({
        label: c.title,
        description: `${c.totalTurns} turns • ${formatSize(c.fileSize)}`,
        picked: false,
        id: c.id
      }));

      const selected = await vscode.window.showQuickPick(items, {
        placeHolder: 'Select conversations to delete',
        canPickMany: true
      });

      if (!selected || selected.length === 0) return;

      const confirm = await vscode.window.showWarningMessage(
        `Delete ${selected.length} conversations?`,
        { modal: true },
        'Delete'
      );

      if (confirm !== 'Delete') return;

      const result = await conversationService.bulkDelete(selected.map(s => s.id));

      vscode.window.showInformationMessage(
        `Deleted ${result.deletedCount} conversations. Freed ${formatSize(result.freedSpace)}`
      );
      treeProvider.refresh();
    })
  );

  // Open Gemini conversation with rich detail view
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.openGeminiConversation', async (conversation: any) => {
      if (!conversation?.uuid) return;

      const geminiService = GeminiDataService.getInstance();

      const panel = vscode.window.createWebviewPanel(
        'geminiConversationDetail',
        `📋 ${conversation.title || conversation.uuid}`,
        vscode.ViewColumn.One,
        {
          enableScripts: true,
          retainContextWhenHidden: true
        }
      );

      // Show loading state
      panel.webview.html = getLoadingHtml(conversation.title || conversation.uuid);

      // Load detailed data
      const details = await geminiService.getConversationDetails(conversation.uuid);

      // Render full detail view
      panel.webview.html = getGeminiConversationDetailHtml(conversation, details);

      // Handle messages from webview
      panel.webview.onDidReceiveMessage(async (message: any) => {
        switch (message.command) {
          case 'copyUuid':
            await vscode.env.clipboard.writeText(conversation.uuid);
            vscode.window.showInformationMessage(`UUID copied: ${conversation.uuid}`);
            break;
          case 'copyPath':
            if (message.path) {
              await vscode.env.clipboard.writeText(message.path);
              vscode.window.showInformationMessage(`Path copied`);
            }
            break;
          case 'openFolder':
            if (message.path) {
              vscode.env.openExternal(vscode.Uri.file(message.path));
            }
            break;
          case 'openFile':
            if (message.path && fs.existsSync(message.path)) {
              try {
                const uri = vscode.Uri.file(message.path);
                const doc = await vscode.workspace.openTextDocument(uri);
                await vscode.window.showTextDocument(doc, { preview: false });
              } catch (e) {
                vscode.window.showErrorMessage(`Cannot open file: ${e}`);
              }
            }
            break;
          case 'openInAntigravity':
            // Open the conversation file location - user can then interact from there
            if (details.conversationFileExists) {
              vscode.env.openExternal(vscode.Uri.file(path.dirname(details.conversationFilePath)));
            } else if (details.brainExists) {
              vscode.env.openExternal(vscode.Uri.file(details.brainPath));
            }
            break;
        }
      });
    })
  );

  // Bulk delete Gemini conversations
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.bulkDeleteGemini', async () => {
      const { GeminiDataService } = require('../services/geminiDataService');
      const os = require('os');
      const fs = require('fs');
      const path = require('path');

      const geminiService = GeminiDataService.getInstance();
      const projectService = ProjectService.getInstance();
      const conversations = await geminiService.getConversations();

      if (conversations.length === 0) {
        vscode.window.showInformationMessage('No conversations found');
        return;
      }

      const items = conversations.map((c: any) => ({
        label: c.title,
        description: `${c.uuid.substring(0, 8)}... [${Object.entries(c.dataLocations).filter(([_, v]) => v === '✓').map(([k]) => k).join(', ')}]`,
        picked: false,
        uuid: c.uuid
      }));

      const selected = await vscode.window.showQuickPick(items, {
        placeHolder: 'Select conversations to delete (check multiple)',
        canPickMany: true,
        ignoreFocusOut: true
      });

      if (!selected || selected.length === 0) return;

      const confirm = await vscode.window.showWarningMessage(
        `Delete ${selected.length} conversations and all related data?`,
        { modal: true },
        'Delete'
      );

      if (confirm !== 'Delete') return;

      let deleted = 0;
      let errors: string[] = [];

      for (const item of selected as any[]) {
        try {
          const convPath = geminiService.getConversationPath(item.uuid);
          const brainPath = geminiService.getBrainPath(item.uuid);
          // Assuming simple paths for others if services doesn't expose them, or use service methods if available?
          // Fallback to hardcoded paths for now to match previous logic safely.
          const annPath = path.join(os.homedir(), '.gemini/antigravity/annotations', `${item.uuid}.pbtxt`);
          const recPath = path.join(os.homedir(), '.gemini/antigravity/browser_recordings', item.uuid);

          if (fs.existsSync(convPath)) fs.unlinkSync(convPath);
          if (fs.existsSync(brainPath)) fs.rmSync(brainPath, { recursive: true });
          if (fs.existsSync(annPath)) fs.unlinkSync(annPath);
          if (fs.existsSync(recPath)) fs.rmSync(recPath, { recursive: true });

          // Remove from project and custom title
          projectService.removeConversationFromProject(item.uuid);
          projectService.removeConversationTitle(item.uuid);

          deleted++;
        } catch (error) {
          errors.push(item.label);
        }
      }

      vscode.window.showInformationMessage(
        `Deleted ${deleted}/${selected.length} conversations` + (errors.length > 0 ? `. Errors: ${errors.join(', ')}` : '')
      );

      // Refresh
      vscode.commands.executeCommand('antigravity.refreshGeminiData');
    })
  );

  // Rename conversation
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.renameConversation', async (item: GeminiDataExplorerItem) => {
      if (!item || !item.conversation) return;

      const newTitle = await vscode.window.showInputBox({
        prompt: 'Enter new title for conversation',
        value: item.conversation.title
      });

      if (newTitle) {
        const projectService = ProjectService.getInstance();
        projectService.setConversationTitle(item.conversation.uuid, newTitle);
        // Trigger refresh
        vscode.commands.executeCommand('antigravity.refreshGeminiData');

        // Also refresh Sidebar explicitly if needed?
        // refreshGeminiData refreshes sidebar usually (it's the sidebar refresh command).
      }
    })
  );

  // Create new project
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.createProject', async () => {
      const projectService = ProjectService.getInstance();

      const name = await vscode.window.showInputBox({
        prompt: 'Enter project name',
        placeHolder: 'e.g., Frontend Development',
        validateInput: (value) => {
          if (!value || value.trim().length === 0) {
            return 'Project name cannot be empty';
          }
          return null;
        }
      });

      if (!name) return;

      const icon = await vscode.window.showInputBox({
        prompt: 'Enter project icon (emoji)',
        placeHolder: '📁',
        value: '📁'
      });

      const color = await vscode.window.showInputBox({
        prompt: 'Enter project color (hex)',
        placeHolder: '#4A90E2',
        value: '#4A90E2'
      });

      const description = await vscode.window.showInputBox({
        prompt: 'Enter project description (optional)',
        placeHolder: 'Project description...'
      });

      const project = projectService.createProject({
        name: name.trim(),
        icon: icon || '📁',
        color: color || '#4A90E2',
        description: description || undefined
      });

      vscode.window.showInformationMessage(`Project "${project.name}" created successfully`);
      geminiProvider.refresh();
    })
  );

  // Edit project
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.editProject', async (item: GeminiDataExplorerItem) => {
      if (!item || !item.project) return;

      const projectService = ProjectService.getInstance();
      const project = item.project;

      const name = await vscode.window.showInputBox({
        prompt: 'Enter new project name',
        value: project.name,
        validateInput: (value) => {
          if (!value || value.trim().length === 0) {
            return 'Project name cannot be empty';
          }
          return null;
        }
      });

      if (!name) return;

      const icon = await vscode.window.showInputBox({
        prompt: 'Enter project icon (emoji)',
        value: project.icon || '📁'
      });

      const color = await vscode.window.showInputBox({
        prompt: 'Enter project color (hex)',
        value: project.color || '#4A90E2'
      });

      const description = await vscode.window.showInputBox({
        prompt: 'Enter project description',
        value: project.description || ''
      });

      projectService.updateProject(project.id, {
        name: name.trim(),
        icon: icon || project.icon,
        color: color || project.color,
        description: description || undefined
      });

      vscode.window.showInformationMessage(`Project "${name}" updated successfully`);
      geminiProvider.refresh();
    })
  );

  // Delete project
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.deleteProject', async (item: GeminiDataExplorerItem) => {
      if (!item || !item.project) return;

      const projectService = ProjectService.getInstance();
      const project = item.project;

      // Prevent deleting Uncategorized project
      if (project.id === 'proj-uncategorized') {
        vscode.window.showWarningMessage('Cannot delete the Uncategorized project');
        return;
      }

      const confirm = await vscode.window.showWarningMessage(
        `Delete project "${project.name}"?\n\nConversations will be moved to Uncategorized.`,
        { modal: true },
        'Delete',
        'Cancel'
      );

      if (confirm !== 'Delete') return;

      projectService.deleteProject(project.id);
      vscode.window.showInformationMessage(`Project "${project.name}" deleted`);
      geminiProvider.refresh();
    })
  );

  // Remove conversation from project
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.removeFromProject', async (item: GeminiDataExplorerItem) => {
      if (!item || !item.conversation) return;

      const projectService = ProjectService.getInstance();
      const convUuid = item.conversation.uuid;
      const currentProject = projectService.getProjectForConversation(convUuid);

      if (!currentProject) {
        vscode.window.showInformationMessage('This conversation is not in any project');
        return;
      }

      const confirm = await vscode.window.showWarningMessage(
        `Remove "${item.conversation.title}" from project "${currentProject.name}"?`,
        'Remove',
        'Cancel'
      );

      if (confirm !== 'Remove') return;

      projectService.removeConversationFromProject(convUuid);
      vscode.window.showInformationMessage('Conversation removed from project');
      geminiProvider.refresh();
    })
  );

  // Move conversation to project (Sidebar context menu)
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.moveConversationToProject', async (item: GeminiDataExplorerItem) => {
      if (!item || !item.conversation) return;

      const projectService = ProjectService.getInstance();
      const projects = projectService.getAllProjects();

      const items = projects.map(p => ({
        label: p.icon + ' ' + p.name,
        description: p.description,
        id: p.id
      }));

      const selected = await vscode.window.showQuickPick(items, {
        placeHolder: 'Select target project'
      });

      if (selected) {
        projectService.addConversationToProject(item.conversation.uuid, selected.id);
        vscode.commands.executeCommand('antigravity.refreshConversations');
        vscode.commands.executeCommand('antigravity.refreshGeminiData');
      }
    })
  );

  // Diagnose conversation titles
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.diagnoseTitles', async () => {
      const geminiDataService = GeminiDataService.getInstance();

      await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: "Diagnosing conversation titles...",
        cancellable: false
      }, async () => {
        const result = await geminiDataService.diagnoseTitles();

        // Create diagnostic report
        const report = [
          `📊 Title Diagnosis Report`,
          ``,
          `Total Conversations: ${result.total}`,
          `  ✅ With Metadata Title: ${result.withMetadataTitle} (${((result.withMetadataTitle / result.total) * 100).toFixed(1)}%)`,
          `  💾 With Cached Title: ${result.withCachedTitle} (${((result.withCachedTitle / result.total) * 100).toFixed(1)}%)`,
          `  ⚠️  UUID Only: ${result.withUuidOnly} (${((result.withUuidOnly / result.total) * 100).toFixed(1)}%)`,
          ``,
        ];

        if (result.oldestWithoutTitle) {
          const date = new Date(result.oldestWithoutTitle.updatedAt);
          report.push(`Oldest conversation without title:`);
          report.push(`  UUID: ${result.oldestWithoutTitle.uuid}`);
          report.push(`  Date: ${date.toLocaleString()}`);
          report.push(``);
        }

        // Show top 10 oldest conversations without proper title
        const oldestWithoutTitle = result.conversations
          .filter(c => c.titleSource === 'uuid' && c.hasConversation)
          .slice(0, 10);

        if (oldestWithoutTitle.length > 0) {
          report.push(`Top ${oldestWithoutTitle.length} oldest conversations without proper title:`);
          oldestWithoutTitle.forEach((c, i) => {
            const date = new Date(c.updatedAt);
            report.push(`  ${i + 1}. ${c.uuid.substring(0, 8)} - ${date.toLocaleDateString()} (Brain: ${c.hasBrain ? 'Yes' : 'No'})`);
          });
        }

        // Show in output channel
        const outputChannel = vscode.window.createOutputChannel('Antigravity Title Diagnosis');
        outputChannel.clear();
        outputChannel.appendLine(report.join('\n'));
        outputChannel.show();

        vscode.window.showInformationMessage(
          `Title diagnosis complete: ${result.withUuidOnly} of ${result.total} conversations lack proper titles`,
          'View Report'
        ).then(selection => {
          if (selection === 'View Report') {
            outputChannel.show();
          }
        });
      });
    })
  );

  // No-op command for separators
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.noop', () => { })
  );
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  } else if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${bytes} B`;
}

function formatDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

function getConversationDetailHtml(conversation: Conversation): string {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body {
      font-family: var(--vscode-font-family);
      padding: 20px;
      color: var(--vscode-foreground);
      background: var(--vscode-editor-background);
    }
    .header {
      border-bottom: 1px solid var(--vscode-panel-border);
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    h1 { margin: 0 0 8px 0; }
    .meta {
      display: flex;
      gap: 20px;
      color: var(--vscode-descriptionForeground);
      font-size: 12px;
    }
    .turn {
      margin-bottom: 24px;
      border-left: 3px solid var(--vscode-panel-border);
      padding-left: 16px;
    }
    .turn-header {
      font-weight: 600;
      margin-bottom: 8px;
      color: var(--vscode-textLink-foreground);
    }
    .user-msg { background: var(--vscode-textBlockQuote-background); padding: 12px; border-radius: 6px; margin-bottom: 12px; }
    .assistant-msg { background: var(--vscode-editor-inactiveSelectionBackground); padding: 12px; border-radius: 6px; }
    .content { white-space: pre-wrap; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(conversation.title || conversation.id || 'Untitled')}</h1>
    <div class="meta">
      <span>📊 ${conversation.totalTurns || 0} turns</span>
      <span>🔤 ${(conversation.totalTokens || 0).toLocaleString()} tokens</span>
      <span>📅 ${conversation.createdAt ? conversation.createdAt.toLocaleDateString() : 'Unknown date'}</span>
      <span>📁 ${formatSize(conversation.fileSize || 0)}</span>
    </div>
  </div>
  
  ${conversation.turns.map((turn, i) => `
    <div class="turn">
      <div class="turn-header">Turn ${i + 1}</div>
      <div class="user-msg">
        <strong>User:</strong>
        <div class="content">${escapeHtml(turn.userMessage.content)}</div>
      </div>
      ${turn.assistantMessage ? `
        <div class="assistant-msg">
          <strong>Assistant:</strong>
          <div class="content">${escapeHtml(turn.assistantMessage.content)}</div>
        </div>
      ` : ''}
    </div>
  `).join('')}
</body>
</html>`;
}

function getDashboardHtml(conversations: any[], basePath: string, projects: any[], storageBreakdown?: { conversations: number; brain: number; annotations: number; browserRecordings: number; total: number }): string {
  // Escape backslashes for JS string literals
  const escapedBasePath = basePath.replace(/\\/g, '\\\\');

  const total = conversations.length;
  const withTitle = conversations.filter(
    (c: any) => c.title && c.title !== c.uuid.substring(0, 8)
  ).length;
  const pbCount = conversations.filter(
    (c: any) => c.dataLocations.conversations === '✓'
  ).length;
  const brainCount = conversations.filter(
    (c: any) => c.dataLocations.brain === '✓'
  ).length;
  const annotationsCount = conversations.filter(
    (c: any) => c.dataLocations.annotations === '✓'
  ).length;
  const recordingsCount = conversations.filter(
    (c: any) => c.dataLocations.browser_recordings === '✓'
  ).length;

  const totalSize = conversations.reduce((acc: number, c: any) => acc + (c.fileSize || 0), 0);

  // Storage breakdown with fallback
  const sb = storageBreakdown || { conversations: totalSize, brain: 0, annotations: 0, browserRecordings: 0, total: totalSize };
  const sbTotal = sb.total || 1; // avoid division by zero
  const convPct = ((sb.conversations / sbTotal) * 100).toFixed(1);
  const brainPct = ((sb.brain / sbTotal) * 100).toFixed(1);
  const annotPct = ((sb.annotations / sbTotal) * 100).toFixed(1);
  const recPct = ((sb.browserRecordings / sbTotal) * 100).toFixed(1);

  const projectCount = projects.length;

  // Build a map for quick lookup
  const convMap: Record<string, any> = {};
  for (const c of conversations) {
    convMap[c.uuid] = c;
  }

  // Debug: Check if target conversation is in convMap
  const targetUuid = '31a0ea88-4ec1-4bd4-9b31-ecb4f416c6f0';
  console.log(`[getDashboardHtml] convMap contains target UUID: ${!!convMap[targetUuid]}`);
  if (convMap[targetUuid]) {
    console.log(`[getDashboardHtml] Target conversation in map:`, convMap[targetUuid]);
  }

  const projectSections = projects.map((project, index) => {
    const convs = (project.conversationIds || [])
      .map((id: string) => convMap[id])
      .filter((c: any) => !!c);

    // Debug: Log Uncategorized project details
    if (project.id === 'proj-uncategorized') {
      console.log(`[getDashboardHtml] Uncategorized project has ${project.conversationIds.length} IDs, mapped to ${convs.length} conversations`);

      // Find missing conversations
      const missingIds = project.conversationIds.filter((id: string) => !convMap[id]);
      if (missingIds.length > 0) {
        console.log(`[getDashboardHtml] ⚠️ Missing ${missingIds.length} conversations in convMap:`);
        missingIds.forEach((id: string) => {
          console.log(`  - ${id.substring(0, 8)}: NOT in convMap`);
        });
      }

      if (project.conversationIds.includes(targetUuid)) {
        console.log(`[getDashboardHtml] Uncategorized conversationIds includes target UUID`);
        console.log(`[getDashboardHtml] Mapped conversation for target: ${!!convMap[targetUuid] ? 'FOUND' : 'MISSING'}`);

        // Check if target is in the filtered convs array
        const targetInConvs = convs.find((c: any) => c.uuid === targetUuid);
        console.log(`[getDashboardHtml] Target in filtered convs array: ${!!targetInConvs ? 'YES' : 'NO'}`);
      }
    }

    const convItems = convs.map((c: any, convIndex: number) => {
      // Format datetime with precision to minutes: YYYY-MM-DD HH:MM
      const dateStr = c.updatedAt ? formatDateTime(c.updatedAt) : '';
      const sizeStr = c.fileSize ? formatSize(c.fileSize) : '';

      return `
      <div class="conversation-item"
           data-conv-id="${c.uuid}"
           data-conv-updated="${c.updatedAt || 0}"
           data-conv-size="${c.fileSize || 0}"
           data-conv-title="${escapeHtml(c.title || c.uuid)}"
           data-conv-initial-index="${convIndex}"
           draggable="true"
           ondragstart="onConvDragStart(event)"
           ondragend="onConvDragEnd(event)">
        <span class="conv-icon">💬</span>
        <span class="conv-title" title="${escapeHtml(c.title || c.uuid)}">${escapeHtml((c.title || c.uuid).substring(0, 10))}</span>
        <span class="conv-meta" title="Last modified">${dateStr}</span>
        <span class="conv-meta" title="File size">${sizeStr}</span>
        <div class="conv-actions">
           <button class="action-icon" title="Rename" onclick="triggerConvAction('${c.uuid}', 'rename', event)">✏️</button>
           <button class="action-icon" title="Move to Project" onclick="triggerConvAction('${c.uuid}', 'move', event)">➦</button>
           <button class="action-icon delete-icon" title="Delete" onclick="triggerConvAction('${c.uuid}', 'delete', event)">🗑️</button>
        </div>
      </div>
    `}).join('');

    // Debug: Log generated HTML items count for Uncategorized
    if (project.id === 'proj-uncategorized') {
      console.log(`[getDashboardHtml] Generated ${convs.length} HTML items for Uncategorized`);
      // Check if target conversation HTML was generated
      const targetHtmlGenerated = convs.some((c: any) => c.uuid === targetUuid);
      console.log(`[getDashboardHtml] Target conversation HTML generated: ${targetHtmlGenerated ? 'YES' : 'NO'}`);
    }

    const lastModified = Math.max(0, ...convs.map((c: any) => c.updatedAt || 0));
    const size = convs.reduce((acc: number, c: any) => acc + (c.fileSize || 0), 0);
    // Format datetime with precision to minutes: YYYY-MM-DD HH:MM
    const dateStr = lastModified ? formatDateTime(lastModified) : '';

    return `
      <div class="project-item"
           data-project-id="${project.id}"
           data-updated="${lastModified}"
           data-size="${size}"
           data-count="${convs.length}"
           data-name="${escapeHtml(project.name)}"
           data-initial-index="${index}"
           draggable="true"
           ondragstart="onProjectDragStart(event)"
           ondragend="onProjectDragEnd(event)"
           ondragover="onProjectDragOver(event)"
           ondragleave="onProjectDragLeave(event)"
           ondrop="onProjectDrop(event)">
        <div class="project-header" draggable="false" onclick="toggleProject(event, '${project.id}')">
          <span class="project-icon">${project.icon || '📁'}</span>
          <span class="project-name">${escapeHtml(project.name)}</span>
          <span class="project-count" title="Updated: ${dateStr}">
             ${dateStr ? dateStr + ' • ' : ''} ${convs.length} convs • ${formatSize(size)}
          </span>
          <span class="project-toggle">▼</span>
        </div>
        <div class="project-conversations"
             id="project-${project.id}-convs"
             ondragover="onConversationDragOver(event, '${project.id}')"
             ondragleave="onConversationDragLeave(event)"
             ondrop="onConversationDrop(event, '${project.id}')">
          ${convItems}
        </div>
      </div>
    `;
  }).join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' vscode-resource: vscode-webview-resource: https:; img-src vscode-resource: vscode-webview-resource: https: data:; font-src vscode-resource: vscode-webview-resource: https: data:;">
  <style>
    body {
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size);
      color: var(--vscode-foreground);
      padding: 20px;
      margin: 0;
      background-color: var(--vscode-editor-background);
    }
    .container {
      max-width: 960px;
      margin: 0 auto;
    }
    .header {
      text-align: center;
      margin-bottom: 24px;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--vscode-panel-border);
    }
    .header h1 {
      margin: 0;
      font-size: 22px;
      font-weight: 600;
    }
    .section {
      margin-bottom: 24px;
    }
    .section-title {
      font-size: 14px;
      font-weight: 600;
      margin-bottom: 12px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .section-title span {
      opacity: 0.85;
    }

    /* Capacity Hero */
    .capacity-hero {
      background: linear-gradient(135deg, var(--vscode-editor-inactiveSelectionBackground), var(--vscode-editor-background));
      border: 1px solid var(--vscode-panel-border);
      border-radius: 12px;
      padding: 24px;
      margin-bottom: 24px;
      text-align: center;
    }
    .capacity-value {
      font-size: 48px;
      font-weight: 700;
      color: var(--vscode-textLink-foreground);
      line-height: 1;
      margin-bottom: 4px;
    }
    .capacity-label {
      font-size: 13px;
      opacity: 0.7;
      margin-bottom: 16px;
    }
    .capacity-bar-container {
      width: 100%;
      height: 20px;
      background: var(--vscode-editor-background);
      border-radius: 10px;
      overflow: hidden;
      display: flex;
      border: 1px solid var(--vscode-panel-border);
    }
    .capacity-bar-segment {
      height: 100%;
      transition: width 0.5s ease;
      position: relative;
    }
    .capacity-bar-segment:first-child {
      border-radius: 10px 0 0 10px;
    }
    .capacity-bar-segment:last-child {
      border-radius: 0 10px 10px 0;
    }
    .capacity-legend {
      display: flex;
      justify-content: center;
      gap: 20px;
      margin-top: 12px;
      flex-wrap: wrap;
    }
    .legend-item {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
    }
    .legend-dot {
      width: 10px;
      height: 10px;
      border-radius: 3px;
      flex-shrink: 0;
    }

    /* Category Cards */
    .category-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
    }
    .category-card {
      background: var(--vscode-editor-inactiveSelectionBackground);
      border: 1px solid var(--vscode-panel-border);
      border-radius: 10px;
      padding: 16px;
      display: flex;
      align-items: flex-start;
      gap: 14px;
      transition: border-color 0.2s, box-shadow 0.2s;
    }
    .category-card:hover {
      border-color: var(--vscode-focusBorder);
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
    }
    .category-card-icon {
      font-size: 28px;
      line-height: 1;
      flex-shrink: 0;
    }
    .category-card-body {
      flex: 1;
      min-width: 0;
    }
    .category-card-title {
      font-weight: 600;
      font-size: 13px;
      margin-bottom: 4px;
    }
    .category-card-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
      margin-bottom: 8px;
    }
    .category-card-size {
      font-weight: 600;
      color: var(--vscode-foreground);
    }
    .category-bar-bg {
      width: 100%;
      height: 6px;
      background: var(--vscode-editor-background);
      border-radius: 3px;
      overflow: hidden;
    }
    .category-bar-fill {
      height: 100%;
      border-radius: 3px;
      transition: width 0.5s ease;
    }

    /* Quick Stats Mini Row */
    .stats-row {
      display: flex;
      gap: 12px;
      margin-bottom: 24px;
      flex-wrap: wrap;
    }
    .stat-chip {
      flex: 1;
      min-width: 100px;
      background: var(--vscode-editor-inactiveSelectionBackground);
      border: 1px solid var(--vscode-panel-border);
      border-radius: 8px;
      padding: 12px;
      text-align: center;
    }
    .stat-chip-value {
      font-size: 20px;
      font-weight: 700;
      color: var(--vscode-textLink-foreground);
    }
    .stat-chip-label {
      font-size: 11px;
      opacity: 0.7;
      margin-top: 2px;
    }

    .actions-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    .action-btn {
      padding: 12px 16px;
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
      font-weight: 500;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }
    .action-btn:hover {
      background: var(--vscode-button-hoverBackground);
    }
    .storage-card {
      background: var(--vscode-editor-inactiveSelectionBackground);
      border-radius: 8px;
      border: 1px solid var(--vscode-panel-border);
      padding: 14px 12px;
      font-size: 13px;
    }
    .storage-path {
      margin-top: 8px;
      padding: 8px;
      border-radius: 4px;
      background: var(--vscode-editor-background);
      font-family: var(--vscode-editor-font-family);
      font-size: 12px;
      word-break: break-all;
    }
    .storage-actions {
      margin-top: 10px;
      display: flex;
      gap: 8px;
    }
    .small-btn {
      padding: 6px 10px;
      background: var(--vscode-button-secondaryBackground);
      color: var(--vscode-button-secondaryForeground);
      border: none;
      border-radius: 4px;
      cursor: pointer;
      font-size: 12px;
    }
    .small-btn:hover {
      background: var(--vscode-button-secondaryHoverBackground);
    }

    .projects-section {
      margin-top: 24px;
    }
    .projects-header {
      display: flex;
      justify-content: space-between;
      margin-bottom: 12px;
    }
    .projects-controls {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .sort-select {
      background: var(--vscode-dropdown-background);
      color: var(--vscode-dropdown-foreground);
      border: 1px solid var(--vscode-dropdown-border);
      padding: 4px;
      border-radius: 4px;
      font-family: inherit;
    }
    .projects-list {
      display: flex;
      flex-direction: row;
      flex-wrap: wrap;
      gap: 12px;
    }
    .project-item {
      flex: 1 1 300px;
      min-width: 250px;
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-panel-border);
      border-radius: 6px;
      overflow: hidden;
      transition: border-color 0.2s, box-shadow 0.2s;
      cursor: move;
    }
    .project-item:hover {
      border-color: var(--vscode-focusBorder);
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    }
    .project-item.dragging {
      opacity: 0.5;
      border: 2px dashed var(--vscode-focusBorder);
    }
    .project-item.drag-over {
      border: 2px solid var(--vscode-focusBorder);
      background: var(--vscode-editor-inactiveSelectionBackground);
    }
    .project-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      background: var(--vscode-editor-inactiveSelectionBackground);
      cursor: pointer;
    }
    .project-icon {
      font-size: 18px;
    }
    .project-name {
      flex: 1;
      font-weight: 600;
    }
    .project-count {
      font-size: 11px;
      color: var(--vscode-descriptionForeground);
    }
    .project-conversations {
      max-height: 0;
      overflow: hidden;
      transition: max-height 0.3s cubic-bezier(0.4, 0, 0.2, 1), padding 0.3s ease;
      padding: 0 12px;
    }
    .project-conversations.expanded {
      /* max-height handled by JS */
      padding-bottom: 8px;
    }
    .conversation-item {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 0;
      cursor: move;
      border-radius: 4px;
      transition: background 0.2s, opacity 0.2s;
    }
    .conversation-item:hover {
      background: var(--vscode-list-hoverBackground);
    }
    .conversation-item.dragging {
      opacity: 0.4;
    }
    .project-conversations.drag-over {
      background: var(--vscode-list-hoverBackground);
      border: 1px dashed var(--vscode-focusBorder);
      border-radius: 4px;
      min-height: 30px;
    }
    .conv-icon {
      font-size: 14px;
    }
    .conv-title {
      flex: 1;
      font-size: 12px;
    }
    .conv-remove {
      opacity: 0;
      border: none;
      background: none;
      color: var(--vscode-errorForeground);
      cursor: pointer;
      padding: 0 4px;
    }
    .conversation-item:hover .conv-remove {
      opacity: 1;
    }
    .conv-meta {
      font-size: 11px;
      color: var(--vscode-descriptionForeground);
      margin-left: 8px;
      white-space: nowrap;
      min-width: 60px;
      text-align: right;
    }
    .conv-actions {
      display: flex;
      gap: 2px;
      opacity: 0;
      transition: opacity 0.2s;
      margin-left: auto; /* Push to right */
    }
    .conversation-item:hover .conv-actions {
      opacity: 1;
    }
    .action-icon {
      background: none;
      border: none;
      cursor: pointer;
      padding: 4px;
      font-size: 14px;
      color: var(--vscode-descriptionForeground);
      border-radius: 3px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .action-icon:hover {
      background: var(--vscode-toolbar-hoverBackground);
      color: var(--vscode-foreground);
    }
    .delete-icon:hover {
      color: var(--vscode-errorForeground);
    }
    @media (max-width: 700px) {
      .stats-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .action-btn:hover {
        background: var(--vscode-button-hoverBackground);
      }
      .context-menu {
        position: fixed;
        background: var(--vscode-menu-background);
        border: 1px solid var(--vscode-menu-border);
        box-shadow: 0 2px 8px rgba(0,0,0,0.2);
      border-radius: 4px;
        padding: 4px 0;
        z-index: 1000;
        display: none;
        min-width: 160px;
      }
      .context-menu.visible {
        display: block;
      }
      .context-item {
        padding: 6px 12px;
        cursor: pointer;
      display: flex;
      align-items: center;
        gap: 8px;
        color: var(--vscode-menu-foreground);
        font-size: 13px;
      }
      .context-item:hover {
        background: var(--vscode-menu-selectionBackground);
        color: var(--vscode-menu-selectionForeground);
      }
      .context-separator {
        height: 1px;
        background: var(--vscode-menu-separatorBackground);
        margin: 4px 0;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h2>🌌 Antigravity Dashboard <span id="js-status" style="font-size: 12px; color: red;" title="JS Logic Status">●</span></h2>
    </div>

    <!-- Capacity Hero -->
    <div class="capacity-hero">
      <div class="capacity-value">${formatSize(sb.total)}</div>
      <div class="capacity-label">Total Storage Used</div>
      <div class="capacity-bar-container">
        <div class="capacity-bar-segment" style="width: ${convPct}%; background: #4fc3f7;" title="Conversations: ${formatSize(sb.conversations)}"></div>
        <div class="capacity-bar-segment" style="width: ${brainPct}%; background: #81c784;" title="Brain: ${formatSize(sb.brain)}"></div>
        <div class="capacity-bar-segment" style="width: ${annotPct}%; background: #ffb74d;" title="Annotations: ${formatSize(sb.annotations)}"></div>
        <div class="capacity-bar-segment" style="width: ${recPct}%; background: #ce93d8;" title="Recordings: ${formatSize(sb.browserRecordings)}"></div>
      </div>
      <div class="capacity-legend">
        <div class="legend-item"><div class="legend-dot" style="background: #4fc3f7;"></div>Conversations ${convPct}%</div>
        <div class="legend-item"><div class="legend-dot" style="background: #81c784;"></div>Brain ${brainPct}%</div>
        <div class="legend-item"><div class="legend-dot" style="background: #ffb74d;"></div>Annotations ${annotPct}%</div>
        <div class="legend-item"><div class="legend-dot" style="background: #ce93d8;"></div>Recordings ${recPct}%</div>
      </div>
    </div>

    <!-- Quick Stats Row -->
    <div class="stats-row">
      <div class="stat-chip">
        <div class="stat-chip-value">${total}</div>
        <div class="stat-chip-label">Total Conversations</div>
      </div>
      <div class="stat-chip">
        <div class="stat-chip-value">${withTitle}</div>
        <div class="stat-chip-label">With Title</div>
      </div>
      <div class="stat-chip">
        <div class="stat-chip-value">${projectCount}</div>
        <div class="stat-chip-label">Projects</div>
      </div>
    </div>

    <!-- Data Categories -->
    <div class="section">
      <div class="section-title"><span>📂 Data Categories</span></div>
      <div class="category-grid">
        <div class="category-card">
          <div class="category-card-icon">📁</div>
          <div class="category-card-body">
            <div class="category-card-title">Conversation Files (.pb)</div>
            <div class="category-card-meta">
              <span>${pbCount} files</span>
              <span class="category-card-size">${formatSize(sb.conversations)}</span>
            </div>
            <div class="category-bar-bg"><div class="category-bar-fill" style="width: ${convPct}%; background: #4fc3f7;"></div></div>
          </div>
        </div>
        <div class="category-card">
          <div class="category-card-icon">🧠</div>
          <div class="category-card-body">
            <div class="category-card-title">Brain Data</div>
            <div class="category-card-meta">
              <span>${brainCount} folders</span>
              <span class="category-card-size">${formatSize(sb.brain)}</span>
            </div>
            <div class="category-bar-bg"><div class="category-bar-fill" style="width: ${brainPct}%; background: #81c784;"></div></div>
          </div>
        </div>
        <div class="category-card">
          <div class="category-card-icon">📝</div>
          <div class="category-card-body">
            <div class="category-card-title">Annotations (.pbtxt)</div>
            <div class="category-card-meta">
              <span>${annotationsCount} files</span>
              <span class="category-card-size">${formatSize(sb.annotations)}</span>
            </div>
            <div class="category-bar-bg"><div class="category-bar-fill" style="width: ${annotPct}%; background: #ffb74d;"></div></div>
          </div>
        </div>
        <div class="category-card">
          <div class="category-card-icon">📹</div>
          <div class="category-card-body">
            <div class="category-card-title">Browser Recordings</div>
            <div class="category-card-meta">
              <span>${recordingsCount} folders</span>
              <span class="category-card-size">${formatSize(sb.browserRecordings)}</span>
            </div>
            <div class="category-bar-bg"><div class="category-bar-fill" style="width: ${recPct}%; background: #ce93d8;"></div></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Quick Actions -->
    <div class="section">
      <div class="section-title"><span>⚡ Quick Actions</span></div>
      <div class="actions-grid">
        <button class="action-btn" onclick="refreshData()">🔄 Refresh Data</button>
        <button class="action-btn" onclick="bulkDeleteGemini()">🗑️ Bulk Delete (Gemini)</button>
      </div>
    </div>

    <!-- Storage Location -->
    <div class="section">
      <div class="section-title"><span>📍 Storage Location</span></div>
      <div class="storage-card">
        <div>Gemini data path:</div>
        <div class="storage-path">${basePath}</div>
        <div class="storage-actions">
          <button class="small-btn" onclick="copyPath()">Copy Path</button>
          <button class="small-btn" onclick="openExplorer()">Open in Explorer</button>
        </div>
      </div>
    </div>

    <div class="section projects-section">
      <div class="projects-header">
        <div class="section-title">
          <span>🗂️ Projects</span>
      </div>
        <div class="projects-controls">
          <select id="sortSelect" onchange="sortProjects(this.value)" class="sort-select">
            <option value="custom">Custom Order</option>
            <option value="time">DateTime</option>
            <option value="size">Size</option>
            <option value="count">Count</option>
            <option value="name">Name</option>
          </select>
          <button class="small-btn" onclick="createNewProject()">+ New Project</button>
    </div>
  </div>
      <div class="projects-list" id="projectsList">
        ${projectSections}
      </div>
    </div>
  </div>

  <script>
    // Global error handler
    window.onerror = function(message, source, lineno, colno, error) {
      const statusEl = document.getElementById('js-status');
      if (statusEl) {
        statusEl.style.color = 'red';
        statusEl.title = 'Error: ' + message;
      }
      // Try to report to host
      try {
    const vscode = acquireVsCodeApi();
        vscode.postMessage({ command: 'debugLog', args: ['[Webview Global Error]', message, source, lineno] });
      } catch (e) {}
    };

    const vscode = acquireVsCodeApi();
    
    // Custom log function that forwards to extension host
    function log(...args) {
      try {
        vscode.postMessage({ command: 'debugLog', args: args });
      } catch (e) {
        // Fallback if postMessage fails
      }
    }
    
    // Update status to indicate script is running
    const statusEl = document.getElementById('js-status');
    if (statusEl) {
      statusEl.style.color = '#00ff00';
      statusEl.title = 'JS Active';
    }

    log('[Dashboard] Script loading...');
    let draggedItem = null;
    let draggedType = null; // 'project' | 'conversation'

    // Log when DOM is ready
    document.addEventListener('DOMContentLoaded', function() {
      log('[Dashboard] DOM Content Loaded');
      // Store initial order
      document.querySelectorAll('.project-item').forEach((el, index) => {
        el.dataset.initialIndex = index;
      });
      log('[Dashboard] Projects found:', document.querySelectorAll('.project-item').length);
      log('[Dashboard] New Project button:', document.querySelector('button'));
    });

    function refreshData() {
      vscode.postMessage({ command: 'refresh' });
    }

    function bulkDeleteGemini() {
      vscode.postMessage({ command: 'bulkDeleteGemini' });
    }

    function copyPath() {
      vscode.postMessage({ command: 'copyPath', path: '${escapedBasePath}' });
    }

    function openExplorer() {
      vscode.postMessage({ command: 'openExplorer', path: '${escapedBasePath}' });
    }

    let currentContextId = null;
    let currentContextType = null; // 'project' | 'conversation'

    // Close menu when clicking elsewhere
    document.addEventListener('click', () => {
      const menu = document.getElementById('custom-context-menu');
      if (menu) menu.classList.remove('visible');
    });

    // Right-click context menu
    window.addEventListener('contextmenu', e => {
      const convItem = e.target.closest('.conversation-item');
      const projItem = e.target.closest('.project-header'); // Use header for drag/click target
      
      if (convItem) {
        e.preventDefault();
        e.stopPropagation();
        showContextMenu('conversation', convItem.dataset.convId, e.clientX, e.clientY);
      } else if (projItem) {
         e.preventDefault();
         e.stopPropagation();
         // Find project ID from parent .project-item
         const parent = projItem.closest('.project-item');
         if (parent) {
            showContextMenu('project', parent.dataset.projectId, e.clientX, e.clientY);
         }
      } else {
         // Clicked elsewhere
         log('[Dashboard] Context menu on unknown element:', e.target.tagName, e.target.className);
      }
    });
    
    function showContextMenu(type, id, x, y) {
        const menu = document.getElementById('custom-context-menu');
        currentContextId = id;
        currentContextType = type;

        let html = '';
        // Use backticks for cleaner multiline strings (escaped for TS template string)
        if (type === 'conversation') {
            html = \`
            <div class="context-item" onclick="handleMenuAction('move')"><span>➦</span> Move to Project</div>
            <div class="context-item" onclick="handleMenuAction('rename')"><span>✏️</span> Rename</div>
            <div class="context-separator"></div>
            <div class="context-item" onclick="handleMenuAction('delete')" style="color: var(--vscode-errorForeground);"><span>🗑️</span> Delete</div>
            \`;
        } else if (type === 'project') {
             html = \`
            <div class="context-item" onclick="handleMenuAction('rename')"><span>✏️</span> Rename Project</div>
            <div class="context-item" onclick="handleMenuAction('moveUp')"><span>⬆️</span> Move Up</div>
            <div class="context-item" onclick="handleMenuAction('moveDown')"><span>⬇️</span> Move Down</div>
            <div class="context-separator"></div>
            <div class="context-item" onclick="handleMenuAction('delete')" style="color: var(--vscode-errorForeground);"><span>🗑️</span> Delete Project</div>
            \`;
        }

        menu.innerHTML = html;
        menu.style.left = x + 'px';
        menu.style.top = y + 'px';
        menu.classList.add('visible');
    }

    function handleMenuAction(action) {
       if (currentContextId) {
         if (currentContextType === 'conversation') {
            vscode.postMessage({ 
                command: 'requestConversationAction', 
                uuid: currentContextId,
                action: action 
            });
         } else if (currentContextType === 'project') {
            vscode.postMessage({ 
                command: 'requestProjectAction', 
                id: currentContextId,
                action: action 
            });
         }
       }
    }

    // Drag & drop helpers
    function onProjectDragStart(event) {
      draggedType = 'project';
      draggedItem = event.currentTarget.dataset.projectId;
      event.dataTransfer.effectAllowed = 'move';
      event.currentTarget.classList.add('dragging');
    }

    function onProjectDragEnd(event) {
      event.currentTarget.classList.remove('dragging');
      // Remove drag-over class from all items
      document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
    }

    function onConvDragStart(event) {
      draggedType = 'conversation';
      draggedItem = event.currentTarget.dataset.convId;
      event.dataTransfer.effectAllowed = 'move';
      event.currentTarget.classList.add('dragging');
      event.stopPropagation();
    }

    function onConvDragEnd(event) {
      event.currentTarget.classList.remove('dragging');
      document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
    }

    function allowDrop(event) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
    }

    function onProjectDragOver(event) {
      event.preventDefault();
      if (draggedType === 'project') {
        event.currentTarget.classList.add('drag-over');
      }
    }

    function onProjectDragLeave(event) {
      event.currentTarget.classList.remove('drag-over');
    }

    function onProjectDrop(event) {
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.classList.remove('drag-over');

      if (draggedType !== 'project') return;

      const list = document.getElementById('projectsList');
      const items = Array.from(list.querySelectorAll('.project-item'));
      const order = items.map(el => el.dataset.projectId);

      vscode.postMessage({
        command: 'reorderProjects',
        projectOrder: order
      });
    }

    function onConversationDragOver(event, targetProjectId) {
      event.preventDefault();
      if (draggedType === 'conversation') {
        event.currentTarget.classList.add('drag-over');
      }
    }

    function onConversationDragLeave(event) {
      event.currentTarget.classList.remove('drag-over');
    }

    function onConversationDrop(event, targetProjectId) {
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.classList.remove('drag-over');

      if (draggedType !== 'conversation') return;

      vscode.postMessage({
        command: 'moveConversation',
        conversationId: draggedItem,
        targetProjectId
      });
    }

    function createNewProject() {
      log('[Dashboard] Creating new project...');
      try {
        vscode.postMessage({
          command: 'requestCreateProject'
        });
        log('[Dashboard] Message sent: requestCreateProject');
      } catch (error) {
        log('[Dashboard] Error creating project:', error);
      }
    }

    function removeConv(convId) {
      triggerConvAction(convId, 'delete', null);
    }

    function triggerConvAction(uuid, action, event) {
       if (event) {
         event.stopPropagation();
         event.preventDefault();
       }
       vscode.postMessage({ 
            command: 'requestConversationAction', 
            uuid: uuid,
            action: action 
       });
    }

    function toggleProject(event, projectId) {
      event.stopPropagation();
      event.preventDefault();
      
      const el = document.getElementById('project-' + projectId + '-convs');
      if (!el) return;

      const wasExpanded = el.classList.contains('expanded');
      const header = event.currentTarget.closest('.project-header');
      const toggle = header.querySelector('.project-toggle');

      if (wasExpanded) {
        // Collapse
        el.style.maxHeight = el.scrollHeight + 'px'; // Fix height first
        requestAnimationFrame(() => {
            el.style.maxHeight = '0';
            el.classList.remove('expanded');
        });
        if (toggle) toggle.textContent = '▶';
      } else {
        // Expand
        el.classList.add('expanded');
        el.style.maxHeight = el.scrollHeight + 'px';
        
        // Use timeout to clear max-height so content can grow if needed (e.g. loads more)
        setTimeout(() => {
            if (el.classList.contains('expanded')) {
                el.style.maxHeight = 'none';
            }
        }, 300); // Match transition duration
        
        if (toggle) toggle.textContent = '▼';
      }
    }

    function sortProjects(criteria) {
        log('[Dashboard] Sorting conversations by:', criteria);

        // Get all projects
        const projects = document.querySelectorAll('.project-item');

        projects.forEach(project => {
            const projectName = project.dataset.name;
            const conversationsContainer = project.querySelector('.project-conversations');
            if (!conversationsContainer) return;

            const convItems = Array.from(conversationsContainer.querySelectorAll('.conversation-item'));
            log('[Dashboard] Project "' + projectName + '" has ' + convItems.length + ' conversations');

            if (convItems.length === 0) return;

            // Sort conversations based on criteria
            if (criteria === 'time') {
                convItems.sort((a, b) => {
                    const aTime = parseInt(a.dataset.convUpdated || '0');
                    const bTime = parseInt(b.dataset.convUpdated || '0');
                    return bTime - aTime; // Descending (newest first)
                });
            } else if (criteria === 'size') {
                convItems.sort((a, b) => {
                    const aSize = parseInt(a.dataset.convSize || '0');
                    const bSize = parseInt(b.dataset.convSize || '0');
                    return bSize - aSize; // Descending (largest first)
                });
            } else if (criteria === 'name') {
                convItems.sort((a, b) => {
                    const aName = a.dataset.convTitle || '';
                    const bName = b.dataset.convTitle || '';
                    return aName.localeCompare(bName);
                });
            } else if (criteria === 'custom') {
                // Restore original order
                convItems.sort((a, b) => {
                    const aIndex = parseInt(a.dataset.convInitialIndex || '0');
                    const bIndex = parseInt(b.dataset.convInitialIndex || '0');
                    return aIndex - bIndex;
                });
            }

            // Reorder DOM elements
            convItems.forEach(item => {
                conversationsContainer.appendChild(item);
            });

            log('[Dashboard] Sorted ' + convItems.length + ' conversations in project "' + projectName + '"');
        });

        log('[Dashboard] Sort complete');
    }
  </script>
  <div id="custom-context-menu" class="context-menu"></div>
</body>
</html>`;
}

function escapeHtml(text: string | undefined): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '<br>');
}

function escapeHtmlPreserveNewlines(text: string | undefined): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getLoadingHtml(title: string): string {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body {
      font-family: var(--vscode-font-family);
      padding: 40px;
      color: var(--vscode-foreground);
      background: var(--vscode-editor-background);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 200px;
    }
    .spinner {
      width: 32px;
      height: 32px;
      border: 3px solid var(--vscode-panel-border);
      border-top-color: var(--vscode-textLink-foreground);
      border-radius: 50%;
      animation: spin 1s linear infinite;
      margin-bottom: 16px;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .loading-text {
      font-size: 14px;
      color: var(--vscode-descriptionForeground);
    }
  </style>
</head>
<body>
  <div class="spinner"></div>
  <div class="loading-text">Loading details for "${escapeHtmlPreserveNewlines(title)}"...</div>
</body>
</html>`;
}

function getGeminiConversationDetailHtml(conversation: any, details: ConversationDetails): string {
  const updatedDate = conversation.updatedAt
    ? formatDateTime(conversation.updatedAt)
    : 'Unknown';

  const escapedConvPath = details.conversationFilePath.replace(/\\/g, '\\\\');
  const escapedBrainPath = details.brainPath.replace(/\\/g, '\\\\');
  const escapedAnnotationsPath = details.annotationsPath.replace(/\\/g, '\\\\');
  const escapedRecordingsPath = details.recordingsPath.replace(/\\/g, '\\\\');

  // Build brain files table
  const brainFilesHtml = details.brainFiles.length > 0
    ? details.brainFiles.map(f => {
      const icon = f.isDirectory ? '📁' : getFileIcon(f.name);
      const sizeStr = f.isDirectory ? '' : formatSize(f.size);
      const dateStr = formatDateTime(f.modifiedAt);
      const escapedPath = f.path.replace(/\\/g, '\\\\');
      const clickAction = f.isDirectory
        ? `openFolder('${escapedPath}')`
        : `openFile('${escapedPath}')`;
      return `<tr class="file-row" onclick="${clickAction}">
          <td class="file-icon">${icon}</td>
          <td class="file-name">${escapeHtmlPreserveNewlines(f.name)}</td>
          <td class="file-size">${sizeStr}</td>
          <td class="file-date">${dateStr}</td>
        </tr>`;
    }).join('')
    : '<tr><td colspan="4" class="empty-msg">No brain data</td></tr>';

  // Build recordings files table
  const recordingsFilesHtml = details.recordingsFiles.length > 0
    ? details.recordingsFiles.map(f => {
      const icon = f.isDirectory ? '📁' : '🎬';
      const sizeStr = f.isDirectory ? '' : formatSize(f.size);
      const escapedPath = f.path.replace(/\\/g, '\\\\');
      return `<tr class="file-row" onclick="openFolder('${escapedPath}')">
          <td class="file-icon">${icon}</td>
          <td class="file-name">${escapeHtmlPreserveNewlines(f.name)}</td>
          <td class="file-size">${sizeStr}</td>
          <td class="file-date"></td>
        </tr>`;
    }).join('')
    : '';

  // Build content preview sections
  const buildContentSection = (title: string, icon: string, content: string | undefined, id: string): string => {
    if (!content) return '';
    return `
      <div class="content-section">
        <div class="content-header" onclick="toggleContent('${id}')">
          <span>${icon} ${title}</span>
          <span class="toggle-icon" id="toggle-${id}">▶</span>
        </div>
        <pre class="content-body" id="content-${id}">${escapeHtmlPreserveNewlines(content)}</pre>
      </div>`;
  };

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';">
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size);
      color: var(--vscode-foreground);
      background: var(--vscode-editor-background);
      padding: 0;
      margin: 0;
    }
    .container {
      max-width: 900px;
      margin: 0 auto;
      padding: 24px;
    }

    /* Header */
    .header {
      background: linear-gradient(135deg, var(--vscode-editor-inactiveSelectionBackground), var(--vscode-editor-background));
      border: 1px solid var(--vscode-panel-border);
      border-radius: 10px;
      padding: 24px;
      margin-bottom: 20px;
    }
    .header h1 {
      margin: 0 0 8px 0;
      font-size: 20px;
      font-weight: 600;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .uuid-row {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 8px;
    }
    .uuid-label {
      font-size: 11px;
      color: var(--vscode-descriptionForeground);
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .uuid-value {
      font-family: var(--vscode-editor-font-family);
      font-size: 12px;
      background: var(--vscode-editor-background);
      padding: 3px 8px;
      border-radius: 4px;
      border: 1px solid var(--vscode-panel-border);
      cursor: pointer;
      transition: background 0.2s;
    }
    .uuid-value:hover {
      background: var(--vscode-list-hoverBackground);
    }
    .meta-row {
      display: flex;
      gap: 20px;
      margin-top: 12px;
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
    }
    .meta-item {
      display: flex;
      align-items: center;
      gap: 4px;
    }

    /* Action buttons */
    .actions-row {
      display: flex;
      gap: 10px;
      margin-top: 16px;
    }
    .action-btn {
      padding: 8px 16px;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
      font-weight: 500;
      display: flex;
      align-items: center;
      gap: 6px;
      transition: all 0.2s;
    }
    .action-btn.primary {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
    }
    .action-btn.primary:hover {
      background: var(--vscode-button-hoverBackground);
    }
    .action-btn.secondary {
      background: var(--vscode-button-secondaryBackground);
      color: var(--vscode-button-secondaryForeground);
    }
    .action-btn.secondary:hover {
      background: var(--vscode-button-secondaryHoverBackground);
    }

    /* Section cards */
    .section {
      background: var(--vscode-editor-inactiveSelectionBackground);
      border: 1px solid var(--vscode-panel-border);
      border-radius: 8px;
      margin-bottom: 16px;
      overflow: hidden;
    }
    .section-title {
      font-size: 14px;
      font-weight: 600;
      padding: 12px 16px;
      display: flex;
      align-items: center;
      gap: 8px;
      border-bottom: 1px solid var(--vscode-panel-border);
      background: var(--vscode-editor-background);
    }
    .section-body {
      padding: 12px 16px;
    }

    /* Data locations */
    .location-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .location-item {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      border-radius: 6px;
      background: var(--vscode-editor-background);
      font-size: 12px;
    }
    .location-item .status {
      font-size: 16px;
    }
    .location-item .loc-info {
      flex: 1;
    }
    .location-item .loc-name {
      font-weight: 600;
      font-size: 13px;
    }
    .location-item .loc-path {
      font-family: var(--vscode-editor-font-family);
      font-size: 10px;
      color: var(--vscode-descriptionForeground);
      word-break: break-all;
      margin-top: 2px;
    }
    .location-item .loc-size {
      font-size: 11px;
      color: var(--vscode-descriptionForeground);
    }
    .copy-btn {
      background: none;
      border: none;
      cursor: pointer;
      font-size: 12px;
      padding: 2px 4px;
      border-radius: 3px;
      opacity: 0.6;
      transition: opacity 0.2s;
    }
    .copy-btn:hover {
      opacity: 1;
      background: var(--vscode-toolbar-hoverBackground);
    }

    /* File table */
    .file-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }
    .file-table th {
      text-align: left;
      padding: 6px 8px;
      font-weight: 600;
      color: var(--vscode-descriptionForeground);
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .file-row {
      cursor: pointer;
      transition: background 0.15s;
    }
    .file-row:hover {
      background: var(--vscode-list-hoverBackground);
    }
    .file-row td {
      padding: 5px 8px;
      border-top: 1px solid var(--vscode-panel-border);
    }
    .file-icon { width: 24px; text-align: center; }
    .file-name { font-family: var(--vscode-editor-font-family); }
    .file-size { width: 80px; text-align: right; color: var(--vscode-descriptionForeground); }
    .file-date { width: 130px; text-align: right; color: var(--vscode-descriptionForeground); }
    .empty-msg {
      text-align: center;
      padding: 16px !important;
      color: var(--vscode-descriptionForeground);
      font-style: italic;
    }

    /* Content preview */
    .content-section {
      margin-top: 8px;
    }
    .content-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 12px;
      background: var(--vscode-editor-background);
      border-radius: 6px;
      cursor: pointer;
      font-weight: 600;
      font-size: 13px;
      transition: background 0.15s;
    }
    .content-header:hover {
      background: var(--vscode-list-hoverBackground);
    }
    .toggle-icon {
      font-size: 10px;
      transition: transform 0.2s;
    }
    .content-body {
      display: none;
      margin: 4px 0 0 0;
      padding: 12px;
      background: var(--vscode-editor-background);
      border-radius: 6px;
      border: 1px solid var(--vscode-panel-border);
      font-family: var(--vscode-editor-font-family);
      font-size: 12px;
      line-height: 1.5;
      max-height: 400px;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .content-body.expanded {
      display: block;
    }

    /* Toast */
    .toast {
      position: fixed;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%) translateY(100px);
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      padding: 8px 20px;
      border-radius: 6px;
      font-size: 13px;
      transition: transform 0.3s ease;
      z-index: 100;
    }
    .toast.show {
      transform: translateX(-50%) translateY(0);
    }
  </style>
</head>
<body>
  <div class="container">
    <!-- Header -->
    <div class="header">
      <h1>💬 ${escapeHtmlPreserveNewlines(conversation.title || conversation.uuid)}</h1>
      <div class="uuid-row">
        <span class="uuid-label">UUID</span>
        <span class="uuid-value" onclick="copyUuid()" title="Click to copy">${conversation.uuid}</span>
      </div>
      <div class="meta-row">
        <div class="meta-item">📁 ${formatSize(details.conversationFileSize)}</div>
        <div class="meta-item">📅 ${updatedDate}</div>
        <div class="meta-item">🧠 ${details.brainFiles.length} brain files</div>
        <div class="meta-item">📹 ${details.recordingsFiles.length} recordings</div>
      </div>
      <div class="actions-row">
        <button class="action-btn primary" onclick="openInAntigravity()">
          🚀 Open in Antigravity
        </button>
        <button class="action-btn secondary" onclick="openFolder('${escapedBrainPath}')">
          📂 Open Brain Folder
        </button>
        <button class="action-btn secondary" onclick="copyUuid()">
          📋 Copy UUID
        </button>
      </div>
    </div>

    <!-- Data Locations -->
    <div class="section">
      <div class="section-title">📍 Data Locations</div>
      <div class="section-body">
        <div class="location-grid">
          <div class="location-item">
            <span class="status">${details.conversationFileExists ? '✅' : '❌'}</span>
            <div class="loc-info">
              <div class="loc-name">Conversation (.pb)</div>
              <div class="loc-path">${escapeHtmlPreserveNewlines(details.conversationFilePath)}</div>
              ${details.conversationFileExists ? `<div class="loc-size">${formatSize(details.conversationFileSize)}</div>` : ''}
            </div>
            <button class="copy-btn" onclick="copyPath('${escapedConvPath}')" title="Copy path">📋</button>
          </div>

          <div class="location-item">
            <span class="status">${details.brainExists ? '✅' : '❌'}</span>
            <div class="loc-info">
              <div class="loc-name">Brain Data</div>
              <div class="loc-path">${escapeHtmlPreserveNewlines(details.brainPath)}</div>
              ${details.brainExists ? `<div class="loc-size">${details.brainFiles.length} files</div>` : ''}
            </div>
            <button class="copy-btn" onclick="copyPath('${escapedBrainPath}')" title="Copy path">📋</button>
          </div>

          <div class="location-item">
            <span class="status">${details.annotationsExists ? '✅' : '❌'}</span>
            <div class="loc-info">
              <div class="loc-name">Annotations (.pbtxt)</div>
              <div class="loc-path">${escapeHtmlPreserveNewlines(details.annotationsPath)}</div>
              ${details.annotationsExists ? `<div class="loc-size">${formatSize(details.annotationsFileSize)}</div>` : ''}
            </div>
            <button class="copy-btn" onclick="copyPath('${escapedAnnotationsPath}')" title="Copy path">📋</button>
          </div>

          <div class="location-item">
            <span class="status">${details.recordingsExists ? '✅' : '❌'}</span>
            <div class="loc-info">
              <div class="loc-name">Browser Recordings</div>
              <div class="loc-path">${escapeHtmlPreserveNewlines(details.recordingsPath)}</div>
              ${details.recordingsExists ? `<div class="loc-size">${details.recordingsFiles.length} files</div>` : ''}
            </div>
            <button class="copy-btn" onclick="copyPath('${escapedRecordingsPath}')" title="Copy path">📋</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Brain Files -->
    ${details.brainExists ? `
    <div class="section">
      <div class="section-title">🧠 Brain Files (${details.brainFiles.length})</div>
      <div class="section-body" style="padding: 0;">
        <table class="file-table">
          <thead>
            <tr>
              <th></th>
              <th>Name</th>
              <th style="text-align:right">Size</th>
              <th style="text-align:right">Modified</th>
            </tr>
          </thead>
          <tbody>
            ${brainFilesHtml}
          </tbody>
        </table>
      </div>
    </div>
    ` : ''}

    <!-- Key File Contents -->
    ${(details.taskContent || details.implementationPlanContent || details.walkthroughContent) ? `
    <div class="section">
      <div class="section-title">📄 Key File Previews</div>
      <div class="section-body">
        ${buildContentSection('Task', '📋', details.taskContent, 'task')}
        ${buildContentSection('Implementation Plan', '🏗️', details.implementationPlanContent, 'plan')}
        ${buildContentSection('Walkthrough', '🚶', details.walkthroughContent, 'walkthrough')}
      </div>
    </div>
    ` : ''}

    <!-- Recordings -->
    ${details.recordingsExists && details.recordingsFiles.length > 0 ? `
    <div class="section">
      <div class="section-title">📹 Browser Recordings (${details.recordingsFiles.length})</div>
      <div class="section-body" style="padding: 0;">
        <table class="file-table">
          <thead>
            <tr>
              <th></th>
              <th>Name</th>
              <th style="text-align:right">Size</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${recordingsFilesHtml}
          </tbody>
        </table>
      </div>
    </div>
    ` : ''}
  </div>

  <div class="toast" id="toast"></div>

  <script>
    const vscode = acquireVsCodeApi();

    function copyUuid() {
      vscode.postMessage({ command: 'copyUuid' });
      showToast('UUID copied!');
    }

    function copyPath(p) {
      vscode.postMessage({ command: 'copyPath', path: p });
      showToast('Path copied!');
    }

    function openFolder(p) {
      vscode.postMessage({ command: 'openFolder', path: p });
    }

    function openFile(p) {
      vscode.postMessage({ command: 'openFile', path: p });
    }

    function openInAntigravity() {
      vscode.postMessage({ command: 'openInAntigravity' });
    }

    function toggleContent(id) {
      const body = document.getElementById('content-' + id);
      const toggle = document.getElementById('toggle-' + id);
      if (body && toggle) {
        const isExpanded = body.classList.contains('expanded');
        body.classList.toggle('expanded');
        toggle.textContent = isExpanded ? '▶' : '▼';
        toggle.style.transform = isExpanded ? '' : 'rotate(0deg)';
      }
    }

    function showToast(msg) {
      const toast = document.getElementById('toast');
      if (toast) {
        toast.textContent = msg;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 2000);
      }
    }
  </script>
</body>
</html>`;
}

function getFileIcon(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  const iconMap: Record<string, string> = {
    'md': '📝',
    'json': '📊',
    'ts': '🔷',
    'js': '🟨',
    'py': '🐍',
    'html': '🌐',
    'css': '🎨',
    'png': '🖼️',
    'jpg': '🖼️',
    'jpeg': '🖼️',
    'gif': '🖼️',
    'webp': '🖼️',
    'svg': '🖼️',
    'pb': '📦',
    'pbtxt': '📦',
    'txt': '📄',
    'log': '📃',
  };
  return iconMap[ext] || '📄';
}

