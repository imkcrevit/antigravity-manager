import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import {
  Conversation,
  ConversationSummary,
  ConversationStatus,
  ConversationFilter,
  ConversationSort,
  StorageStats,
  DeletionResult,
  ConversationTurn,
  ConversationMessage,
  MessageRole,
  StatusConfig,
  ExportOptions,
  ExportFormat
} from '../models';
import { StoragePathService } from './storagePathService';
import { TokenCounterService } from './tokenCounterService';
import { ProtobufParserService, RawProtoConversation, RawProtoMessage } from './protobufParserService';

/**
 * Main service for managing conversations
 */
export class ConversationService {
  private static instance: ConversationService;
  private storageService: StoragePathService;
  private tokenService: TokenCounterService;
  private protobufParser: ProtobufParserService;
  private conversationCache: Map<string, Conversation> = new Map();
  private lastRefresh: Date | null = null;

  private constructor() {
    this.storageService = StoragePathService.getInstance();
    this.tokenService = TokenCounterService.getInstance();
    this.protobufParser = ProtobufParserService.getInstance();
  }

  public static getInstance(): ConversationService {
    if (!ConversationService.instance) {
      ConversationService.instance = new ConversationService();
    }
    return ConversationService.instance;
  }

  /**
   * Initialize the service
   */
  public async initialize(): Promise<void> {
    await this.tokenService.initialize();
    await this.protobufParser.initialize();
  }

  /**
   * Get status configuration from settings
   */
  private getStatusConfig(): StatusConfig {
    const config = vscode.workspace.getConfiguration('antigravity');
    return {
      hotThresholdHours: config.get<number>('hotThresholdHours', 1),
      usuallyThresholdDays: config.get<number>('usuallyThresholdDays', 7),
      quickTimeMaxTurns: config.get<number>('quickTimeMaxTurns', 3)
    };
  }

  /**
   * Determine conversation status based on activity and turns
   */
  private determineStatus(lastAccessedAt: Date, totalTurns: number): ConversationStatus {
    const config = this.getStatusConfig();
    const now = new Date();
    const hoursSinceAccess = (now.getTime() - lastAccessedAt.getTime()) / (1000 * 60 * 60);
    const daysSinceAccess = hoursSinceAccess / 24;

    // QuickTime: Short conversations
    if (totalTurns <= config.quickTimeMaxTurns && hoursSinceAccess > config.hotThresholdHours) {
      return ConversationStatus.QuickTime;
    }

    // Hot: Currently active
    if (hoursSinceAccess <= config.hotThresholdHours) {
      return ConversationStatus.Hot;
    }

    // Usually: Recently used
    if (daysSinceAccess <= config.usuallyThresholdDays) {
      return ConversationStatus.Usually;
    }

    // Done: Not used for a long time
    return ConversationStatus.Done;
  }

  /**
   * Parse conversation file content (supports both JSON and Protobuf)
   */
  private async parseConversationFile(filePath: string): Promise<Conversation | null> {
    try {
      const stats = await fs.promises.stat(filePath);
      const ext = path.extname(filePath).toLowerCase();

      // Route to appropriate parser based on file extension
      if (ext === '.pb' || ext === '.proto' || ext === '.bin') {
        // Parsing disabled due to schema mismatch issues
        // return this.parseProtobufFile(filePath, stats);
        return null;
      } else {
        return this.parseJsonFile(filePath, stats);
      }
    } catch (error) {
      console.error(`Error parsing conversation file ${filePath}:`, error);
      return null;
    }
  }

  /**
   * Parse Protobuf conversation file
   */
  private async parseProtobufFile(filePath: string, stats: fs.Stats): Promise<Conversation | null> {
    try {
      const protoData = await this.protobufParser.parseFile(filePath);
      if (!protoData) {
        return null;
      }

      // Convert proto data to our Conversation model
      const messages = this.extractMessagesFromProto(protoData);
      const turns = (protoData as any).turns
        ? this.convertProtoTurns((protoData as any).turns)
        : this.buildTurns(messages);

      // Calculate token counts if not provided
      const totalTokens = (protoData as any).total_tokens || protoData.totalTokens || 0;
      const inputTokens = (protoData as any).input_tokens || protoData.inputTokens || 0;
      const outputTokens = (protoData as any).output_tokens || protoData.outputTokens || 0;

      let tokenCounts = {
        total: totalTokens,
        input: inputTokens,
        output: outputTokens
      };

      if (tokenCounts.total === 0 && messages.length > 0) {
        tokenCounts = this.tokenService.countConversationTokens(
          messages.map(m => ({ role: m.role, content: m.content }))
        );
      }

      const id = protoData.id || path.basename(filePath, path.extname(filePath));
      const title = protoData.title || this.generateTitle(messages);
      const createdAt = (protoData as any).created_at || protoData.createdAt
        ? new Date(this.protobufParser.longToNumber((protoData as any).created_at || protoData.createdAt))
        : stats.birthtime;
      const updatedAt = (protoData as any).updated_at || protoData.updatedAt
        ? new Date(this.protobufParser.longToNumber((protoData as any).updated_at || protoData.updatedAt))
        : stats.mtime;
      const lastAccessedAt = (protoData as any).last_accessed_at || protoData.lastAccessedAt
        ? new Date(this.protobufParser.longToNumber((protoData as any).last_accessed_at || protoData.lastAccessedAt))
        : stats.atime;

      const totalTurns = (protoData as any).total_turns || protoData.totalTurns || turns.length;
      const isArchived = (protoData as any).is_archived || protoData.isArchived || false;

      const conversation: Conversation = {
        id,
        title,
        createdAt,
        updatedAt,
        lastAccessedAt,
        turns,
        totalTurns,
        totalTokens: tokenCounts.total,
        inputTokens: tokenCounts.input,
        outputTokens: tokenCounts.output,
        status: this.determineStatus(lastAccessedAt, turns.length),
        filePath,
        fileSize: stats.size,
        isArchived,
        tags: protoData.tags,
        metadata: protoData.metadata as Record<string, unknown>
      };

      return conversation;
    } catch (error) {
      console.error(`Error parsing protobuf file ${filePath}:`, error);
      return null;
    }
  }

  /**
   * Extract messages from proto data
   */
  private extractMessagesFromProto(protoData: RawProtoConversation): ConversationMessage[] {
    const messages: ConversationMessage[] = [];

    // Try to get messages from the messages field
    if (protoData.messages && protoData.messages.length > 0) {
      for (let i = 0; i < protoData.messages.length; i++) {
        const msg = protoData.messages[i];
        messages.push(this.convertProtoMessage(msg, i));
      }
    }

    // Or extract from turns
    if (messages.length === 0 && protoData.turns) {
      for (const turn of protoData.turns) {
        const userMsg = (turn as any).user_message || (turn as any).userMessage;
        const assistantMsg = (turn as any).assistant_message || (turn as any).assistantMessage;

        if (userMsg) {
          messages.push(this.convertProtoMessage(userMsg, messages.length));
        }
        if (assistantMsg) {
          messages.push(this.convertProtoMessage(assistantMsg, messages.length));
        }
      }
    }

    return messages;
  }

  /**
   * Convert proto message to our model
   */
  private convertProtoMessage(msg: RawProtoMessage | any, index: number): ConversationMessage {
    const content = msg.content || '';
    const tokenCount = msg.token_count || msg.tokenCount || this.tokenService.countTokens(content);

    return {
      id: msg.id || `msg-${index}`,
      role: this.protoRoleToMessageRole(msg.role || 0),
      content,
      timestamp: msg.timestamp
        ? new Date(this.protobufParser.longToNumber(msg.timestamp))
        : new Date(),
      tokenCount
    };
  }

  /**
   * Convert proto role enum to MessageRole
   */
  private protoRoleToMessageRole(role: number): MessageRole {
    switch (role) {
      case 1: return MessageRole.User;
      case 2: return MessageRole.Assistant;
      case 3: return MessageRole.System;
      default: return MessageRole.User;
    }
  }

  /**
   * Convert proto turns to our Turn model
   */
  private convertProtoTurns(protoTurns: any[]): ConversationTurn[] {
    return protoTurns.map((turn, index) => {
      const turnNumber = turn.turn_number || turn.turnNumber || index + 1;
      const userMessage = turn.user_message || turn.userMessage;
      const assistantMessage = turn.assistant_message || turn.assistantMessage;
      const totalTokens = turn.total_tokens || turn.totalTokens || 0;

      return {
        turnNumber,
        userMessage: userMessage
          ? this.convertProtoMessage(userMessage, index * 2)
          : {
            id: `msg-${index * 2}`,
            role: MessageRole.User,
            content: '',
            timestamp: new Date(),
            tokenCount: 0
          },
        assistantMessage: assistantMessage
          ? this.convertProtoMessage(assistantMessage, index * 2 + 1)
          : undefined,
        totalTokens
      };
    });
  }

  /**
   * Parse JSON conversation file
   */
  private async parseJsonFile(filePath: string, stats: fs.Stats): Promise<Conversation | null> {
    try {
      const content = await fs.promises.readFile(filePath, 'utf-8');

      // Try to parse as JSON
      let data: any;
      try {
        data = JSON.parse(content);
      } catch {
        // Try JSONL format
        const lines = content.trim().split('\n');
        data = {
          messages: lines.map(line => {
            try {
              return JSON.parse(line);
            } catch {
              return null;
            }
          }).filter(Boolean)
        };
      }

      // Extract messages from various possible formats
      const messages = this.extractMessages(data);
      if (!messages.length) {
        return null;
      }

      // Build conversation turns
      const turns = this.buildTurns(messages);

      // Calculate token counts
      const tokenCounts = this.tokenService.countConversationTokens(
        messages.map(m => ({ role: m.role, content: m.content }))
      );

      // Extract metadata
      const id = data.id || path.basename(filePath, path.extname(filePath));
      const title = data.title || this.generateTitle(messages);
      const createdAt = data.createdAt ? new Date(data.createdAt) : stats.birthtime;
      const updatedAt = data.updatedAt ? new Date(data.updatedAt) : stats.mtime;
      const lastAccessedAt = data.lastAccessedAt ? new Date(data.lastAccessedAt) : stats.atime;

      const conversation: Conversation = {
        id,
        title,
        createdAt,
        updatedAt,
        lastAccessedAt,
        turns,
        totalTurns: turns.length,
        totalTokens: tokenCounts.total,
        inputTokens: tokenCounts.input,
        outputTokens: tokenCounts.output,
        status: this.determineStatus(lastAccessedAt, turns.length),
        filePath,
        fileSize: stats.size,
        isArchived: data.isArchived || false,
        tags: data.tags,
        metadata: data.metadata
      };

      return conversation;
    } catch (error) {
      console.error(`Error parsing JSON file ${filePath}:`, error);
      return null;
    }
  }

  /**
   * Extract messages from various data formats
   */
  private extractMessages(data: any): ConversationMessage[] {
    const messages: ConversationMessage[] = [];

    // Try different possible message locations
    const rawMessages = data.messages || data.conversation || data.history || [];

    for (let i = 0; i < rawMessages.length; i++) {
      const msg = rawMessages[i];
      if (!msg) continue;

      const content = msg.content || msg.text || msg.message || '';
      const role = this.normalizeRole(msg.role || msg.type || 'user');

      messages.push({
        id: msg.id || `msg-${i}`,
        role,
        content: typeof content === 'string' ? content : JSON.stringify(content),
        timestamp: msg.timestamp ? new Date(msg.timestamp) : new Date(),
        tokenCount: this.tokenService.countTokens(content)
      });
    }

    return messages;
  }

  /**
   * Normalize message role
   */
  private normalizeRole(role: string): MessageRole {
    const normalized = role.toLowerCase();
    if (normalized === 'assistant' || normalized === 'ai' || normalized === 'bot') {
      return MessageRole.Assistant;
    }
    if (normalized === 'system') {
      return MessageRole.System;
    }
    return MessageRole.User;
  }

  /**
   * Build conversation turns from messages
   */
  private buildTurns(messages: ConversationMessage[]): ConversationTurn[] {
    const turns: ConversationTurn[] = [];
    let currentTurn: Partial<ConversationTurn> | null = null;
    let turnNumber = 1;

    for (const message of messages) {
      if (message.role === MessageRole.System) {
        continue; // Skip system messages for turn counting
      }

      if (message.role === MessageRole.User) {
        // Save previous turn if exists
        if (currentTurn && currentTurn.userMessage) {
          turns.push(currentTurn as ConversationTurn);
        }

        // Start new turn
        currentTurn = {
          turnNumber: turnNumber++,
          userMessage: message,
          totalTokens: message.tokenCount
        };
      } else if (message.role === MessageRole.Assistant && currentTurn) {
        currentTurn.assistantMessage = message;
        currentTurn.totalTokens = (currentTurn.totalTokens || 0) + message.tokenCount;
      }
    }

    // Add last turn
    if (currentTurn && currentTurn.userMessage) {
      turns.push(currentTurn as ConversationTurn);
    }

    return turns;
  }

  /**
   * Generate title from conversation content
   */
  private generateTitle(messages: ConversationMessage[]): string {
    // Find first user message
    const firstUserMsg = messages.find(m => m.role === MessageRole.User);
    if (firstUserMsg) {
      const content = firstUserMsg.content.trim();
      // Truncate to reasonable length
      if (content.length > 50) {
        return content.substring(0, 47) + '...';
      }
      return content || 'Untitled Conversation';
    }
    return 'Untitled Conversation';
  }

  /**
   * Get all conversations
   */
  public async getAllConversations(forceRefresh = false): Promise<Conversation[]> {
    const now = new Date();
    const cacheAge = this.lastRefresh ? (now.getTime() - this.lastRefresh.getTime()) / 1000 : Infinity;

    // Use cache if fresh
    if (!forceRefresh && cacheAge < 30 && this.conversationCache.size > 0) {
      return Array.from(this.conversationCache.values());
    }

    const files = await this.storageService.getConversationFiles();
    const conversations: Conversation[] = [];

    for (const file of files) {
      const conversation = await this.parseConversationFile(file);
      if (conversation) {
        conversations.push(conversation);
        this.conversationCache.set(conversation.id, conversation);
      }
    }

    this.lastRefresh = now;
    return conversations;
  }

  /**
   * Get conversations grouped by status
   */
  public async getConversationsByStatus(): Promise<Map<ConversationStatus, Conversation[]>> {
    const conversations = await this.getAllConversations();
    const grouped = new Map<ConversationStatus, Conversation[]>();

    // Initialize all statuses
    for (const status of Object.values(ConversationStatus)) {
      grouped.set(status, []);
    }

    // Group conversations
    for (const conv of conversations) {
      const list = grouped.get(conv.status) || [];
      list.push(conv);
      grouped.set(conv.status, list);
    }

    return grouped;
  }

  /**
   * Get conversation summaries for display
   */
  public async getConversationSummaries(
    filter?: ConversationFilter,
    sort?: ConversationSort
  ): Promise<ConversationSummary[]> {
    let conversations = await this.getAllConversations();

    // Apply filters
    if (filter) {
      conversations = this.applyFilters(conversations, filter);
    }

    // Apply sort
    if (sort) {
      conversations = this.applySort(conversations, sort);
    }

    // Convert to summaries
    return conversations.map(conv => ({
      id: conv.id,
      title: conv.title,
      status: conv.status,
      totalTurns: conv.totalTurns,
      totalTokens: conv.totalTokens,
      lastAccessedAt: conv.lastAccessedAt,
      fileSize: conv.fileSize,
      preview: this.getPreview(conv)
    }));
  }

  /**
   * Apply filters to conversations
   */
  private applyFilters(conversations: Conversation[], filter: ConversationFilter): Conversation[] {
    return conversations.filter(conv => {
      if (filter.status && !filter.status.includes(conv.status)) {
        return false;
      }
      if (filter.dateRange) {
        if (conv.lastAccessedAt < filter.dateRange.start || conv.lastAccessedAt > filter.dateRange.end) {
          return false;
        }
      }
      if (filter.minTurns !== undefined && conv.totalTurns < filter.minTurns) {
        return false;
      }
      if (filter.maxTurns !== undefined && conv.totalTurns > filter.maxTurns) {
        return false;
      }
      if (filter.minTokens !== undefined && conv.totalTokens < filter.minTokens) {
        return false;
      }
      if (filter.maxTokens !== undefined && conv.totalTokens > filter.maxTokens) {
        return false;
      }
      if (filter.searchQuery) {
        const query = filter.searchQuery.toLowerCase();
        if (!conv.title.toLowerCase().includes(query)) {
          return false;
        }
      }
      if (filter.isArchived !== undefined && conv.isArchived !== filter.isArchived) {
        return false;
      }
      return true;
    });
  }

  /**
   * Apply sort to conversations
   */
  private applySort(conversations: Conversation[], sort: ConversationSort): Conversation[] {
    return [...conversations].sort((a, b) => {
      let comparison = 0;

      switch (sort.field) {
        case 'title':
          comparison = a.title.localeCompare(b.title);
          break;
        case 'createdAt':
          comparison = a.createdAt.getTime() - b.createdAt.getTime();
          break;
        case 'updatedAt':
          comparison = a.updatedAt.getTime() - b.updatedAt.getTime();
          break;
        case 'lastAccessedAt':
          comparison = a.lastAccessedAt.getTime() - b.lastAccessedAt.getTime();
          break;
        case 'totalTurns':
          comparison = a.totalTurns - b.totalTurns;
          break;
        case 'totalTokens':
          comparison = a.totalTokens - b.totalTokens;
          break;
        case 'fileSize':
          comparison = a.fileSize - b.fileSize;
          break;
      }

      return sort.direction === 'asc' ? comparison : -comparison;
    });
  }

  /**
   * Get preview text from conversation
   */
  private getPreview(conv: Conversation): string {
    if (conv.turns.length > 0) {
      const firstTurn = conv.turns[0];
      const content = firstTurn.userMessage.content;
      if (content.length > 100) {
        return content.substring(0, 97) + '...';
      }
      return content;
    }
    return '';
  }

  /**
   * Get storage statistics
   */
  public async getStorageStats(): Promise<StorageStats> {
    const conversations = await this.getAllConversations();

    const stats: StorageStats = {
      totalConversations: conversations.length,
      totalTokens: 0,
      totalFileSize: 0,
      byStatus: {
        [ConversationStatus.Hot]: { count: 0, tokens: 0, fileSize: 0 },
        [ConversationStatus.Usually]: { count: 0, tokens: 0, fileSize: 0 },
        [ConversationStatus.Done]: { count: 0, tokens: 0, fileSize: 0 },
        [ConversationStatus.QuickTime]: { count: 0, tokens: 0, fileSize: 0 }
      }
    };

    for (const conv of conversations) {
      stats.totalTokens += conv.totalTokens;
      stats.totalFileSize += conv.fileSize;

      stats.byStatus[conv.status].count++;
      stats.byStatus[conv.status].tokens += conv.totalTokens;
      stats.byStatus[conv.status].fileSize += conv.fileSize;

      if (!stats.oldestConversation || conv.createdAt < stats.oldestConversation) {
        stats.oldestConversation = conv.createdAt;
      }
      if (!stats.newestConversation || conv.createdAt > stats.newestConversation) {
        stats.newestConversation = conv.createdAt;
      }
    }

    return stats;
  }

  /**
   * Delete a single conversation
   */
  public async deleteConversation(id: string): Promise<DeletionResult> {
    const conversation = this.conversationCache.get(id);
    if (!conversation) {
      return {
        success: false,
        deletedCount: 0,
        freedSpace: 0,
        errors: [`Conversation not found: ${id}`]
      };
    }

    try {
      await fs.promises.unlink(conversation.filePath);
      this.conversationCache.delete(id);

      return {
        success: true,
        deletedCount: 1,
        freedSpace: conversation.fileSize,
        errors: []
      };
    } catch (error) {
      return {
        success: false,
        deletedCount: 0,
        freedSpace: 0,
        errors: [`Failed to delete: ${(error as Error).message}`]
      };
    }
  }

  /**
   * Delete conversations by status
   */
  public async deleteByStatus(status: ConversationStatus): Promise<DeletionResult> {
    const conversations = await this.getAllConversations();
    const toDelete = conversations.filter(c => c.status === status);

    let deletedCount = 0;
    let freedSpace = 0;
    const errors: string[] = [];

    for (const conv of toDelete) {
      const result = await this.deleteConversation(conv.id);
      if (result.success) {
        deletedCount += result.deletedCount;
        freedSpace += result.freedSpace;
      } else {
        errors.push(...result.errors);
      }
    }

    return {
      success: errors.length === 0,
      deletedCount,
      freedSpace,
      errors
    };
  }

  /**
   * Delete multiple conversations
   */
  public async bulkDelete(ids: string[]): Promise<DeletionResult> {
    let deletedCount = 0;
    let freedSpace = 0;
    const errors: string[] = [];

    for (const id of ids) {
      const result = await this.deleteConversation(id);
      if (result.success) {
        deletedCount += result.deletedCount;
        freedSpace += result.freedSpace;
      } else {
        errors.push(...result.errors);
      }
    }

    return {
      success: errors.length === 0,
      deletedCount,
      freedSpace,
      errors
    };
  }

  /**
   * Export conversation
   */
  public async exportConversation(id: string, options: ExportOptions): Promise<string> {
    const conversation = this.conversationCache.get(id);
    if (!conversation) {
      throw new Error(`Conversation not found: ${id}`);
    }

    switch (options.format) {
      case ExportFormat.JSON:
        return this.exportAsJson(conversation, options);
      case ExportFormat.Markdown:
        return this.exportAsMarkdown(conversation, options);
      case ExportFormat.Text:
        return this.exportAsText(conversation, options);
      case ExportFormat.HTML:
        return this.exportAsHtml(conversation, options);
      default:
        throw new Error(`Unsupported export format: ${options.format}`);
    }
  }

  private exportAsJson(conv: Conversation, options: ExportOptions): string {
    const data: any = {
      title: conv.title,
      turns: conv.turns.map(t => ({
        user: t.userMessage.content,
        assistant: t.assistantMessage?.content,
        ...(options.includeTimestamps && { timestamp: t.userMessage.timestamp }),
        ...(options.includeTokenCounts && { tokens: t.totalTokens })
      }))
    };

    if (options.includeMetadata) {
      data.metadata = {
        id: conv.id,
        createdAt: conv.createdAt,
        totalTurns: conv.totalTurns,
        totalTokens: conv.totalTokens
      };
    }

    return JSON.stringify(data, null, 2);
  }

  private exportAsMarkdown(conv: Conversation, options: ExportOptions): string {
    let md = `# ${conv.title}\n\n`;

    if (options.includeMetadata) {
      md += `> Created: ${conv.createdAt.toISOString()}\n`;
      md += `> Turns: ${conv.totalTurns} | Tokens: ${conv.totalTokens}\n\n`;
    }

    md += '---\n\n';

    for (const turn of conv.turns) {
      md += `## User\n\n${turn.userMessage.content}\n\n`;
      if (turn.assistantMessage) {
        md += `## Assistant\n\n${turn.assistantMessage.content}\n\n`;
      }
      md += '---\n\n';
    }

    return md;
  }

  private exportAsText(conv: Conversation, options: ExportOptions): string {
    let text = `${conv.title}\n${'='.repeat(conv.title.length)}\n\n`;

    for (const turn of conv.turns) {
      text += `User: ${turn.userMessage.content}\n\n`;
      if (turn.assistantMessage) {
        text += `Assistant: ${turn.assistantMessage.content}\n\n`;
      }
      text += '---\n\n';
    }

    return text;
  }

  private exportAsHtml(conv: Conversation, options: ExportOptions): string {
    let html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${conv.title}</title>
  <style>
    body { font-family: system-ui; max-width: 800px; margin: 0 auto; padding: 20px; }
    .turn { margin-bottom: 20px; border-bottom: 1px solid #eee; padding-bottom: 20px; }
    .user { background: #e3f2fd; padding: 10px; border-radius: 8px; margin-bottom: 10px; }
    .assistant { background: #f5f5f5; padding: 10px; border-radius: 8px; }
    .label { font-weight: bold; margin-bottom: 5px; }
  </style>
</head>
<body>
  <h1>${conv.title}</h1>
`;

    for (const turn of conv.turns) {
      html += `  <div class="turn">
    <div class="user">
      <div class="label">User</div>
      <div>${this.escapeHtml(turn.userMessage.content)}</div>
    </div>
`;
      if (turn.assistantMessage) {
        html += `    <div class="assistant">
      <div class="label">Assistant</div>
      <div>${this.escapeHtml(turn.assistantMessage.content)}</div>
    </div>
`;
      }
      html += `  </div>\n`;
    }

    html += `</body>\n</html>`;
    return html;
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/\n/g, '<br>');
  }

  /**
   * Refresh cache
   */
  public async refresh(): Promise<void> {
    this.conversationCache.clear();
    this.lastRefresh = null;
    await this.getAllConversations(true);
  }

  /**
   * Dispose service
   */
  public dispose(): void {
    this.conversationCache.clear();
    this.tokenService.dispose();
  }
}
