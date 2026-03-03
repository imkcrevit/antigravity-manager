# Antigravity Conversation Manager

A powerful VSCode extension for monitoring and managing Antigravity AI conversation history. Track your conversations, analyze token usage, and clean up storage with smart categorization.

## ✨ Features

### 📊 Smart Conversation Categorization

Conversations are automatically categorized based on their activity:

| Status          | Icon | Description                             |
| --------------- | ---- | --------------------------------------- |
| **🔥 Hot**       | 🔴    | Currently active (within the last hour) |
| **📅 Usually**   | 🟡    | Recently used (within the last 7 days)  |
| **📦 Done**      | ⚫    | Not used for a long time                |
| **⚡ QuickTime** | 🔵    | Short conversations (≤3 turns)          |

### 📈 Comprehensive Statistics

- Total conversation count
- Token usage tracking (input/output)
- Storage usage by category
- Visual charts and graphs

### 🗑️ One-Click Cleanup

- Delete individual conversations
- Bulk delete by category (Done, QuickTime)
- Storage cleanup wizard
- Confirm before delete (configurable)

### 📤 Export Options

Export conversations in multiple formats:
- JSON (with full metadata)
- Markdown
- Plain Text
- HTML

## 📦 Installation

### From VSIX

1. Download the `.vsix` file
2. Open VSCode
3. Press `Ctrl+Shift+P` / `Cmd+Shift+P`
4. Run "Extensions: Install from VSIX..."
5. Select the downloaded file

### From Source

```bash
git clone https://github.com/your-username/antigravity-conversation-manager
cd antigravity-conversation-manager
npm install
npm run compile
```

## 📄 Supported File Formats

The extension supports multiple conversation storage formats:

| Format               | Extension               | Description                        |
| -------------------- | ----------------------- | ---------------------------------- |
| **Protocol Buffers** | `.pb`, `.proto`, `.bin` | Primary format used by Antigravity |
| **JSON**             | `.json`                 | Standard JSON format               |
| **JSON Lines**       | `.jsonl`                | Newline-delimited JSON             |

### Protocol Buffer Support

Antigravity stores conversations in Protocol Buffer (.pb) format. The extension includes:

- Built-in proto schema for standard Antigravity conversation structure
- Custom proto definition support (configure in settings)
- Automatic fallback parsing for unknown formats

If you have a custom proto definition:
1. Go to Settings → Antigravity
2. Set `antigravity.protoDefinitionPath` to your `.proto` file path

## 🚀 Usage

### Sidebar Panel

Click the Antigravity icon in the Activity Bar to open the sidebar with:

1. **Conversations** - Browse all conversations by status
2. **Statistics** - View usage statistics
3. **Quick Actions** - One-click operations

### Commands

| Command              | Shortcut       | Description                       |
| -------------------- | -------------- | --------------------------------- |
| Open Dashboard       | `Ctrl+Shift+A` | Open the full dashboard view      |
| Refresh              | `Ctrl+Shift+R` | Refresh conversation list         |
| Delete Conversation  | -              | Delete selected conversation      |
| Delete All Done      | -              | Delete all inactive conversations |
| Delete All QuickTime | -              | Delete all short conversations    |
| Cleanup Storage      | -              | Open cleanup wizard               |
| Export Conversation  | -              | Export to file                    |

### Context Menu

Right-click on any conversation to:
- View details
- Delete
- Export
- Archive

## ⚙️ Configuration

Open Settings (`Ctrl+,`) and search for "Antigravity":

| Setting                            | Default     | Description                              |
| ---------------------------------- | ----------- | ---------------------------------------- |
| `antigravity.storagePath`          | Auto-detect | Custom path to conversation storage      |
| `antigravity.protoDefinitionPath`  | Built-in    | Custom path to .proto definition file    |
| `antigravity.hotThresholdHours`    | 1           | Hours threshold for "Hot" status         |
| `antigravity.usuallyThresholdDays` | 7           | Days threshold for "Usually" status      |
| `antigravity.quickTimeMaxTurns`    | 3           | Max turns for "QuickTime" classification |
| `antigravity.autoRefreshInterval`  | 30          | Auto-refresh interval in seconds         |
| `antigravity.showTokenCount`       | true        | Show token count in conversation list    |
| `antigravity.confirmBeforeDelete`  | true        | Show confirmation before deleting        |

## 🏗️ Project Structure

```
antigravity-manager/
├── src/
│   ├── commands/         # Command handlers
│   ├── models/           # Data models & types
│   ├── providers/        # TreeView & WebView providers
│   ├── services/         # Business logic services
│   │   ├── conversationService.ts   # Core conversation management
│   │   ├── storagePathService.ts    # Storage path detection
│   │   ├── tokenCounterService.ts   # Token counting
│   │   └── protobufParserService.ts # Protocol Buffer parsing
│   ├── utils/            # Utility functions
│   ├── views/            # View components
│   ├── webview/          # Webview content
│   └── extension.ts      # Main entry point
├── proto/
│   └── conversation.proto # Proto definition for Antigravity conversations
├── media/
│   └── icons/            # Extension icons
├── test/                 # Test files
├── package.json          # Extension manifest
└── tsconfig.json         # TypeScript config
```

## 🔧 Development

### Prerequisites

- Node.js 18+
- VSCode 1.85+

### Setup

```bash
# Install dependencies
npm install

# Compile TypeScript
npm run compile

# Watch mode
npm run watch

# Run tests
npm test
```

### Debugging

1. Press `F5` to open Extension Development Host
2. The extension will be loaded in a new VSCode window
3. Open the sidebar to test features

## 📝 API Reference

### ConversationService

```typescript
// Get all conversations
const conversations = await ConversationService.getInstance().getAllConversations();

// Get conversations by status
const grouped = await conversationService.getConversationsByStatus();

// Delete a conversation
const result = await conversationService.deleteConversation(id);

// Get storage statistics
const stats = await conversationService.getStorageStats();
```

### Models

```typescript
interface Conversation {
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
}

enum ConversationStatus {
  Hot = 'hot',
  Usually = 'usually',
  Done = 'done',
  QuickTime = 'quicktime'
}
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing`)
5. Open a Pull Request

## 📄 License

MIT License - see [LICENSE](LICENSE) for details.

## 🙏 Acknowledgments

- [Antigravity](https://antigravity.ai) for the amazing AI assistant
- VSCode Extension API documentation
- tiktoken for accurate token counting

---

**Made with ❤️ for the Antigravity community**
