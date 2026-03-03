import * as fs from 'fs';
import * as path from 'path';
import * as protobuf from 'protobufjs';

/**
 * Raw protobuf message interface
 */
export interface RawProtoMessage {
  id?: string;
  role?: number;
  content?: string;
  timestamp?: number | Long;
  tokenCount?: number;
  metadata?: Record<string, string>;
}

export interface RawProtoTurn {
  turnNumber?: number;
  userMessage?: RawProtoMessage;
  assistantMessage?: RawProtoMessage;
  totalTokens?: number;
}

export interface RawProtoConversation {
  id?: string;
  title?: string;
  createdAt?: number | Long;
  updatedAt?: number | Long;
  lastAccessedAt?: number | Long;
  turns?: RawProtoTurn[];
  messages?: RawProtoMessage[];
  totalTurns?: number;
  totalTokens?: number;
  inputTokens?: number;
  outputTokens?: number;
  isArchived?: boolean;
  tags?: string[];
  metadata?: Record<string, string>;
}

// Long type from protobufjs
interface Long {
  toNumber(): number;
}

/**
 * Service for parsing Protocol Buffer files
 */
export class ProtobufParserService {
  private static instance: ProtobufParserService;
  private root: protobuf.Root | null = null;
  private conversationType: protobuf.Type | null = null;
  private messageType: protobuf.Type | null = null;
  private initialized = false;

  private constructor() { }

  public static getInstance(): ProtobufParserService {
    if (!ProtobufParserService.instance) {
      ProtobufParserService.instance = new ProtobufParserService();
    }
    return ProtobufParserService.instance;
  }

  /**
   * Initialize the parser with proto definition
   */
  public async initialize(protoPath?: string): Promise<void> {
    if (this.initialized) {
      return;
    }

    try {
      // Try to load from provided path or use embedded definition
      if (protoPath && fs.existsSync(protoPath)) {
        this.root = await protobuf.load(protoPath);
      } else {
        // Use dynamically defined schema
        this.root = await this.createDynamicSchema();
      }

      // Get message types
      this.conversationType = this.root.lookupType('antigravity.Conversation');
      this.messageType = this.root.lookupType('antigravity.Message');
      this.initialized = true;

      console.log('Protobuf parser initialized successfully');
    } catch (error) {
      console.error('Failed to initialize protobuf parser:', error);
      // Fall back to dynamic schema
      this.root = await this.createDynamicSchema();
      this.conversationType = this.root.lookupType('antigravity.Conversation');
      this.messageType = this.root.lookupType('antigravity.Message');
      this.initialized = true;
    }
  }

  /**
   * Create dynamic protobuf schema
   */
  private async createDynamicSchema(): Promise<protobuf.Root> {
    const root = new protobuf.Root();

    // Define MessageRole enum
    const MessageRole = new protobuf.Enum('MessageRole', {
      ROLE_UNKNOWN: 0,
      ROLE_USER: 1,
      ROLE_ASSISTANT: 2,
      ROLE_SYSTEM: 3
    });

    // Define Message type
    const Message = new protobuf.Type('Message')
      .add(new protobuf.Field('id', 1, 'string'))
      .add(new protobuf.Field('role', 2, 'int32'))
      .add(new protobuf.Field('content', 3, 'string'))
      .add(new protobuf.Field('timestamp', 4, 'int64'))
      .add(new protobuf.Field('token_count', 5, 'int32'));

    // Define Turn type
    const Turn = new protobuf.Type('Turn')
      .add(new protobuf.Field('turn_number', 1, 'int32'))
      .add(new protobuf.Field('user_message', 2, 'Message'))
      .add(new protobuf.Field('assistant_message', 3, 'Message'))
      .add(new protobuf.Field('total_tokens', 4, 'int32'));

    // Define Conversation type
    const Conversation = new protobuf.Type('Conversation')
      .add(new protobuf.Field('id', 1, 'string'))
      .add(new protobuf.Field('title', 2, 'string'))
      .add(new protobuf.Field('created_at', 3, 'int64'))
      .add(new protobuf.Field('updated_at', 4, 'int64'))
      .add(new protobuf.Field('last_accessed_at', 5, 'int64'))
      .add(new protobuf.Field('turns', 6, 'Turn', 'repeated'))
      .add(new protobuf.Field('messages', 7, 'Message', 'repeated'))
      .add(new protobuf.Field('total_turns', 8, 'int32'))
      .add(new protobuf.Field('total_tokens', 9, 'int32'))
      .add(new protobuf.Field('input_tokens', 10, 'int32'))
      .add(new protobuf.Field('output_tokens', 11, 'int32'))
      .add(new protobuf.Field('is_archived', 12, 'bool'))
      .add(new protobuf.Field('tags', 13, 'string', 'repeated'));

    // Create namespace and add types
    const ns = new protobuf.Namespace('antigravity');
    ns.add(MessageRole);
    ns.add(Message);
    ns.add(Turn);
    ns.add(Conversation);
    root.add(ns);

    return root;
  }

  /**
   * Parse a .pb file and return conversation data
   */
  public async parseFile(filePath: string): Promise<RawProtoConversation | null> {
    if (!this.initialized) {
      await this.initialize();
    }

    if (!this.conversationType) {
      console.error('Conversation type not initialized');
      return null;
    }

    try {
      const buffer = await fs.promises.readFile(filePath);
      const message = this.conversationType.decode(buffer);
      const obj = this.conversationType.toObject(message, {
        longs: Number,
        enums: Number,
        defaults: true
      });

      return obj as RawProtoConversation;
    } catch (error) {
      console.warn(`[Protobuf] Schema mismatch for ${path.basename(filePath)}, attempting raw decode...`);
      // Try alternative parsing strategies
      return this.tryAlternativeParsing(filePath);
    }
  }

  /**
   * Try alternative parsing strategies for unknown protobuf formats
   */
  private async tryAlternativeParsing(filePath: string): Promise<RawProtoConversation | null> {
    try {
      const buffer = await fs.promises.readFile(filePath);

      // Try to decode as raw protobuf without schema
      const decoded = this.decodeRawProtobuf(buffer);
      if (decoded) {
        return this.mapRawToConversation(decoded);
      }
    } catch (error) {
      console.warn('[Protobuf] Alternative parsing failed:', error);
    }

    return null;
  }

  /**
   * Decode raw protobuf without schema (best effort)
   */
  private decodeRawProtobuf(buffer: Buffer): Record<number, any> | null {
    try {
      const reader = protobuf.Reader.create(buffer);
      const result: Record<number, any> = {};

      while (reader.pos < reader.len) {
        const tag = reader.uint32();
        const fieldNumber = tag >>> 3;
        const wireType = tag & 7;

        switch (wireType) {
          case 0: // Varint
            result[fieldNumber] = reader.int64();
            break;
          case 1: // 64-bit
            result[fieldNumber] = reader.double();
            break;
          case 2: // Length-delimited
            const bytes = reader.bytes();
            // Try to decode as string
            try {
              result[fieldNumber] = Buffer.from(bytes).toString('utf8');
            } catch {
              result[fieldNumber] = bytes;
            }
            break;
          case 3: // Start Group (deprecated)
            // Skip until End Group
            reader.skipType(wireType);
            break;
          case 4: // End Group (deprecated)
            // Just scalar continue or break if unexpected? 
            // Usually indicates end of nested content if we were recursing.
            // For flat read, we might just ignore or stop.
            break;
          case 5: // 32-bit
            result[fieldNumber] = reader.float();
            break;
          default:
            try {
              reader.skipType(wireType);
            } catch (e) {
              // Stop if skipping fails
              return result;
            }
        }
      }

      return result;
    } catch {
      return null;
    }
  }

  /**
   * Map raw decoded data to conversation structure
   */
  private mapRawToConversation(raw: Record<number, any>): RawProtoConversation {
    return {
      id: raw[1]?.toString() || '',
      title: raw[2]?.toString() || 'Unknown',
      createdAt: Number(raw[3]) || Date.now(),
      updatedAt: Number(raw[4]) || Date.now(),
      lastAccessedAt: Number(raw[5]) || Date.now(),
      messages: [],
      totalTurns: Number(raw[8]) || 0,
      totalTokens: Number(raw[9]) || 0,
      inputTokens: Number(raw[10]) || 0,
      outputTokens: Number(raw[11]) || 0,
      isArchived: Boolean(raw[12])
    };
  }

  /**
   * Convert Long to number safely
   */
  public longToNumber(value: number | Long | undefined): number {
    if (value === undefined) {
      return 0;
    }
    if (typeof value === 'number') {
      return value;
    }
    return value.toNumber();
  }

  /**
   * Check if parser is initialized
   */
  public isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Get the proto root for custom queries
   */
  public getRoot(): protobuf.Root | null {
    return this.root;
  }
}
