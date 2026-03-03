import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

/**
 * Service for locating Antigravity storage paths
 */
export class StoragePathService {
  private static instance: StoragePathService;
  private cachedPath: string | null = null;

  private constructor() {}

  public static getInstance(): StoragePathService {
    if (!StoragePathService.instance) {
      StoragePathService.instance = new StoragePathService();
    }
    return StoragePathService.instance;
  }

  /**
   * Get the Antigravity storage path
   * Priority: Custom config > Auto-detected paths
   */
  public async getStoragePath(): Promise<string | null> {
    // Check custom configuration first
    const config = vscode.workspace.getConfiguration('antigravity');
    const customPath = config.get<string>('storagePath');
    
    if (customPath && await this.validatePath(customPath)) {
      this.cachedPath = customPath;
      return customPath;
    }

    // Auto-detect based on platform
    const detectedPath = await this.autoDetectPath();
    if (detectedPath) {
      this.cachedPath = detectedPath;
      return detectedPath;
    }

    return null;
  }

  /**
   * Auto-detect Antigravity storage path based on platform
   */
  private async autoDetectPath(): Promise<string | null> {
    const platform = os.platform();
    const homeDir = os.homedir();

    // Possible storage locations for Antigravity
    const possiblePaths: string[] = [];

    // Check .gemini directory first (highest priority)
    possiblePaths.push(
      path.join(homeDir, '.gemini', 'antigravity', 'conversations')
    );

    switch (platform) {
      case 'darwin': // macOS
        possiblePaths.push(
          path.join(homeDir, 'Library', 'Application Support', 'antigravity', 'conversations'),
          path.join(homeDir, 'Library', 'Application Support', 'Code', 'User', 'globalStorage', 'antigravity.antigravity', 'conversations'),
          path.join(homeDir, '.antigravity', 'conversations'),
          path.join(homeDir, '.config', 'antigravity', 'conversations')
        );
        break;

      case 'win32': // Windows
        const appData = process.env.APPDATA || path.join(homeDir, 'AppData', 'Roaming');
        const localAppData = process.env.LOCALAPPDATA || path.join(homeDir, 'AppData', 'Local');
        possiblePaths.push(
          path.join(appData, 'antigravity', 'conversations'),
          path.join(localAppData, 'antigravity', 'conversations'),
          path.join(appData, 'Code', 'User', 'globalStorage', 'antigravity.antigravity', 'conversations'),
          path.join(homeDir, '.antigravity', 'conversations')
        );
        break;

      case 'linux': // Linux
        possiblePaths.push(
          path.join(homeDir, '.config', 'antigravity', 'conversations'),
          path.join(homeDir, '.local', 'share', 'antigravity', 'conversations'),
          path.join(homeDir, '.config', 'Code', 'User', 'globalStorage', 'antigravity.antigravity', 'conversations'),
          path.join(homeDir, '.antigravity', 'conversations')
        );
        break;
    }

    // VSCode extension storage (common pattern)
    const vscodeExtPath = vscode.extensions.getExtension('antigravity.antigravity');
    if (vscodeExtPath) {
      possiblePaths.unshift(
        path.join(vscodeExtPath.extensionPath, 'conversations')
      );
    }

    // Check each path
    for (const testPath of possiblePaths) {
      if (await this.validatePath(testPath)) {
        return testPath;
      }
    }

    // Try to find by searching common directories
    return await this.searchForStorage();
  }

  /**
   * Search for Antigravity storage in common directories
   */
  private async searchForStorage(): Promise<string | null> {
    const homeDir = os.homedir();
    const searchDirs = [
      path.join(homeDir, '.config'),
      path.join(homeDir, '.local', 'share'),
      homeDir
    ];

    for (const searchDir of searchDirs) {
      try {
        const found = await this.findAntigravityDir(searchDir, 2);
        if (found) {
          return found;
        }
      } catch {
        // Continue searching
      }
    }

    return null;
  }

  /**
   * Recursively search for antigravity directory
   */
  private async findAntigravityDir(dir: string, depth: number): Promise<string | null> {
    if (depth <= 0) {
      return null;
    }

    try {
      const entries = await fs.promises.readdir(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        if (entry.isDirectory()) {
          const fullPath = path.join(dir, entry.name);
          
          if (entry.name.toLowerCase().includes('antigravity')) {
            const conversationsPath = path.join(fullPath, 'conversations');
            if (await this.validatePath(conversationsPath)) {
              return conversationsPath;
            }
            if (await this.validatePath(fullPath)) {
              return fullPath;
            }
          }

          // Recursive search
          const found = await this.findAntigravityDir(fullPath, depth - 1);
          if (found) {
            return found;
          }
        }
      }
    } catch {
      // Permission denied or other error
    }

    return null;
  }

  /**
   * Validate if a path exists and is accessible
   */
  private async validatePath(testPath: string): Promise<boolean> {
    try {
      const stats = await fs.promises.stat(testPath);
      return stats.isDirectory();
    } catch {
      return false;
    }
  }

  /**
   * Get conversation files from storage
   */
  public async getConversationFiles(): Promise<string[]> {
    const storagePath = await this.getStoragePath();
    if (!storagePath) {
      return [];
    }

    try {
      const entries = await fs.promises.readdir(storagePath, { withFileTypes: true });
      const files: string[] = [];

      for (const entry of entries) {
        if (entry.isFile() && this.isConversationFile(entry.name)) {
          files.push(path.join(storagePath, entry.name));
        } else if (entry.isDirectory()) {
          // Check subdirectories for conversation files
          const subFiles = await this.getFilesFromDir(path.join(storagePath, entry.name));
          files.push(...subFiles);
        }
      }

      return files;
    } catch (error) {
      console.error('Error reading conversation files:', error);
      return [];
    }
  }

  /**
   * Get files from a directory recursively
   */
  private async getFilesFromDir(dir: string): Promise<string[]> {
    const files: string[] = [];
    
    try {
      const entries = await fs.promises.readdir(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isFile() && this.isConversationFile(entry.name)) {
          files.push(fullPath);
        }
      }
    } catch {
      // Ignore errors
    }

    return files;
  }

  /**
   * Check if file is a conversation file
   */
  private isConversationFile(filename: string): boolean {
    const conversationExtensions = ['.pb', '.proto', '.bin', '.json', '.jsonl', '.conversation', '.chat'];
    const ext = path.extname(filename).toLowerCase();
    return conversationExtensions.includes(ext);
  }

  /**
   * Clear cached path
   */
  public clearCache(): void {
    this.cachedPath = null;
  }

  /**
   * Get storage statistics
   */
  public async getStorageSize(): Promise<number> {
    const files = await this.getConversationFiles();
    let totalSize = 0;

    for (const file of files) {
      try {
        const stats = await fs.promises.stat(file);
        totalSize += stats.size;
      } catch {
        // Ignore errors
      }
    }

    return totalSize;
  }
}
