import * as path from 'path';
import * as fs from 'fs';

export type FileCategory = 'text' | 'image' | 'binary' | 'unknown';

/**
 * Categorize file by extension
 */
export function categorizeFile(filePath: string): FileCategory {
  const ext = path.extname(filePath).toLowerCase();

  const textExtensions = [
    '.md', '.txt', '.json', '.xml', '.yaml', '.yml',
    '.log', '.csv', '.tsv', '.html', '.htm', '.css', '.js',
    '.ts', '.jsx', '.tsx', '.py', '.java', '.c', '.cpp', '.h',
    '.go', '.rs', '.sh', '.bash', '.bat', '.ps1',
    '.sql', '.properties', '.ini', '.conf', '.cfg'
  ];

  const imageExtensions = [
    '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp',
    '.svg', '.ico', '.tiff', '.tif'
  ];

  const binaryExtensions = [
    '.pb', '.db', '.sqlite', '.bin', '.dat',
    '.zip', '.tar', '.gz', '.tgz', '.rar', '.7z',
    '.exe', '.dll', '.so', '.dylib',
    '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx'
  ];

  if (textExtensions.includes(ext)) {
    return 'text';
  }
  if (imageExtensions.includes(ext)) {
    return 'image';
  }
  if (binaryExtensions.includes(ext)) {
    return 'binary';
  }

  return 'unknown';
}

/**
 * Get user-friendly display name with emoji prefix
 */
export function getFileDisplayName(filePath: string): string {
  const fileName = path.basename(filePath);
  const category = categorizeFile(filePath);

  const iconMap: Record<FileCategory, string> = {
    text: '📄',
    image: '🖼️',
    binary: '📦',
    unknown: '📁'
  };

  return `${iconMap[category]} ${fileName}`;
}

/**
 * Recursively scan a directory for files
 */
export async function scanDirectory(dirPath: string): Promise<string[]> {
  const results: string[] = [];

  if (!fs.existsSync(dirPath)) {
    return results;
  }

  const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);

    if (entry.isDirectory()) {
      const subFiles = await scanDirectory(fullPath);
      results.push(...subFiles);
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }

  return results;
}

/**
 * Get relative path for display
 */
export function getRelativePath(fullPath: string, basePath: string): string {
  return path.relative(basePath, fullPath) || path.basename(fullPath);
}


