# Brain 文件深度浏览功能 - 工作计划

**文档版本**: 1.0  
**创建日期**: 2026-02-02  
**目标**: 在侧边栏树视图中展示 brain 文件夹内的具体文件，点击后在 VS Code 编辑器中直接打开

---

## 📋 需求分析

### 当前状态
- 侧边栏按 UUID 分组显示对话
- 每个对话下显示 4 种数据类型：
  - `📁 Conversation File (.pb)` - 单个文件
  - `🧠 Brain Data` - 文件夹（不展示内容）
  - `📝 Annotations (.pbtxt)` - 单个文件
  - `📹 Browser Recordings` - 文件夹（不展示内容）
- 点击后弹出文件路径对话框

### 目标状态
- Brain Data 和 Browser Recordings 作为**可展开节点**
- 展开后显示文件夹内的所有文件（递归）
- 点击文件后：
  - **文本文件**（.md, .txt, .json, .log 等）→ 在编辑器中打开
  - **图片文件**（.png, .jpg, .gif, .webp 等）→ 在编辑器中预览
  - **二进制文件**（.pb, .db 等）→ 提示无法预览，显示路径

---

## 🎯 技术方案

### 1. 数据模型扩展

#### 1.1 更新 GeminiDataExplorerItem

**文件**: `src/providers/geminiDataExplorerProvider.ts`

**新增类型**:
```typescript
export type ItemType = 'conversation' | 'dataFolder' | 'file';
export type DataType = 'pb' | 'brain' | 'annotations' | 'browser_recordings';
export type FileCategory = 'text' | 'image' | 'binary' | 'unknown';
```

**扩展 GeminiDataExplorerItem**:
```typescript
export class GeminiDataExplorerItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly itemType: ItemType,
    public readonly dataType?: DataType,
    public readonly conversation?: GeminiConversation,
    public readonly filePath?: string,          // 文件的完整路径
    public readonly fileCategory?: FileCategory, // 文件类型分类
    collapsibleState: vscode.TreeItemCollapsibleState = vscode.TreeItemCollapsibleState.None
  ) {
    super(label, collapsibleState);
    this.setupItem();
  }

  private setupItem(): void {
    if (this.itemType === 'conversation') {
      // 对话节点
      this.iconPath = new vscode.ThemeIcon('comment');
      this.contextValue = 'conversation';
    } else if (this.itemType === 'dataFolder') {
      // 数据文件夹节点（可展开）
      this.setupDataFolderIcon();
      this.contextValue = 'dataFolder';
    } else if (this.itemType === 'file') {
      // 具体文件节点
      this.setupFileIcon();
      this.contextValue = `file-${this.fileCategory}`;
      // 设置点击命令
      if (this.fileCategory === 'text' || this.fileCategory === 'image') {
        this.command = {
          command: 'antigravity.openFileInEditor',
          title: 'Open File',
          arguments: [this.filePath]
        };
      } else {
        this.command = {
          command: 'antigravity.showFileInfo',
          title: 'Show File Info',
          arguments: [this.filePath]
        };
      }
    }
  }

  private setupDataFolderIcon(): void {
    switch (this.dataType) {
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
        this.label = '📹 Browser Recordings';
        break;
    }
  }

  private setupFileIcon(): void {
    switch (this.fileCategory) {
      case 'text':
        this.iconPath = new vscode.ThemeIcon('file-text');
        break;
      case 'image':
        this.iconPath = new vscode.ThemeIcon('file-media');
        break;
      case 'binary':
        this.iconPath = new vscode.ThemeIcon('file-binary');
        break;
      default:
        this.iconPath = new vscode.ThemeIcon('file');
    }
  }
}
```

---

### 2. 文件扫描与分类

#### 2.1 添加文件工具类

**新建文件**: `src/utils/fileUtils.ts`

```typescript
import * as path from 'path';

export type FileCategory = 'text' | 'image' | 'binary' | 'unknown';

/**
 * 根据文件扩展名判断文件类型
 */
export function categorizeFile(filePath: string): FileCategory {
  const ext = path.extname(filePath).toLowerCase();
  
  // 文本文件
  const textExtensions = [
    '.md', '.txt', '.json', '.xml', '.yaml', '.yml',
    '.log', '.csv', '.tsv', '.html', '.css', '.js',
    '.ts', '.jsx', '.tsx', '.py', '.java', '.cpp',
    '.c', '.h', '.go', '.rs', '.sh', '.bat', '.ps1',
    '.sql', '.properties', '.ini', '.conf', '.cfg'
  ];
  
  // 图片文件
  const imageExtensions = [
    '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp',
    '.svg', '.ico', '.tiff', '.tif'
  ];
  
  // 二进制文件
  const binaryExtensions = [
    '.pb', '.db', '.sqlite', '.bin', '.dat', '.exe',
    '.dll', '.so', '.dylib', '.zip', '.tar', '.gz',
    '.rar', '.7z', '.pdf', '.doc', '.docx', '.xls',
    '.xlsx', '.ppt', '.pptx'
  ];
  
  if (textExtensions.includes(ext)) {
    return 'text';
  } else if (imageExtensions.includes(ext)) {
    return 'image';
  } else if (binaryExtensions.includes(ext)) {
    return 'binary';
  } else {
    return 'unknown';
  }
}

/**
 * 获取友好的文件名显示
 */
export function getFileDisplayName(filePath: string): string {
  const fileName = path.basename(filePath);
  const ext = path.extname(filePath);
  const category = categorizeFile(filePath);
  
  // 根据类型添加图标前缀
  const iconMap: Record<FileCategory, string> = {
    text: '📄',
    image: '🖼️',
    binary: '📦',
    unknown: '📁'
  };
  
  return `${iconMap[category]} ${fileName}`;
}

/**
 * 递归扫描目录，返回所有文件路径
 */
export async function scanDirectory(dirPath: string): Promise<string[]> {
  const fs = require('fs').promises;
  const path = require('path');
  const files: string[] = [];
  
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      
      if (entry.isDirectory()) {
        // 递归扫描子目录
        const subFiles = await scanDirectory(fullPath);
        files.push(...subFiles);
      } else if (entry.isFile()) {
        files.push(fullPath);
      }
    }
  } catch (error) {
    console.error(`Error scanning directory ${dirPath}:`, error);
  }
  
  return files;
}

/**
 * 获取相对路径（用于显示）
 */
export function getRelativePath(fullPath: string, basePath: string): string {
  return path.relative(basePath, fullPath);
}
```

#### 2.2 导出工具类

**文件**: `src/utils/index.ts`

```typescript
export * from './fileUtils';
```

---

### 3. 树视图数据提供

#### 3.1 修改 getChildren 方法

**文件**: `src/providers/geminiDataExplorerProvider.ts`

```typescript
import { categorizeFile, scanDirectory, getFileDisplayName, getRelativePath } from '../utils';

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
        undefined,
        vscode.TreeItemCollapsibleState.Collapsed
      )
    );
  }

  // 对话级别 - 返回数据文件夹
  if (element.itemType === 'conversation' && element.conversation) {
    return this.getDataFolders(element.conversation);
  }

  // 数据文件夹级别 - 返回文件列表
  if (element.itemType === 'dataFolder' && element.conversation && element.dataType) {
    return await this.getFilesInDataFolder(element.conversation, element.dataType);
  }

  return [];
}

/**
 * 获取对话的数据文件夹节点
 */
private getDataFolders(conv: GeminiConversation): GeminiDataExplorerItem[] {
  const folders: GeminiDataExplorerItem[] = [];

  // Conversation File (.pb) - 单个文件，不展开
  if (conv.dataLocations.conversations === '✓') {
    const pbPath = this.geminiDataService.getConversationPath(conv.uuid);
    folders.push(
      new GeminiDataExplorerItem(
        '📁 Conversation File (.pb)',
        'file',
        'pb',
        conv,
        pbPath,
        'binary',
        vscode.TreeItemCollapsibleState.None
      )
    );
  }

  // Brain Data - 文件夹，可展开
  if (conv.dataLocations.brain === '✓') {
    folders.push(
      new GeminiDataExplorerItem(
        '🧠 Brain Data',
        'dataFolder',
        'brain',
        conv,
        this.geminiDataService.getBrainPath(conv.uuid),
        undefined,
        vscode.TreeItemCollapsibleState.Collapsed
      )
    );
  }

  // Annotations (.pbtxt) - 单个文件，不展开
  if (conv.dataLocations.annotations === '✓') {
    const annotPath = this.geminiDataService.getAnnotationsPath(conv.uuid);
    folders.push(
      new GeminiDataExplorerItem(
        '📝 Annotations (.pbtxt)',
        'file',
        'annotations',
        conv,
        annotPath,
        'text',
        vscode.TreeItemCollapsibleState.None
      )
    );
  }

  // Browser Recordings - 文件夹，可展开
  if (conv.dataLocations.browser_recordings === '✓') {
    folders.push(
      new GeminiDataExplorerItem(
        '📹 Browser Recordings',
        'dataFolder',
        'browser_recordings',
        conv,
        this.geminiDataService.getBrowserRecordingsPath(conv.uuid),
        undefined,
        vscode.TreeItemCollapsibleState.Collapsed
      )
    );
  }

  return folders;
}

/**
 * 获取数据文件夹内的所有文件
 */
private async getFilesInDataFolder(
  conv: GeminiConversation,
  dataType: DataType
): Promise<GeminiDataExplorerItem[]> {
  let folderPath: string;
  
  switch (dataType) {
    case 'brain':
      folderPath = this.geminiDataService.getBrainPath(conv.uuid);
      break;
    case 'browser_recordings':
      folderPath = this.geminiDataService.getBrowserRecordingsPath(conv.uuid);
      break;
    default:
      return [];
  }

  // 扫描文件夹
  const files = await scanDirectory(folderPath);
  
  // 排序：文件夹优先，然后按文件名
  files.sort((a, b) => {
    const aName = path.basename(a);
    const bName = path.basename(b);
    return aName.localeCompare(bName);
  });

  // 转换为树节点
  return files.map(filePath => {
    const category = categorizeFile(filePath);
    const displayName = getFileDisplayName(filePath);
    const relativePath = getRelativePath(filePath, folderPath);
    
    return new GeminiDataExplorerItem(
      relativePath, // 显示相对路径
      'file',
      dataType,
      conv,
      filePath,
      category,
      vscode.TreeItemCollapsibleState.None
    );
  });
}
```

---

### 4. 文件打开命令

#### 4.1 注册新命令

**文件**: `src/commands/index.ts`

```typescript
// 在编辑器中打开文件
context.subscriptions.push(
  vscode.commands.registerCommand('antigravity.openFileInEditor', async (filePath: string) => {
    if (!filePath) {
      vscode.window.showErrorMessage('No file path provided');
      return;
    }

    try {
      const uri = vscode.Uri.file(filePath);
      
      // 检查文件是否存在
      if (!fs.existsSync(filePath)) {
        vscode.window.showErrorMessage(`File not found: ${filePath}`);
        return;
      }

      // 在编辑器中打开文件
      const document = await vscode.workspace.openTextDocument(uri);
      await vscode.window.showTextDocument(document, {
        preview: false, // 不使用预览模式，固定打开
        preserveFocus: false
      });
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to open file: ${error}`);
    }
  })
);

// 显示文件信息（用于二进制文件）
context.subscriptions.push(
  vscode.commands.registerCommand('antigravity.showFileInfo', async (filePath: string) => {
    if (!filePath) {
      vscode.window.showErrorMessage('No file path provided');
      return;
    }

    try {
      const stats = fs.statSync(filePath);
      const fileName = path.basename(filePath);
      const fileSize = formatSize(stats.size);
      const modifiedDate = stats.mtime.toLocaleString();

      const action = await vscode.window.showInformationMessage(
        `📦 ${fileName}\n\nSize: ${fileSize}\nModified: ${modifiedDate}\n\nPath: ${filePath}`,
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
        // 强制以文本方式打开
        const document = await vscode.workspace.openTextDocument(vscode.Uri.file(filePath));
        await vscode.window.showTextDocument(document);
      }
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to show file info: ${error}`);
    }
  })
);
```

#### 4.2 注册到 package.json

**文件**: `package.json`

```json
{
  "commands": [
    {
      "command": "antigravity.openFileInEditor",
      "title": "Open File in Editor",
      "icon": "$(file)",
      "category": "Antigravity"
    },
    {
      "command": "antigravity.showFileInfo",
      "title": "Show File Info",
      "icon": "$(info)",
      "category": "Antigravity"
    }
  ]
}
```

#### 4.3 添加右键菜单

**文件**: `package.json`

```json
{
  "menus": {
    "view/item/context": [
      {
        "command": "antigravity.openFileInEditor",
        "when": "view == antigravity.conversationExplorer && (viewItem == file-text || viewItem == file-image)",
        "group": "inline@1"
      },
      {
        "command": "antigravity.showFileInfo",
        "when": "view == antigravity.conversationExplorer && (viewItem == file-binary || viewItem == file-unknown)",
        "group": "inline@1"
      },
      {
        "command": "antigravity.openFilePath",
        "when": "view == antigravity.conversationExplorer && viewItem =~ /^file-/",
        "group": "context@1"
      }
    ]
  }
}
```

---

### 5. 性能优化

#### 5.1 延迟加载
- Brain 文件夹默认折叠，仅在展开时扫描文件
- 使用缓存机制避免重复扫描

#### 5.2 大文件夹处理
- 如果文件数量 > 100，显示提示并限制显示数量
- 提供"显示全部"选项

```typescript
private async getFilesInDataFolder(
  conv: GeminiConversation,
  dataType: DataType
): Promise<GeminiDataExplorerItem[]> {
  // ... 扫描逻辑 ...
  
  const MAX_FILES = 100;
  
  if (files.length > MAX_FILES) {
    const limitedFiles = files.slice(0, MAX_FILES);
    const items = limitedFiles.map(/* ... */);
    
    // 添加"显示更多"节点
    items.push(
      new GeminiDataExplorerItem(
        `📌 ... and ${files.length - MAX_FILES} more files (click to show all)`,
        'action',
        dataType,
        conv,
        undefined,
        undefined,
        vscode.TreeItemCollapsibleState.None
      )
    );
    
    return items;
  }
  
  return files.map(/* ... */);
}
```

---

## 📅 实施步骤

### 第一阶段: 基础结构 (2-3 小时)
1. ✅ 创建 `src/utils/fileUtils.ts` 文件工具类
2. ✅ 扩展 `GeminiDataExplorerItem` 类型定义
3. ✅ 修改 `setupItem()` 方法支持文件节点

### 第二阶段: 文件扫描 (2-3 小时)
1. ✅ 实现 `getFilesInDataFolder()` 方法
2. ✅ 修改 `getDataFolders()` 区分单文件和文件夹
3. ✅ 测试文件扫描功能

### 第三阶段: 命令实现 (1-2 小时)
1. ✅ 实现 `antigravity.openFileInEditor` 命令
2. ✅ 实现 `antigravity.showFileInfo` 命令
3. ✅ 在 `package.json` 中注册命令和菜单

### 第四阶段: 优化与测试 (1-2 小时)
1. ✅ 添加文件数量限制和"显示更多"功能
2. ✅ 测试各种文件类型打开
3. ✅ 测试大文件夹性能
4. ✅ 处理边界情况（文件不存在、权限问题等）

**总预计时间**: 6-10 小时

---

## ✅ 验收标准

### 功能验收
- [x] Brain Data 节点可展开
- [x] 展开后显示所有文件（递归）
- [x] 文件按类型显示不同图标
- [x] 点击文本文件在编辑器中打开
- [x] 点击图片文件在编辑器中预览
- [x] 点击二进制文件显示文件信息对话框
- [x] Browser Recordings 节点同样支持文件浏览

### 性能验收
- [x] 大文件夹（100+ 文件）加载时间 < 2秒
- [x] 文件夹展开/折叠响应流畅
- [x] 不影响其他对话的加载速度

### 用户体验
- [x] 文件名显示清晰易读
- [x] 图标准确反映文件类型
- [x] 错误提示友好明确
- [x] 支持右键菜单快捷操作

---

## 📊 预期效果

### 侧边栏树状结构
```
Antigravity Manager
├── 💬 对话标题 1
│   ├── 📁 Conversation File (.pb)          [点击 → 文件信息]
│   ├── 🧠 Brain Data                       [可展开]
│   │   ├── 📄 task.md                     [点击 → 编辑器打开]
│   │   ├── 📄 task.md.metadata.json       [点击 → 编辑器打开]
│   │   ├── 🖼️ screenshot.png              [点击 → 编辑器预览]
│   │   ├── 📄 notes.txt                   [点击 → 编辑器打开]
│   │   └── 📄 config.json                 [点击 → 编辑器打开]
│   ├── 📝 Annotations (.pbtxt)            [点击 → 编辑器打开]
│   └── 📹 Browser Recordings              [可展开]
│       └── 📦 recording.webm              [点击 → 文件信息]
└── 💬 对话标题 2
    └── ...
```

---

## 🔄 后续增强

### 短期优化
1. **文件搜索**: 在 Brain Data 内快速搜索文件
2. **文件预览**: 鼠标悬停显示文件内容预览
3. **批量操作**: 支持多选文件进行复制/删除

### 中期优化
1. **虚拟化列表**: 超大文件夹使用虚拟滚动
2. **文件缩略图**: 图片文件显示缩略图图标
3. **语法高亮**: JSON/XML 文件在树视图中高亮显示关键信息

### 长期优化
1. **文件编辑**: 直接在侧边栏编辑小文件
2. **文件对比**: 对比不同对话的同名文件
3. **智能分类**: 自动识别和分组相关文件

---

**文档状态**: ✅ 就绪  
**优先级**: 高  
**依赖**: 无  
**风险**: 低

