#!/usr/bin/env node

/**
 * 任务总结生成工具
 * 快速创建标准格式的任务总结文件
 *
 * 使用方法:
 * node create-summary.js "任务名称" [任务编号]
 * 例如:
 * node create-summary.js "认证重构" "AUTH_001"
 */

const fs = require('fs');
const path = require('path');

// 获取命令行参数
const args = process.argv.slice(2);

if (args.length === 0) {
  console.error('❌ 错误: 请提供任务名称');
  console.error('');
  console.error('使用方法: node create-summary.js "任务名称" [任务ID]');
  console.error('例如: node create-summary.js "认证重构" "AUTH_REFACTOR"');
  process.exit(1);
}

// 解析参数
const taskName = args[0];
const taskId = args[1] || generateTaskId();

// 生成文件名 (转换为大写下划线格式)
const fileName = `${taskId}_SUMMARY.md`;
const filePath = path.join(__dirname, fileName);

// 检查文件是否已存在
if (fs.existsSync(filePath)) {
  console.error(`❌ 错误: 文件 ${fileName} 已存在`);
  process.exit(1);
}

// 获取当前时间戳
const now = new Date();
const timestamp = formatDate(now);

// 模板内容
const templateContent = `# ${taskName} 总结

**任务编号**: ${taskId}
**任务名称**: ${taskName}
**时间戳**: ${timestamp}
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

---

## 3. 修改范围

### 涉及文件

#### 核心修改
- \`src/path/to/file1.ts\` - [修改说明]
- \`src/path/to/file2.ts\` - [修改说明]

#### 新增文件
- \`src/path/to/newfile.ts\` - [文件用途]

### 功能模块影响

| 模块 | 变化 | 说明 |
|------|------|------|
| [模块名] | 新增/修改/删除 | [具体说明] |

---

## 4. 关键代码片段（仅在必要时提供）

\`\`\`typescript
// 核心实现代码示例
const example = () => {
  // 实现逻辑
};
\`\`\`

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

---

## 6. 总结备注

[任何额外的注释或说明]

**关键收获**: [从本次修改中学到的重要经验]
`;

// 写入文件
try {
  fs.writeFileSync(filePath, templateContent, 'utf-8');
  console.log('');
  console.log('✅ 任务总结已创建');
  console.log('');
  console.log('📄 文件信息:');
  console.log(`   位置: documents/${fileName}`);
  console.log(`   任务ID: ${taskId}`);
  console.log(`   任务名: ${taskName}`);
  console.log(`   创建时间: ${timestamp}`);
  console.log('');
  console.log('📝 后续步骤:');
  console.log('   1. 打开生成的文件，填写具体内容');
  console.log('   2. 在 TASK_INDEX.md 中添加新任务条目');
  console.log('   3. 提交变更');
  console.log('');
  console.log('💡 提示: 查看 QUICK_START.md 获取填写指南');
  console.log('');

} catch (error) {
  console.error('❌ 错误: 无法创建文件', error.message);
  process.exit(1);
}

// 辅助函数：格式化日期
function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');

  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

// 辅助函数：生成任务ID
function generateTaskId() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hour = String(now.getHours()).padStart(2, '0');

  return `TASK_${month}${day}_${hour}`;
}
