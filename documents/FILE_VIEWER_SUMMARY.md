# Brain 文件浏览功能 - 快速摘要

## 🎯 核心目标

**当前问题**: Brain Data 和 Browser Recordings 只显示文件夹本身，无法查看内部文件  
**改进目标**: 
1. 展开 Brain Data 节点，显示所有内部文件（递归）
2. 点击文件直接在 VS Code 编辑器中打开，而不是弹出路径对话框
3. 支持常规文件类型：`.md`, `.txt`, `.json`, `.png` 等

---

## 📝 实施方案

### 1. 文件分类系统
创建 `src/utils/fileUtils.ts`，根据扩展名将文件分为：
- **文本文件** (📄): `.md`, `.txt`, `.json`, `.log` 等 → **编辑器打开**
- **图片文件** (🖼️): `.png`, `.jpg`, `.gif` 等 → **编辑器预览**
- **二进制文件** (📦): `.pb`, `.db`, `.zip` 等 → **显示文件信息**

### 2. 树节点类型扩展
```typescript
// 当前: 'folder' | 'conversation'
// 改为: 'conversation' | 'dataFolder' | 'file'

export class GeminiDataExplorerItem {
  itemType: 'conversation' | 'dataFolder' | 'file';
  fileCategory?: 'text' | 'image' | 'binary';
  // ...
}
```

### 3. 树状结构层级
```
Root (所有对话)
  └─ 对话节点 (conversation)
      └─ 数据文件夹 (dataFolder)
          └─ 具体文件 (file)  ← 新增！
```

### 4. 核心方法改造

#### `getChildren(element)` 逻辑
```typescript
if (!element) {
  // Level 0: 返回所有对话
  return conversations;
}

if (element.itemType === 'conversation') {
  // Level 1: 返回数据文件夹
  return [
    '📁 Conversation File (.pb)',  // 单文件
    '🧠 Brain Data',               // 可展开文件夹 ← 改为 dataFolder
    '📝 Annotations (.pbtxt)',     // 单文件
    '📹 Browser Recordings'        // 可展开文件夹 ← 改为 dataFolder
  ];
}

if (element.itemType === 'dataFolder') {
  // Level 2: 扫描文件夹，返回所有文件 ← 新增！
  const files = await scanDirectory(element.filePath);
  return files.map(file => createFileNode(file));
}
```

### 5. 新增命令

| 命令 | 用途 | 触发条件 |
|------|------|---------|
| `antigravity.openFileInEditor` | 在编辑器打开文件 | 文本/图片文件 |
| `antigravity.showFileInfo` | 显示文件信息对话框 | 二进制文件 |

---

## 📊 预期效果

### Before (当前)
```
├── 💬 React 项目重构
│   ├── 📁 Conversation File (.pb)
│   ├── 🧠 Brain Data                    ← 点击弹出路径
│   ├── 📝 Annotations (.pbtxt)
│   └── 📹 Browser Recordings
```

### After (改进后)
```
├── 💬 React 项目重构
│   ├── 📁 Conversation File (.pb)
│   ├── 🧠 Brain Data ▼                  ← 可展开
│   │   ├── 📄 task.md                  ← 点击在编辑器打开
│   │   ├── 📄 task.md.metadata.json
│   │   ├── 🖼️ screenshot.png
│   │   └── 📄 summary.txt
│   ├── 📝 Annotations (.pbtxt)
│   └── 📹 Browser Recordings ▼
│       └── 📦 recording.webm           ← 点击显示文件信息
```

---

## ⏱️ 工作量评估

| 阶段 | 任务 | 预计时间 |
|------|------|---------|
| 1 | 创建文件工具类 | 1-1.5小时 |
| 2 | 扩展树节点类型 | 1小时 |
| 3 | 实现文件扫描 | 1.5-2小时 |
| 4 | 添加打开命令 | 1-1.5小时 |
| 5 | 性能优化与测试 | 1-2小时 |
| **总计** | | **6-10小时** |

---

## ✅ 关键改动文件

1. **新建**: `src/utils/fileUtils.ts` - 文件分类和扫描工具
2. **修改**: `src/providers/geminiDataExplorerProvider.ts` - 树视图逻辑
3. **修改**: `src/commands/index.ts` - 新增文件打开命令
4. **修改**: `package.json` - 注册命令和菜单
5. **修改**: `src/utils/index.ts` - 导出工具函数

---

## 🎁 额外功能

### 性能优化
- 延迟加载：仅在展开时扫描文件
- 文件数量限制：超过 100 个文件显示"显示更多"
- 缓存机制：避免重复扫描

### 用户体验
- 右键菜单：复制路径、打开文件夹、以文本方式打开
- 错误处理：友好的错误提示和降级方案
- 文件排序：按文件名排序，易于查找

---

**详细技术文档**: 参见 `FILE_VIEWER_PLAN.md`  
**预计开发时间**: 6-10小时  
**技术难度**: 中等  
**用户价值**: 高

