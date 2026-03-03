# 新增功能说明

## 1. 侧边栏树状视图 (Conversations Explorer)

### 功能
在 VS Code 侧边栏独立按钮中展示 Gemini 对话的树状结构

### 显示内容
```
📁 Conversations (.pb)      → .pb 文件
🧠 Brain Data               → 大脑数据
📝 Annotations (.pbtxt)     → 注释文件
📹 Browser Recordings       → 浏览器录制
```

### 使用方法
1. 点击侧边栏 "Antigravity Manager" 图标
2. 展开各个文件夹查看对话列表
3. 点击对话标题查看详情
4. 右键菜单支持删除等操作

---

## 2. Dashboard 仪表板

### 访问方式
- 快捷键: `Ctrl+Shift+A` (Mac: `Cmd+Shift+A`)
- 命令面板: `Open Dashboard`
- 侧边栏刷新按钮旁的仪表板按钮

### 仪表板包含内容

#### 📊 统计信息
- 总对话数
- 有 .pb 文件的对话数
- 有 Brain 数据的对话数
- 有注释文件的对话数
- 有浏览器录制的对话数

#### ⚡ 快速操作
- **✓ 全选** - 选择所有对话
- **✗ 取消选择** - 清除所有选择
- **🗑️ 删除选中** - 删除选中的对话和所有相关文件

#### 📂 文件夹树（可交互）
- 支持展开/收缩文件夹
- 显示每个文件夹中的对话数
- 点击对话名称查看文件路径
- 可直接在树中进行批量选择

#### 💾 文件查看
- 点击任何对话可查看其文件路径
- 弹窗显示对应类型的文件位置：
  - Conversations: `.gemini/antigravity/conversations/{uuid}.pb`
  - Brain: `.gemini/antigravity/brain/{uuid}/`
  - Annotations: `.gemini/antigravity/annotations/{uuid}.pbtxt`
  - Browser Recordings: `.gemini/antigravity/browser_recordings/{uuid}/`

### 批量删除功能

操作步骤：
1. 在快速操作中点击 "✓ 全选" 或手动勾选对话
2. 检查已选择计数
3. 点击 "🗑️ 删除选中" 按钮
4. 确认删除操作
5. 等待删除完成

### 删除内容
- 💾 Conversations 文件 (.pb)
- 📂 Brain 目录 (完整)
- 📄 Annotations 文件 (.pbtxt)
- 📹 Browser Recordings 目录

---

## 3. 命令列表

| 命令 | 快捷键 | 说明 |
|------|--------|------|
| `antigravity.openDashboard` | Ctrl+Shift+A | 打开仪表板 |
| `antigravity.bulkDeleteGemini` | - | 批量删除对话 |
| `antigravity.openGeminiConversation` | - | 打开对话详情 |
| `antigravity.refreshConversations` | Ctrl+Shift+R | 刷新对话列表 |

---

**版本**: 2.0.0
**更新**: 2026-02-02
**特性**: 树状视图 + 交互式 Dashboard + 文件浏览
