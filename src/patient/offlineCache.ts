import * as FileSystem from 'expo-file-system/legacy';
import { authManager } from '../auth/AuthManager';

export interface CacheEntry<T> {
  data: T;
  updatedAt: string;
}

const memoryStore = new Map<string, CacheEntry<any>>();

function getCacheFileUri(): string | null {
  const baseDir = FileSystem.documentDirectory || FileSystem.cacheDirectory;
  if (!baseDir) return null;
  return `${baseDir}dental_patient_cache.json`;
}

function getScopedKey(key: string): string {
  const user = authManager.getState().username || 'anon';
  return `${user}::${key}`;
}

async function readAllFromFile(): Promise<Record<string, CacheEntry<any>>> {
  const uri = getCacheFileUri();
  if (!uri || typeof FileSystem.readAsStringAsync !== 'function') {
    return {};
  }
  try {
    const raw = await FileSystem.readAsStringAsync(uri);
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function writeAllToFile(payload: Record<string, CacheEntry<any>>): Promise<void> {
  const uri = getCacheFileUri();
  if (!uri || typeof FileSystem.writeAsStringAsync !== 'function') {
    return;
  }
  try {
    await FileSystem.writeAsStringAsync(uri, JSON.stringify(payload));
  } catch {
    // Ignore file write errors; memoryStore keeps the session cache usable.
  }
}

export async function saveCacheEntry<T>(key: string, data: T): Promise<string> {
  const scopedKey = getScopedKey(key);
  const updatedAt = new Date().toISOString();
  const entry: CacheEntry<T> = { data, updatedAt };

  memoryStore.set(scopedKey, entry);

  const all = await readAllFromFile();
  all[scopedKey] = entry;
  await writeAllToFile(all);

  return updatedAt;
}

export async function loadCacheEntry<T>(key: string): Promise<CacheEntry<T> | null> {
  const scopedKey = getScopedKey(key);
  const mem = memoryStore.get(scopedKey);
  if (mem) {
    return mem as CacheEntry<T>;
  }

  const all = await readAllFromFile();
  const fromDisk = all[scopedKey];
  if (fromDisk && fromDisk.updatedAt) {
    memoryStore.set(scopedKey, fromDisk);
    return fromDisk as CacheEntry<T>;
  }

  return null;
}

export async function clearOfflineCache(): Promise<void> {
  memoryStore.clear();
  const uri = getCacheFileUri();
  if (!uri || typeof FileSystem.deleteAsync !== 'function') {
    return;
  }
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // Ignore missing file or filesystem error
  }
}
