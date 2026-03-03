#!/bin/bash

###############################################################################
# Task Summary Helper Skill for Claude Code
# 任务总结自动化系统 - 串联所有文档管理功能
#
# 用法:
#   task-summary create [taskName] [taskId]     # 创建新总结
#   task-summary update-index [taskId]          # 更新索引
#   task-summary guide                          # 显示使用指南
#   task-summary validate [filePath]            # 验证格式
#   task-summary list                           # 列出所有任务
###############################################################################

set -e

# 获取脚本所在目录
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
DOCS_DIR="$PROJECT_ROOT/documents"
TASK_INDEX="$DOCS_DIR/TASK_INDEX.md"
TEMPLATE_FILE="$DOCS_DIR/SUMMARY_TEMPLATE.md"
GUIDE_FILE="$PROJECT_ROOT/DOCUMENTS_GUIDE.md"

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
MAGENTA='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

###############################################################################
# 辅助函数
###############################################################################

# 打印信息
print_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_error() {
    echo -e "${RED}❌ 错误: $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_section() {
    echo ""
    echo -e "${MAGENTA}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${MAGENTA}$1${NC}"
    echo -e "${MAGENTA}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo ""
}

# 获取当前时间戳
get_timestamp() {
    date "+%Y-%m-%d %H:%M"
}

# 生成任务ID
generate_task_id() {
    local taskName=$1
    local timestamp=$(date "+%m%d_%H%M")

    # 将任务名转换为大写，去除特殊字符
    local taskId=$(echo "$taskName" | tr '[:lower:]' '[:upper:]' | sed 's/[^A-Z0-9_]/_/g' | sed 's/_\+/_/g')

    echo "${taskId:0:20}"  # 限制长度为20字符
}

# 检查文件是否存在
check_file_exists() {
    if [ ! -f "$1" ]; then
        print_error "文件不存在: $1"
        return 1
    fi
    return 0
}

# 检查目录是否存在
check_dir_exists() {
    if [ ! -d "$1" ]; then
        print_error "目录不存在: $1"
        return 1
    fi
    return 0
}

###############################################################################
# 命令实现
###############################################################################

# 命令: 创建新的任务总结
cmd_create() {
    local taskName="$1"
    local taskId="$2"

    # 验证参数
    if [ -z "$taskName" ]; then
        print_error "请提供任务名称"
        echo "用法: task-summary create \"任务名称\" [任务ID]"
        return 1
    fi

    # 如果没有提供ID，自动生成
    if [ -z "$taskId" ]; then
        taskId=$(generate_task_id "$taskName")
        print_info "自动生成任务ID: $taskId"
    fi

    local summaryFile="$DOCS_DIR/${taskId}_SUMMARY.md"

    # 检查文件是否已存在
    if [ -f "$summaryFile" ]; then
        print_error "文件已存在: ${taskId}_SUMMARY.md"
        return 1
    fi

    # 检查文档目录是否存在
    if ! check_dir_exists "$DOCS_DIR"; then
        mkdir -p "$DOCS_DIR"
        print_info "创建文档目录: $DOCS_DIR"
    fi

    # 获取当前时间戳
    local timestamp=$(get_timestamp)

    # 读取模板（如果存在）
    if [ -f "$TEMPLATE_FILE" ]; then
        # 使用模板
        cp "$TEMPLATE_FILE" "$summaryFile"
        # 替换模板中的占位符
        sed -i "s/\[TASK_ID\]/$taskId/g" "$summaryFile"
        sed -i "s/\[TASK_NAME\]/$taskName/g" "$summaryFile"
        sed -i "s/YYYY-MM-DD HH:MM/$timestamp/g" "$summaryFile"
        print_success "从模板创建任务总结"
    else
        # 创建基本模板
        cat > "$summaryFile" << EOF
# $taskName

**任务编号**: $taskId
**任务名称**: $taskName
**时间戳**: $timestamp
**状态**: ✅ 已完成

---

## 1. 错误原理 / 问题分析

### 背景描述
[描述遇到的问题或需要实现的功能]

### 根本原因
[分析问题的根本原因]

### 问题影响
- [影响项1]
- [影响项2]

---

## 2. 修改逻辑 / 解决方案

### 核心思路
[描述解决问题的核心思路]

### 实现步骤
1. [步骤1]
2. [步骤2]
3. [步骤3]

---

## 3. 修改范围

### 涉及文件

#### 核心修改
- \`src/path/to/file1.ts\` - [修改说明]

### 功能模块影响

| 模块 | 变化 | 说明 |
|------|------|------|
| [模块名] | 修改 | [说明] |

---

## 4. 关键代码片段（仅在必要时提供）

\`\`\`typescript
// 核心实现代码
\`\`\`

---

## 5. 验证结果

### 功能测试
- [ ] 主要功能正常运行
- [ ] 边界情况处理正确

---

**更新日志**

| 日期 | 版本 | 更新内容 |
|------|------|---------|
| $(date +%Y-%m-%d) | v1.0 | 初始版本 |
EOF
        print_success "创建新的任务总结文件"
    fi

    print_success "任务总结已创建"
    echo ""
    echo "📄 文件信息:"
    echo "   位置: documents/${taskId}_SUMMARY.md"
    echo "   任务ID: $taskId"
    echo "   任务名: $taskName"
    echo "   创建时间: $timestamp"
    echo ""
    echo "📝 后续步骤:"
    echo "   1. 编辑文件: $summaryFile"
    echo "   2. 填写具体内容（参考 QUICK_START.md）"
    echo "   3. 运行: task-summary update-index $taskId"
    echo ""
}

# 命令: 更新任务索引
cmd_update_index() {
    local taskId="$1"

    if [ -z "$taskId" ]; then
        print_error "请提供任务ID"
        echo "用法: task-summary update-index TASK_ID"
        return 1
    fi

    local summaryFile="$DOCS_DIR/${taskId}_SUMMARY.md"

    # 检查文件是否存在
    if ! check_file_exists "$summaryFile"; then
        return 1
    fi

    # 从总结文件提取信息
    local taskName=$(grep "^## " "$summaryFile" | head -1 | sed 's/^# //')
    local timestamp=$(grep "时间戳" "$summaryFile" | head -1 | sed 's/.*: //')

    print_info "更新索引..."
    print_info "任务ID: $taskId"
    print_info "任务名: $taskName"
    print_info "时间戳: $timestamp"

    if [ -f "$TASK_INDEX" ]; then
        # 在任务列表之前插入新任务
        local insertLine=$(grep -n "^### " "$TASK_INDEX" | tail -1 | cut -d: -f1)

        if [ -n "$insertLine" ]; then
            local insertContent="### $(($insertLine / 6 + 1)). $taskName ($taskId)\n- **时间戳**: $timestamp\n- **状态**: ✅ 已完成\n- **总结文件**: [\`${taskId}_SUMMARY.md\`](./${taskId}_SUMMARY.md)\n- **关键内容**: [待补充简要说明]\n"
            # 这部分需要更复杂的sed操作，实现可能因系统而异
            print_info "请手动编辑 TASK_INDEX.md 添加新任务条目"
        fi
    fi

    print_success "索引更新提示已显示"
    echo ""
    echo "📋 请手动添加到 $TASK_INDEX:"
    echo ""
    echo "### N. $taskName ($taskId)"
    echo "- **时间戳**: $timestamp"
    echo "- **状态**: ✅ 已完成"
    echo "- **总结文件**: [\`${taskId}_SUMMARY.md\`](./${taskId}_SUMMARY.md)"
    echo "- **关键内容**: [简要描述]"
    echo ""
}

# 命令: 显示使用指南
cmd_guide() {
    print_section "📚 任务总结系统 - 使用指南"

    if check_file_exists "$GUIDE_FILE"; then
        head -100 "$GUIDE_FILE"
        echo ""
        print_info "完整指南请查看: $GUIDE_FILE"
    else
        echo "📖 快速开始指南"
        echo ""
        echo "1️⃣  创建新总结:"
        echo "   task-summary create \"任务名称\" \"TASK_ID\""
        echo ""
        echo "2️⃣  更新索引:"
        echo "   task-summary update-index TASK_ID"
        echo ""
        echo "3️⃣  查看所有任务:"
        echo "   task-summary list"
        echo ""
        echo "4️⃣  验证格式:"
        echo "   task-summary validate documents/TASK_ID_SUMMARY.md"
        echo ""
    fi
}

# 命令: 验证总结格式
cmd_validate() {
    local filePath="$1"

    if [ -z "$filePath" ]; then
        print_error "请提供文件路径"
        echo "用法: task-summary validate path/to/file.md"
        return 1
    fi

    if ! check_file_exists "$filePath"; then
        return 1
    fi

    print_section "验证任务总结格式"

    local errors=0
    local warnings=0

    # 检查标题
    if ! grep -q "^# " "$filePath"; then
        print_error "缺少标题 (# 标题)"
        ((errors++))
    else
        print_success "标题存在"
    fi

    # 检查必要字段
    for field in "任务编号" "任务名称" "时间戳" "状态"; do
        if grep -q "^\*\*$field\*\*:" "$filePath"; then
            print_success "字段存在: $field"
        else
            print_error "缺少字段: $field"
            ((errors++))
        fi
    done

    # 检查核心部分
    for section in "错误原理" "修改逻辑" "修改范围"; do
        if grep -q "## .*$section" "$filePath"; then
            print_success "章节存在: $section"
        else
            print_warning "缺少章节: $section"
            ((warnings++))
        fi
    done

    # 检查时间戳格式
    if grep -q "时间戳.*[0-9]\{4\}-[0-9]\{2\}-[0-9]\{2\} [0-9]\{2\}:[0-9]\{2\}" "$filePath"; then
        print_success "时间戳格式正确"
    else
        print_warning "时间戳格式可能有问题（应为 YYYY-MM-DD HH:MM）"
        ((warnings++))
    fi

    echo ""
    echo "验证结果:"
    echo "   错误: $errors"
    echo "   警告: $warnings"
    echo ""

    if [ $errors -eq 0 ] && [ $warnings -eq 0 ]; then
        print_success "文件格式完全符合规范！"
        return 0
    elif [ $errors -eq 0 ]; then
        print_warning "文件基本符合规范，但有些可选项缺失"
        return 0
    else
        print_error "文件格式有问题，请检查"
        return 1
    fi
}

# 命令: 列出所有任务
cmd_list() {
    print_section "📋 所有已记录的任务"

    if ! check_dir_exists "$DOCS_DIR"; then
        print_error "文档目录不存在"
        return 1
    fi

    echo "任务列表:"
    echo ""

    local count=0
    for file in "$DOCS_DIR"/*_SUMMARY.md; do
        if [ -f "$file" ]; then
            ((count++))
            local taskId=$(basename "$file" | sed 's/_SUMMARY.md//')
            local taskName=$(grep "^# " "$file" | head -1 | sed 's/^# //')
            local timestamp=$(grep "时间戳" "$file" | head -1 | sed 's/.*: //')
            local status=$(grep "状态" "$file" | head -1 | sed 's/.*: //')

            printf "${CYAN}%2d.${NC} ${YELLOW}%-30s${NC} | ${BLUE}%s${NC} | ${status}\n" \
                "$count" "$taskId" "$timestamp"
        fi
    done

    if [ $count -eq 0 ]; then
        print_warning "还没有任何任务总结"
        echo ""
        echo "创建第一个任务: task-summary create \"你的任务\" TASK_ID"
    else
        echo ""
        print_success "共找到 $count 个任务"
    fi
    echo ""
}

# 显示帮助信息
show_help() {
    cat << EOF
${CYAN}📝 Task Summary Helper${NC} - Claude Code Skill
任务总结自动化管理系统

${YELLOW}用法:${NC}
    task-summary [命令] [参数]

${YELLOW}命令:${NC}
    create <任务名> [任务ID]    - 创建新的任务总结
    update-index <任务ID>       - 更新任务索引
    guide                       - 显示使用指南
    validate <文件路径>         - 验证总结格式
    list                        - 列出所有任务
    help                        - 显示此帮助信息

${YELLOW}示例:${NC}
    task-summary create "认证系统重构" "AUTH_REFACTOR"
    task-summary update-index AUTH_REFACTOR
    task-summary validate documents/AUTH_REFACTOR_SUMMARY.md
    task-summary list
    task-summary guide

${YELLOW}文档:${NC}
    - 快速开始指南: DOCUMENTS_GUIDE.md
    - 详细文档: documents/README.md
    - 使用指南: documents/QUICK_START.md

EOF
}

###############################################################################
# 主程序入口
###############################################################################

main() {
    local command="${1:-help}"

    case "$command" in
        create)
            cmd_create "$2" "$3"
            ;;
        update-index)
            cmd_update_index "$2"
            ;;
        guide)
            cmd_guide
            ;;
        validate)
            cmd_validate "$2"
            ;;
        list)
            cmd_list
            ;;
        help)
            show_help
            ;;
        *)
            print_error "未知命令: $command"
            echo ""
            show_help
            return 1
            ;;
    esac
}

# 执行主程序
main "$@"
