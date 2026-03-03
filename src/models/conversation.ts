/**
 * Conversation Status Types
 * - Hot: Currently active (within last hour)
 * - Usually: Recently used (within last few days)
 * - Done: Not used for a long time
 * - QuickTime: Short conversations with few turns
 */
export enum ConversationStatus {
  Hot = 'hot',
  Usually = 'usually',
  Done = 'done',
  QuickTime = 'quicktime'
}

/**
 * Message role in conversation
 */
export enum MessageRole {
  User = 'user',
  Assistant = 'assistant',
  System = 'system'
}

/**
 * Single message in a conversation
 */
export interface ConversationMessage {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: Date;
  tokenCount: number;
}

/**
 * Conversation turn (user message + assistant response)
 */
export interface ConversationTurn {
  turnNumber: number;
  userMessage: ConversationMessage;
  assistantMessage?: ConversationMessage;
  totalTokens: number;
}

/**
 * Complete conversation model
 */
export interface Conversation {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
  lastAccessedAt: Date;
  turns: ConversationTurn[];
  totalTurns: number;
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  status: ConversationStatus;
  filePath: string;
  fileSize: number;
  isArchived: boolean;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

/**
 * Conversation summary for list display
 */
export interface ConversationSummary {
  id: string;
  title: string;
  status: ConversationStatus;
  totalTurns: number;
  totalTokens: number;
  lastAccessedAt: Date;
  fileSize: number;
  preview: string;
}

/**
 * Storage statistics
 */
export interface StorageStats {
  totalConversations: number;
  totalTokens: number;
  totalFileSize: number;
  byStatus: {
    [key in ConversationStatus]: {
      count: number;
      tokens: number;
      fileSize: number;
    };
  };
  oldestConversation?: Date;
  newestConversation?: Date;
}

/**
 * Deletion result
 */
export interface DeletionResult {
  success: boolean;
  deletedCount: number;
  freedSpace: number;
  errors: string[];
}

/**
 * Filter options for conversation list
 */
export interface ConversationFilter {
  status?: ConversationStatus[];
  dateRange?: {
    start: Date;
    end: Date;
  };
  minTurns?: number;
  maxTurns?: number;
  minTokens?: number;
  maxTokens?: number;
  searchQuery?: string;
  isArchived?: boolean;
}

/**
 * Sort options for conversation list
 */
export interface ConversationSort {
  field: 'title' | 'createdAt' | 'updatedAt' | 'lastAccessedAt' | 'totalTurns' | 'totalTokens' | 'fileSize';
  direction: 'asc' | 'desc';
}

/**
 * Configuration for status classification
 */
export interface StatusConfig {
  hotThresholdHours: number;
  usuallyThresholdDays: number;
  quickTimeMaxTurns: number;
}

/**
 * Export format options
 */
export enum ExportFormat {
  JSON = 'json',
  Markdown = 'markdown',
  Text = 'text',
  HTML = 'html'
}

/**
 * Export options
 */
export interface ExportOptions {
  format: ExportFormat;
  includeMetadata: boolean;
  includeTimestamps: boolean;
  includeTokenCounts: boolean;
}
