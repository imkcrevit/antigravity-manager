# 侧边栏 Projects 视图 - 实施检查清单

**版本**: 1.0  
**日期**: 2026-02-03  
**基于**: `SIDEBAR_PROJECTS_PLAN.md`

---

## ✅ Phase 1: 数据层准备（已完成）

- [x] `ProjectService` 实现
- [x] `Project` 接口定义
- [x] JSON 持久化存储（`project_store.json`）
- [x] CRUD 操作完整性
- [x] Conversation 关联管理
- [x] 单元测试通过

**状态**: ✅ 100% 完成

---

## 📝 Phase 2: ProjectTreeProvider 实现（4-5h）

### 2.1 创建 ProjectTreeProvider 类

**文件**: `src/providers/projectTreeProvider.ts`

- [ ] 导入必要依赖（vscode、services、utils）
- [ ] 定义 `ItemType` 类型（`project | conversation | dataFile`）
- [ ] 创建 `ProjectTreeItem` 类
  - [ ] 构造函数参数定义
  - [ ] `setupItem()` 方法（图标、描述、上下文值）
  - [ ] `setupDataFileIcon()` 方法（Brain/Annotations 图标）
- [ ] 创建 `ProjectTreeProvider` 类
  - [ ] 实现 `vscode.TreeDataProvider<ProjectTreeItem>`
  - [ ] `_onDidChangeTreeData` 事件发射器
  - [ ] `refresh()` 方法
  - [ ] `getTreeItem()` 方法
  - [ ] `getChildren()` 方法（三层逻辑）
    - [ ] 根层级：返回所有 Projects
    - [ ] Project 层级：返回该 Project 下的 Conversations
    - [ ] Conversation 层级：返回数据文件（Brain/Annotations 等）
  - [ ] `countFiles()` 辅助方法（文件数量统计）
  - [ ] `dispose()` 方法

### 2.2 三层树结构逻辑

**第一层：Projects**
```typescript
if (!element) {
  const projects = this.projectService.getAllProjects();
  return projects
    .sort((a, b) => a.order - b.order)
    .map(proj => new ProjectTreeItem(
      `${proj.icon || '📁'} ${proj.name}`,
      'project',
      proj,
      undefined,
      undefined,
      undefined,
      vscode.TreeItemCollapsibleState.Collapsed
    ));
}
```

**第二层：Conversations**
```typescript
if (element.itemType === 'project' && element.project) {
  const conversations = await this.geminiDataService.getConversations();
  const projectConvs = conversations.filter(
    conv => element.project.conversationIds.includes(conv.uuid)
  );
  return projectConvs.map(conv => new ProjectTreeItem(
    conv.title,
    'conversation',
    undefined,
    conv,
    undefined,
    undefined,
    vscode.TreeItemCollapsibleState.Collapsed
  ));
}
```

**第三层：DataFiles**
```typescript
if (element.itemType === 'conversation' && element.conversation) {
  const conv = element.conversation;
  const items: ProjectTreeItem[] = [];

  // Conversation File (.pb)
  if (conv.dataLocations.conversations === '✓') {
    items.push(new ProjectTreeItem(
      '📁 Conversation File (.pb)',
      'dataFile',
      undefined,
      conv,
      'pb',
      this.geminiDataService.getConversationPath(conv.uuid),
      vscode.TreeItemCollapsibleState.None
    ));
  }

  // Brain Data（带文件数量）
  if (conv.dataLocations.brain === '✓') {
    const brainPath = this.geminiDataService.getBrainPath(conv.uuid);
    const fileCount = await this.countFiles(brainPath);
    items.push(new ProjectTreeItem(
      `🧠 Brain Data (${fileCount} files)`,
      'dataFile',
      undefined,
      conv,
      'brain',
      brainPath,
      vscode.TreeItemCollapsibleState.Collapsed
    ));
  }

  // Annotations、Browser Recordings 同理...
  return items;
}
```

### 2.3 文件数量统计

```typescript
private async countFiles(dirPath: string): Promise<number> {
  const { scanDirectory } = require('../utils');
  try {
    if (!fs.existsSync(dirPath)) return 0;
    const files = await scanDirectory(dirPath);
    return files.length;
  } catch (error) {
    console.error(`Error counting files in ${dirPath}:`, error);
    return 0;
  }
}
```

### 2.4 导出

**文件**: `src/providers/index.ts`

- [ ] 导出 `ProjectTreeProvider`
- [ ] 导出 `ProjectTreeItem`（供命令使用）

---

## 🔧 Phase 3: 命令与交互（3-4h）

### 3.1 创建 Project

**命令**: `antigravity.createProject`

- [ ] 输入项目名称（InputBox）
- [ ] 输入项目图标（可选，默认 📁）
- [ ] 输入项目颜色（可选，默认 #4A90E2）
- [ ] 调用 `projectService.createProject()`
- [ ] 刷新 `projectTreeProvider`
- [ ] 显示成功提示

### 3.2 编辑 Project

**命令**: `antigravity.editProject`

- [ ] 从 TreeItem 获取 Project 对象
- [ ] 输入新名称（默认值为当前名称）
- [ ] 可选：修改图标和颜色
- [ ] 调用 `projectService.updateProject()`
- [ ] 刷新视图
- [ ] 显示成功提示

### 3.3 删除 Project

**命令**: `antigravity.deleteProject`

- [ ] 从 TreeItem 获取 Project 对象
- [ ] 检查是否为 "Uncategorized" 项目（不允许删除）
- [ ] 显示确认对话框（modal）
- [ ] 调用 `projectService.deleteProject()`
  - [ ] 将该项目下的 conversations 移到 "Uncategorized"
- [ ] 刷新视图
- [ ] 显示成功提示

### 3.4 分配 Conversation 到 Project

**命令**: `antigravity.assignToProject`

- [ ] 从 TreeItem 获取 Conversation UUID
- [ ] 获取所有 Projects（`projectService.getAllProjects()`）
- [ ] 显示 QuickPick 列表
  - [ ] 显示 Project 图标 + 名称
  - [ ] 显示当前 Conversation 数量
- [ ] 用户选择目标 Project
- [ ] 调用 `projectService.addConversationToProject()`
  - [ ] 自动从旧 Project 中移除
- [ ] 刷新两个视图（`projectTreeProvider` + `conversationTreeProvider`）
- [ ] 显示成功提示

### 3.5 从 Project 移除 Conversation

**命令**: `antigravity.removeFromProject`

- [ ] 从 TreeItem 获取 Conversation UUID
- [ ] 显示确认对话框
- [ ] 调用 `projectService.removeConversationFromProject()`
  - [ ] Conversation 移到 "Uncategorized"
- [ ] 刷新视图
- [ ] 显示成功提示

### 3.6 命令注册

**文件**: `src/commands/index.ts`

```typescript
export function registerCommands(
  context: vscode.ExtensionContext,
  conversationTreeProvider: GeminiDataExplorerProvider,
  projectTreeProvider: ProjectTreeProvider  // 新增参数
): void {
  // 注册所有 Project 相关命令
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.createProject', ...),
    vscode.commands.registerCommand('antigravity.editProject', ...),
    vscode.commands.registerCommand('antigravity.deleteProject', ...),
    vscode.commands.registerCommand('antigravity.assignToProject', ...),
    vscode.commands.registerCommand('antigravity.removeFromProject', ...)
  );
}
```

---

## 🎨 Phase 4: 视图注册与集成（2-3h）

### 4.1 package.json 配置

#### 新增 Projects 视图

```json
{
  "views": {
    "antigravity-manager": [
      {
        "id": "antigravity.projectsExplorer",
        "name": "Projects",
        "icon": "$(folder-library)",
        "contextualTitle": "Antigravity Projects"
      },
      {
        "id": "antigravity.conversationExplorer",
        "name": "All Conversations",
        "icon": "$(comment-discussion)",
        "contextualTitle": "All Conversations"
      },
      {
        "id": "antigravity.quickActions",
        "name": "Quick Actions",
        "icon": "$(zap)",
        "contextualTitle": "Quick Actions"
      }
    ]
  }
}
```

#### 新增命令

- [ ] `antigravity.createProject`
- [ ] `antigravity.editProject`
- [ ] `antigravity.deleteProject`
- [ ] `antigravity.assignToProject`
- [ ] `antigravity.removeFromProject`

#### 配置菜单

**视图标题菜单**（view/title）

```json
{
  "command": "antigravity.createProject",
  "when": "view == antigravity.projectsExplorer",
  "group": "navigation"
}
```

**右键菜单**（view/item/context）

```json
// Project 项右键菜单
{
  "command": "antigravity.editProject",
  "when": "view == antigravity.projectsExplorer && viewItem == project",
  "group": "inline@1"
},
{
  "command": "antigravity.deleteProject",
  "when": "view == antigravity.projectsExplorer && viewItem == project",
  "group": "inline@2"
},

// Project 下的 Conversation 右键菜单
{
  "command": "antigravity.removeFromProject",
  "when": "view == antigravity.projectsExplorer && viewItem == projectConversation",
  "group": "inline@1"
},

// All Conversations 视图中的 Conversation 右键菜单
{
  "command": "antigravity.assignToProject",
  "when": "view == antigravity.conversationExplorer && viewItem == conversation",
  "group": "project@1"
}
```

### 4.2 extension.ts 集成

- [ ] 导入 `ProjectTreeProvider`
- [ ] 导入 `ProjectService`
- [ ] 在 `activate()` 中初始化 `ProjectService`
- [ ] 创建 `ProjectTreeProvider` 实例
- [ ] 创建 `TreeView` 并注册
- [ ] 传递 `projectTreeProvider` 到 `registerCommands()`
- [ ] 添加到 `context.subscriptions`

```typescript
export async function activate(context: vscode.ExtensionContext): Promise<void> {
  console.log('Antigravity Manager is now active');

  // 初始化 ProjectService
  const projectService = ProjectService.getInstance();
  projectService.initialize();

  // 创建 Projects 视图
  const projectTreeProvider = new ProjectTreeProvider();
  const projectTreeView = vscode.window.createTreeView('antigravity.projectsExplorer', {
    treeDataProvider: projectTreeProvider,
    showCollapseAll: true,
    canSelectMany: false
  });

  // 创建 Conversations 视图（已有）
  const conversationTreeProvider = new GeminiDataExplorerProvider();
  const conversationTreeView = vscode.window.createTreeView('antigravity.conversationExplorer', {
    treeDataProvider: conversationTreeProvider,
    showCollapseAll: true,
    canSelectMany: true
  });

  // Quick Actions（已有）
  const quickActionsProvider = new QuickActionsProvider();
  const quickActionsView = vscode.window.createTreeView('antigravity.quickActions', {
    treeDataProvider: quickActionsProvider
  });

  context.subscriptions.push(
    projectTreeView,
    conversationTreeView,
    quickActionsView
  );

  // 注册命令（传入两个 TreeProvider）
  registerCommands(context, conversationTreeProvider, projectTreeProvider);

  console.log('Antigravity Manager activated successfully');
}
```

---

## 📊 Phase 5: Dashboard 集成（3-4h）

### 5.1 Dashboard HTML 更新

**文件**: `src/commands/index.ts` - `getDashboardHtml()`

#### 新增 Projects 区块

```html
<div class="section">
  <div class="section-title">
    <span>🗂️ Projects</span>
    <button class="new-project-btn" onclick="createNewProject()">+ New</button>
  </div>
  <div class="projects-container" id="projectsContainer">
    ${projects.map(proj => `
      <div class="project-card" data-project-id="${proj.id}" draggable="true">
        <div class="project-header">
          <span class="project-icon">${proj.icon || '📁'}</span>
          <span class="project-name">${proj.name}</span>
          <span class="project-count">(${proj.conversationIds.length})</span>
        </div>
        <div class="project-conversations" data-project-id="${proj.id}">
          ${getProjectConversations(proj, conversations).map(conv => `
            <div class="conversation-item" data-conv-id="${conv.uuid}" draggable="true">
              <span>💬 ${conv.title}</span>
              <button onclick="removeFromProject('${conv.uuid}', '${proj.id}')">×</button>
            </div>
          `).join('')}
        </div>
      </div>
    `).join('')}
  </div>
</div>
```

### 5.2 拖拽功能实现

**拖拽 Conversation 到 Project**

```javascript
// 拖拽开始
document.addEventListener('dragstart', (e) => {
  if (e.target.classList.contains('conversation-item')) {
    e.dataTransfer.setData('conversationId', e.target.dataset.convId);
  }
});

// 拖拽目标（Project 卡片）
document.addEventListener('dragover', (e) => {
  if (e.target.closest('.project-card')) {
    e.preventDefault();
    e.target.closest('.project-card').classList.add('drag-over');
  }
});

// 释放
document.addEventListener('drop', (e) => {
  const projectCard = e.target.closest('.project-card');
  if (projectCard) {
    e.preventDefault();
    const conversationId = e.dataTransfer.getData('conversationId');
    const targetProjectId = projectCard.dataset.projectId;
    
    vscode.postMessage({
      command: 'moveConversation',
      conversationId,
      targetProjectId
    });
    
    projectCard.classList.remove('drag-over');
  }
});
```

**拖拽调整 Project 顺序**

```javascript
// Project 卡片拖拽
let draggedProjectId = null;

document.addEventListener('dragstart', (e) => {
  if (e.target.classList.contains('project-card')) {
    draggedProjectId = e.target.dataset.projectId;
  }
});

document.addEventListener('drop', (e) => {
  const targetProject = e.target.closest('.project-card');
  if (targetProject && draggedProjectId) {
    const container = document.getElementById('projectsContainer');
    const allProjects = Array.from(container.children);
    const newOrder = allProjects.map(card => card.dataset.projectId);
    
    vscode.postMessage({
      command: 'reorderProjects',
      projectOrder: newOrder
    });
  }
});
```

### 5.3 消息处理（后端）

**文件**: `src/commands/index.ts`

```typescript
panel.webview.onDidReceiveMessage(async (message: any) => {
  const projectService = ProjectService.getInstance();
  
  switch (message.command) {
    case 'createProject': {
      const project = projectService.createProject({
        name: message.name,
        icon: message.icon,
        color: message.color
      });
      projectTreeProvider.refresh();
      const updated = await geminiService.getConversations(true);
      const projects = projectService.getAllProjects();
      panel.webview.html = getDashboardHtml(updated, geminiService.getBasePath(), projects);
      break;
    }
    
    case 'moveConversation': {
      projectService.addConversationToProject(
        message.conversationId,
        message.targetProjectId
      );
      projectTreeProvider.refresh();
      const updated = await geminiService.getConversations(true);
      const projects = projectService.getAllProjects();
      panel.webview.html = getDashboardHtml(updated, geminiService.getBasePath(), projects);
      break;
    }
    
    case 'removeConversationFromProject': {
      projectService.removeConversationFromProject(message.conversationId);
      projectTreeProvider.refresh();
      // 刷新 Dashboard
      break;
    }
    
    case 'reorderProjects': {
      projectService.reorderProjects(message.projectOrder);
      projectTreeProvider.refresh();
      // 刷新 Dashboard
      break;
    }
  }
});
```

### 5.4 CSS 样式

- [ ] `.projects-container` 样式
- [ ] `.project-card` 样式（带 hover、drag-over 效果）
- [ ] `.conversation-item` 样式（拖拽样式）
- [ ] `.new-project-btn` 样式
- [ ] 拖拽过渡动画

---

## 🧪 Phase 6: 测试与优化（3-4h）

### 6.1 功能测试

#### Projects 视图
- [ ] 创建 Project（名称、图标、颜色）
- [ ] 编辑 Project（修改名称）
- [ ] 删除 Project（Conversations 移到 Uncategorized）
- [ ] 展开 Project 显示 Conversations
- [ ] 展开 Conversation 显示数据文件
- [ ] Brain/Recordings 文件数量显示正确

#### Conversations 视图
- [ ] 显示所有对话
- [ ] 右键菜单 "Assign to Project" 可用
- [ ] 分配后对话出现在 Projects 视图

#### Dashboard
- [ ] 显示 Projects 列表
- [ ] 拖拽 Conversation 到 Project
- [ ] 拖拽调整 Project 顺序
- [ ] 创建新 Project
- [ ] 移除 Conversation 从 Project

### 6.2 边界情况测试

- [ ] 空 Project（无 Conversations）
- [ ] Uncategorized Project 不能删除
- [ ] 大量 Projects（50+）加载性能
- [ ] 大量 Conversations（100+）加载性能
- [ ] Brain 文件夹不存在时文件数量显示为 0
- [ ] 拖拽到相同 Project（应无效果）
- [ ] 删除 Project 时 Conversations 正确移动

### 6.3 性能测试

- [ ] 加载 50 个 Projects < 500ms
- [ ] 展开 Project 显示 20 个 Conversations < 200ms
- [ ] 统计 Brain 文件数量（500 个文件）< 1s
- [ ] Dashboard 拖拽流畅（60fps）
- [ ] 视图切换无卡顿

### 6.4 UX 优化

- [ ] 图标清晰可辨认
- [ ] 工具提示（Tooltip）完善
- [ ] 错误提示友好明确
- [ ] 键盘导航支持（Tab、Enter、方向键）
- [ ] 拖拽视觉反馈（drag-over 样式）
- [ ] 加载状态指示（Loading...）

### 6.5 代码质量

- [ ] TypeScript 无编译错误
- [ ] 无 Linter 警告
- [ ] 代码注释完整
- [ ] 命名规范统一
- [ ] 异常处理完善

---

## 📝 验收标准（最终检查）

### 功能完整性
- [ ] ✅ Projects 视图在侧边栏独立显示
- [ ] ✅ 点击 Project 展开显示 conversations
- [ ] ✅ 点击 conversation 展开显示数据文件
- [ ] ✅ Brain/Recordings 显示文件数量
- [ ] ✅ 可以创建/编辑/删除 Project
- [ ] ✅ 可以分配/移除 Conversation
- [ ] ✅ All Conversations 视图独立工作
- [ ] ✅ Quick Actions 提供快捷操作
- [ ] ✅ Dashboard 支持 Project 管理
- [ ] ✅ Dashboard 支持拖拽操作
- [ ] ✅ 数据持久化正常

### 性能要求
- [ ] ✅ 加载时间 < 500ms（50 Projects）
- [ ] ✅ 展开时间 < 200ms（20 Conversations）
- [ ] ✅ 文件统计 < 1s（500 文件）
- [ ] ✅ 视图切换流畅

### 用户体验
- [ ] ✅ 视图图标清晰
- [ ] ✅ 右键菜单直观
- [ ] ✅ 错误提示友好
- [ ] ✅ 键盘导航支持
- [ ] ✅ 拖拽操作流畅

---

## 📦 交付物清单

### 代码文件
- [ ] `src/providers/projectTreeProvider.ts` (新建)
- [ ] `src/providers/index.ts` (修改)
- [ ] `src/extension.ts` (修改)
- [ ] `src/commands/index.ts` (修改)
- [ ] `package.json` (修改)

### 文档
- [ ] `documents/SIDEBAR_PROJECTS_PLAN.md` (详细计划)
- [ ] `documents/SIDEBAR_PROJECTS_SUMMARY.md` (快速摘要)
- [ ] `documents/FEASIBILITY_ANALYSIS.md` (可行性分析)
- [ ] `documents/IMPLEMENTATION_CHECKLIST.md` (本文档)
- [ ] 更新 `README.md`（新功能说明）

### 测试报告
- [ ] 功能测试报告
- [ ] 性能测试报告
- [ ] 边界情况测试报告

---

## 🚀 发布准备

### 发布前检查
- [ ] 所有测试通过
- [ ] 代码审查完成
- [ ] 文档更新完整
- [ ] CHANGELOG.md 更新
- [ ] 版本号升级（1.0.0 → 1.1.0）

### 发布后跟进
- [ ] 用户反馈收集
- [ ] Bug 修复优先级
- [ ] 下一阶段功能规划

---

**完成进度**: 16.67% (Phase 1 完成)  
**预计完成时间**: Phase 2-6 共 15-20 小时  
**下一步**: 开始 Phase 2 - ProjectTreeProvider 实现
