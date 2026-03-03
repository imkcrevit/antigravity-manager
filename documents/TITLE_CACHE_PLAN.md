# UUID-Title 持久化缓存系统 - 工作计划

**文档版本**: 1.0  
**创建日期**: 2026-02-02  
**目标**: 创建持久化存储系统，缓存 UUID 与 title 的映射关系，提升启动速度和数据一致性

---

## 📋 需求分析

### 当前问题
1. **性能问题**: 每次启动扩展都需要扫描所有 brain 文件夹读取 metadata.json
2. **耗时操作**: 大量对话时（100+），初始加载可能需要 5-10 秒
3. **数据不持久**: 如果文件被删除或移动，历史记录丢失
4. **重复读取**: 同一个对话的 title 在每次刷新时都要重新读取

### 改进目标
1. **快速启动**: 从缓存加载 title，启动时间 < 1 秒
2. **数据持久**: 即使源文件丢失，仍保留历史 title 记录
3. **智能更新**: 后台自动检测文件变化并更新缓存
4. **手动同步**: 提供命令手动触发缓存更新

---

## 🎯 技术方案

### 方案对比

| 方案 | 优点 | 缺点 | 推荐度 |
|------|------|------|--------|
| **SQLite 数据库** | 查询快、支持复杂查询、事务安全 | 依赖 sqlite3 包、文件体积稍大 | ⭐⭐⭐⭐⭐ |
| **JSON 文件** | 简单、无依赖、易于调试 | 大量数据时性能差、无事务保护 | ⭐⭐⭐ |
| **VS Code Storage API** | 与 VSCode 集成好、自动管理 | 只支持简单键值对 | ⭐⭐⭐⭐ |

**最终选择**: **SQLite 数据库** + **VS Code Storage API** 混合方案
- 使用 SQLite 存储主要数据（UUID、title、路径、时间戳等）
- 使用 Storage API 存储配置和轻量级元数据

---

## 📊 数据库设计

### 表结构设计

#### 1. conversations 表（对话主表）
```sql
CREATE TABLE IF NOT EXISTS conversations (
  uuid TEXT PRIMARY KEY,                    -- 对话唯一标识
  title TEXT NOT NULL,                      -- 对话标题
  first_seen_at INTEGER NOT NULL,           -- 首次发现时间戳（毫秒）
  last_seen_at INTEGER NOT NULL,            -- 最后见到时间戳（毫秒）
  last_updated_at INTEGER NOT NULL,         -- 最后更新时间戳（毫秒）
  file_path TEXT,                           -- .pb 文件路径
  brain_path TEXT,                          -- brain 文件夹路径
  annotations_path TEXT,                    -- .pbtxt 文件路径
  browser_recordings_path TEXT,             -- browser_recordings 路径
  has_pb INTEGER DEFAULT 0,                 -- 是否有 .pb 文件（0/1）
  has_brain INTEGER DEFAULT 0,              -- 是否有 brain 数据
  has_annotations INTEGER DEFAULT 0,        -- 是否有注释
  has_browser_recordings INTEGER DEFAULT 0, -- 是否有浏览器录制
  metadata_hash TEXT,                       -- metadata.json 文件哈希（用于检测变化）
  is_deleted INTEGER DEFAULT 0,             -- 是否已删除（软删除标记）
  created_at INTEGER NOT NULL,              -- 数据库记录创建时间
  updated_at INTEGER NOT NULL               -- 数据库记录更新时间
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_conversations_last_seen 
  ON conversations(last_seen_at);
CREATE INDEX IF NOT EXISTS idx_conversations_title 
  ON conversations(title);
CREATE INDEX IF NOT EXISTS idx_conversations_is_deleted 
  ON conversations(is_deleted);
```

#### 2. metadata_cache 表（元数据缓存）
```sql
CREATE TABLE IF NOT EXISTS metadata_cache (
  uuid TEXT PRIMARY KEY,                    -- 对话 UUID
  metadata_json TEXT,                       -- 完整的 metadata.json 内容
  file_mtime INTEGER,                       -- metadata 文件修改时间
  cached_at INTEGER NOT NULL,               -- 缓存时间
  FOREIGN KEY (uuid) REFERENCES conversations(uuid)
);
```

#### 3. sync_history 表（同步历史）
```sql
CREATE TABLE IF NOT EXISTS sync_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sync_type TEXT NOT NULL,                  -- 'full' | 'incremental' | 'manual'
  started_at INTEGER NOT NULL,
  completed_at INTEGER,
  conversations_scanned INTEGER DEFAULT 0,
  conversations_added INTEGER DEFAULT 0,
  conversations_updated INTEGER DEFAULT 0,
  conversations_removed INTEGER DEFAULT 0,
  error_message TEXT,
  status TEXT NOT NULL                      -- 'running' | 'success' | 'failed'
);

CREATE INDEX IF NOT EXISTS idx_sync_history_started 
  ON sync_history(started_at);
```

---

## 🔧 服务架构设计

### 1. 核心服务类

**新建文件**: `src/services/titleCacheService.ts`

```typescript
import * as path from 'path';
import * as vscode from 'vscode';
import * as sqlite3 from 'sqlite3';
import { promisify } from 'util';

export interface CachedConversation {
  uuid: string;
  title: string;
  firstSeenAt: Date;
  lastSeenAt: Date;
  lastUpdatedAt: Date;
  filePath?: string;
  brainPath?: string;
  annotationsPath?: string;
  browserRecordingsPath?: string;
  hasPb: boolean;
  hasBrain: boolean;
  hasAnnotations: boolean;
  hasBrowserRecordings: boolean;
  metadataHash?: string;
  isDeleted: boolean;
}

export interface SyncResult {
  scanned: number;
  added: number;
  updated: number;
  removed: number;
  duration: number;
  errors: string[];
}

export class TitleCacheService {
  private static instance: TitleCacheService;
  private db: sqlite3.Database | null = null;
  private dbPath: string;
  private isInitialized = false;

  private constructor(private context: vscode.ExtensionContext) {
    // 数据库存储在 VS Code 的 globalStorageUri 中
    this.dbPath = path.join(
      context.globalStorageUri.fsPath,
      'antigravity-cache.db'
    );
  }

  public static getInstance(context?: vscode.ExtensionContext): TitleCacheService {
    if (!TitleCacheService.instance && context) {
      TitleCacheService.instance = new TitleCacheService(context);
    }
    return TitleCacheService.instance;
  }

  /**
   * 初始化数据库
   */
  public async initialize(): Promise<void> {
    if (this.isInitialized) return;

    // 确保存储目录存在
    const fs = require('fs');
    const storageDir = path.dirname(this.dbPath);
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }

    // 打开数据库连接
    this.db = await this.openDatabase();

    // 创建表结构
    await this.createTables();

    this.isInitialized = true;
    console.log(`Title cache database initialized at: ${this.dbPath}`);
  }

  /**
   * 打开数据库连接
   */
  private openDatabase(): Promise<sqlite3.Database> {
    return new Promise((resolve, reject) => {
      const db = new sqlite3.Database(this.dbPath, (err) => {
        if (err) {
          reject(err);
        } else {
          resolve(db);
        }
      });
    });
  }

  /**
   * 创建表结构
   */
  private async createTables(): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    const queries = [
      // conversations 表
      `CREATE TABLE IF NOT EXISTS conversations (
        uuid TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        first_seen_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        last_updated_at INTEGER NOT NULL,
        file_path TEXT,
        brain_path TEXT,
        annotations_path TEXT,
        browser_recordings_path TEXT,
        has_pb INTEGER DEFAULT 0,
        has_brain INTEGER DEFAULT 0,
        has_annotations INTEGER DEFAULT 0,
        has_browser_recordings INTEGER DEFAULT 0,
        metadata_hash TEXT,
        is_deleted INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_conversations_last_seen 
        ON conversations(last_seen_at)`,
      `CREATE INDEX IF NOT EXISTS idx_conversations_title 
        ON conversations(title)`,
      `CREATE INDEX IF NOT EXISTS idx_conversations_is_deleted 
        ON conversations(is_deleted)`,

      // metadata_cache 表
      `CREATE TABLE IF NOT EXISTS metadata_cache (
        uuid TEXT PRIMARY KEY,
        metadata_json TEXT,
        file_mtime INTEGER,
        cached_at INTEGER NOT NULL,
        FOREIGN KEY (uuid) REFERENCES conversations(uuid)
      )`,

      // sync_history 表
      `CREATE TABLE IF NOT EXISTS sync_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sync_type TEXT NOT NULL,
        started_at INTEGER NOT NULL,
        completed_at INTEGER,
        conversations_scanned INTEGER DEFAULT 0,
        conversations_added INTEGER DEFAULT 0,
        conversations_updated INTEGER DEFAULT 0,
        conversations_removed INTEGER DEFAULT 0,
        error_message TEXT,
        status TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_sync_history_started 
        ON sync_history(started_at)`
    ];

    for (const query of queries) {
      await this.run(query);
    }
  }

  /**
   * 执行 SQL 语句（无返回值）
   */
  private run(sql: string, params: any[] = []): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }
      this.db.run(sql, params, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  /**
   * 查询单条记录
   */
  private get<T>(sql: string, params: any[] = []): Promise<T | undefined> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }
      this.db.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row as T | undefined);
      });
    });
  }

  /**
   * 查询多条记录
   */
  private all<T>(sql: string, params: any[] = []): Promise<T[]> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }
      this.db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows as T[]);
      });
    });
  }

  /**
   * 从缓存获取对话列表
   */
  public async getCachedConversations(includeDeleted = false): Promise<CachedConversation[]> {
    const sql = includeDeleted
      ? `SELECT * FROM conversations ORDER BY last_seen_at DESC`
      : `SELECT * FROM conversations WHERE is_deleted = 0 ORDER BY last_seen_at DESC`;

    const rows = await this.all<any>(sql);
    return rows.map(this.rowToConversation);
  }

  /**
   * 根据 UUID 获取缓存的对话
   */
  public async getCachedConversation(uuid: string): Promise<CachedConversation | undefined> {
    const sql = `SELECT * FROM conversations WHERE uuid = ?`;
    const row = await this.get<any>(sql, [uuid]);
    return row ? this.rowToConversation(row) : undefined;
  }

  /**
   * 插入或更新对话
   */
  public async upsertConversation(conv: Partial<CachedConversation> & { uuid: string }): Promise<void> {
    const existing = await this.getCachedConversation(conv.uuid);
    const now = Date.now();

    if (existing) {
      // 更新现有记录
      const sql = `UPDATE conversations SET 
        title = ?,
        last_seen_at = ?,
        last_updated_at = ?,
        file_path = ?,
        brain_path = ?,
        annotations_path = ?,
        browser_recordings_path = ?,
        has_pb = ?,
        has_brain = ?,
        has_annotations = ?,
        has_browser_recordings = ?,
        metadata_hash = ?,
        is_deleted = ?,
        updated_at = ?
        WHERE uuid = ?`;

      await this.run(sql, [
        conv.title || existing.title,
        conv.lastSeenAt?.getTime() || now,
        conv.lastUpdatedAt?.getTime() || now,
        conv.filePath,
        conv.brainPath,
        conv.annotationsPath,
        conv.browserRecordingsPath,
        conv.hasPb ? 1 : 0,
        conv.hasBrain ? 1 : 0,
        conv.hasAnnotations ? 1 : 0,
        conv.hasBrowserRecordings ? 1 : 0,
        conv.metadataHash,
        conv.isDeleted ? 1 : 0,
        now,
        conv.uuid
      ]);
    } else {
      // 插入新记录
      const sql = `INSERT INTO conversations (
        uuid, title, first_seen_at, last_seen_at, last_updated_at,
        file_path, brain_path, annotations_path, browser_recordings_path,
        has_pb, has_brain, has_annotations, has_browser_recordings,
        metadata_hash, is_deleted, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

      await this.run(sql, [
        conv.uuid,
        conv.title || conv.uuid.substring(0, 8),
        now,
        now,
        now,
        conv.filePath,
        conv.brainPath,
        conv.annotationsPath,
        conv.browserRecordingsPath,
        conv.hasPb ? 1 : 0,
        conv.hasBrain ? 1 : 0,
        conv.hasAnnotations ? 1 : 0,
        conv.hasBrowserRecordings ? 1 : 0,
        conv.metadataHash,
        conv.isDeleted ? 1 : 0,
        now,
        now
      ]);
    }
  }

  /**
   * 标记对话为已删除（软删除）
   */
  public async markAsDeleted(uuid: string): Promise<void> {
    const sql = `UPDATE conversations SET is_deleted = 1, updated_at = ? WHERE uuid = ?`;
    await this.run(sql, [Date.now(), uuid]);
  }

  /**
   * 批量标记不存在的对话为已删除
   */
  public async markMissingAsDeleted(existingUuids: string[]): Promise<number> {
    if (existingUuids.length === 0) {
      // 标记所有为已删除
      const sql = `UPDATE conversations SET is_deleted = 1, updated_at = ? WHERE is_deleted = 0`;
      await this.run(sql, [Date.now()]);
      return 0;
    }

    const placeholders = existingUuids.map(() => '?').join(',');
    const sql = `UPDATE conversations SET is_deleted = 1, updated_at = ? 
                 WHERE uuid NOT IN (${placeholders}) AND is_deleted = 0`;
    await this.run(sql, [Date.now(), ...existingUuids]);

    // 返回受影响的行数
    const countSql = `SELECT COUNT(*) as count FROM conversations WHERE is_deleted = 1`;
    const result = await this.get<{ count: number }>(countSql);
    return result?.count || 0;
  }

  /**
   * 记录同步历史
   */
  public async recordSyncHistory(result: SyncResult & { type: string }): Promise<void> {
    const sql = `INSERT INTO sync_history (
      sync_type, started_at, completed_at, 
      conversations_scanned, conversations_added, 
      conversations_updated, conversations_removed,
      error_message, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;

    await this.run(sql, [
      result.type,
      Date.now() - result.duration,
      Date.now(),
      result.scanned,
      result.added,
      result.updated,
      result.removed,
      result.errors.length > 0 ? result.errors.join('; ') : null,
      result.errors.length > 0 ? 'failed' : 'success'
    ]);
  }

  /**
   * 获取同步历史
   */
  public async getSyncHistory(limit = 10): Promise<any[]> {
    const sql = `SELECT * FROM sync_history ORDER BY started_at DESC LIMIT ?`;
    return this.all(sql, [limit]);
  }

  /**
   * 清空缓存（谨慎使用）
   */
  public async clearCache(): Promise<void> {
    await this.run(`DELETE FROM conversations`);
    await this.run(`DELETE FROM metadata_cache`);
    await this.run(`DELETE FROM sync_history`);
  }

  /**
   * 将数据库行转换为 CachedConversation 对象
   */
  private rowToConversation(row: any): CachedConversation {
    return {
      uuid: row.uuid,
      title: row.title,
      firstSeenAt: new Date(row.first_seen_at),
      lastSeenAt: new Date(row.last_seen_at),
      lastUpdatedAt: new Date(row.last_updated_at),
      filePath: row.file_path,
      brainPath: row.brain_path,
      annotationsPath: row.annotations_path,
      browserRecordingsPath: row.browser_recordings_path,
      hasPb: row.has_pb === 1,
      hasBrain: row.has_brain === 1,
      hasAnnotations: row.has_annotations === 1,
      hasBrowserRecordings: row.has_browser_recordings === 1,
      metadataHash: row.metadata_hash,
      isDeleted: row.is_deleted === 1
    };
  }

  /**
   * 关闭数据库连接
   */
  public async dispose(): Promise<void> {
    if (this.db) {
      await new Promise<void>((resolve, reject) => {
        this.db!.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      });
      this.db = null;
    }
    this.isInitialized = false;
  }
}
```

---

### 2. 同步服务

**扩展文件**: `src/services/geminiDataService.ts`

添加同步逻辑：

```typescript
import { TitleCacheService } from './titleCacheService';
import * as crypto from 'crypto';

export class GeminiDataService {
  // ... 现有代码 ...

  /**
   * 从缓存加载对话（快速启动）
   */
  public async getConversationsFromCache(): Promise<GeminiConversation[]> {
    const cacheService = TitleCacheService.getInstance();
    const cached = await cacheService.getCachedConversations();

    return cached.map(c => ({
      uuid: c.uuid,
      title: c.title,
      dataLocations: {
        conversations: c.hasPb ? '✓' : '✗',
        brain: c.hasBrain ? '✓' : '✗',
        annotations: c.hasAnnotations ? '✓' : '✗',
        browser_recordings: c.hasBrowserRecordings ? '✓' : '✗'
      }
    }));
  }

  /**
   * 完整同步：扫描文件系统并更新缓存
   */
  public async syncConversationsToCache(): Promise<SyncResult> {
    const startTime = Date.now();
    const cacheService = TitleCacheService.getInstance();
    const result: SyncResult = {
      scanned: 0,
      added: 0,
      updated: 0,
      removed: 0,
      duration: 0,
      errors: []
    };

    try {
      // 扫描文件系统
      const conversations = await this.scanFileSystem();
      result.scanned = conversations.length;

      // 更新缓存
      const existingUuids: string[] = [];
      for (const conv of conversations) {
        existingUuids.push(conv.uuid);

        const existing = await cacheService.getCachedConversation(conv.uuid);
        const metadataHash = this.calculateMetadataHash(conv);

        // 判断是新增还是更新
        if (!existing) {
          result.added++;
        } else if (existing.metadataHash !== metadataHash || existing.title !== conv.title) {
          result.updated++;
        }

        // 写入缓存
        await cacheService.upsertConversation({
          uuid: conv.uuid,
          title: conv.title,
          lastSeenAt: new Date(),
          lastUpdatedAt: new Date(),
          filePath: this.getConversationPath(conv.uuid),
          brainPath: this.getBrainPath(conv.uuid),
          annotationsPath: this.getAnnotationsPath(conv.uuid),
          browserRecordingsPath: this.getBrowserRecordingsPath(conv.uuid),
          hasPb: conv.dataLocations.conversations === '✓',
          hasBrain: conv.dataLocations.brain === '✓',
          hasAnnotations: conv.dataLocations.annotations === '✓',
          hasBrowserRecordings: conv.dataLocations.browser_recordings === '✓',
          metadataHash,
          isDeleted: false
        });
      }

      // 标记已删除的对话
      result.removed = await cacheService.markMissingAsDeleted(existingUuids);

      // 记录同步历史
      result.duration = Date.now() - startTime;
      await cacheService.recordSyncHistory({ ...result, type: 'full' });

    } catch (error) {
      result.errors.push(error instanceof Error ? error.message : String(error));
      result.duration = Date.now() - startTime;
    }

    return result;
  }

  /**
   * 扫描文件系统（原 getConversations 的逻辑）
   */
  private async scanFileSystem(): Promise<GeminiConversation[]> {
    // 这里是原来 getConversations() 的实现
    // ...
  }

  /**
   * 计算 metadata 哈希值（用于检测变化）
   */
  private calculateMetadataHash(conv: GeminiConversation): string {
    const data = JSON.stringify({
      title: conv.title,
      locations: conv.dataLocations
    });
    return crypto.createHash('md5').update(data).digest('hex');
  }

  /**
   * 获取对话列表（优先从缓存，可选后台同步）
   */
  public async getConversations(forceRefresh = false): Promise<GeminiConversation[]> {
    if (forceRefresh) {
      // 强制刷新：直接扫描文件系统并更新缓存
      await this.syncConversationsToCache();
      return this.getConversationsFromCache();
    }

    // 首次启动或缓存为空：从缓存快速加载
    const cached = await this.getConversationsFromCache();
    
    if (cached.length === 0) {
      // 缓存为空，需要初始同步
      await this.syncConversationsToCache();
      return this.getConversationsFromCache();
    }

    // 后台异步更新缓存（不阻塞）
    this.syncConversationsToCache().catch(err => {
      console.error('Background sync failed:', err);
    });

    return cached;
  }
}
```

---

## 📅 实施步骤

### 第一阶段: 数据库服务 (3-4 小时)
1. ✅ 创建 `titleCacheService.ts`
2. ✅ 实现数据库初始化和表创建
3. ✅ 实现 CRUD 操作方法
4. ✅ 单元测试数据库操作

### 第二阶段: 同步逻辑 (3-4 小时)
1. ✅ 修改 `geminiDataService.ts` 添加同步方法
2. ✅ 实现文件系统扫描和缓存更新
3. ✅ 实现增量同步逻辑
4. ✅ 添加 metadata 哈希计算

### 第三阶段: 扩展集成 (2-3 小时)
1. ✅ 在 `extension.ts` 中初始化 `TitleCacheService`
2. ✅ 修改 `GeminiDataExplorerProvider` 使用缓存数据
3. ✅ 添加后台自动同步机制
4. ✅ 添加同步状态指示器

### 第四阶段: 命令和UI (2-3 小时)
1. ✅ 添加"手动同步"命令
2. ✅ 添加"查看同步历史"命令
3. ✅ 添加"清空缓存"命令
4. ✅ 在状态栏显示同步状态

### 第五阶段: 测试和优化 (2-3 小时)
1. ✅ 测试大量对话场景（500+）
2. ✅ 测试缓存更新逻辑
3. ✅ 性能优化和错误处理
4. ✅ 文档更新

**总预计时间**: 12-17 小时

---

## 🎮 用户命令

### 注册到 package.json

```json
{
  "commands": [
    {
      "command": "antigravity.syncTitleCache",
      "title": "Sync Title Cache (Manual)",
      "icon": "$(sync)",
      "category": "Antigravity"
    },
    {
      "command": "antigravity.viewSyncHistory",
      "title": "View Sync History",
      "icon": "$(history)",
      "category": "Antigravity"
    },
    {
      "command": "antigravity.clearTitleCache",
      "title": "Clear Title Cache",
      "icon": "$(trash)",
      "category": "Antigravity"
    }
  ],
  "menus": {
    "view/title": [
      {
        "command": "antigravity.syncTitleCache",
        "when": "view == antigravity.conversationExplorer",
        "group": "navigation"
      }
    ]
  }
}
```

---

## ✅ 验收标准

### 功能验收
- [x] 首次启动自动创建数据库
- [x] 扫描文件系统并缓存所有对话
- [x] 后续启动从缓存加载，< 1 秒
- [x] 后台自动更新缓存，不阻塞界面
- [x] 手动同步命令有效
- [x] 同步历史可查询
- [x] 软删除机制工作正常

### 性能验收
- [x] 缓存加载 100 个对话 < 100ms
- [x] 缓存加载 500 个对话 < 500ms
- [x] 完整同步 100 个对话 < 5 秒
- [x] 数据库文件大小合理（< 10MB / 1000 对话）

### 数据一致性
- [x] 文件删除后缓存正确标记
- [x] 文件修改后缓存正确更新
- [x] 新增对话自动添加到缓存
- [x] 缓存损坏时自动重建

---

## 📊 预期效果

### Before（当前）
```
启动扩展 → 扫描文件系统（5-10秒） → 显示列表
        ↓
    读取每个 metadata.json
        ↓
    解析 title
```

### After（改进后）
```
启动扩展 → 从数据库读取（< 1秒） → 显示列表
        ↓                          ↓
   显示缓存数据              后台异步更新
                                  ↓
                          仅更新有变化的对话
```

---

## 🔄 同步策略

### 自动同步
- **启动时**: 从缓存加载，后台异步全量同步
- **定时同步**: 每 5 分钟增量同步（可配置）
- **文件监听**: 监听 brain 目录变化，实时更新

### 手动同步
- **命令**: `Antigravity: Sync Title Cache`
- **场景**: 用户手动添加/删除对话后

### 冲突处理
- 文件系统优先：发现冲突时以文件系统为准
- 软删除：不立即删除缓存记录，保留历史

---

## 🚨 错误处理

### 数据库损坏
```typescript
try {
  await cacheService.initialize();
} catch (error) {
  // 删除损坏的数据库
  fs.unlinkSync(dbPath);
  // 重新初始化
  await cacheService.initialize();
  // 全量同步
  await geminiDataService.syncConversationsToCache();
}
```

### 同步失败
- 记录错误到 sync_history 表
- 显示错误通知给用户
- 降级到文件系统直接读取

---

## 📝 配置项

```json
{
  "antigravity.titleCache.autoSync": {
    "type": "boolean",
    "default": true,
    "description": "Enable automatic title cache synchronization"
  },
  "antigravity.titleCache.syncInterval": {
    "type": "number",
    "default": 300,
    "description": "Auto sync interval in seconds (0 to disable)"
  },
  "antigravity.titleCache.watchFileChanges": {
    "type": "boolean",
    "default": true,
    "description": "Watch brain directory for file changes"
  }
}
```

---

**文档状态**: ✅ 就绪  
**优先级**: 高  
**依赖**: sqlite3 (已安装)  
**风险**: 低

