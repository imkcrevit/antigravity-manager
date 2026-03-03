# Project 分组管理功能 - 工作计划

**版本**: 1.0  
**日期**: 2026-02-02  
**优先级**: 高

---

## 📋 需求概述

### 核心功能
1. **Project 管理系统**
   - 用户创建/编辑/删除 Project
   - 将 Conversation 归类到 Project
   - Project 层级结构（可选支持子 Project）
   - 持久化存储（JSON 文件）

2. **Dashboard Project 管理**
   - 显示所有 Project 列表
   - 每个 Project 下的 Conversation 列表
   - 拖拽功能：Conversation 在 Project 间移动
   - 拖拽功能：调整 Project 显示顺序

3. **侧边栏优化**
   - Brain Data 节点显示文件数量（如：`🧠 Brain Data (15 files)`）
   - 移除 Statistics 视图

---

## 🎯 数据模型设计

### Project 数据结构

```typescript
interface Project {
  id: string;                    // UUID
  name: string;                  // 项目名称
  description?: string;          // 项目描述
  color?: string;                // 项目标识颜色（hex）
  icon?: string;                 // 项目图标（emoji 或 codicon）
  conversationIds: string[];     // 关联的对话 UUID 列表
  order: number;                 // 显示顺序
  createdAt: number;             // 创建时间戳
  updatedAt: number;             // 更新时间戳
  archived?: boolean;            // 是否归档
  metadata?: Record<string, any>; // 扩展元数据
}

interface ProjectStore {
  version: string;               // 数据格式版本
  projects: Project[];           // 所有项目
  defaultProjectId?: string;     // 默认项目 ID
  lastModified: number;          // 最后修改时间
}
```

### 存储位置

```
~/.gemini/antigravity/
├── title_cache.json          // 已有
├── project_store.json         // 新增：Project 数据
└── conversations/
    └── *.pb
```

---

## 🔧 服务架构

### 1. ProjectService

**文件**: `src/services/projectService.ts`

```typescript
export class ProjectService {
  private static instance: ProjectService;
  private projectStorePath: string;
  private projects: Map<string, Project> = new Map();
  private conversationToProject: Map<string, string> = new Map();

  // 初始化
  initialize(): void

  // CRUD 操作
  createProject(data: Partial<Project>): Project
  getProject(id: string): Project | undefined
  getAllProjects(): Project[]
  updateProject(id: string, data: Partial<Project>): void
  deleteProject(id: string): void

  // Conversation 关联
  addConversationToProject(conversationId: string, projectId: string): void
  removeConversationFromProject(conversationId: string): void
  getProjectForConversation(conversationId: string): Project | undefined
  getConversationsInProject(projectId: string): string[]
  moveConversation(conversationId: string, fromProjectId: string, toProjectId: string): void

  // 顺序管理
  reorderProjects(projectIds: string[]): void
  reorderConversationsInProject(projectId: string, conversationIds: string[]): void

  // 持久化
  private loadFromFile(): ProjectStore
  private saveToFile(): void

  // 工具方法
  getUnassignedConversations(allConversationIds: string[]): string[]
  getProjectStats(projectId: string): { count: number; lastUpdated: number }
  exportProjects(): ProjectStore
  importProjects(data: ProjectStore): void
}
```

---

## 📊 UI/UX 设计

### 1. 侧边栏树结构（新）

```
Antigravity Manager
├── 📁 Projects                              [新增]
│   ├── 🎨 Frontend Development (12)        [可展开]
│   │   ├── 💬 React Dashboard 重构
│   │   ├── 💬 Tailwind CSS 配置
│   │   └── ...
│   ├── 🐍 Backend API (8)
│   │   ├── 💬 FastAPI 性能优化
│   │   └── ...
│   ├── 📝 Documentation (5)
│   └── 📂 Uncategorized (15)               [默认项目]
│
├── 💬 All Conversations                     [修改：原 Conversations]
│   ├── 💬 对话标题 1
│   │   ├── 📁 Conversation File (.pb)
│   │   ├── 🧠 Brain Data (15 files)       [显示文件数]
│   │   ├── 📝 Annotations (.pbtxt)
│   │   └── 📹 Browser Recordings (3 files)
│   └── ...
│
├── ⚡ Quick Actions
│   ├── 🆕 New Project
│   ├── 🔄 Refresh All
│   └── 🗑️ Bulk Delete
│
└── [Statistics 视图已移除]
```

### 2. Dashboard UI（重构）

#### 布局结构

```
┌─────────────────────────────────────────────────────────┐
│  🚀 Antigravity Project Manager                         │
├─────────────────────────────────────────────────────────┤
│                                                           │
│  📊 Overview                                             │
│  ┌────────┬────────┬────────┬────────┐                 │
│  │ Projects│ Convs  │ Files  │ Size   │                 │
│  │   12    │  156   │  2.3K  │ 45MB   │                 │
│  └────────┴────────┴────────┴────────┘                 │
│                                                           │
│  🗂️ Projects                                [+ New]      │
│  ┌─────────────────────────────────────────────────┐   │
│  │ 🎨 Frontend Development              (12 convs) │←──│
│  │   ├─ 💬 React Dashboard 重构          [drag]    │   │
│  │   ├─ 💬 Tailwind CSS 配置             [drag]    │   │
│  │   └─ 💬 Component Library 设计        [drag]    │   │
│  │                                                   │   │
│  │ 🐍 Backend API                        (8 convs)  │   │
│  │   ├─ 💬 FastAPI 性能优化              [drag]    │   │
│  │   └─ 💬 Database Migration            [drag]    │   │
│  │                                                   │   │
│  │ 📂 Uncategorized                      (15 convs) │   │
│  │   ├─ 💬 Quick Notes                   [drag]    │   │
│  │   └─ ...                                         │   │
│  └─────────────────────────────────────────────────┘   │
│                                                           │
│  ⚙️ Actions                                              │
│  [📝 Edit Projects] [🗑️ Bulk Delete] [📤 Export]        │
│                                                           │
└─────────────────────────────────────────────────────────┘
```

#### 拖拽交互

1. **Project 间拖拽 Conversation**
   ```
   用户操作：拖动 "React Dashboard 重构" 
   从 "Frontend Development" 到 "Backend API"
   
   效果：
   - 从源 Project 移除
   - 添加到目标 Project
   - 更新 project_store.json
   - 刷新界面
   ```

2. **调整 Project 顺序**
   ```
   用户操作：拖动 "Backend API" 到 "Frontend Development" 上方
   
   效果：
   - 调整 order 字段
   - 重新排序显示
   - 更新 project_store.json
   ```

3. **批量操作**
   ```
   多选 Conversations → 拖到 Project → 批量移动
   ```

---

## 🎨 前端实现

### 1. Dashboard HTML 结构

```html
<div class="dashboard-container">
  <!-- Overview Stats -->
  <div class="overview">
    <div class="stat-card">
      <div class="stat-value">{{projectCount}}</div>
      <div class="stat-label">Projects</div>
    </div>
    <!-- More stats -->
  </div>

  <!-- Project List -->
  <div class="projects-section">
    <div class="section-header">
      <h2>🗂️ Projects</h2>
      <button onclick="createNewProject()">+ New</button>
    </div>

    <div class="projects-list" id="projectsList">
      <!-- Each project -->
      <div class="project-item" 
           data-project-id="{{projectId}}"
           draggable="true"
           ondragstart="onProjectDragStart(event)"
           ondrop="onProjectDrop(event)"
           ondragover="allowDrop(event)">
        
        <div class="project-header" onclick="toggleProject('{{projectId}}')">
          <span class="project-icon">{{icon}}</span>
          <span class="project-name">{{name}}</span>
          <span class="project-count">({{count}} convs)</span>
          <span class="project-toggle">▼</span>
        </div>

        <div class="project-conversations" 
             id="project-{{projectId}}-convs"
             ondrop="onConversationDrop(event, '{{projectId}}')"
             ondragover="allowDrop(event)">
          
          <!-- Each conversation -->
          <div class="conversation-item"
               data-conv-id="{{convId}}"
               draggable="true"
               ondragstart="onConvDragStart(event)">
            <span class="conv-icon">💬</span>
            <span class="conv-title">{{title}}</span>
            <button class="conv-remove" onclick="removeConv('{{convId}}')">×</button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Actions -->
  <div class="actions-bar">
    <button onclick="openProjectEditor()">📝 Edit Projects</button>
    <button onclick="bulkDelete()">🗑️ Bulk Delete</button>
    <button onclick="exportProjects()">📤 Export</button>
  </div>
</div>
```

### 2. 拖拽 JavaScript 实现

```javascript
const vscode = acquireVsCodeApi();

let draggedItem = null;
let draggedType = null; // 'project' | 'conversation'

// Project 拖拽开始
function onProjectDragStart(event) {
  draggedType = 'project';
  draggedItem = event.currentTarget.dataset.projectId;
  event.dataTransfer.effectAllowed = 'move';
  event.currentTarget.style.opacity = '0.5';
}

// Conversation 拖拽开始
function onConvDragStart(event) {
  draggedType = 'conversation';
  draggedItem = event.currentTarget.dataset.convId;
  event.dataTransfer.effectAllowed = 'move';
  event.currentTarget.style.opacity = '0.5';
  event.stopPropagation();
}

// 允许 drop
function allowDrop(event) {
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
}

// Project 上的 drop（调整顺序）
function onProjectDrop(event) {
  event.preventDefault();
  event.stopPropagation();

  if (draggedType === 'project') {
    const targetProjectId = event.currentTarget.dataset.projectId;
    
    vscode.postMessage({
      command: 'reorderProjects',
      draggedProjectId: draggedItem,
      targetProjectId: targetProjectId
    });
  }
}

// Conversation 区域的 drop（移动 conversation）
function onConversationDrop(event, targetProjectId) {
  event.preventDefault();
  event.stopPropagation();

  if (draggedType === 'conversation') {
    vscode.postMessage({
      command: 'moveConversation',
      conversationId: draggedItem,
      targetProjectId: targetProjectId
    });
  }
}

// 创建新 Project
function createNewProject() {
  const name = prompt('Project Name:');
  if (!name) return;

  const icon = prompt('Project Icon (emoji):', '📁');
  const color = prompt('Project Color (hex):', '#4A90E2');

  vscode.postMessage({
    command: 'createProject',
    name,
    icon,
    color
  });
}

// 删除 Conversation 从 Project
function removeConv(convId) {
  if (confirm('Remove this conversation from the project?')) {
    vscode.postMessage({
      command: 'removeConversationFromProject',
      conversationId: convId
    });
  }
}

// 展开/折叠 Project
function toggleProject(projectId) {
  const convList = document.getElementById(`project-${projectId}-convs`);
  convList.classList.toggle('expanded');
}
```

### 3. CSS 样式

```css
.dashboard-container {
  padding: 20px;
  max-width: 1200px;
  margin: 0 auto;
}

.overview {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 15px;
  margin-bottom: 30px;
}

.stat-card {
  background: var(--vscode-editor-inactiveSelectionBackground);
  padding: 20px;
  border-radius: 8px;
  text-align: center;
}

.projects-section {
  margin-bottom: 30px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 15px;
}

.projects-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.project-item {
  background: var(--vscode-editor-background);
  border: 1px solid var(--vscode-panel-border);
  border-radius: 6px;
  overflow: hidden;
  transition: all 0.2s;
}

.project-item:hover {
  border-color: var(--vscode-focusBorder);
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}

.project-item.dragging {
  opacity: 0.5;
}

.project-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 15px;
  cursor: pointer;
  background: var(--vscode-editor-inactiveSelectionBackground);
}

.project-header:hover {
  background: var(--vscode-list-hoverBackground);
}

.project-icon {
  font-size: 20px;
}

.project-name {
  flex: 1;
  font-weight: 600;
}

.project-count {
  color: var(--vscode-descriptionForeground);
  font-size: 12px;
}

.project-conversations {
  max-height: 0;
  overflow: hidden;
  transition: max-height 0.3s ease;
  background: var(--vscode-editor-background);
}

.project-conversations.expanded {
  max-height: 1000px;
  padding: 10px;
}

.conversation-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 4px;
  cursor: move;
  transition: background 0.2s;
}

.conversation-item:hover {
  background: var(--vscode-list-hoverBackground);
}

.conversation-item.dragging {
  opacity: 0.5;
}

.conv-icon {
  font-size: 16px;
}

.conv-title {
  flex: 1;
  font-size: 13px;
}

.conv-remove {
  opacity: 0;
  background: none;
  border: none;
  color: var(--vscode-errorForeground);
  cursor: pointer;
  padding: 2px 6px;
  border-radius: 3px;
}

.conversation-item:hover .conv-remove {
  opacity: 1;
}

.conv-remove:hover {
  background: var(--vscode-errorBackground);
}

.actions-bar {
  display: flex;
  gap: 10px;
  padding: 15px;
  background: var(--vscode-editor-background);
  border-radius: 6px;
}

button {
  padding: 8px 16px;
  background: var(--vscode-button-background);
  color: var(--vscode-button-foreground);
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

button:hover {
  background: var(--vscode-button-hoverBackground);
}
```

---

## 🔨 命令实现

### commands/index.ts 扩展

```typescript
import { ProjectService } from '../services/projectService';

export function registerCommands(context: vscode.ExtensionContext) {
  const projectService = ProjectService.getInstance();

  // 创建 Project
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.createProject', async () => {
      const name = await vscode.window.showInputBox({
        prompt: 'Project Name',
        placeHolder: 'e.g., Frontend Development'
      });
      if (!name) return;

      const icon = await vscode.window.showInputBox({
        prompt: 'Project Icon (emoji)',
        placeHolder: '📁',
        value: '📁'
      });

      const project = projectService.createProject({ name, icon });
      vscode.window.showInformationMessage(`Project "${name}" created`);
    })
  );

  // 编辑 Project
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.editProject', async (projectId: string) => {
      const project = projectService.getProject(projectId);
      if (!project) return;

      const name = await vscode.window.showInputBox({
        prompt: 'Project Name',
        value: project.name
      });
      if (!name) return;

      projectService.updateProject(projectId, { name });
      vscode.window.showInformationMessage(`Project updated`);
    })
  );

  // 删除 Project
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.deleteProject', async (projectId: string) => {
      const project = projectService.getProject(projectId);
      if (!project) return;

      const confirm = await vscode.window.showWarningMessage(
        `Delete project "${project.name}"? Conversations will be moved to Uncategorized.`,
        { modal: true },
        'Delete'
      );
      if (confirm !== 'Delete') return;

      projectService.deleteProject(projectId);
      vscode.window.showInformationMessage(`Project deleted`);
    })
  );

  // 分配 Conversation 到 Project
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.assignToProject', async (convId: string) => {
      const projects = projectService.getAllProjects();
      const items = projects.map(p => ({
        label: `${p.icon || '📁'} ${p.name}`,
        description: `${p.conversationIds.length} conversations`,
        projectId: p.id
      }));

      const selected = await vscode.window.showQuickPick(items, {
        placeHolder: 'Select a project'
      });
      if (!selected) return;

      projectService.addConversationToProject(convId, selected.projectId);
      vscode.window.showInformationMessage(`Assigned to ${selected.label}`);
    })
  );

  // Dashboard 消息处理
  context.subscriptions.push(
    vscode.commands.registerCommand('antigravity.openDashboard', async () => {
      const panel = vscode.window.createWebviewPanel(
        'antigravityDashboard',
        'Antigravity Project Manager',
        vscode.ViewColumn.One,
        { enableScripts: true }
      );

      const { GeminiDataService } = require('../services');
      const geminiService = GeminiDataService.getInstance();
      const conversations = await geminiService.getConversations();
      const projects = projectService.getAllProjects();

      panel.webview.html = getDashboardHtml(conversations, projects);

      // 处理 webview 消息
      panel.webview.onDidReceiveMessage(async (message: any) => {
        switch (message.command) {
          case 'createProject':
            projectService.createProject({
              name: message.name,
              icon: message.icon,
              color: message.color
            });
            break;

          case 'moveConversation':
            projectService.addConversationToProject(
              message.conversationId,
              message.targetProjectId
            );
            break;

          case 'reorderProjects':
            // 实现顺序调整逻辑
            break;

          case 'removeConversationFromProject':
            projectService.removeConversationFromProject(message.conversationId);
            break;
        }

        // 刷新 webview
        const updatedProjects = projectService.getAllProjects();
        panel.webview.html = getDashboardHtml(conversations, updatedProjects);
      });
    })
  );
}
```

---

## 📦 侧边栏文件数量显示

### geminiDataExplorerProvider.ts 修改

```typescript
// 修改 getDataFolders 方法
private async getDataFolders(conv: GeminiConversation): Promise<GeminiDataExplorerItem[]> {
  const folders: GeminiDataExplorerItem[] = [];

  // Brain Data - 显示文件数量
  if (conv.dataLocations.brain === '✓') {
    const brainPath = this.geminiDataService.getBrainPath(conv.uuid);
    const fileCount = await this.countFilesInDirectory(brainPath);
    
    folders.push(
      new GeminiDataExplorerItem(
        `🧠 Brain Data (${fileCount} files)`,  // 显示文件数
        'dataFolder',
        'brain',
        conv,
        brainPath,
        undefined,
        vscode.TreeItemCollapsibleState.Collapsed
      )
    );
  }

  // Browser Recordings - 显示文件数量
  if (conv.dataLocations.browser_recordings === '✓') {
    const recPath = this.geminiDataService.getBrowserRecordingsPath(conv.uuid);
    const fileCount = await this.countFilesInDirectory(recPath);
    
    folders.push(
      new GeminiDataExplorerItem(
        `📹 Browser Recordings (${fileCount} files)`,
        'dataFolder',
        'browser_recordings',
        conv,
        recPath,
        undefined,
        vscode.TreeItemCollapsibleState.Collapsed
      )
    );
  }

  return folders;
}

// 新增：统计文件数量的方法
private async countFilesInDirectory(dirPath: string): Promise<number> {
  try {
    const files = await scanDirectory(dirPath);
    return files.length;
  } catch (error) {
    return 0;
  }
}
```

---

## 🗑️ 移除 Statistics 视图

### package.json 修改

```json
{
  "contributes": {
    "views": {
      "antigravity-manager": [
        {
          "id": "antigravity.conversationExplorer",
          "name": "Conversations"
        },
        // 移除以下内容：
        // {
        //   "id": "antigravity.statistics",
        //   "name": "Statistics",
        //   "type": "webview"
        // },
        {
          "id": "antigravity.quickActions",
          "name": "Quick Actions"
        }
      ]
    }
  }
}
```

### extension.ts 修改

```typescript
// 移除 StatisticsViewProvider 的导入和注册
// import { StatisticsViewProvider } from './providers';
// let statisticsViewProvider: StatisticsViewProvider;

export async function activate(context: vscode.ExtensionContext) {
  // ... 其他代码 ...

  // 移除以下代码：
  // statisticsViewProvider = new StatisticsViewProvider(context.extensionUri);
  // context.subscriptions.push(
  //   vscode.window.registerWebviewViewProvider(
  //     StatisticsViewProvider.viewType,
  //     statisticsViewProvider
  //   )
  // );
}
```

---

## 📅 实施步骤

### Phase 1: 数据层 (4-5 小时)
- [ ] 创建 `ProjectService` 类
- [ ] 实现 CRUD 操作
- [ ] 实现持久化存储（JSON）
- [ ] 单元测试

### Phase 2: 侧边栏优化 (2-3 小时)
- [ ] 文件数量统计方法
- [ ] 修改 Brain/Recordings 节点显示
- [ ] 移除 Statistics 视图
- [ ] 测试验证

### Phase 3: Dashboard UI (5-6 小时)
- [ ] 重构 Dashboard HTML 结构
- [ ] 实现 Project 列表展示
- [ ] CSS 样式编写
- [ ] 响应式布局

### Phase 4: 拖拽功能 (4-5 小时)
- [ ] Conversation 拖拽逻辑
- [ ] Project 拖拽逻辑
- [ ] 拖拽视觉反馈
- [ ] 消息通信实现

### Phase 5: 命令集成 (3-4 小时)
- [ ] 注册 Project 管理命令
- [ ] Dashboard 消息处理
- [ ] 右键菜单集成
- [ ] 快捷键绑定

### Phase 6: 测试优化 (3-4 小时)
- [ ] 功能测试
- [ ] 性能测试
- [ ] 边界情况处理
- [ ] 用户体验优化

**总计**: 21-27 小时

---

## ✅ 验收标准

### 功能验收
- [ ] 用户可创建/编辑/删除 Project
- [ ] Conversation 可分配到 Project
- [ ] Dashboard 显示 Project 列表和 Conversations
- [ ] 拖拽移动 Conversation 工作正常
- [ ] 拖拽调整 Project 顺序工作正常
- [ ] Brain Data 显示文件数量
- [ ] Statistics 视图已移除
- [ ] 数据持久化正常

### 性能验收
- [ ] 加载 50 个 Projects < 500ms
- [ ] 拖拽操作响应 < 100ms
- [ ] 文件数量统计 < 1s

### UX 验收
- [ ] 拖拽操作流畅
- [ ] 视觉反馈清晰
- [ ] 错误提示友好
- [ ] 支持键盘操作

---

## 🎯 关键文件清单

### 新增文件
- `src/services/projectService.ts` (核心服务)
- `~/.gemini/antigravity/project_store.json` (数据存储)

### 修改文件
- `src/commands/index.ts` (新增命令)
- `src/providers/geminiDataExplorerProvider.ts` (文件数量)
- `src/extension.ts` (移除 Statistics)
- `package.json` (移除 Statistics 视图定义)

---

## 📊 数据示例

### project_store.json

```json
{
  "version": "1.0.0",
  "projects": [
    {
      "id": "proj-001",
      "name": "Frontend Development",
      "description": "React and UI work",
      "color": "#4A90E2",
      "icon": "🎨",
      "conversationIds": [
        "uuid-001",
        "uuid-002",
        "uuid-003"
      ],
      "order": 0,
      "createdAt": 1706918400000,
      "updatedAt": 1706918400000,
      "archived": false
    },
    {
      "id": "proj-002",
      "name": "Backend API",
      "icon": "🐍",
      "conversationIds": ["uuid-004"],
      "order": 1,
      "createdAt": 1706918400000,
      "updatedAt": 1706918400000
    }
  ],
  "defaultProjectId": "proj-uncategorized",
  "lastModified": 1706918400000
}
```

---

**状态**: ✅ 就绪  
**优先级**: P0  
**预计工时**: 21-27 小时

