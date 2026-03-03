# UUID-Title 持久化缓存 - 快速摘要

## 🎯 核心目标

**当前问题**: 每次启动都要扫描文件系统读取 metadata.json，100+ 对话需要 5-10 秒  
**改进目标**: 使用 SQLite 数据库缓存 UUID-title 映射，启动时间 < 1 秒

---

## 📊 技术方案

### 数据存储
- **主存储**: SQLite 数据库 (`antigravity-cache.db`)
- **位置**: VS Code GlobalStorage (`~/.config/Code/User/globalStorage/...`)
- **依赖**: sqlite3 包（已在 package.json 中）

### 数据库表设计

#### conversations 表（核心）
```
uuid (主键) | title | first_seen_at | last_seen_at | last_updated_at
file_path | brain_path | annotations_path | browser_recordings_path
has_pb | has_brain | has_annotations | has_browser_recordings
metadata_hash | is_deleted | created_at | updated_at
```

#### metadata_cache 表（元数据）
```
uuid (主键) | metadata_json | file_mtime | cached_at
```

#### sync_history 表（同步历史）
```
id | sync_type | started_at | completed_at | 
conversations_scanned | conversations_added | conversations_updated | conversations_removed
error_message | status
```

---

## 🔧 核心服务

### 1. TitleCacheService (新建)
**文件**: `src/services/titleCacheService.ts`

**核心方法**:
```typescript
class TitleCacheService {
  // 初始化数据库和表结构
  initialize(): Promise<void>
  
  // 从缓存获取所有对话
  getCachedConversations(): Promise<CachedConversation[]>
  
  // 插入或更新对话
  upsertConversation(conv): Promise<void>
  
  // 标记已删除对话（软删除）
  markAsDeleted(uuid): Promise<void>
  markMissingAsDeleted(existingUuids): Promise<number>
  
  // 同步历史
  recordSyncHistory(result): Promise<void>
  getSyncHistory(limit): Promise<any[]>
  
  // 清空缓存
  clearCache(): Promise<void>
}
```

### 2. GeminiDataService (扩展)
**文件**: `src/services/geminiDataService.ts`

**新增方法**:
```typescript
class GeminiDataService {
  // 从缓存快速加载
  getConversationsFromCache(): Promise<GeminiConversation[]>
  
  // 扫描文件系统并更新缓存
  syncConversationsToCache(): Promise<SyncResult>
  
  // 获取对话（智能策略）
  getConversations(forceRefresh = false): Promise<GeminiConversation[]>
}
```

---

## 🚀 加载策略

### 首次启动
```
启动 → 初始化数据库 → 全量扫描文件系统 → 写入缓存 → 显示列表
      (创建表)        (5-10秒)            (建立索引)
```

### 后续启动
```
启动 → 从数据库读取 → 立即显示列表 ← 用户可见（< 1秒）
      (< 100ms)         ↓
                   后台异步同步
                 (仅更新有变化的)
```

### 手动刷新
```
用户点击"同步" → 全量扫描 → 更新缓存 → 刷新界面
               (显示进度)
```

---

## 📝 实施步骤

| 步骤 | 任务 | 时间 | 关键文件 |
|------|------|------|---------|
| 1 | 创建 TitleCacheService | 3-4h | `titleCacheService.ts` |
| 2 | 扩展 GeminiDataService | 3-4h | `geminiDataService.ts` |
| 3 | 集成到扩展启动流程 | 2-3h | `extension.ts` |
| 4 | 添加同步命令和UI | 2-3h | `commands/index.ts`, `package.json` |
| 5 | 测试和优化 | 2-3h | - |
| **总计** | | **12-17h** | |

---

## 🎮 用户命令

### 新增命令
- `Antigravity: Sync Title Cache (Manual)` - 手动触发全量同步
- `Antigravity: View Sync History` - 查看同步历史记录
- `Antigravity: Clear Title Cache` - 清空缓存（重建）

### 界面显示
- 状态栏显示同步状态（同步中 / 已同步 / 错误）
- Conversations 视图工具栏添加同步按钮

---

## 📊 性能对比

| 场景 | Before | After | 提升 |
|------|--------|-------|------|
| 启动加载 100 对话 | 3-5 秒 | < 100ms | **30-50x** |
| 启动加载 500 对话 | 10-15 秒 | < 500ms | **20-30x** |
| 手动刷新 | 3-5 秒 | 3-5 秒 | - |
| 后台增量同步 | - | < 1 秒 | 新功能 |

---

## ✅ 验收清单

### 功能
- [x] 首次启动自动创建数据库
- [x] 后续启动从缓存快速加载
- [x] 后台自动同步不阻塞界面
- [x] 手动同步命令工作正常
- [x] 软删除机制（文件删除后保留历史）
- [x] 同步历史可查询

### 性能
- [x] 缓存加载 100 对话 < 100ms
- [x] 完整同步 100 对话 < 5 秒
- [x] 数据库文件 < 10MB (1000 对话)

### 可靠性
- [x] 数据库损坏自动重建
- [x] 同步失败降级到文件系统
- [x] 错误记录到同步历史

---

## 🔄 同步机制

### 自动同步（3 种触发方式）

1. **启动时后台同步**
   - 从缓存快速加载 → 立即显示
   - 后台异步全量同步 → 静默更新

2. **定时自动同步**（可配置）
   - 默认每 5 分钟增量同步
   - 仅检查有变化的对话

3. **文件监听同步**（可选）
   - 监听 brain 目录变化
   - 实时更新对应对话

### 手动同步
- 用户触发命令
- 强制全量扫描并更新

---

## 🚨 错误处理

### 场景 1: 数据库损坏
```
检测到损坏 → 删除旧数据库 → 重新创建 → 全量同步 → 通知用户
```

### 场景 2: 同步失败
```
同步失败 → 记录到 sync_history → 显示错误通知 → 降级到文件系统直接读取
```

### 场景 3: 文件权限问题
```
无法写入 → 尝试备用路径 → 失败则禁用缓存 → 使用文件系统模式
```

---

## 📦 数据结构

### CachedConversation
```typescript
interface CachedConversation {
  uuid: string;
  title: string;
  firstSeenAt: Date;      // 首次发现时间
  lastSeenAt: Date;       // 最后见到时间
  lastUpdatedAt: Date;    // 最后更新时间
  
  // 路径信息
  filePath?: string;
  brainPath?: string;
  annotationsPath?: string;
  browserRecordingsPath?: string;
  
  // 数据存在标记
  hasPb: boolean;
  hasBrain: boolean;
  hasAnnotations: boolean;
  hasBrowserRecordings: boolean;
  
  // 变更检测
  metadataHash?: string;  // MD5 哈希
  
  // 状态
  isDeleted: boolean;     // 软删除标记
}
```

### SyncResult
```typescript
interface SyncResult {
  scanned: number;        // 扫描的对话数
  added: number;          // 新增的对话数
  updated: number;        // 更新的对话数
  removed: number;        // 删除的对话数
  duration: number;       // 同步耗时（毫秒）
  errors: string[];       // 错误信息
}
```

---

## 🎁 额外功能

### 智能缓存更新
- 使用 MD5 哈希检测 metadata 变化
- 仅更新有变化的对话
- 批量操作优化性能

### 历史记录保留
- 软删除机制：文件删除后仍保留记录
- 可查询历史同步记录
- 支持缓存回滚（未来）

### 配置灵活性
```json
{
  "antigravity.titleCache.autoSync": true,
  "antigravity.titleCache.syncInterval": 300,
  "antigravity.titleCache.watchFileChanges": true
}
```

---

## 📈 实施优先级

### P0 (必须)
- ✅ 创建 TitleCacheService
- ✅ 实现基础 CRUD 操作
- ✅ 集成到 GeminiDataService
- ✅ 启动时加载缓存

### P1 (重要)
- ✅ 后台自动同步
- ✅ 手动同步命令
- ✅ 同步状态指示器

### P2 (增强)
- ⏸️ 定时自动同步
- ⏸️ 文件监听同步
- ⏸️ 同步历史界面

---

**详细技术文档**: 参见 `TITLE_CACHE_PLAN.md`  
**预计开发时间**: 12-17小时  
**技术难度**: 中等  
**用户价值**: 极高（显著提升启动速度）

