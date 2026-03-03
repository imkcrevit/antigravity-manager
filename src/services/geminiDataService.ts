import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as vscode from 'vscode';

export interface GeminiConversation {
  uuid: string;
  title: string;
  dataLocations: {
    conversations: string;
    brain: string;
    annotations: string;
    browser_recordings: string;
  };
  metadata?: Record<string, unknown>;
  fileSize?: number;
  updatedAt?: number;
}

export interface BrainFileInfo {
  name: string;
  path: string;
  size: number;
  isDirectory: boolean;
  modifiedAt: number;
}

export interface ConversationDetails {
  uuid: string;
  conversationFilePath: string;
  conversationFileExists: boolean;
  conversationFileSize: number;
  brainPath: string;
  brainExists: boolean;
  brainFiles: BrainFileInfo[];
  annotationsPath: string;
  annotationsExists: boolean;
  annotationsFileSize: number;
  recordingsPath: string;
  recordingsExists: boolean;
  recordingsFiles: BrainFileInfo[];
  taskContent?: string;
  implementationPlanContent?: string;
  walkthroughContent?: string;
}

/**
 * Service for reading Gemini conversation metadata from brain directory
 */
export class GeminiDataService {
  private static instance: GeminiDataService;
  private conversationsCache: GeminiConversation[] | null = null;

  private constructor() {
    // Paths are resolved dynamically
  }

  private getPaths() {
    const config = vscode.workspace.getConfiguration('antigravity');
    let basePath = config.get<string>('storagePath');

    if (!basePath || basePath.trim() === '') {
      basePath = path.join(os.homedir(), '.gemini', 'antigravity');
    }

    return {
      basePath,
      titleCachePath: path.join(basePath, 'title_cache.json')
    };
  }

  public static getInstance(): GeminiDataService {
    if (!GeminiDataService.instance) {
      GeminiDataService.instance = new GeminiDataService();
    }
    return GeminiDataService.instance;
  }

  /**
   * Extract all conversations from Gemini data
   */
  public async getConversations(forceRefresh = false): Promise<GeminiConversation[]> {
    if (this.conversationsCache && !forceRefresh) {
      return this.conversationsCache;
    }

    try {
      const { basePath: geminiBasePath, titleCachePath } = this.getPaths();
      const conversationsDir = path.join(geminiBasePath, 'conversations');
      const brainDir = path.join(geminiBasePath, 'brain');
      const annotationsDir = path.join(geminiBasePath, 'annotations');
      const browserRecordingsDir = path.join(geminiBasePath, 'browser_recordings');

      if (!fs.existsSync(conversationsDir)) {
        console.error('Conversations directory not found');
        return [];
      }

      // Get all conversation UUIDs from conversations folder
      const conversationFiles = fs.readdirSync(conversationsDir);
      const uuids = conversationFiles
        .filter(f => f.endsWith('.pb'))
        .map(f => f.replace('.pb', ''));

      const conversations: GeminiConversation[] = [];

      // Load existing title cache (uuid -> title)
      const titleCache = this.loadTitleCache(titleCachePath);
      const cachedTitleCount = Object.keys(titleCache).length;
      console.log(`[GeminiDataService] Loaded ${cachedTitleCount} titles from cache: ${titleCachePath}`);

      // Extract metadata for each UUID
      for (const uuid of uuids) {
        const pbPath = path.join(conversationsDir, `${uuid}.pb`);
        let fileSize = 0;
        let updatedAt = 0;

        if (fs.existsSync(pbPath)) {
          const stats = fs.statSync(pbPath);
          fileSize = stats.size;
          updatedAt = stats.mtimeMs;
        }

        // Check if conversation has actual content
        const hasConversationData = fileSize > 0;
        const hasBrainData = fs.existsSync(path.join(brainDir, uuid));

        // Title extraction strategy:
        // 1. Use title from title_cache.json (primary source, maintained by Claude Code)
        // 2. Only if NOT in cache, try to extract from brain metadata files
        // 3. If no data exists, mark as empty
        // Note: .pb files are encrypted by Google and cannot be parsed
        // Note: Always trust title_cache.json - do not override cached titles

        const uuidPrefix = uuid.substring(0, 8);
        let finalTitle: string;
        let metadata: Record<string, unknown> | undefined;

        // Check if title exists in cache
        if (titleCache.hasOwnProperty(uuid)) {
          // Use cached title directly, even if it's just UUID prefix
          finalTitle = titleCache[uuid];
        } else {
          // Not in cache - try to extract from brain metadata
          finalTitle = uuidPrefix; // Default fallback

          const brainPath = path.join(brainDir, uuid);
          if (fs.existsSync(brainPath)) {
            const brainFiles = fs.readdirSync(brainPath);
            const metadataFiles = brainFiles.filter(f => f.endsWith('.metadata.json'));

            // Try to get title from task.md.metadata.json
            const taskMetadataPath = path.join(brainPath, 'task.md.metadata.json');
            if (fs.existsSync(taskMetadataPath)) {
              try {
                const metadataContent = fs.readFileSync(taskMetadataPath, 'utf8');
                const parsedMetadata = JSON.parse(metadataContent);
                if (parsedMetadata && typeof parsedMetadata === 'object' && parsedMetadata.summary) {
                  finalTitle = parsedMetadata.summary as string;
                  metadata = parsedMetadata;
                }
              } catch (error) {
                // Continue with default title
              }
            }

            // If still no title found, try other metadata files
            if (finalTitle === uuidPrefix) {
              for (const mf of metadataFiles) {
                try {
                  const metadataContent = fs.readFileSync(path.join(brainPath, mf), 'utf8');
                  const metadataObj = JSON.parse(metadataContent);
                  if (metadataObj.summary) {
                    finalTitle = metadataObj.summary as string;
                    metadata = metadataObj;
                    break;
                  }
                } catch (error) {
                  // Ignore error
                }
              }
            }
          }

          // If still no title and no data, mark as empty
          if (finalTitle === uuidPrefix && !hasConversationData && !hasBrainData) {
            finalTitle = `[Empty] ${uuidPrefix}`;
          }
        }

        const conv: GeminiConversation = {
          uuid,
          title: finalTitle,
          fileSize,
          updatedAt,
          dataLocations: {
            conversations: hasConversationData ? '✓' : '✗',
            brain: hasBrainData ? '✓' : '✗',
            annotations: fs.existsSync(path.join(annotationsDir, `${uuid}.pbtxt`)) ? '✓' : '✗',
            browser_recordings: fs.existsSync(path.join(browserRecordingsDir, uuid)) ? '✓' : '✗'
          },
          metadata
        };

        // Update cache only if:
        // 1. UUID was not in cache before (new conversation)
        // 2. We extracted a meaningful title from brain metadata
        // 3. Do NOT override existing cached titles
        if (!titleCache.hasOwnProperty(uuid) &&
          finalTitle !== uuidPrefix &&
          finalTitle !== `[Empty] ${uuidPrefix}`) {
          titleCache[uuid] = finalTitle;
        }

        conversations.push(conv);
      }

      // Prune cache entries for removed uuids
      const uuidSet = new Set(uuids);
      for (const cachedUuid of Object.keys(titleCache)) {
        if (!uuidSet.has(cachedUuid)) {
          delete titleCache[cachedUuid];
        }
      }

      // Persist updated cache to disk
      this.saveTitleCache(titleCache, titleCachePath, geminiBasePath);

      this.conversationsCache = conversations;
      return conversations;

    } catch (error) {
      console.error('Error extracting conversations:', error);
      return [];
    }
  }

  /**
   * Get conversation file path
   */
  public getConversationPath(uuid: string): string {
    const { basePath } = this.getPaths();
    return path.join(basePath, 'conversations', `${uuid}.pb`);
  }

  /**
   * Get brain data path
   */
  public getBrainPath(uuid: string): string {
    const { basePath } = this.getPaths();
    return path.join(basePath, 'brain', uuid);
  }

  /**
   * Get annotations path
   */
  public getAnnotationsPath(uuid: string): string {
    const { basePath } = this.getPaths();
    return path.join(basePath, 'annotations', `${uuid}.pbtxt`);
  }

  /**
   * Get browser recordings path
   */
  public getBrowserRecordingsPath(uuid: string): string {
    const { basePath } = this.getPaths();
    return path.join(basePath, 'browser_recordings', uuid);
  }

  /**
   * Update title in title_cache.json
   */
  public updateTitleCache(uuid: string, title: string): void {
    try {
      const { titleCachePath, basePath } = this.getPaths();
      const titleCache = this.loadTitleCache(titleCachePath);

      // Update the title
      titleCache[uuid] = title;

      // Save back to disk
      this.saveTitleCache(titleCache, titleCachePath, basePath);

      console.log(`[GeminiDataService] Updated title cache for ${uuid}: ${title}`);

      // Clear conversation cache to force reload with new title
      this.conversationsCache = null;
    } catch (error) {
      console.error('[GeminiDataService] Failed to update title cache:', error);
    }
  }

  /**
   * Remove title from title_cache.json
   */
  public removeTitleCache(uuid: string): void {
    try {
      const { titleCachePath, basePath } = this.getPaths();
      const titleCache = this.loadTitleCache(titleCachePath);

      if (titleCache.hasOwnProperty(uuid)) {
        delete titleCache[uuid];
        this.saveTitleCache(titleCache, titleCachePath, basePath);
        console.log(`[GeminiDataService] Removed title cache for ${uuid}`);
        this.conversationsCache = null;
      }
    } catch (error) {
      console.error('[GeminiDataService] Failed to remove title cache:', error);
    }
  }

  /**
   * Get storage breakdown by category (conversations, brain, annotations, recordings)
   */
  public getStorageBreakdown(): {
    conversations: number;
    brain: number;
    annotations: number;
    browserRecordings: number;
    total: number;
  } {
    const { basePath } = this.getPaths();
    const dirs = {
      conversations: path.join(basePath, 'conversations'),
      brain: path.join(basePath, 'brain'),
      annotations: path.join(basePath, 'annotations'),
      browserRecordings: path.join(basePath, 'browser_recordings'),
    };

    const calcDirSize = (dirPath: string): number => {
      if (!fs.existsSync(dirPath)) return 0;
      let total = 0;
      try {
        const entries = fs.readdirSync(dirPath, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dirPath, entry.name);
          try {
            if (entry.isDirectory()) {
              total += calcDirSize(fullPath);
            } else {
              total += fs.statSync(fullPath).size;
            }
          } catch { /* ignore individual errors */ }
        }
      } catch { /* ignore */ }
      return total;
    };

    const conversations = calcDirSize(dirs.conversations);
    const brain = calcDirSize(dirs.brain);
    const annotations = calcDirSize(dirs.annotations);
    const browserRecordings = calcDirSize(dirs.browserRecordings);

    return {
      conversations,
      brain,
      annotations,
      browserRecordings,
      total: conversations + brain + annotations + browserRecordings,
    };
  }

  /**
   * Clear cache
   */
  public clearCache(): void {
    this.conversationsCache = null;
  }

  /**
   * Get Gemini base path
   */
  public getBasePath(): string {
    return this.getPaths().basePath;
  }

  /**
   * Load title cache from JSON file
   */
  private loadTitleCache(cachePath: string): Record<string, string> {
    try {
      if (!fs.existsSync(cachePath)) {
        return {};
      }
      const raw = fs.readFileSync(cachePath, 'utf8');
      const data = JSON.parse(raw);
      if (data && typeof data === 'object') {
        return data as Record<string, string>;
      }
    } catch (error) {
      console.error('Failed to load title cache:', error);
    }
    return {};
  }

  /**
   * Save title cache to JSON file
   */
  private saveTitleCache(cache: Record<string, string>, cachePath: string, basePath: string): void {
    try {
      // Ensure base directory exists
      if (!fs.existsSync(basePath)) {
        fs.mkdirSync(basePath, { recursive: true });
      }
      fs.writeFileSync(cachePath, JSON.stringify(cache, null, 2), 'utf8');
    } catch (error) {
      console.error('Failed to save title cache:', error);
    }
  }

  /**
   * Get detailed information about a conversation
   */
  public async getConversationDetails(uuid: string): Promise<ConversationDetails> {
    const { basePath } = this.getPaths();
    const brainPath = path.join(basePath, 'brain', uuid);
    const conversationPath = path.join(basePath, 'conversations', `${uuid}.pb`);
    const annotationsPath = path.join(basePath, 'annotations', `${uuid}.pbtxt`);
    const recordingsPath = path.join(basePath, 'browser_recordings', uuid);

    const details: ConversationDetails = {
      uuid,
      conversationFilePath: conversationPath,
      conversationFileExists: fs.existsSync(conversationPath),
      conversationFileSize: 0,
      brainPath,
      brainExists: fs.existsSync(brainPath),
      brainFiles: [],
      annotationsPath,
      annotationsExists: fs.existsSync(annotationsPath),
      annotationsFileSize: 0,
      recordingsPath,
      recordingsExists: fs.existsSync(recordingsPath),
      recordingsFiles: [],
      taskContent: undefined,
      implementationPlanContent: undefined,
      walkthroughContent: undefined,
    };

    // Conversation file size
    if (details.conversationFileExists) {
      try {
        const stats = fs.statSync(conversationPath);
        details.conversationFileSize = stats.size;
      } catch { /* ignore */ }
    }

    // Annotations file size
    if (details.annotationsExists) {
      try {
        const stats = fs.statSync(annotationsPath);
        details.annotationsFileSize = stats.size;
      } catch { /* ignore */ }
    }

    // Brain directory files
    if (details.brainExists) {
      try {
        const entries = fs.readdirSync(brainPath);
        for (const entry of entries) {
          const fullPath = path.join(brainPath, entry);
          try {
            const stats = fs.statSync(fullPath);
            details.brainFiles.push({
              name: entry,
              path: fullPath,
              size: stats.size,
              isDirectory: stats.isDirectory(),
              modifiedAt: stats.mtimeMs,
            });
          } catch { /* ignore individual file errors */ }
        }

        // Sort: directories first, then by name
        details.brainFiles.sort((a, b) => {
          if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
          return a.name.localeCompare(b.name);
        });

        // Read key files content
        const readFileContent = (fileName: string, maxSize = 50000): string | undefined => {
          const filePath = path.join(brainPath, fileName);
          if (!fs.existsSync(filePath)) return undefined;
          try {
            const stats = fs.statSync(filePath);
            if (stats.size > maxSize) return `[File too large: ${(stats.size / 1024).toFixed(1)} KB]`;
            return fs.readFileSync(filePath, 'utf8');
          } catch { return undefined; }
        };

        details.taskContent = readFileContent('task.md');
        details.implementationPlanContent = readFileContent('implementation_plan.md');
        details.walkthroughContent = readFileContent('walkthrough.md');
      } catch (error) {
        console.error(`[GeminiDataService] Error reading brain directory for ${uuid}:`, error);
      }
    }

    // Recordings directory files
    if (details.recordingsExists) {
      try {
        const entries = fs.readdirSync(recordingsPath);
        for (const entry of entries) {
          const fullPath = path.join(recordingsPath, entry);
          try {
            const stats = fs.statSync(fullPath);
            details.recordingsFiles.push({
              name: entry,
              path: fullPath,
              size: stats.size,
              isDirectory: stats.isDirectory(),
              modifiedAt: stats.mtimeMs,
            });
          } catch { /* ignore */ }
        }
      } catch { /* ignore */ }
    }

    return details;
  }

  /**
   * Diagnose title status for all conversations
   * Returns statistics about titles
   */
  public async diagnoseTitles(): Promise<{
    total: number;
    withMetadataTitle: number;
    withCachedTitle: number;
    withUuidOnly: number;
    oldestWithoutTitle?: { uuid: string; updatedAt: number };
    conversations: Array<{
      uuid: string;
      title: string;
      titleSource: 'metadata' | 'cache' | 'uuid';
      updatedAt: number;
      hasBrain: boolean;
      hasConversation: boolean;
    }>;
  }> {
    const { basePath: geminiBasePath, titleCachePath } = this.getPaths();
    const conversationsDir = path.join(geminiBasePath, 'conversations');
    const brainDir = path.join(geminiBasePath, 'brain');

    if (!fs.existsSync(conversationsDir)) {
      return {
        total: 0,
        withMetadataTitle: 0,
        withCachedTitle: 0,
        withUuidOnly: 0,
        conversations: []
      };
    }

    const conversationFiles = fs.readdirSync(conversationsDir);
    const uuids = conversationFiles
      .filter(f => f.endsWith('.pb'))
      .map(f => f.replace('.pb', ''));

    const titleCache = this.loadTitleCache(titleCachePath);
    const diagnostics: Array<{
      uuid: string;
      title: string;
      titleSource: 'metadata' | 'cache' | 'uuid';
      updatedAt: number;
      hasBrain: boolean;
      hasConversation: boolean;
    }> = [];

    let withMetadataTitle = 0;
    let withCachedTitle = 0;
    let withUuidOnly = 0;
    let oldestWithoutTitle: { uuid: string; updatedAt: number } | undefined;

    for (const uuid of uuids) {
      const pbPath = path.join(conversationsDir, `${uuid}.pb`);
      let updatedAt = 0;
      let hasConversation = false;

      if (fs.existsSync(pbPath)) {
        const stats = fs.statSync(pbPath);
        updatedAt = stats.mtimeMs;
        hasConversation = stats.size > 0;
      }

      const hasBrain = fs.existsSync(path.join(brainDir, uuid));
      let title = uuid.substring(0, 8);
      let titleSource: 'metadata' | 'cache' | 'uuid' = 'uuid';

      // Check if there's a cached title
      if (titleCache[uuid] && titleCache[uuid] !== uuid.substring(0, 8)) {
        title = titleCache[uuid];
        titleSource = 'cache';
      }

      // Try to extract title from brain metadata
      const brainPath = path.join(brainDir, uuid);
      if (fs.existsSync(brainPath)) {
        const taskMetadataPath = path.join(brainPath, 'task.md.metadata.json');
        if (fs.existsSync(taskMetadataPath)) {
          try {
            const metadataContent = fs.readFileSync(taskMetadataPath, 'utf8');
            const metadata = JSON.parse(metadataContent);
            if (metadata.summary) {
              title = metadata.summary;
              titleSource = 'metadata';
            }
          } catch (error) {
            // Continue with current title
          }
        }
      }

      // Count by source
      if (titleSource === 'metadata') {
        withMetadataTitle++;
      } else if (titleSource === 'cache') {
        withCachedTitle++;
      } else {
        withUuidOnly++;
        // Track oldest conversation without proper title
        if (hasConversation && (!oldestWithoutTitle || updatedAt < oldestWithoutTitle.updatedAt)) {
          oldestWithoutTitle = { uuid, updatedAt };
        }
      }

      diagnostics.push({
        uuid,
        title,
        titleSource,
        updatedAt,
        hasBrain,
        hasConversation
      });
    }

    // Sort by updatedAt (oldest first)
    diagnostics.sort((a, b) => a.updatedAt - b.updatedAt);

    return {
      total: uuids.length,
      withMetadataTitle,
      withCachedTitle,
      withUuidOnly,
      oldestWithoutTitle,
      conversations: diagnostics
    };
  }
}
