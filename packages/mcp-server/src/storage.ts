import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
import type { CapturedContext } from '@capture-context/types';

const STORAGE_DIR = join(homedir(), '.capture-context', 'contexts');
const EXPIRY_MS = 24 * 60 * 60 * 1000;
const SAFE_ID_RE = /^[a-zA-Z0-9._-]+$/;

function assertSafeId(id: string): void {
  if (!SAFE_ID_RE.test(id)) throw new Error(`Invalid context id: ${id}`);
}

async function ensureStorageDir(): Promise<void> {
  await mkdir(STORAGE_DIR, { recursive: true });
}

/**
 * @param context - Captured context to persist
 */
export async function saveContext(context: CapturedContext): Promise<void> {
  assertSafeId(context.id);
  await ensureStorageDir();
  const filePath = join(STORAGE_DIR, `${context.id}.json`);
  await writeFile(filePath, JSON.stringify(context, null, 2), 'utf-8');
}

/**
 * @returns All non-expired contexts, newest first
 */
export async function listContexts(): Promise<CapturedContext[]> {
  await ensureStorageDir();
  const files = await readdir(STORAGE_DIR);
  const now = Date.now();
  const contexts: CapturedContext[] = [];

  for (const file of files) {
    if (!file.endsWith('.json')) continue;
    const filePath = join(STORAGE_DIR, file);
    try {
      const raw = await readFile(filePath, 'utf-8');
      const context = JSON.parse(raw) as CapturedContext;
      const age = now - new Date(context.capturedAt).getTime();
      if (age > EXPIRY_MS) {
        await unlink(filePath);
        continue;
      }
      contexts.push(context);
    } catch {
      // skip malformed files
    }
  }

  return contexts.sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
}

/**
 * @param id - Context ID
 * @returns Context or null if not found / expired
 */
export async function getContext(id: string): Promise<CapturedContext | null> {
  assertSafeId(id);
  const filePath = join(STORAGE_DIR, `${id}.json`);
  try {
    const raw = await readFile(filePath, 'utf-8');
    const context = JSON.parse(raw) as CapturedContext;
    const age = Date.now() - new Date(context.capturedAt).getTime();
    if (age > EXPIRY_MS) {
      await unlink(filePath).catch(() => {});
      return null;
    }
    return context;
  } catch {
    return null;
  }
}

/**
 * @param id - Context ID
 * @returns true if deleted, false if not found
 */
export async function deleteContext(id: string): Promise<boolean> {
  assertSafeId(id);
  const filePath = join(STORAGE_DIR, `${id}.json`);
  try {
    await unlink(filePath);
    return true;
  } catch {
    return false;
  }
}
