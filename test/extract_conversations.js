const fs = require('fs');
const path = require('path');
const os = require('os');

const homeDir = os.homedir();
const dbPath = path.join(homeDir, 'AppData', 'Roaming', 'Antigravity', 'User', 'globalStorage', 'state.vscdb');
const geminiBasePath = path.join(homeDir, '.gemini', 'antigravity');

function extractConversations() {
  console.log('📖 Extracting Antigravity conversations...\n');

  try {
    // 读取二进制文件
    const buffer = fs.readFileSync(dbPath);
    const content = buffer.toString('utf8', 0, buffer.length);

    // 匹配包含 id 和 title 的 JSON 结构
    // 模式: "id":"uuid-string","title":"title-string"
    const pattern = /"id":"([^"]+)","title":"([^"]+)"/g;
    const matches = [];
    let match;

    while ((match = pattern.exec(content)) !== null) {
      matches.push({
        id: match[1],
        title: match[2]
      });
    }

    // 去重（按 ID）
    const uniqueMap = new Map();
    matches.forEach(item => {
      if (!uniqueMap.has(item.id)) {
        uniqueMap.set(item.id, item);
      }
    });

    const conversations = Array.from(uniqueMap.values());

    console.log(`✅ Found ${conversations.length} conversations\n`);

    // 验证数据的存在性
    console.log('📂 Verifying data locations...\n');

    const dataTypes = {
      conversations: 'conversations.pb',
      brain: 'brain folder',
      annotations: 'annotations.pbtxt',
      browser_recordings: 'browser_recordings folder'
    };

    const results = [];

    conversations.forEach((conv, idx) => {
      const result = {
        index: idx + 1,
        title: conv.title,
        uuid: conv.id,
        status: '✅',
        dataLocations: {}
      };

      // 检查各个数据位置
      for (const [type, filePattern] of Object.entries(dataTypes)) {
        const checkPath = path.join(geminiBasePath, type);
        let found = false;

        if (type === 'conversations') {
          const pbFile = path.join(checkPath, `${conv.id}.pb`);
          found = fs.existsSync(pbFile);
          result.dataLocations[type] = found ? '✓' : '✗';
        } else if (type === 'brain') {
          const brainDir = path.join(checkPath, conv.id);
          found = fs.existsSync(brainDir);
          result.dataLocations[type] = found ? '✓' : '✗';
        } else if (type === 'annotations') {
          const annFile = path.join(checkPath, `${conv.id}.pbtxt`);
          found = fs.existsSync(annFile);
          result.dataLocations[type] = found ? '✓' : '✗';
        } else if (type === 'browser_recordings') {
          const brecDir = path.join(checkPath, conv.id);
          found = fs.existsSync(brecDir);
          result.dataLocations[type] = found ? '✓' : '✗';
        }
      }

      results.push(result);
    });

    // 显示表格
    console.log('📋 Conversation List:\n');
    console.log(
      `${'#'.padEnd(3)} | ${'对话名字'.padEnd(50)} | ${'UUID'.padEnd(36)} | Conv | Brain | Ann | Rec`
    );
    console.log('-'.repeat(140));

    results.forEach(r => {
      const convStatus = r.dataLocations.conversations;
      const brainStatus = r.dataLocations.brain;
      const annStatus = r.dataLocations.annotations;
      const recStatus = r.dataLocations.browser_recordings;

      console.log(
        `${r.index.toString().padEnd(3)} | ${r.title.substring(0, 50).padEnd(50)} | ${r.uuid} | ${convStatus.padEnd(4)} | ${brainStatus.padEnd(5)} | ${annStatus.padEnd(3)} | ${recStatus}`
      );
    });

    console.log('\n');

    // 显示统计信息
    const convCount = results.filter(r => r.dataLocations.conversations === '✓').length;
    const brainCount = results.filter(r => r.dataLocations.brain === '✓').length;
    const annCount = results.filter(r => r.dataLocations.annotations === '✓').length;
    const recCount = results.filter(r => r.dataLocations.browser_recordings === '✓').length;

    console.log('📊 Statistics:\n');
    console.log(`   Total conversations: ${results.length}`);
    console.log(`   - With conversation data: ${convCount}`);
    console.log(`   - With brain data: ${brainCount}`);
    console.log(`   - With annotations: ${annCount}`);
    console.log(`   - With browser recordings: ${recCount}`);

    console.log('\n✨ Ready to load conversations in the VS Code extension!\n');

    return results;

  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

function main() {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║     Antigravity Conversation Extractor                     ║');
  console.log('╚════════════════════════════════════════════════════════════╝\n');

  console.log(`📍 DB Path: ${dbPath}`);
  console.log(`📍 Data Path: ${geminiBasePath}\n`);

  if (!fs.existsSync(dbPath)) {
    console.error(`❌ Database file not found at: ${dbPath}`);
    process.exit(1);
  }

  const conversations = extractConversations();

  // 保存为 JSON 用于参考
  const outputFile = path.join(__dirname, 'conversations.json');
  fs.writeFileSync(outputFile, JSON.stringify(conversations, null, 2));
  console.log(`💾 Data saved to: ${outputFile}`);
}

main();
