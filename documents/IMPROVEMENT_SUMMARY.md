# 改进任务快速摘要

## 三大改进任务

### 1️⃣ 自定义侧边栏图标
**目标**: 替换默认图标为自定义 SVG  
**改动文件**: `package.json` (1行)  
**预计时间**: 1-2小时

### 2️⃣ 按UUID重组侧边栏结构
**目标**: 
- 当前: 按类型分组（Conversations/Brain/Annotations/Recordings）
- 改为: 按对话UUID分组，每个对话下显示其拥有的数据文件

**改动文件**:
- `src/providers/geminiDataExplorerProvider.ts` - 重构树形结构
- `src/services/geminiDataService.ts` - 添加文件路径字段
- `src/commands/index.ts` - 新增文件路径查看命令
- `package.json` - 注册新命令和菜单

**预计时间**: 4-6小时

### 3️⃣ 简化Dashboard界面
**目标**: 
- 移除冗余信息和重复功能
- 聚焦核心统计和快速操作
- 优化视觉层次和用户体验

**改动文件**:
- `src/commands/index.ts` - 重写 Dashboard HTML

**预计时间**: 3-4小时

---

## 新结构预览

### 侧边栏 (改进后)
```
Antigravity Manager [自定义图标]
├── 💬 对话标题 1
│   ├── 📁 Conversation File (.pb)
│   ├── 🧠 Brain Data
│   ├── 📝 Annotations (.pbtxt)
│   └── 📹 Browser Recording
├── 💬 对话标题 2
│   ├── 📁 Conversation File (.pb)
│   └── 🧠 Brain Data
└── 💬 对话标题 3
    └── 📁 Conversation File (.pb)
```

### Dashboard (改进后)
```
┌────────────────────────────────┐
│ 📊 Quick Stats                 │
│ [总对话] [有标题] [Brain] [注释]│
├────────────────────────────────┤
│ 📂 Data Categories             │
│ • Conversation Files: 74       │
│ • Brain Data: 73               │
│ • Annotations: 41              │
│ • Browser Recordings: 4        │
├────────────────────────────────┤
│ ⚡ Quick Actions               │
│ [🔄 Refresh] [🗑️ Bulk Delete] │
├────────────────────────────────┤
│ 📍 Storage Location            │
│ ~/.gemini/antigravity/         │
│ [Copy Path] [Open Explorer]    │
└────────────────────────────────┘
```

---

## 核心改进点

✅ **更清晰**: UUID分组让数据关系一目了然  
✅ **更简洁**: Dashboard去除冗余，聚焦核心功能  
✅ **更直观**: 自定义图标增强品牌识别  
✅ **更高效**: 减少点击次数，提升操作效率

---

**详细计划**: 参见 `IMPROVEMENT_PLAN.md`  
**总预计时间**: 8-12小时

