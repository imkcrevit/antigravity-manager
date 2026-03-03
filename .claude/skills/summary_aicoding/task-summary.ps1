#Requires -Version 5.0

<#
.SYNOPSIS
    Task Summary Helper Skill for Claude Code
    任务总结自动化系统 - 串联所有文档管理功能

.DESCRIPTION
    通过Claude Code命令行接口快速创建、管理和追踪项目任务总结

.EXAMPLE
    task-summary create "任务名称" "TASK_ID"
    task-summary update-index TASK_ID
    task-summary list
    task-summary guide
    task-summary validate "documents/TASK_ID_SUMMARY.md"
#>

param(
    [Parameter(Position = 0)]
    [ValidateSet('create', 'update-index', 'guide', 'validate', 'list', 'help')]
    [string]$Command = 'help',

    [Parameter(Position = 1)]
    [string]$Param1,

    [Parameter(Position = 2)]
    [string]$Param2
)

# ===== 配置 =====
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommandPath
$ProjectRoot = Split-Path -Parent (Split-Path -Parent $ScriptDir)
$DocsDir = Join-Path $ProjectRoot "documents"
$TaskIndex = Join-Path $DocsDir "TASK_INDEX.md"
$TemplateFile = Join-Path $DocsDir "SUMMARY_TEMPLATE.md"
$GuideFile = Join-Path $ProjectRoot "DOCUMENTS_GUIDE.md"

# ===== 颜色定义 =====
$Colors = @{
    Red     = "`e[31m"
    Green   = "`e[32m"
    Yellow  = "`e[33m"
    Blue    = "`e[34m"
    Magenta = "`e[35m"
    Cyan    = "`e[36m"
    Reset   = "`e[0m"
}

# ===== 辅助函数 =====

function Write-Info {
    param([string]$Message)
    Write-Host "$(${Colors}.Blue)ℹ️  $Message$(${Colors}.Reset)"
}

function Write-Success {
    param([string]$Message)
    Write-Host "$(${Colors}.Green)✅ $Message$(${Colors}.Reset)"
}

function Write-Error-Custom {
    param([string]$Message)
    Write-Host "$(${Colors}.Red)❌ 错误: $Message$(${Colors}.Reset)"
}

function Write-Warning-Custom {
    param([string]$Message)
    Write-Host "$(${Colors}.Yellow)⚠️  $Message$(${Colors}.Reset)"
}

function Write-Section {
    param([string]$Title)
    Write-Host ""
    Write-Host ("$(${Colors}.Magenta)" + ("=" * 50) + "$(${Colors}.Reset)")
    Write-Host "$(${Colors}.Magenta)$Title$(${Colors}.Reset)"
    Write-Host ("$(${Colors}.Magenta)" + ("=" * 50) + "$(${Colors}.Reset)")
    Write-Host ""
}

function Get-Timestamp {
    return Get-Date -Format "yyyy-MM-dd HH:mm"
}

function Generate-TaskId {
    param([string]$TaskName)

    $taskId = $TaskName.ToUpper() -replace '[^A-Z0-9_]', '_' -replace '_+', '_'
    return $taskId.Substring(0, [Math]::Min(20, $taskId.Length))
}

function Test-FileExists {
    param([string]$Path)

    if (-not (Test-Path $Path)) {
        Write-Error-Custom "文件不存在: $Path"
        return $false
    }
    return $true
}

function Test-DirExists {
    param([string]$Path)

    if (-not (Test-Path $Path -PathType Container)) {
        Write-Error-Custom "目录不存在: $Path"
        return $false
    }
    return $true
}

# ===== 命令实现 =====

function Invoke-Create {
    param(
        [string]$TaskName,
        [string]$TaskId
    )

    if ([string]::IsNullOrWhiteSpace($TaskName)) {
        Write-Error-Custom "请提供任务名称"
        Write-Host "用法: task-summary create `"任务名称`" [任务ID]"
        return
    }

    # 自动生成ID如果未提供
    if ([string]::IsNullOrWhiteSpace($TaskId)) {
        $TaskId = Generate-TaskId $TaskName
        Write-Info "自动生成任务ID: $TaskId"
    }

    $SummaryFile = Join-Path $DocsDir "${TaskId}_SUMMARY.md"

    # 检查文件是否已存在
    if (Test-Path $SummaryFile) {
        Write-Error-Custom "文件已存在: ${TaskId}_SUMMARY.md"
        return
    }

    # 创建文档目录
    if (-not (Test-Path $DocsDir)) {
        New-Item -ItemType Directory -Path $DocsDir -Force | Out-Null
        Write-Info "创建文档目录: $DocsDir"
    }

    $Timestamp = Get-Timestamp

    # 创建总结文件
    $TemplateContent = @"
# $TaskName

**任务编号**: $TaskId
**任务名称**: $TaskName
**时间戳**: $Timestamp
**状态**: ✅ 已完成

---

## 1. 错误原理 / 问题分析

### 背景描述
[描述遇到的问题或需要实现的功能]

### 根本原因
[分析问题的根本原因，如果是功能需求则说明需求背景]

### 问题影响
- [影响项1]
- [影响项2]
- [影响项3]

---

## 2. 修改逻辑 / 解决方案

### 核心思路
[描述解决问题的核心思路和设计思想]

### 实现步骤
1. [步骤1 - 描述具体操作]
2. [步骤2 - 描述具体操作]
3. [步骤3 - 描述具体操作]

### 技术选型
- **技术方案**: [选择的技术或方法]
- **替代方案**: [考虑过的其他方案及弃用原因]
- **性能影响**: [预期的性能变化]

---

## 3. 修改范围

### 涉及文件

#### 核心修改
- ``src/path/to/file1.ts`` - [修改说明]
- ``src/path/to/file2.ts`` - [修改说明]

#### 新增文件
- ``src/path/to/newfile.ts`` - [文件用途]

### 功能模块影响

| 模块 | 变化 | 说明 |
|------|------|------|
| [模块名] | 新增/修改/删除 | [具体说明] |

---

## 4. 关键代码片段（仅在必要时提供）

``````typescript
// 核心实现代码
const exampleFunction = () => {
  // 实现逻辑
};
``````

**说明**: [代码的作用和重要性]

---

## 5. 验证结果

### 功能测试
- [ ] 主要功能正常运行
- [ ] 边界情况处理正确
- [ ] 错误处理完善

### 性能测试
- **修改前**: [性能指标]
- **修改后**: [性能指标]
- **改进**: [改进百分比或说明]

---

## 6. 总结备注

[任何额外的注释或说明]

**关键收获**: [从本次修改中学到的重要经验]

---

**更新日志**

| 日期 | 版本 | 更新内容 |
|------|------|---------|
| $(Get-Date -Format "yyyy-MM-dd") | v1.0 | 初始版本 |
"@

    Set-Content -Path $SummaryFile -Value $TemplateContent -Encoding UTF8

    Write-Success "任务总结已创建"
    Write-Host ""
    Write-Host "📄 文件信息:"
    Write-Host "   位置: documents/$TaskId`_SUMMARY.md"
    Write-Host "   任务ID: $TaskId"
    Write-Host "   任务名: $TaskName"
    Write-Host "   创建时间: $Timestamp"
    Write-Host ""
    Write-Host "📝 后续步骤:"
    Write-Host "   1. 打开文件: $SummaryFile"
    Write-Host "   2. 填写具体内容（参考 QUICK_START.md）"
    Write-Host "   3. 运行: task-summary update-index $TaskId"
    Write-Host ""
}

function Invoke-UpdateIndex {
    param([string]$TaskId)

    if ([string]::IsNullOrWhiteSpace($TaskId)) {
        Write-Error-Custom "请提供任务ID"
        Write-Host "用法: task-summary update-index TASK_ID"
        return
    }

    $SummaryFile = Join-Path $DocsDir "${TaskId}_SUMMARY.md"

    if (-not (Test-FileExists $SummaryFile)) {
        return
    }

    $Content = Get-Content $SummaryFile -Raw

    # 提取信息
    $TaskName = $Content -match "^# (.+)$" | Out-Null
    if ($matches) { $TaskName = $matches[1] }

    $Timestamp = if ($Content -match "时间戳.*: (.+)$") { $matches[1] } else { "" }

    Write-Info "更新索引..."
    Write-Info "任务ID: $TaskId"
    Write-Info "任务名: $TaskName"
    Write-Info "时间戳: $Timestamp"
    Write-Host ""
    Write-Host "📋 请手动添加到 $TaskIndex:"
    Write-Host ""
    Write-Host "### N. $TaskName ($TaskId)"
    Write-Host "- **时间戳**: $Timestamp"
    Write-Host "- **状态**: ✅ 已完成"
    Write-Host "- **总结文件**: [``${TaskId}_SUMMARY.md``](./${TaskId}_SUMMARY.md)"
    Write-Host "- **关键内容**: [简要描述]"
    Write-Host ""
}

function Invoke-Guide {
    Write-Section "📚 任务总结系统 - 使用指南"

    $GuideContent = @"
## 快速开始（3个步骤）

### 1️⃣ 创建新总结
``````bash
task-summary create "任务名称" "TASK_ID"
``````

### 2️⃣ 编辑文件并填写内容
- ✅ 修改范围 - 哪些文件改了？
- ✅ 修改逻辑 - 怎么改的？为什么？
- ✅ 错误原理 - 原来的问题是什么？
- ⚠️ 代码片段 - 仅在必要时提供

### 3️⃣ 更新索引
``````bash
task-summary update-index TASK_ID
``````
然后手动编辑 TASK_INDEX.md 添加新任务

## 常用命令

| 命令 | 说明 |
|------|------|
| ``create`` | 创建新的任务总结 |
| ``update-index`` | 更新任务索引 |
| ``list`` | 列出所有任务 |
| ``validate`` | 验证总结格式 |
| ``guide`` | 显示完整指南 |

## 文档位置

- 📖 完整指南: DOCUMENTS_GUIDE.md
- 📋 系统说明: documents/README.md
- 🚀 快速开始: documents/QUICK_START.md
- 📝 任务模板: documents/SUMMARY_TEMPLATE.md
"@

    Write-Host $GuideContent
}

function Invoke-Validate {
    param([string]$FilePath)

    if ([string]::IsNullOrWhiteSpace($FilePath)) {
        Write-Error-Custom "请提供文件路径"
        Write-Host "用法: task-summary validate path/to/file.md"
        return
    }

    if (-not (Test-FileExists $FilePath)) {
        return
    }

    Write-Section "验证任务总结格式"

    $Content = Get-Content $FilePath -Raw
    $Errors = 0
    $Warnings = 0

    # 检查标题
    if ($Content -match "^# ") {
        Write-Success "标题存在"
    }
    else {
        Write-Error-Custom "缺少标题 (# 标题)"
        $Errors++
    }

    # 检查必要字段
    foreach ($field in @("任务编号", "任务名称", "时间戳", "状态")) {
        if ($Content -match "\*\*$field\*\*:") {
            Write-Success "字段存在: $field"
        }
        else {
            Write-Error-Custom "缺少字段: $field"
            $Errors++
        }
    }

    # 检查核心部分
    foreach ($section in @("错误原理", "修改逻辑", "修改范围")) {
        if ($Content -match "## .*$section") {
            Write-Success "章节存在: $section"
        }
        else {
            Write-Warning-Custom "缺少章节: $section"
            $Warnings++
        }
    }

    # 检查时间戳格式
    if ($Content -match "\d{4}-\d{2}-\d{2} \d{2}:\d{2}") {
        Write-Success "时间戳格式正确"
    }
    else {
        Write-Warning-Custom "时间戳格式可能有问题（应为 YYYY-MM-DD HH:MM）"
        $Warnings++
    }

    Write-Host ""
    Write-Host "验证结果:"
    Write-Host "   错误: $Errors"
    Write-Host "   警告: $Warnings"
    Write-Host ""

    if ($Errors -eq 0 -and $Warnings -eq 0) {
        Write-Success "文件格式完全符合规范！"
    }
    elseif ($Errors -eq 0) {
        Write-Warning-Custom "文件基本符合规范，但有些可选项缺失"
    }
    else {
        Write-Error-Custom "文件格式有问题，请检查"
    }
}

function Invoke-List {
    Write-Section "📋 所有已记录的任务"

    if (-not (Test-Path $DocsDir -PathType Container)) {
        Write-Error-Custom "文档目录不存在"
        return
    }

    $Files = Get-ChildItem -Path $DocsDir -Filter "*_SUMMARY.md" -ErrorAction SilentlyContinue

    if ($Files.Count -eq 0) {
        Write-Warning-Custom "还没有任何任务总结"
        Write-Host ""
        Write-Host "创建第一个任务: task-summary create `"你的任务`" TASK_ID"
        return
    }

    Write-Host "任务列表:"
    Write-Host ""

    $Count = 0
    foreach ($File in $Files) {
        $Count++
        $TaskId = $File.BaseName -replace '_SUMMARY$', ''
        $Content = Get-Content $File.FullName -Raw

        $TaskName = if ($Content -match "^# (.+)$") { $matches[1] } else { "" }
        $Timestamp = if ($Content -match "时间戳.*: (.+)$") { $matches[1] } else { "" }
        $Status = if ($Content -match "状态.*: (.+)$") { $matches[1] } else { "" }

        Write-Host ("{0,2}. {1,-30} | {2} | {3}" -f $Count, $TaskId, $Timestamp, $Status)
    }

    Write-Host ""
    Write-Success "共找到 $($Files.Count) 个任务"
    Write-Host ""
}

function Show-Help {
    Write-Host @"
$(${Colors}.Cyan)📝 Task Summary Helper$(${Colors}.Reset) - Claude Code Skill
任务总结自动化管理系统

$(${Colors}.Yellow)用法:$(${Colors}.Reset)
    task-summary [命令] [参数]

$(${Colors}.Yellow)命令:$(${Colors}.Reset)
    create <任务名> [任务ID]    - 创建新的任务总结
    update-index <任务ID>       - 更新任务索引
    guide                       - 显示使用指南
    validate <文件路径>         - 验证总结格式
    list                        - 列出所有任务
    help                        - 显示此帮助信息

$(${Colors}.Yellow)示例:$(${Colors}.Reset)
    task-summary create "认证系统重构" "AUTH_REFACTOR"
    task-summary update-index AUTH_REFACTOR
    task-summary validate documents/AUTH_REFACTOR_SUMMARY.md
    task-summary list
    task-summary guide

$(${Colors}.Yellow)文档:$(${Colors}.Reset)
    - 快速开始指南: DOCUMENTS_GUIDE.md
    - 详细文档: documents/README.md
    - 使用指南: documents/QUICK_START.md
"@
}

# ===== 主程序 =====

switch ($Command) {
    'create' {
        Invoke-Create -TaskName $Param1 -TaskId $Param2
    }
    'update-index' {
        Invoke-UpdateIndex -TaskId $Param1
    }
    'guide' {
        Invoke-Guide
    }
    'validate' {
        Invoke-Validate -FilePath $Param1
    }
    'list' {
        Invoke-List
    }
    'help' {
        Show-Help
    }
    default {
        Write-Error-Custom "未知命令: $Command"
        Show-Help
    }
}
