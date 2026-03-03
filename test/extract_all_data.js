const fs = require('fs');
const path = require('path');
const os = require('os');

const homeDir = os.homedir();
const dbPath = path.join(homeDir, 'AppData', 'Roaming', 'Antigravity', 'User', 'globalStorage', 'state.vscdb');
const geminiBasePath = path.join(homeDir, '.gemini', 'antigravity');

function extractAllData() {
  console.log('🔍 Scanning all UUID patterns in database...\n');

  try {
    const buffer = fs.readFileSync(dbPath);
    const content = buffer.toString('utf8', 0, buffer.length);

    // 模式1: "id":"uuid"
    const pattern1 = /"id":"([a-f0-9\-]{36})"/g;
    const uuids1 = new Set();
    let match;
    while ((match = pattern1.exec(content)) !== null) {
      uuids1.add(match[1]);
    }

    // 模式2: conversations 目录中的实际 UUID
    const conversationsDir = path.join(geminiBasePath, 'conversations');
    const actualUuids = new Set();

    if (fs.existsSync(conversationsDir)) {
      const files = fs.readdirSync(conversationsDir);
      files.forEach(file => {
        const uuid = file.replace('.pb', '');
        if (uuid.match(/^[a-f0-9\-]{36}$/)) {
          actualUuids.add(uuid);
        }
      });
    }

    console.log('📊 UUID Analysis:\n');
    console.log(`UUIDs found in vscdb: ${uuids1.size}`);
    console.log(`UUIDs found in conversations folder: ${actualUuids.size}`);

    // 显示 vscdb 中的 UUID
    if (uuids1.size > 0) {
      console.log('\n从 vscdb 提取的 UUID (前10个):');
      Array.from(uuids1).slice(0, 10).forEach((uuid, idx) => {
        const inConversations = actualUuids.has(uuid) ? '✓' : '✗';
        console.log(`  ${idx + 1}. ${uuid} [Conv: ${inConversations}]`);
      });
    }

    // 显示 conversations 中的 UUID
    if (actualUuids.size > 0) {
      console.log('\nConversations 目录中的 UUID (前10个):');
      Array.from(actualUuids).slice(0, 10).forEach((uuid, idx) => {
        const inVscdb = uuids1.has(uuid) ? '✓' : '✗';
        console.log(`  ${idx + 1}. ${uuid} [vscdb: ${inVscdb}]`);
      });
    }

    // 尝试匹配 id 和 title
    console.log('\n📋 提取对话与标题的映射:\n');

    // 模式: "id":"uuid"或 "conversationId":"uuid"
    const idPatterns = [
      /"id":"([a-f0-9\-]{36})"/g,
      /"conversationId":"([a-f0-9\-]{36})"/g,
      /"conversation_id":"([a-f0-9\-]{36})"/g,
      /"uuid":"([a-f0-9\-]{36})"/g
    ];

    const idMap = new Map();
    idPatterns.forEach((pattern, idx) => {
      let m;
      while ((m = pattern.exec(content)) !== null) {
        if (!idMap.has(m[1])) {
          idMap.set(m[1], {});
        }
      }
    });

    // 尝试找到与ID关联的标题
    const titlePatterns = [
      /"title":"([^"]{1,200})"/g,
      /"name":"([^"]{1,200})"/g,
      /"subject":"([^"]{1,200})"/g
    ];

    // 构建上下文关联
    const contextSize = 500;
    const foundData = [];

    for (const [uuid, _] of idMap) {
      // 找到包含此 UUID 的上下文
      const uuidIndex = content.indexOf(`"id":"${uuid}"`);
      if (uuidIndex !== -1) {
        const contextStart = Math.max(0, uuidIndex - contextSize);
        const contextEnd = Math.min(content.length, uuidIndex + contextSize);
        const context = content.substring(contextStart, contextEnd);

        // 在上下文中查找标题
        let title = '';
        for (const pattern of titlePatterns) {
          const match = pattern.exec(context);
          if (match && match[1].length > 3) {
            title = match[1];
            break;
          }
        }

        if (title) {
          foundData.push({
            uuid,
            title,
            inConversations: actualUuids.has(uuid)
          });
        }
      }
    }

    // 显示找到的数据
    console.log(`找到 ${foundData.length} 个对话:\n`);
    foundData.forEach((data, idx) => {
      const status = data.inConversations ? '✓' : '✗';
      console.log(`${idx + 1}. [${status}] ${data.uuid}`);
      console.log(`   标题: ${data.title.substring(0, 80)}`);
      console.log('');
    });

    // 保存结果
    const output = {
      extractedFromVscdb: Array.from(uuids1),
      foundInConversationsFolder: Array.from(actualUuids),
      conversationMap: foundData
    };

    const outputFile = path.join(__dirname, 'all_data_extract.json');
    fs.writeFileSync(outputFile, JSON.stringify(output, null, 2));
    console.log(`\n💾 完整数据已保存到: ${outputFile}`);

  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

function main() {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║     Antigravity Data Extractor (Advanced)                  ║');
  console.log('╚════════════════════════════════════════════════════════════╝\n');

  if (!fs.existsSync(dbPath)) {
    console.error(`❌ Database file not found at: ${dbPath}`);
    process.exit(1);
  }

  extractAllData();
}

main();
