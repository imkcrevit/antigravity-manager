# 侧边栏 Projects 视图独立展示 - 完整工作计划

**版本**: 2.0  
**日期**: 2026-02-03  
**优先级**: P0（核心功能）  
**状态**: 待实施

---

## 📋 需求分析与问题识别

### 当前问题
根据 `IMPROVEMENT_SUMMARY.md` 分析，当前架构存在以下问题：

1. **Projects 与 Conversations 混合在一起**
   - 现状：Projects 信息只在 Dashboard 中显示
   - 问题：用户无法在侧边栏快速访问 Project
   - 影响：降低了 Project 管理的便捷性

2. **缺少独立的 Project 视图**
   - 现状：Conversations 视图按 UUID 分组显示所有对话
   - 问题：无法按项目维度快速筛选和组织对话
   - 影响：大量对话时（100+）难以管理

3. **视图结构不够清晰**
   - 现状：All Conversations 视图承担过多职责
   - 问题：Project 分组、文件查看混在一起
   - 影响：用户认知负担大，操作效率低

### 用户核心诉求
> "我希望在侧边栏展示图标（独立视图），点击后可以显示 conversation 和其他构造，而不是现在合并于 explorer 中"

**解读**：
- ✅ 需要一个**独立的 Projects 树视图**
- ✅ 点击 Project 展开显示其下的 conversations
- ✅ Conversations 视图保持独立，显示所有对话
- ✅ 两个视图各司其职，互不干扰

---

## 🎯 目标架构设计

### 1. 侧边栏视图结构（改进后）

```
Antigravity Manager [自定义 SVG 图标]
│
├── 📁 Projects                                    [视图 1: 按项目组织]
│   ├── 🎨 Frontend Development (12 convs)       [可展开 Project]
│   │   ├── 💬 React Dashboard 重构              [conversation]
│   │   │   ├── 📁 Conversation File (.pb)       [可点击打开]
│   │   │   ├── 🧠 Brain Data (15 files)         [可展开查看文件]
│   │   │   ├── 📝 Annotations (.pbtxt)
│   │   │   └── 📹 Browser Recordings (3 files)
│   │   ├── 💬 Tailwind CSS 配置
│   │   └── 💬 Component Library 设计
│   │
│   ├── 🐍 Backend API (8 convs)
│   │   ├── 💬 FastAPI 性能优化
│   │   └── 💬 Database Migration
│   │
│   ├── 📝 Documentation (5 convs)
│   │   └── 💬 API Reference 文档
│   │
│   └── 📂 Uncategorized (15 convs)              [默认项目]
│       └── 💬 Quick Notes
│
├── 💬 All Conversations                          [视图 2: 所有对话列表]
│   ├── 💬 对话标题 1
│   │   ├── 📁 Conversation File (.pb)
│   │   ├── 🧠 Brain Data (15 files)
│   │   ├── 📝 Annotations (.pbtxt)
│   │   └── 📹 Browser Recordings (3 files)
│   ├── 💬 对话标题 2
│   └── 💬 对话标题 3
│
└── ⚡ Quick Actions                              [视图 3: 快捷操作]
    ├── 🆕 New Project
    ├── 📁 Assign to Project
    ├── 🔄 Refresh All
    └── 🗑️ Bulk Delete

[Statistics 视图已移除]
```

### 2. 视图功能对比

| 视图 | 职责 | 组织方式 | 用户场景 |
|------|------|---------|---------|
| **Projects** | 按项目维度管理对话 | Project → Conversations | "我想查看前端项目的所有对话" |
| **All Conversations** | 浏览所有对话 | 扁平列表（按时间/标题） | "我想找最近的某个对话" |
| **Quick Actions** | 快速操作入口 | 命令列表 | "我想批量删除或创建项目" |

### 3. 用户操作流程

#### 场景 1：按项目查找对话
```
1. 点击侧边栏 "Projects" 视图
2. 展开 "🎨 Frontend Development"
3. 看到该项目下的 12 个对话
4. 点击 "React Dashboard 重构"
5. 展开查看 Brain/Annotations 文件
```

#### 场景 2：将对话归类到项目
```
1. 在 "All Conversations" 视图中找到对话
2. 右键点击对话
3. 选择 "Assign to Project"
4. 选择目标项目（如 "Frontend Development"）
5. 对话自动出现在 Projects 视图的对应项目下
```

#### 场景 3：创建新项目
```
方式 A（侧边栏）:
1. 点击 "Quick Actions" 视图
2. 点击 "🆕 New Project"
3. 输入项目名称、图标、颜色
4. 项目出现在 Projects 视图顶部

方式 B（Dashboard）:
1. Ctrl+Shift+A 打开 Dashboard
2. 点击 "+ New Project" 按钮
3. 输入项目信息
4. 在 Dashboard 拖拽 conversations 到新项目
```

---

## 🔧 技术实现方案

### 1. 视图容器配置（package.json）

```json
{
  "contributes": {
    "viewsContainers": {
      "activitybar": [
        {
          "id": "antigravity-manager",
          "title": "Antigravity Manager",
          "icon": "media/icons/sidebar.svg"
        }
      ]
    },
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
}
```

### 2. Projects 视图 Provider（新建）

**文件**: `src/providers/projectTreeProvider.ts`

```typescript
import * as vscode from 'vscode';
import { ProjectService } from '../services/projectService';
import { GeminiDataService } from '../services/geminiDataService';

type ItemType = 'project' | 'conversation' | 'dataFile';

export class ProjectTreeItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly itemType: ItemType,
    public readonly project?: any,
    public readonly conversation?: any,
    public readonly dataType?: string,
    public readonly filePath?: string,
    collapsibleState?: vscode.TreeItemCollapsibleState
  ) {
    super(label, collapsibleState);
    this.setupItem();
  }

  private setupItem(): void {
    if (this.itemType === 'project') {
      this.iconPath = new vscode.ThemeIcon('folder-library');
      this.description = `(${this.project.conversationIds.length} convs)`;
      this.contextValue = 'project';
      this.collapsibleState = vscode.TreeItemCollapsibleState.Collapsed;
    } else if (this.itemType === 'conversation') {
      this.iconPath = new vscode.ThemeIcon('comment');
      this.contextValue = 'projectConversation';
      this.collapsibleState = vscode.TreeItemCollapsibleState.Collapsed;
    } else if (this.itemType === 'dataFile') {
      // Brain/Annotations 等数据文件
      this.setupDataFileIcon();
      this.contextValue = 'dataFile';
    }
  }

  private setupDataFileIcon(): void {
    switch (this.dataType) {
      case 'pb':
        this.iconPath = new vscode.ThemeIcon('file-binary');
        break;
      case 'brain':
        this.iconPath = new vscode.ThemeIcon('folder');
        break;
      case 'annotations':
        this.iconPath = new vscode.ThemeIcon('note');
        break;
      case 'browser_recordings':
        this.iconPath = new vscode.ThemeIcon('device-camera-video');
        break;
    }
  }
}

export class ProjectTreeProvider implements vscode.TreeDataProvider<ProjectTreeItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<ProjectTreeItem | undefined | null | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private projectService: ProjectService;
  private geminiDataService: GeminiDataService;

  constructor() {
    this.projectService = ProjectService.getInstance();
    this.geminiDataService = GeminiDataService.getInstance();
  }

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: ProjectTreeItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: ProjectTreeItem): Promise<ProjectTreeItem[]> {
    if (!element) {
      // 根级别：返回所有 Projects
      const projects = this.projectService.getAllProjects();
      return projects.map(proj => new ProjectTreeItem(
        `${proj.icon || '📁'} ${proj.name}`,
        'project',
        proj
      ));
    }

    if (element.itemType === 'project' && element.project) {
      // Project 级别：返回该项目下的所有 conversations
      const conversations = await this.geminiDataService.getConversations();
      const projectConvs = conversations.filter(
        conv => element.project.conversationIds.includes(conv.uuid)
      );

      return projectConvs.map(conv => new ProjectTreeItem(
        conv.title,
        'conversation',
        undefined,
        conv
      ));
    }

    if (element.itemType === 'conversation' && element.conversation) {
      // Conversation 级别：返回数据文件
      const conv = element.conversation;
      const items: ProjectTreeItem[] = [];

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

    return [];
  }

  private async countFiles(dirPath: string): Promise<number> {
    // 复用现有的文件扫描逻辑
    const { scanDirectory } = require('../utils');
    try {
      const files = await scanDirectory(dirPath);
      return files.length;
    } catch {
      return 0;
    }
  }

  dispose(): void {}
}
```

### 3. 命令注册（扩展）

**文件**: `src/commands/index.ts`

```typescript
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
      value: '📁'
    });

    const color = await vscode.window.showInputBox({
      prompt: 'Project Color (hex)',
      value: '#4A90E2'
    });

    const project = projectService.createProject({ name, icon, color });
    projectTreeProvider.refresh();
    vscode.window.showInformationMessage(`Project "${name}" created`);
  })
);

// 分配 Conversation 到 Project
context.subscriptions.push(
  vscode.commands.registerCommand('antigravity.assignToProject', async (item: any) => {
    const convUuid = item?.conversation?.uuid;
    if (!convUuid) {
      vscode.window.showErrorMessage('No conversation selected');
      return;
    }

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

    projectService.addConversationToProject(convUuid, selected.projectId);
    projectTreeProvider.refresh();
    vscode.window.showInformationMessage(`Assigned to ${selected.label}`);
  })
);

// 从 Project 移除 Conversation
context.subscriptions.push(
  vscode.commands.registerCommand('antigravity.removeFromProject', async (item: any) => {
    const convUuid = item?.conversation?.uuid;
    if (!convUuid) return;

    const confirm = await vscode.window.showWarningMessage(
      'Remove this conversation from the project?',
      'Remove',
      'Cancel'
    );
    if (confirm !== 'Remove') return;

    projectService.removeConversationFromProject(convUuid);
    projectTreeProvider.refresh();
    vscode.window.showInformationMessage('Removed from project');
  })
);

// 编辑 Project
context.subscriptions.push(
  vscode.commands.registerCommand('antigravity.editProject', async (item: any) => {
    const project = item?.project;
    if (!project) return;

    const name = await vscode.window.showInputBox({
      prompt: 'Project Name',
      value: project.name
    });
    if (!name) return;

    projectService.updateProject(project.id, { name });
    projectTreeProvider.refresh();
    vscode.window.showInformationMessage('Project updated');
  })
);

// 删除 Project
context.subscriptions.push(
  vscode.commands.registerCommand('antigravity.deleteProject', async (item: any) => {
    const project = item?.project;
    if (!project) return;

    if (project.id === 'proj-uncategorized') {
      vscode.window.showErrorMessage('Cannot delete the Uncategorized project');
      return;
    }

    const confirm = await vscode.window.showWarningMessage(
      `Delete project "${project.name}"? Conversations will be moved to Uncategorized.`,
      { modal: true },
      'Delete'
    );
    if (confirm !== 'Delete') return;

    projectService.deleteProject(project.id);
    projectTreeProvider.refresh();
    vscode.window.showInformationMessage('Project deleted');
  })
);
```

### 4. 扩展激活（extension.ts）

```typescript
import { ProjectTreeProvider } from './providers/projectTreeProvider';

let projectTreeProvider: ProjectTreeProvider;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  // 初始化 ProjectService
  const projectService = ProjectService.getInstance();
  projectService.initialize();

  // 创建 Projects 视图
  projectTreeProvider = new ProjectTreeProvider();
  const projectTreeView = vscode.window.createTreeView('antigravity.projectsExplorer', {
    treeDataProvider: projectTreeProvider,
    showCollapseAll: true,
    canSelectMany: false
  });

  // 创建 Conversations 视图（已有）
  const conversationTreeView = vscode.window.createTreeView('antigravity.conversationExplorer', {
    treeDataProvider: geminiDataExplorerProvider,
    showCollapseAll: true,
    canSelectMany: true
  });

  context.subscriptions.push(projectTreeView);
  context.subscriptions.push(conversationTreeView);
  
  // 注册命令时传入 projectTreeProvider
  registerCommands(context, conversationTreeProvider, projectTreeProvider);
}
```

### 5. 右键菜单配置（package.json）

```json
{
  "menus": {
    "view/title": [
      {
        "command": "antigravity.createProject",
        "when": "view == antigravity.projectsExplorer",
        "group": "navigation"
      },
      {
        "command": "antigravity.refreshConversations",
        "when": "view == antigravity.conversationExplorer",
        "group": "navigation"
      }
    ],
    "view/item/context": [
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
      {
        "command": "antigravity.removeFromProject",
        "when": "view == antigravity.projectsExplorer && viewItem == projectConversation",
        "group": "inline@1"
      },
      {
        "command": "antigravity.assignToProject",
        "when": "view == antigravity.conversationExplorer && viewItem == conversation",
        "group": "project@1"
      }
    ]
  }
}
```

---

## 📅 实施步骤与时间估算

### Phase 1: 数据层准备（已完成 ✅）
- [x] ProjectService 实现
- [x] JSON 持久化存储
- [x] 测试 CRUD 操作

### Phase 2: Projects 视图实现（4-5 小时）
- [ ] 创建 `ProjectTreeProvider` 类
- [ ] 实现三层树结构（Project → Conversation → DataFiles）
- [ ] 文件数量统计逻辑
- [ ] 视图刷新机制

### Phase 3: 命令与交互（3-4 小时）
- [ ] 创建 Project 命令
- [ ] 编辑/删除 Project 命令
- [ ] 分配 Conversation 到 Project
- [ ] 从 Project 移除 Conversation
- [ ] 右键菜单配置

### Phase 4: 视图注册与集成（2-3 小时）
- [ ] package.json 视图配置
- [ ] extension.ts 激活逻辑
- [ ] 多个 TreeProvider 协同
- [ ] 命令注册时传递 providers

### Phase 5: Dashboard 集成（3-4 小时）
- [ ] Dashboard 显示 Projects 列表
- [ ] 拖拽移动 Conversation
- [ ] 拖拽调整 Project 顺序
- [ ] WebView 消息通信

### Phase 6: 测试与优化（3-4 小时）
- [ ] 功能测试（创建、编辑、删除）
- [ ] 性能测试（大量 Projects/Conversations）
- [ ] 边界情况处理
- [ ] UI/UX 优化

**总预计时间**: 15-20 小时

---

## ✅ 验收标准

### 功能验收
- [ ] Projects 视图在侧边栏独立显示
- [ ] 点击 Project 展开显示其下的 conversations
- [ ] 点击 conversation 展开显示数据文件
- [ ] Brain/Recordings 显示文件数量
- [ ] 可以创建/编辑/删除 Project
- [ ] 可以将 conversation 分配到 Project
- [ ] 可以从 Project 移除 conversation
- [ ] All Conversations 视图独立工作
- [ ] Quick Actions 视图提供快捷操作
- [ ] Dashboard 支持 Project 管理和拖拽
- [ ] 数据持久化正常（project_store.json）

### 性能验收
- [ ] 加载 50 个 Projects < 500ms
- [ ] 展开 Project 显示 conversations < 200ms
- [ ] 文件数量统计 < 1s
- [ ] 视图切换流畅无卡顿

### UX 验收
- [ ] 视图图标清晰可辨认
- [ ] 右键菜单符合直觉
- [ ] 错误提示友好明确
- [ ] 支持键盘导航
- [ ] 拖拽操作流畅

---

## 🔄 与现有功能的关系

### 不受影响的功能
✅ Title Cache 系统（title_cache.json）  
✅ Brain 文件浏览和编辑器打开  
✅ 批量删除 Gemini conversations  
✅ Dashboard 统计数据显示  

### 需要调整的功能
⚠️ **Conversations 视图**
- 保持现有结构（UUID → DataFiles）
- 新增右键菜单：Assign to Project

⚠️ **Dashboard**
- 新增 Projects 区块
- 支持拖拽管理

⚠️ **命令注册**
- 传入多个 TreeProvider（projectTreeProvider, conversationTreeProvider）

---

## 📊 关键文件清单

### 新增文件
- `src/providers/projectTreeProvider.ts` (核心 Provider)
- `src/providers/projectTreeProvider.test.ts` (单元测试)

### 修改文件
- `src/extension.ts` (注册 Projects 视图)
- `src/commands/index.ts` (新增 Project 命令)
- `src/providers/index.ts` (导出 ProjectTreeProvider)
- `package.json` (视图配置、命令、菜单)

### 保持不变
- `src/services/projectService.ts` (已实现 ✅)
- `src/services/geminiDataService.ts` (已有)
- `src/providers/geminiDataExplorerProvider.ts` (已优化)
- `src/utils/fileUtils.ts` (已有)

---

## 🎁 额外功能（可选实现）

### P2 优先级
- [ ] Project 颜色标记（在树视图中显示彩色图标）
- [ ] Project 搜索功能
- [ ] 导出/导入 Projects 配置
- [ ] Project 统计信息（对话数、文件数、大小）

### P3 优先级
- [ ] Project 层级结构（子 Project）
- [ ] Project 标签系统
- [ ] Project 归档功能
- [ ] Project 模板功能

---

## 🚨 风险与注意事项

### 技术风险
1. **多个 TreeProvider 协同**
   - 风险：Projects 和 Conversations 视图可能状态不同步
   - 缓解：统一使用 ProjectService 和 GeminiDataService 作为单一数据源

2. **性能问题**
   - 风险：大量 Projects 和 Conversations 导致加载慢
   - 缓解：延迟加载、虚拟化列表（如果需要）

3. **数据一致性**
   - 风险：project_store.json 与实际文件系统不一致
   - 缓解：定期同步、错误恢复机制

### 用户体验风险
1. **认知负担**
   - 风险：Projects 和 All Conversations 两个视图可能让用户困惑
   - 缓解：清晰的命名、工具提示、欢迎引导

2. **操作复杂度**
   - 风险：分配 conversation 到 project 步骤多
   - 缓解：拖拽支持、批量操作、快捷键

---

## 📝 后续优化方向

### 短期（1-2 周）
1. Project 颜色标记
2. Project 搜索功能
3. 批量分配 conversations

### 中期（1 个月）
1. Project 层级结构
2. Project 模板
3. 智能推荐（AI 自动分类）

### 长期（3 个月）
1. Project 协作功能
2. Project 云同步
3. Project 分析报告

---

**状态**: ✅ 计划就绪，待评审  
**下一步**: 评审通过后开始 Phase 2 实施  
**负责人**: 开发团队  
**预计完成**: Phase 2-6 共 15-20 小时
