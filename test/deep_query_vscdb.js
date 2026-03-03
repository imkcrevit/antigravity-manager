const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const os = require('os');

const homeDir = os.homedir();
const appDataPath = path.join(homeDir, 'AppData', 'Roaming', 'Antigravity', 'User', 'globalStorage');
const vscdbPath = path.join(appDataPath, 'state.vscdb');

async function deepQueryVscdb() {
  console.log('🔍 Deep querying vscdb database...\n');

  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(vscdbPath, sqlite3.OPEN_READONLY, (err) => {
      if (err) {
        console.error('❌ Failed to open vscdb:', err.message);
        reject(err);
        return;
      }

      // 获取所有表
      db.all(
        "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name",
        async (err, tables) => {
          if (err) {
            console.error('Error reading tables:', err);
            db.close();
            reject(err);
            return;
          }

          console.log(`📋 Database tables (${tables.length}):\n`);
          for (const table of tables) {
            console.log(`   - ${table.name}`);
          }
          console.log('');

          // 查询 ItemTable 的模式
          db.all(
            "PRAGMA table_info(ItemTable)",
            (err, columns) => {
              if (err) {
                console.error('Error reading schema:', err);
                db.close();
                reject(err);
                return;
              }

              console.log('📊 ItemTable Schema:\n');
              if (columns) {
                columns.forEach(col => {
                  console.log(`   ${col.name} (${col.type})`);
                });
              }
              console.log('');

              // 获取所有行数
              db.get(
                'SELECT COUNT(*) as count FROM ItemTable',
                (err, result) => {
                  if (err) {
                    console.error('Error counting rows:', err);
                    db.close();
                    reject(err);
                    return;
                  }

                  const totalRows = result?.count || 0;
                  console.log(`📈 Total rows in ItemTable: ${totalRows}\n`);

                  // 显示所有键
                  console.log('🔑 All keys in ItemTable:\n');
                  db.all(
                    'SELECT key FROM ItemTable ORDER BY key',
                    (err, rows) => {
                      if (err) {
                        console.error('Error reading keys:', err);
                        db.close();
                        reject(err);
                        return;
                      }

                      if (rows && rows.length > 0) {
                        rows.forEach((row, idx) => {
                          console.log(`   ${idx + 1}. ${row.key}`);
                        });
                      }

                      console.log('');
                      console.log('✨ Parsing entries...\n');

                      // 逐条显示内容
                      if (rows && rows.length > 0) {
                        const promises = rows.map(row => {
                          return new Promise((resolve) => {
                            db.get(
                              'SELECT key, value FROM ItemTable WHERE key = ?',
                              [row.key],
                              (err, data) => {
                                if (err) {
                                  resolve(null);
                                  return;
                                }

                                console.log(`📝 Key: ${data.key}`);
                                try {
                                  const value = JSON.parse(data.value);
                                  console.log(`   Type: ${typeof value}`);
                                  console.log(`   Content: ${JSON.stringify(value, null, 2).substring(0, 500)}`);
                                } catch {
                                  console.log(`   Raw: ${data.value.substring(0, 200)}`);
                                }
                                console.log('');
                                resolve(true);
                              }
                            );
                          });
                        });

                        Promise.all(promises).then(() => {
                          db.close();
                          resolve(true);
                        });
                      } else {
                        db.close();
                        resolve(true);
                      }
                    }
                  );
                }
              );
            }
          );
        }
      );
    });
  });
}

async function main() {
  try {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║     Deep VSCDB Database Query                              ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');

    console.log(`📍 VSCDB Path: ${vscdbPath}\n`);

    if (!fs.existsSync(vscdbPath)) {
      console.error(`❌ vscdb file not found`);
      process.exit(1);
    }

    await deepQueryVscdb();

    console.log('\n✅ Query completed!');

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    process.exit(1);
  }
}

main();
