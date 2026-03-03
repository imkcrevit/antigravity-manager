const fs = require('fs');
const path = require('path');
const os = require('os');

const homeDir = os.homedir();
const geminiBasePath = path.join(homeDir, '.gemini', 'antigravity');

function extractConversationsFromGemini() {
  console.log('🔍 Extracting conversations from Gemini data...\n');

  const conversationsDir = path.join(geminiBasePath, 'conversations');
  const brainDir = path.join(geminiBasePath, 'brain');
  const annotationsDir = path.join(geminiBasePath, 'annotations');
  const browserRecordingsDir = path.join(geminiBasePath, 'browser_recordings');

  const conversations = [];

  if (!fs.existsSync(conversationsDir)) {
    console.error('❌ Conversations directory not found');
    return [];
  }

  // 获取所有对话UUID
  const conversationFiles = fs.readdirSync(conversationsDir);
  const uuids = conversationFiles
    .filter(f => f.endsWith('.pb'))
    .map(f => f.replace('.pb', ''));

  console.log(`✅ Found ${uuids.length} conversations\n`);

  // 为每个UUID提取元数据
  uuids.forEach(uuid => {
    const conv = {
      uuid,
      title: uuid.substring(0, 8), // 默认使用UUID的前8个字符
      dataLocations: {
        conversations: fs.existsSync(path.join(conversationsDir, `${uuid}.pb`)) ? '✓' : '✗',
        brain: fs.existsSync(path.join(brainDir, uuid)) ? '✓' : '✗',
        annotations: fs.existsSync(path.join(annotationsDir, `${uuid}.pbtxt`)) ? '✓' : '✗',
        browser_recordings: fs.existsSync(path.join(browserRecordingsDir, uuid)) ? '✓' : '✗'
      },
      metadata: null
    };

    // 尝试从brain文件夹中的metadata提取标题
    const brainPath = path.join(brainDir, uuid);
    if (fs.existsSync(brainPath)) {
      const brainFiles = fs.readdirSync(brainPath);
      const metadataFiles = brainFiles.filter(f => f.endsWith('.metadata.json'));

      // 尝试从task.md.metadata.json获取标题
      const taskMetadataPath = path.join(brainPath, 'task.md.metadata.json');
      if (fs.existsSync(taskMetadataPath)) {
        try {
          const metadataContent = fs.readFileSync(taskMetadataPath, 'utf8');
          const metadata = JSON.parse(metadataContent);
          if (metadata.summary) {
            conv.title = metadata.summary;
            conv.metadata = metadata;
          }
        } catch (error) {
          // 继续使用默认标题
        }
      }

      // 如果没有找到标题，尝试其他metadata文件
      if (conv.title === uuid.substring(0, 8)) {
        metadataFiles.forEach(mf => {
          try {
            const metadataContent = fs.readFileSync(path.join(brainPath, mf), 'utf8');
            const metadata = JSON.parse(metadataContent);
            if (metadata.summary && !conv.metadata) {
              conv.title = metadata.summary;
              conv.metadata = metadata;
            }
          } catch (error) {
            // 忽略错误
          }
        });
      }
    }

    conversations.push(conv);
  });

  return conversations;
}

function main() {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║     Gemini Conversation Metadata Extractor                 ║');
  console.log('╚════════════════════════════════════════════════════════════╝\n');

  console.log(`📍 Gemini Base Path: ${geminiBasePath}\n`);

  const conversations = extractConversationsFromGemini();

  if (conversations.length === 0) {
    console.error('❌ No conversations found');
    process.exit(1);
  }

  // 显示表格
  console.log('📋 Conversation List:\n');
  console.log(
    `${'#'.padEnd(3)} | ${'对话名字'.padEnd(60)} | ${'UUID'.padEnd(36)} | Conv | Brain | Ann | Rec`
  );
  console.log('-'.repeat(160));

  conversations.forEach((conv, idx) => {
    const titleDisplay = conv.title.substring(0, 60);
    console.log(
      `${(idx + 1).toString().padEnd(3)} | ${titleDisplay.padEnd(60)} | ${conv.uuid} | ${conv.dataLocations.conversations.padEnd(4)} | ${conv.dataLocations.brain.padEnd(5)} | ${conv.dataLocations.annotations.padEnd(3)} | ${conv.dataLocations.browser_recordings}`
    );
  });

  console.log('\n');

  // 显示统计信息
  const withConv = conversations.filter(c => c.dataLocations.conversations === '✓').length;
  const withBrain = conversations.filter(c => c.dataLocations.brain === '✓').length;
  const withAnn = conversations.filter(c => c.dataLocations.annotations === '✓').length;
  const withRec = conversations.filter(c => c.dataLocations.browser_recordings === '✓').length;

  console.log('📊 Statistics:\n');
  console.log(`   Total conversations: ${conversations.length}`);
  console.log(`   - With conversation data (.pb): ${withConv}`);
  console.log(`   - With brain data: ${withBrain}`);
  console.log(`   - With annotations (.pbtxt): ${withAnn}`);
  console.log(`   - With browser recordings: ${withRec}`);

  // 保存为 JSON
  const outputFile = path.join(__dirname, 'gemini_conversations.json');
  fs.writeFileSync(outputFile, JSON.stringify(conversations, null, 2));
  console.log(`\n💾 Data saved to: ${outputFile}`);

  console.log('\n✨ Ready to integrate with VS Code extension!');
}

main();
