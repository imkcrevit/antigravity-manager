# Task Summary Skill - 简洁版

**用途**：为 Antigravity Manager 项目自动创建标准化任务总结文档

**输出规范**：完成任务时仅输出三行确认信息

---

## 快速使用

### 完成任务后执行

```bash
node documents/create-summary.js "任务描述" "TASK_ID"
```

### 标准输出格式（三行以内）

```
✅ [功能描述] - 已完成
📄 修改：file1.ts, file2.ts
📋 文档：documents/TASK_ID_SUMMARY.md
```

**示例**：
```
✅ Brain Data文件数量显示与Dashboard拖拽功能 - 已完成
📄 修改：geminiDataExplorerProvider.ts, commands/index.ts
📋 文档：documents/IMPROVE_EXPLORER_DASHBOARD_SUMMARY.md
```

---

## Task ID 命名规则

```
格式：[前缀]_[描述]

示例：
FEATURE_AUTH_LOGIN       # 新功能：登录认证
BUG_FIX_CRASH           # Bug修复：崩溃处理
REFACTOR_API            # 重构：API层
PERF_OPTIMIZE_DB        # 性能优化：数据库
IMPROVE_UI_DRAG         # 改进：拖拽界面
```

### 常用前缀

| 前缀 | 用途 | 示例 |
|------|------|------|
| `FEATURE_` | 新功能 | `FEATURE_AUTH` |
| `BUG_FIX_` | Bug修复 | `BUG_FIX_CACHE` |
| `REFACTOR_` | 代码重构 | `REFACTOR_API` |
| `PERF_` | 性能优化 | `PERF_QUERY` |
| `IMPROVE_` | 功能改进 | `IMPROVE_UI` |

---

## 必填内容（精简）

### 1. 问题分析
- 背景描述（1-2句）
- 根本原因（1-2句）

### 2. 解决方案
- 核心思路（1句）
- 实现步骤（3-5步）

### 3. 涉及文件
```
- src/path/file1.ts - 修改说明
- src/path/file2.ts - 修改说明
```

### 4. 代码片段（可选）
- 仅复杂实现才提供
- 不超过 30 行
- 必须附带说明

---

## 完整流程（4步）

```bash
# 1. 创建总结文件
node documents/create-summary.js "完善拖拽功能" "IMPROVE_DRAG"

# 2. 编辑文件
# 打开：documents/IMPROVE_DRAG_SUMMARY.md
# 填写：问题分析、解决方案、涉及文件、代码片段（可选）

# 3. 更新索引
# 打开：documents/TASK_INDEX.md
# 添加：新任务条目

# 4. 确认完成 ✅
# 输出三行总结
```

---

## 文件结构

```
documents/
├── TASK_INDEX.md                      # 所有任务索引
├── SUMMARY_TEMPLATE.md                # 总结模板
├── EXAMPLE_TASK_SUMMARY.md            # 参考示例
├── create-summary.js                  # 创建脚本
└── [TASK_ID]_SUMMARY.md              # 任务总结

.claude/skills/summary_aicoding/
├── SKILL.md                           # Skill定义（Claude读取）
├── README.md                          # 本文档（用户参考）
└── manifest.md                        # 详细说明
```

---

## 使用示例

### 场景1：完成新功能

**任务**：实现用户认证

```bash
# 创建
node documents/create-summary.js "实现用户认证" "FEATURE_AUTH"

# 输出
✅ 实现用户认证 - 已完成
📄 修改：authService.ts, loginComponent.tsx
📋 文档：documents/FEATURE_AUTH_SUMMARY.md
```

### 场景2：修复Bug

**任务**：修复缓存崩溃问题

```bash
# 创建
node documents/create-summary.js "修复缓存崩溃" "BUG_FIX_CACHE"

# 输出
✅ 修复缓存崩溃 - 已完成
📄 修改：cacheManager.ts
📋 文档：documents/BUG_FIX_CACHE_SUMMARY.md
```

### 场景3：性能优化

**任务**：优化数据库查询

```bash
# 创建
node documents/create-summary.js "优化数据库查询" "PERF_DB_QUERY"

# 输出
✅ 优化数据库查询 - 已完成
📄 修改：databaseService.ts, queryOptimizer.ts
📋 文档：documents/PERF_DB_QUERY_SUMMARY.md
```

---

## 时间戳格式

```
标准格式：YYYY-MM-DD HH:MM

✅ 正确：2026-02-03 14:30
❌ 错误：2026/02/03 14:30
❌ 错误：02-03 14:30
```

**自动生成**：`create-summary.js` 会自动使用当前时间

---

## 与其他文档的关系

| 文档 | 用途 | 位置 |
|------|------|------|
| SKILL.md | Claude读取的Skill定义 | `.claude/skills/summary_aicoding/` |
| README.md | 用户参考文档（本文件） | `.claude/skills/summary_aicoding/` |
| manifest.md | 详细系统说明 | `.claude/skills/summary_aicoding/` |
| DOCUMENTS_GUIDE.md | 3分钟快速指南 | 项目根目录 |
| TASK_INDEX.md | 所有任务列表 | `documents/` |

---

## 核心原则

1. **简洁输出**：完成时只需三行确认
2. **标准格式**：所有总结使用统一模板
3. **可追溯性**：每个任务都有完整记录
4. **快速查找**：通过索引快速定位任务

---

## 常见问题

**Q：为什么要三行输出？**
A：避免信息过载，用户只需知道任务完成、修改了哪些文件、文档在哪里。

**Q：代码片段必须提供吗？**
A：不是。只有复杂实现才需要，简单修改无需代码片段。

**Q：如何查看历史任务？**
A：查看 `documents/TASK_INDEX.md` 获取所有任务列表。

**Q：能否修改已有总结？**
A：可以。直接编辑对应的 `_SUMMARY.md` 文件，并在文件末尾记录修改日志。

---

**版本**：1.0.0
**更新时间**：2026-02-03
**状态**：生产就绪 ✅

---

**核心理念**：简洁、标准、可追溯
