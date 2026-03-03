const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const os = require('os');

const homeDir = os.homedir();
const appDataPath = path.join(homeDir, 'AppData', 'Roaming', 'Antigravity', 'User', 'globalStorage');
const vscdbPath = path.join(appDataPath, 'state.vscdb');
const geminiBasePath = path.join(homeDir, '.gemini', 'antigravity');

const dataTypes = {
  conversations: path.join(geminiBasePath, 'conversations'),
  brain: path.join(geminiBasePath, 'brain'),
  annotations: path.join(geminiBasePath, 'annotations'),
  browser_recordings: path.join(geminiBasePath, 'browser_recordings')
};

async function readVscdb() {
  console.log('🔍 Reading Antigravity conversation metadata...\n');

  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(vscdbPath, sqlite3.OPEN_READONLY, (err) => {
      if (err) {
        console.error('❌ Failed to open vscdb:', err.message);
        reject(err);
        return;
      }

      console.log('✅ Connected to state.vscdb\n');

      // 查询所有表
      db.all(
        "SELECT name FROM sqlite_master WHERE type='table'",
        (err, tables) => {
          if (err) {
            console.error('Error reading tables:', err);
            db.close();
            reject(err);
            return;
          }

          console.log(`📋 Found ${tables.length} tables in database\n`);
          tables.forEach(t => console.log(`   - ${t.name}`));
          console.log('');

          // 尝试找到对话相关的数据
          const conversationData = {};

          // 尝试查询包含conversation的数据
          const query = `
            SELECT * FROM ItemTable
            WHERE key LIKE '%conversation%'
            OR key LIKE '%brain%'
            OR key LIKE '%annotation%'
            OR key LIKE '%uuid%'
            OR key LIKE '%title%'
            LIMIT 100
          `;

          db.all(query, (err, rows) => {
            if (err) {
              console.error('Error querying:', err);
              db.close();
              reject(err);
              return;
            }

            if (rows && rows.length > 0) {
              console.log(`📊 Found ${rows.length} relevant entries\n`);
              console.log('Sample entries:');
              rows.slice(0, 10).forEach(row => {
                console.log(`\n  Key: ${row.key}`);
                try {
                  const value = JSON.parse(row.value);
                  console.log(`  Value: ${JSON.stringify(value).substring(0, 200)}...`);
                } catch {
                  console.log(`  Value: ${row.value.substring(0, 100)}...`);
                }
              });
            } else {
              console.log('No specific conversation data found in ItemTable');
              console.log('Trying to dump all keys...\n');

              const allQuery = 'SELECT key FROM ItemTable LIMIT 50';
              db.all(allQuery, (err, rows) => {
                if (err) {
                  db.close();
                  reject(err);
                  return;
                }

                if (rows) {
                  console.log('Sample keys in database:');
                  rows.forEach((row, idx) => {
                    console.log(`  ${idx + 1}. ${row.key}`);
                  });
                }

                db.close();
                resolve(conversationData);
              });
              return;
            }

            db.close();
            resolve(conversationData);
          });
        }
      );
    });
  });
}

async function scanConversationFolders() {
  console.log('\n\n📂 Scanning conversation folders...\n');

  const result = {};

  for (const [type, folderPath] of Object.entries(dataTypes)) {
    if (!fs.existsSync(folderPath)) {
      console.log(`⚠️  ${type}: Folder not found`);
      continue;
    }

    try {
      const files = fs.readdirSync(folderPath);
      result[type] = files;
      console.log(`✅ ${type}: Found ${files.length} items`);

      // 显示前5个文件
      files.slice(0, 5).forEach(f => {
        console.log(`   - ${f}`);
      });

      if (files.length > 5) {
        console.log(`   ... and ${files.length - 5} more`);
      }
    } catch (error) {
      console.log(`❌ ${type}: Error reading folder - ${error.message}`);
    }

    console.log('');
  }

  return result;
}

async function main() {
  try {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║     Antigravity Conversation Metadata Reader               ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');

    console.log(`📍 APPDATA Path: ${appDataPath}`);
    console.log(`📍 Gemini Base Path: ${geminiBasePath}\n`);

    // 检查文件是否存在
    if (!fs.existsSync(vscdbPath)) {
      console.error(`❌ vscdb file not found at: ${vscdbPath}`);
      process.exit(1);
    }

    const vscdbData = await readVscdb();
    const folderData = await scanConversationFolders();

    console.log('\n✅ Scan completed successfully!');
    console.log('\nTo parse conversations:');
    console.log('1. Extract conversation UUIDs from vscdb');
    console.log('2. Match UUIDs with files in the folders');
    console.log('3. Load titles and metadata from vscdb');
    console.log('4. Display in VS Code extension');

  } catch (error) {
    console.error('\n❌ Fatal error:', error.message);
    process.exit(1);
  }
}

main();
