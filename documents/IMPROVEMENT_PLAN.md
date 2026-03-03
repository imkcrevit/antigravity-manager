# Antigravity Manager 改进工作计划

**文档版本**: 1.0  
**创建日期**: 2026-02-02  
**状态**: 待实施

---

## 📋 改进需求概述

### 1. 自定义侧边栏图标
**当前状态**: 使用 VSCode 内置图标 `$(comment-discussion)`  
**目标**: 使用自定义 SVG 图标，展示独特的品牌标识

### 2. 按 UUID 重组数据结构
**当前状态**: 按类型分组（Conversations/Brain/Annotations/Browser Recordings）  
**目标**: 按 UUID 分组，每个对话下显示其拥有的所有数据类型

### 3. 优化 Dashboard 界面
**当前状态**: 信息过载，UI 杂乱  
**目标**: 简化界面，突出核心功能，提升用户体验

---

## 🎯 详细实施计划

### 任务 1: 自定义侧边栏图标

#### 1.1 设计图标
- **文件位置**: `media/icons/sidebar.svg`
- **设计要求**:
  - 尺寸: 28x28px (视网膜屏 56x56px)
  - 格式: SVG 矢量图
  - 颜色: 单色，支持深色/浅色主题自适应
  - 主题: 体现 "反重力" 概念，可使用上升箭头、对话气泡等元素组合
- **备选方案**: 如已存在 `sidebar.svg`，评估是否需要重新设计

#### 1.2 修改配置文件
**文件**: `package.json`

**修改位置**: Line 32
```json
"icon": "media/icons/sidebar.svg"
```

**修改为**:
```json
"icon": "media/icons/sidebar.svg"
```

**完整修改**:
```json
"viewsContainers": {
  "activitybar": [
    {
      "id": "antigravity-manager",
      "title": "Antigravity Manager",
      "icon": "media/icons/sidebar.svg"  // 修改此行
    }
  ]
}
```

#### 1.3 测试验证
- [ ] 编译扩展: `npm run compile`
- [ ] F5 调试运行
- [ ] 检查侧边栏图标显示
- [ ] 测试深色/浅色主题切换

---

### 任务 2: 按 UUID 重组数据结构

#### 2.1 数据模型分析

**当前结构**:
```
📁 Conversations (.pb) (74)
├── 对话标题 1
├── 对话标题 2
└── ...

🧠 Brain Data (73)
├── 对话标题 1
├── 对话标题 3
└── ...

📝 Annotations (.pbtxt) (41)
📹 Browser Recordings (4)
```

**目标结构**:
```
💬 对话标题 1
├── 📁 Conversation File (.pb)
├── 🧠 Brain Data
├── 📝 Annotations (.pbtxt)
└── 📹 Browser Recording

💬 对话标题 2
├── 📁 Conversation File (.pb)
└── 🧠 Brain Data

💬 对话标题 3
├── 📁 Conversation File (.pb)
├── 🧠 Brain Data
└── 📝 Annotations (.pbtxt)
```

#### 2.2 修改 TreeItem 数据结构

**文件**: `src/providers/geminiDataExplorerProvider.ts`

**修改 GeminiDataExplorerItem 类**:
```typescript
export class GeminiDataExplorerItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly itemType: 'conversation' | 'dataFile',  // 修改类型
    public readonly fileType?: 'pb' | 'brain' | 'annotations' | 'browser_recordings',
    public readonly conversation?: GeminiConversation,
    public readonly filePath?: string,  // 新增：文件路径
    public readonly collapsibleState: vscode.TreeItemCollapsibleState = vscode.TreeItemCollapsibleState.None
  ) {
    super(label, collapsibleState);
    this.setupItem();
  }

  private setupItem(): void {
    if (this.itemType === 'conversation') {
      // 对话节点
      this.iconPath = new vscode.ThemeIcon('comment');
      this.description = `UUID: ${this.conversation?.uuid.substring(0, 8)}...`;
      this.contextValue = 'conversation';
    } else if (this.itemType === 'dataFile') {
      // 数据文件节点
      switch (this.fileType) {
        case 'pb':
          this.iconPath = new vscode.ThemeIcon('file-binary');
          this.label = '📁 Conversation File (.pb)';
          break;
        case 'brain':
          this.iconPath = new vscode.ThemeIcon('folder');
          this.label = '🧠 Brain Data';
          break;
        case 'annotations':
          this.iconPath = new vscode.ThemeIcon('note');
          this.label = '📝 Annotations (.pbtxt)';
          break;
        case 'browser_recordings':
          this.iconPath = new vscode.ThemeIcon('device-camera-video');
          this.label = '📹 Browser Recording';
          break;
      }
      this.contextValue = 'dataFile';
      // 点击文件节点显示文件路径
      if (this.filePath) {
        this.command = {
          command: 'antigravity.openFilePath',
          title: 'Show File Path',
          arguments: [this.filePath]
        };
      }
    }
  }
}
```

#### 2.3 修改 getChildren 方法

**文件**: `src/providers/geminiDataExplorerProvider.ts`

```typescript
async getChildren(element?: GeminiDataExplorerItem): Promise<GeminiDataExplorerItem[]> {
  if (!element) {
    // 根级别 - 返回所有对话
    return this.conversations.map(conv =>
      new GeminiDataExplorerItem(
        conv.title,
        'conversation',
        undefined,
        conv,
        undefined,
        vscode.TreeItemCollapsibleState.Collapsed
      )
    );
  }

  // 对话级别 - 返回该对话拥有的所有数据文件
  if (element.itemType === 'conversation' && element.conversation) {
    const conv = element.conversation;
    const dataFiles: GeminiDataExplorerItem[] = [];

    // 检查每种数据类型并添加
    if (conv.dataLocations.conversations === '✓') {
      dataFiles.push(
        new GeminiDataExplorerItem(
          '📁 Conversation File (.pb)',
          'dataFile',
          'pb',
          conv,
          conv.filePath,  // 从 GeminiConversation 获取文件路径
          vscode.TreeItemCollapsibleState.None
        )
      );
    }

    if (conv.dataLocations.brain === '✓') {
      dataFiles.push(
        new GeminiDataExplorerItem(
          '🧠 Brain Data',
          'dataFile',
          'brain',
          conv,
          conv.brainPath,  // 需要在 GeminiConversation 中添加路径字段
          vscode.TreeItemCollapsibleState.None
        )
      );
    }

    if (conv.dataLocations.annotations === '✓') {
      dataFiles.push(
        new GeminiDataExplorerItem(
          '📝 Annotations (.pbtxt)',
          'dataFile',
          'annotations',
          conv,
          conv.annotationsPath,
          vscode.TreeItemCollapsibleState.None
        )
      );
    }

    if (conv.dataLocations.browser_recordings === '✓') {
      dataFiles.push(
        new GeminiDataExplorerItem(
          '📹 Browser Recording',
          'dataFile',
          'browser_recordings',
          conv,
          conv.browserRecordingsPath,
          vscode.TreeItemCollapsibleState.None
        )
      );
    }

    return dataFiles;
  }

  return [];
}
```

#### 2.4 更新 GeminiConversation 模型

**文件**: `src/services/geminiDataService.ts`

在 `GeminiConversation` 接口中添加文件路径字段:
```typescript
export interface GeminiConversation {
  uuid: string;
  title: string;
  filePath: string;  // .pb 文件路径
  brainPath?: string;  // brain 文件夹路径
  annotationsPath?: string;  // .pbtxt 文件路径
  browserRecordingsPath?: string;  // 录制文件路径
  dataLocations: {
    conversations: string;
    brain: string;
    annotations: string;
    browser_recordings: string;
  };
}
```

在 `getConversations()` 方法中填充这些路径字段。

#### 2.5 添加新命令

**文件**: `src/commands/index.ts`

添加 `openFilePath` 命令:
```typescript
context.subscriptions.push(
  vscode.commands.registerCommand('antigravity.openFilePath', async (filePath: string) => {
    const result = await vscode.window.showInformationMessage(
      `File Location:\n${filePath}`,
      'Copy Path',
      'Open Folder',
      'Close'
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
```

同时在 `package.json` 中注册命令:
```json
{
  "command": "antigravity.openFilePath",
  "title": "Show File Path",
  "category": "Antigravity"
}
```

#### 2.6 更新右键菜单

**文件**: `package.json`

修改 `menus.view/item/context` 部分，为 `dataFile` 类型添加上下文菜单:
```json
"menus": {
  "view/item/context": [
    {
      "command": "antigravity.openFilePath",
      "when": "view == antigravity.conversationExplorer && viewItem == dataFile",
      "group": "inline@1"
    },
    {
      "command": "antigravity.openConversation",
      "when": "view == antigravity.conversationExplorer && viewItem == conversation",
      "group": "inline@1"
    },
    {
      "command": "antigravity.deleteConversation",
      "when": "view == antigravity.conversationExplorer && viewItem == conversation",
      "group": "inline@2"
    }
  ]
}
```

#### 2.7 测试验证
- [ ] 测试树形结构正确展示
- [ ] 验证每个对话显示其所有数据文件
- [ ] 测试点击数据文件节点显示路径
- [ ] 验证排序（按标题/时间）
- [ ] 测试空数据情况（某对话无 brain/annotations）

---

### 任务 3: 优化 Dashboard 界面

#### 3.1 当前问题分析

**存在的问题**:
1. 信息密度过高，难以快速获取关键信息
2. 统计卡片冗余，重复显示相似数据
3. 快速操作按钮功能重叠
4. 树状结构与侧边栏重复
5. 缺乏视觉层次和焦点

#### 3.2 优化目标

**核心原则**:
- **简洁**: 只显示必要信息
- **聚焦**: 突出最常用功能
- **高效**: 减少点击次数
- **美观**: 现代化 UI 设计

#### 3.3 新 Dashboard 设计

**布局结构**:
```
┌─────────────────────────────────────────────┐
│  Antigravity Data Overview                   │
├─────────────────────────────────────────────┤
│                                               │
│  📊 Quick Stats (精简统计)                    │
│  ┌──────────┬──────────┬──────────┬────────┐│
│  │   总对话  │  有标题   │  Brain   │ 注释  ││
│  │    74    │  73      │   73     │  41   ││
│  └──────────┴──────────┴──────────┴────────┘│
│                                               │
│  📂 Data Categories (数据分类)                │
│  ┌───────────────────────────────────────┐  │
│  │ 📁 Conversation Files (.pb)      74   │  │
│  │ 🧠 Brain Data                    73   │  │
│  │ 📝 Annotations (.pbtxt)          41   │  │
│  │ 📹 Browser Recordings             4   │  │
│  └───────────────────────────────────────┘  │
│                                               │
│  ⚡ Quick Actions (快速操作)                  │
│  ┌──────────────────┬──────────────────┐   │
│  │ 🔄 Refresh Data  │ 🗑️ Bulk Delete   │   │
│  └──────────────────┴──────────────────┘   │
│                                               │
│  📍 Storage Location                         │
│  ~/.gemini/antigravity/                      │
│  [Copy Path] [Open in Explorer]              │
│                                               │
└─────────────────────────────────────────────┘
```

#### 3.4 实施细节

**文件**: `src/commands/index.ts` (openDashboard 命令)

**简化的 HTML 结构**:
```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Antigravity Data Overview</title>
  <style>
    body {
      font-family: var(--vscode-font-family);
      padding: 20px;
      color: var(--vscode-foreground);
      background-color: var(--vscode-editor-background);
      max-width: 800px;
      margin: 0 auto;
    }
    
    .header {
      text-align: center;
      margin-bottom: 30px;
      border-bottom: 2px solid var(--vscode-panel-border);
      padding-bottom: 20px;
    }
    
    .header h1 {
      margin: 0;
      font-size: 24px;
      font-weight: 600;
    }
    
    .section {
      margin-bottom: 30px;
    }
    
    .section-title {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 15px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 15px;
    }
    
    .stat-card {
      background: var(--vscode-editor-inactiveSelectionBackground);
      padding: 20px;
      border-radius: 8px;
      text-align: center;
      border: 1px solid var(--vscode-panel-border);
    }
    
    .stat-label {
      font-size: 12px;
      opacity: 0.8;
      margin-bottom: 8px;
    }
    
    .stat-value {
      font-size: 28px;
      font-weight: bold;
      color: var(--vscode-textLink-foreground);
    }
    
    .category-list {
      background: var(--vscode-editor-inactiveSelectionBackground);
      border-radius: 8px;
      border: 1px solid var(--vscode-panel-border);
      overflow: hidden;
    }
    
    .category-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 15px 20px;
      border-bottom: 1px solid var(--vscode-panel-border);
    }
    
    .category-item:last-child {
      border-bottom: none;
    }
    
    .category-label {
      font-size: 14px;
    }
    
    .category-count {
      font-size: 18px;
      font-weight: bold;
      color: var(--vscode-textLink-foreground);
    }
    
    .actions-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 15px;
    }
    
    .action-btn {
      padding: 15px 20px;
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
      font-weight: 500;
      transition: background 0.2s;
    }
    
    .action-btn:hover {
      background: var(--vscode-button-hoverBackground);
    }
    
    .storage-info {
      background: var(--vscode-editor-inactiveSelectionBackground);
      padding: 20px;
      border-radius: 8px;
      border: 1px solid var(--vscode-panel-border);
    }
    
    .storage-path {
      font-family: var(--vscode-editor-font-family);
      font-size: 13px;
      padding: 10px;
      background: var(--vscode-editor-background);
      border-radius: 4px;
      margin: 10px 0;
      word-break: break-all;
    }
    
    .storage-actions {
      display: flex;
      gap: 10px;
      margin-top: 10px;
    }
    
    .small-btn {
      padding: 8px 16px;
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
  </style>
</head>
<body>
  <div class="header">
    <h1>🚀 Antigravity Data Overview</h1>
  </div>
  
  <!-- Quick Stats -->
  <div class="section">
    <div class="section-title">📊 Quick Stats</div>
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">总对话</div>
        <div class="stat-value">${totalConversations}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">有标题</div>
        <div class="stat-value">${withTitle}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Brain</div>
        <div class="stat-value">${brainCount}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">注释</div>
        <div class="stat-value">${annotationsCount}</div>
      </div>
    </div>
  </div>
  
  <!-- Data Categories -->
  <div class="section">
    <div class="section-title">📂 Data Categories</div>
    <div class="category-list">
      <div class="category-item">
        <div class="category-label">📁 Conversation Files (.pb)</div>
        <div class="category-count">${pbCount}</div>
      </div>
      <div class="category-item">
        <div class="category-label">🧠 Brain Data</div>
        <div class="category-count">${brainCount}</div>
      </div>
      <div class="category-item">
        <div class="category-label">📝 Annotations (.pbtxt)</div>
        <div class="category-count">${annotationsCount}</div>
      </div>
      <div class="category-item">
        <div class="category-label">📹 Browser Recordings</div>
        <div class="category-count">${recordingsCount}</div>
      </div>
    </div>
  </div>
  
  <!-- Quick Actions -->
  <div class="section">
    <div class="section-title">⚡ Quick Actions</div>
    <div class="actions-grid">
      <button class="action-btn" onclick="refreshData()">
        🔄 Refresh Data
      </button>
      <button class="action-btn" onclick="bulkDelete()">
        🗑️ Bulk Delete
      </button>
    </div>
  </div>
  
  <!-- Storage Location -->
  <div class="section">
    <div class="section-title">📍 Storage Location</div>
    <div class="storage-info">
      <div class="storage-path">${storagePath}</div>
      <div class="storage-actions">
        <button class="small-btn" onclick="copyPath()">Copy Path</button>
        <button class="small-btn" onclick="openExplorer()">Open in Explorer</button>
      </div>
    </div>
  </div>
  
  <script>
    const vscode = acquireVsCodeApi();
    
    function refreshData() {
      vscode.postMessage({ command: 'refresh' });
    }
    
    function bulkDelete() {
      vscode.postMessage({ command: 'bulkDelete' });
    }
    
    function copyPath() {
      vscode.postMessage({ command: 'copyPath', path: '${storagePath}' });
    }
    
    function openExplorer() {
      vscode.postMessage({ command: 'openExplorer', path: '${storagePath}' });
    }
  </script>
</body>
</html>
```

#### 3.5 移除冗余功能

**需要移除/简化**:
- ❌ 交互式树状结构（与侧边栏重复）
- ❌ 文件查看弹窗（功能整合到侧边栏）
- ❌ 批量选择功能（移至侧边栏的 multi-select）
- ✅ 保留：核心统计、快速操作、存储路径

#### 3.6 测试验证
- [ ] Dashboard 加载速度
- [ ] 统计数据准确性
- [ ] 快速操作按钮功能
- [ ] 响应式布局（不同窗口大小）
- [ ] 主题适配（深色/浅色）

---

## 📅 实施时间表

### 第一阶段: 侧边栏图标 (预计 1-2 小时)
- [ ] 设计/准备 SVG 图标 (30分钟)
- [ ] 修改 package.json 配置 (10分钟)
- [ ] 测试验证 (20分钟)

### 第二阶段: UUID 数据重组 (预计 4-6 小时)
- [ ] 修改数据模型 (1小时)
- [ ] 重构 TreeItem 类 (1.5小时)
- [ ] 修改 getChildren 逻辑 (1.5小时)
- [ ] 添加新命令 (30分钟)
- [ ] 更新菜单配置 (30分钟)
- [ ] 全面测试 (1小时)

### 第三阶段: Dashboard 优化 (预计 3-4 小时)
- [ ] 设计新 UI 布局 (1小时)
- [ ] 实现简化的 HTML/CSS (1.5小时)
- [ ] 更新消息处理逻辑 (30分钟)
- [ ] 测试和调优 (1小时)

**总预计时间**: 8-12 小时

---

## ✅ 验收标准

### 1. 侧边栏图标
- [x] 图标在活动栏正确显示
- [x] 支持深色和浅色主题
- [x] 图标清晰可辨认

### 2. UUID 数据重组
- [x] 每个对话作为独立节点显示
- [x] 对话下正确列出所有数据文件
- [x] 点击数据文件显示路径
- [x] 支持复制路径/打开文件夹
- [x] 无数据时正确处理（不显示节点）

### 3. Dashboard 优化
- [x] 页面简洁清晰
- [x] 关键统计一目了然
- [x] 快速操作有效可用
- [x] 加载速度快（<1秒）
- [x] 主题自适应

---

## 🔄 后续优化建议

### 短期 (1-2周)
1. **搜索功能**: 在侧边栏添加搜索框，按标题/UUID 快速过滤
2. **排序选项**: 支持按时间/标题/数据完整度排序
3. **批量操作**: 在侧边栏支持多选删除

### 中期 (1个月)
1. **数据导出**: 支持导出选中对话为 JSON/CSV
2. **统计图表**: 在 Dashboard 添加简单的趋势图表
3. **标签系统**: 为对话添加自定义标签功能

### 长期 (3个月+)
1. **数据分析**: 提供更深入的使用分析和洞察
2. **云同步**: 支持跨设备同步对话数据
3. **AI 助手**: 集成 AI 帮助总结和分类对话

---

## 📝 注意事项

### 开发注意事项
1. **向后兼容**: 确保旧版本用户数据可正常迁移
2. **性能优化**: 大量对话时保持流畅性能
3. **错误处理**: 完善文件不存在、权限不足等异常情况
4. **国际化**: 考虑未来支持多语言

### 测试重点
1. 边界情况：空数据、单个对话、大量对话（100+）
2. 路径处理：特殊字符、长路径、网络路径
3. 并发场景：同时刷新、删除操作
4. 跨平台：Windows、macOS、Linux

---

## 📚 相关资源

### VSCode Extension API
- [TreeView API](https://code.visualstudio.com/api/extension-guides/tree-view)
- [Webview API](https://code.visualstudio.com/api/extension-guides/webview)
- [Activity Bar](https://code.visualstudio.com/api/references/contribution-points#contributes.viewsContainers)

### 设计参考
- [VSCode Icon Guidelines](https://code.visualstudio.com/api/references/icons-in-labels)
- [Codicons](https://microsoft.github.io/vscode-codicons/dist/codicon.html)

---

**文档状态**: ✅ 就绪  
**最后更新**: 2026-02-02  
**负责人**: 开发团队

