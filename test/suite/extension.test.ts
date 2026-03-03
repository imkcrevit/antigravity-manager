import * as assert from 'assert';
import * as vscode from 'vscode';

suite('Extension Test Suite', () => {
  vscode.window.showInformationMessage('Start all tests.');

  test('Extension should be present', () => {
    assert.ok(vscode.extensions.getExtension('your-publisher-name.antigravity-conversation-manager'));
  });

  test('Should activate extension', async () => {
    const ext = vscode.extensions.getExtension('your-publisher-name.antigravity-conversation-manager');
    if (ext) {
      await ext.activate();
      assert.ok(ext.isActive);
    }
  });

  test('Commands should be registered', async () => {
    const commands = await vscode.commands.getCommands();
    
    const expectedCommands = [
      'antigravity.refreshConversations',
      'antigravity.deleteConversation',
      'antigravity.deleteAllDone',
      'antigravity.deleteAllQuickTime',
      'antigravity.openConversation',
      'antigravity.exportConversation',
      'antigravity.openDashboard',
      'antigravity.cleanupStorage'
    ];

    for (const cmd of expectedCommands) {
      assert.ok(commands.includes(cmd), `Command ${cmd} should be registered`);
    }
  });
});
