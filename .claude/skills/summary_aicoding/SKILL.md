---
name: summary_aicoding
description: |
  Automated task documentation system for Antigravity Manager. Use ONLY when completing code tasks to create standardized summaries.

  Usage: "create [TASK_ID] [description]" - Creates task summary with timestamp and template

  When invoked, create summary file, update index, then output ONLY:
  ✅ Task summary created: [TASK_ID]
  📄 File: documents/[TASK_ID]_SUMMARY.md
  📋 Updated: TASK_INDEX.md
---

# Task Summary System

**简洁输出模式** - 完成任务时只需三行以内的确认信息。

## 核心功能

### 创建任务总结

当完成代码任务后：
1. 调用 `node documents/create-summary.js "[描述]" "[TASK_ID]"`
2. 填写生成的 SUMMARY 文件（必填项：错误分析、修改逻辑、涉及文件）
3. 更新 `documents/TASK_INDEX.md` 索引

### 输出规范

完成后**仅输出**：
```
✅ [功能描述] - 已完成
📄 修改：[文件1] [文件2]
📋 文档：documents/[TASK_ID]_SUMMARY.md
```

### Task ID 前缀

| 前缀 | 用途 | 示例 |
|------|------|------|
| `FEATURE_` | 新功能 | `FEATURE_AUTH` |
| `BUG_FIX_` | Bug修复 | `BUG_FIX_CACHE` |
| `REFACTOR_` | 重构 | `REFACTOR_API` |
| `PERF_` | 性能优化 | `PERF_QUERY` |
| `IMPROVE_` | 功能改进 | `IMPROVE_UI` |

## 使用示例

```bash
# Step 1: 创建总结文件
node documents/create-summary.js "完善拖拽功能" "IMPROVE_DRAG"

# Step 2: 编辑文件，填写必填项
# - 错误原理/问题分析
# - 修改逻辑/解决方案
# - 修改范围（涉及文件）

# Step 3: 更新索引
# 在 TASK_INDEX.md 中添加条目
```

## 必填内容（精简版）

### 1. 问题分析
- 背景描述（1-2句）
- 根本原因（1-2句）

### 2. 解决方案
- 核心思路（1句）
- 实现步骤（3-5步）

### 3. 涉及文件
- 核心修改文件列表
- 每个文件一行说明

### 4. 代码片段（可选）
- 仅复杂实现才提供
- 不超过30行

---

**工作流程**：完成任务 → 创建总结 → 更新索引 → 三行输出确认
