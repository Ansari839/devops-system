/**
 * Atomic File Write Utility
 *
 * Implements atomic file writes using the write-rename pattern
 * to prevent data corruption on crashes.
 */

import { writeFile, rename, unlink, stat } from 'fs/promises';
import { randomUUID } from 'crypto';
import { dirname, join } from 'path';

/**
 * Write data to a file atomically.
 *
 * Uses the write-rename pattern:
 * 1. Write to a temporary file in the same directory
 * 2. Rename the temporary file to the target path
 *
 * This is atomic on POSIX systems because rename() is atomic
 * when source and destination are on the same filesystem.
 *
 * @param path - Target file path
 * @param data - Data to write (will be JSON stringified if object)
 * @param options - Write options
 */
export async function atomicWrite(
  path: string,
  data: unknown,
  options: {
    /** Whether to format JSON with indentation */
    pretty?: boolean;
    /** Encoding for the file */
    encoding?: BufferEncoding;
  } = {}
): Promise<void> {
  const { pretty = true, encoding = 'utf-8' } = options;

  // Generate temporary file path in the same directory
  const dir = dirname(path);
  const tempPath = join(dir, `.${randomUUID()}.tmp`);

  // Prepare content
  const content =
    typeof data === 'string' ? data : JSON.stringify(data, null, pretty ? 2 : undefined);

  try {
    // Write to temporary file
    await writeFile(tempPath, content, { encoding });

    // Atomically rename to target path
    await rename(tempPath, path);
  } catch (error) {
    // Clean up temporary file on error
    try {
      await unlink(tempPath);
    } catch {
      // Ignore cleanup errors
    }
    throw error;
  }
}

/**
 * Check if a file exists.
 */
export async function fileExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * Ensure a directory exists for a file path.
 */
export async function ensureDir(path: string): Promise<void> {
  const dir = dirname(path);
  const { mkdir } = await import('fs/promises');
  await mkdir(dir, { recursive: true });
}
