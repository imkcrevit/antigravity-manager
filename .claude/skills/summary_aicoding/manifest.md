# Task Summary Skill Manifest

**Skill名称**: task-summary
**版本**: 1.0.0
**作者**: Antigravity Team
**描述**: 自动化任务总结梳理系统 - 快速创建、管理和追踪项目任务

---

## 📋 概述

这个skill为Claude Code集成了完整的任务总结管理系统。通过简单的命令，你可以：

✅ 快速创建标准化的任务总结文件
✅ 自动管理时间戳和任务ID
✅ 更新任务索引和追踪
✅ 验证总结格式的规范性
✅ 查看所有已记录的任务

---

## 🚀 快速开始

### 基本命令

```bash
task-summary create "任务名称" "TASK_ID"      # 创建新总结
task-summary list                              # 列出所有任务
task-summary guide                             # 查看使用指南
task-summary update-index TASK_ID              # 更新索引
task-summary validate documents/FILE.md        # 验证格式
```

### 工作流示例

```bash
# 1. 创建任务总结
task-summary create "认证系统重构" "AUTH_REFACTOR"

# 2. 编辑生成的文件 documents/AUTH_REFACTOR_SUMMARY.md
#    填写错误原理、修改逻辑、修改范围等

# 3. 验证格式
task-summary validate documents/AUTH_REFACTOR_SUMMARY.md

# 4. 更新索引
task-summary update-index AUTH_REFACTOR

# 5. 完成！在 TASK_INDEX.md 中查看新任务
```

---

## 📁 文件结构

```
.claude/skills/
├── manifest.md                    # 本文件 - skill说明
├── task-summary.json             # Skill配置定义
├── task-summary.ps1              # Windows PowerShell脚本
└── task-summary.sh               # Unix/Linux/macOS Bash脚本

documents/
├── README.md                      # 系统完整说明
├── QUICK_START.md                 # 详细使用指南
├── SUMMARY_TEMPLATE.md            # 总结模板
├── TASK_INDEX.md                  # 所有任务的索引
├── EXAMPLE_TASK_SUMMARY.md        # 参考示例
├── create-summary.js              # Node.js自动生成工具
└── [TASK_ID]_SUMMARY.md          # 任务总结文件

DOCUMENTS_GUIDE.md                 # 项目根目录的快速指南
```

---

## 🔧 命令详解

### 1. create - 创建新的任务总结

**语法**:
```bash
task-summary create <任务名称> [任务ID]
```

**参数**:
- `任务名称` (必填): 清晰的任务描述，例如 "认证系统重构"
- `任务ID` (可选): 唯一的任务标识。如不提供，会自动生成

**示例**:
```bash
# 指定ID
task-summary create "缓存优化" "PERF_CACHE"

# 自动生成ID
task-summary create "bug修复"
```

**生成的文件**:
- 位置: `documents/[TASK_ID]_SUMMARY.md`
- 内容: 标准总结模板，包含所有必填字段
- 时间戳: 自动填充当前时间

**后续操作**:
1. 编辑生成的文件，填写具体内容
2. 运行 `task-summary validate` 检查格式
3. 运行 `task-summary update-index` 更新索引

---

### 2. list - 列出所有任务

**语法**:
```bash
task-summary list
```

**功能**:
显示所有已记录的任务，包括：
- 任务编号
- 任务名称
- 创建/完成时间戳
- 任务状态

**输出示例**:
```
📋 所有已记录的任务

任务列表:

 1. AUTH_REFACTOR              | 2026-02-03 14:30 | ✅ 已完成
 2. BUG_FIX_CACHE              | 2026-02-03 15:45 | ✅ 已完成
 3. PERF_OPTIMIZE_DB           | 2026-02-03 16:20 | ✅ 已完成

✅ 共找到 3 个任务
```

---

### 3. guide - 查看使用指南

**语法**:
```bash
task-summary guide
```

**功能**:
显示完整的使用指南，包括：
- 快速开始步骤
- 常用命令
- 文档位置

---

### 4. update-index - 更新任务索引

**语法**:
```bash
task-summary update-index <任务ID>
```

**参数**:
- `任务ID` (必填): 要更新索引的任务ID

**功能**:
从任务总结文件中提取信息，并显示应该如何更新 `TASK_INDEX.md`

**输出示例**:
```
ℹ️  更新索引...
ℹ️  任务ID: AUTH_REFACTOR
ℹ️  任务名: 认证系统重构
ℹ️  时间戳: 2026-02-03 14:30

📋 请手动添加到 documents/TASK_INDEX.md:

### N. 认证系统重构 (AUTH_REFACTOR)
- **时间戳**: 2026-02-03 14:30
- **状态**: ✅ 已完成
- **总结文件**: [`AUTH_REFACTOR_SUMMARY.md`](./AUTH_REFACTOR_SUMMARY.md)
- **关键内容**: [简要描述]
```

**操作**:
1. 复制输出的内容
2. 编辑 `documents/TASK_INDEX.md`
3. 粘贴到适当位置（按时间戳排序）
4. 填写 "[简要描述]" 部分

---

### 5. validate - 验证总结格式

**语法**:
```bash
task-summary validate <文件路径>
```

**参数**:
- `文件路径` (必填): 要验证的Markdown文件路径

**功能**:
检查文件是否符合规范，包括：
- ✅ 标题格式
- ✅ 必填字段（任务编号、任务名称、时间戳、状态）
- ✅ 核心章节（错误原理、修改逻辑、修改范围）
- ⚠️ 时间戳格式

**输出示例**:
```
验证任务总结格式

✅ 标题存在
✅ 字段存在: 任务编号
✅ 字段存在: 任务名称
✅ 字段存在: 时间戳
✅ 字段存在: 状态
✅ 章节存在: 错误原理
✅ 章节存在: 修改逻辑
✅ 章节存在: 修改范围
✅ 时间戳格式正确

验证结果:
   错误: 0
   警告: 0

✅ 文件格式完全符合规范！
```

---

## 📝 任务ID规范

### 格式

```
[前缀]_[描述符]

示例:
FEATURE_AUTH_LOGIN      # 新增登录功能
BUG_FIX_MEMORY_LEAK     # 修复内存泄漏
REFACTOR_API            # API重构
PERF_QUERY_SPEED        # 查询性能优化
```

### 常用前缀

| 前缀 | 含义 | 示例 |
|------|------|------|
| `FEATURE_` | 新功能实现 | FEATURE_NOTIFICATION |
| `BUG_FIX_` | bug修复 | BUG_FIX_CRASH |
| `REFACTOR_` | 代码重构 | REFACTOR_LOGGING |
| `PERF_` | 性能优化 | PERF_CACHE |
| `DOCS_` | 文档更新 | DOCS_API |
| `TEST_` | 测试相关 | TEST_COVERAGE |

### 命名建议

- ✅ 使用大写字母
- ✅ 用下划线分隔单词
- ✅ 简洁清晰（3-4个词）
- ✅ 反映任务的核心内容

---

## ⏰ 时间戳格式

所有总结必须包含标准格式的时间戳：

```
格式: YYYY-MM-DD HH:MM

示例:
2026-02-03 14:30    ✅ 正确
2026/02/03 14:30    ❌ 不正确
02-03 14:30         ❌ 不正确
```

**说明**:
- 年份: 4位数字 (YYYY)
- 月份: 2位数字，01-12 (MM)
- 日期: 2位数字，01-31 (DD)
- 时: 2位数字，00-23 (HH)
- 分: 2位数字，00-59 (MM)

---

## 📋 总结内容规范

每个任务总结应包含4个核心部分（按重要性）：

### 1. ⭐⭐⭐ 修改范围（必填）

**内容**: 列出所有改动的文件和模块

```markdown
### 涉及文件

#### 核心修改
- `src/services/auth.ts` - 添加JWT验证逻辑
- `src/middleware/auth.ts` - 集成新的验证中间件

| 模块 | 变化 | 说明 |
|------|------|------|
| 认证服务 | 修改 | 支持JWT令牌 |
| 中间件 | 新增 | 认证检查中间件 |
```

### 2. ⭐⭐⭐ 修改逻辑（必填）

**内容**: 解决问题的核心思路和实现方法

```markdown
### 核心思路
使用JWT令牌替代Session，提高扩展性

### 实现步骤
1. 生成JWT令牌
2. 验证令牌有效性
3. 更新中间件验证逻辑
```

### 3. ⭐⭐⭐ 错误原理（必填）

**内容**: 问题的背景和根本原因

```markdown
### 问题描述
Session在分布式环境中难以扩展

### 根本原因
Session存储在单个服务器，无法跨服务共享
```

### 4. ⭐⭐ 代码片段（可选）

**何时提供**:
- ✅ 实现了复杂的核心算法
- ✅ 修复了难以理解的bug

**何时不提供**:
- ❌ 只是简单的参数调整
- ❌ 只是导入导出改动

---

## 🔄 完整工作流

### Step 1: 完成任务后

```bash
task-summary create "你的任务描述" "YOUR_TASK_ID"
```

### Step 2: 编辑文件

打开 `documents/YOUR_TASK_ID_SUMMARY.md`

填写：
1. 错误原理 - 问题是什么？
2. 修改逻辑 - 怎么解决的？
3. 修改范围 - 改了哪些文件？
4. 代码片段 - （仅在必要时）

### Step 3: 验证格式

```bash
task-summary validate documents/YOUR_TASK_ID_SUMMARY.md
```

### Step 4: 更新索引

```bash
task-summary update-index YOUR_TASK_ID
```

### Step 5: 编辑TASK_INDEX.md

- 复制命令输出的内容
- 编辑 `documents/TASK_INDEX.md`
- 添加新任务条目
- 更新统计信息

---

## 💡 最佳实践

### Do ✅

```markdown
✅ 清晰的标题和章节结构
✅ 具体的文件路径（相对项目根目录）
✅ 完整的时间戳（YYYY-MM-DD HH:MM）
✅ 简洁有效的代码片段
✅ 表格组织复杂信息
✅ 添加相关文档链接
```

### Don't ❌

```markdown
❌ 过度详细的代码贴图（>50行）
❌ 模糊的或非具体的描述
❌ 遗漏关键的改动信息
❌ 格式不统一（混用标签、标题层级等）
❌ 只有代码，缺少解释说明
❌ 时间戳格式不标准
```

---

## 📊 示例

### 查看完整示例

```bash
cat documents/EXAMPLE_TASK_SUMMARY.md
```

这个示例展示了：
- ✅ 标准的格式和结构
- ✅ 如何填写各个部分
- ✅ 代码片段的提供方式
- ✅ 表格和数据的组织方式
- ✅ 验证和测试结果的呈现

---

## 🔧 技术细节

### 脚本语言

- **Windows**: PowerShell 5.0+ (`task-summary.ps1`)
- **Unix/Linux/macOS**: Bash 4.0+ (`task-summary.sh`)
- **备选**: Node.js (`documents/create-summary.js`)

### 环境变量

```bash
# 项目根目录（自动检测）
PROJECT_ROOT="..."

# 文档目录（相对于项目根）
DOCS_DIR="documents"

# 任务索引文件
TASK_INDEX="documents/TASK_INDEX.md"
```

### 依赖

- ✅ 无外部依赖
- ✅ 仅使用标准shell命令
- ✅ 自动检测项目结构

---

## 🐛 故障排除

### 问题: 命令找不到

**解决方案**:
```bash
# 确保脚本在PATH中
# 或使用完整路径
./task-summary create "任务" "ID"

# Windows PowerShell
powershell -ExecutionPolicy Bypass -File .claude\skills\task-summary.ps1
```

### 问题: 文件权限错误

**Linux/macOS**:
```bash
chmod +x .claude/skills/task-summary.sh
```

**Windows PowerShell**:
```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

### 问题: 文件编码错误

**解决方案**:
确保所有文件使用 UTF-8 编码

---

## 📞 获取帮助

| 问题 | 查看文件 |
|------|---------|
| 快速开始 | `DOCUMENTS_GUIDE.md` |
| 详细指南 | `documents/QUICK_START.md` |
| 系统说明 | `documents/README.md` |
| 格式参考 | `documents/EXAMPLE_TASK_SUMMARY.md` |
| 完整模板 | `documents/SUMMARY_TEMPLATE.md` |

---

## 📈 后续改进

计划的功能增强：

- [ ] 自动更新TASK_INDEX.md
- [ ] 生成项目总结报告
- [ ] 按标签过滤任务
- [ ] 导出HTML报告
- [ ] Git自动提交
- [ ] Markdown to PDF转换

---

## 📄 许可证

项目内部使用 | 版权归Antigravity Team所有

---

**最后更新**: 2026-02-03
**版本**: 1.0.0
**状态**: 稳定版

> 💡 **提示**: 这个系统会随着项目的发展而演进。如发现任何改进空间，欢迎反馈！
