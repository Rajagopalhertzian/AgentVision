// ============================================================================
// Cache Manager - Content-Addressable Cache with TTL
// ============================================================================

import Database from 'better-sqlite3';
import * as fs from 'fs';
import * as path from 'path';
import { getConfig } from '../core/config.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:cache' });

export interface CacheEntry {
  key: string;
  image_hash: string;
  prompt: string;
  model: string;
  tool: string;
  params_hash: string;
  result: any;
  created_at: number;
  accessed_at: number;
  access_count: number;
  size_bytes: number;
  model_version: string;
}

export interface CacheStats {
  total_entries: number;
  total_size_bytes: number;
  hit_count: number;
  miss_count: number;
  hit_rate: number;
  oldest_entry: number | null;
  newest_entry: number | null;
}

export class CacheManager {
  private db: Database.Database | null = null;
  private dbPath: string;
  private config: any;
  private stats = { hits: 0, misses: 0 };

  constructor() {
    this.config = getConfig().cache;
    const dir = this.resolvePath(this.config.directory);
    this.dbPath = path.join(dir, 'agentvision.db');
  }

  private resolvePath(dir: string): string {
    let resolved = dir;
    if (dir.startsWith('~/')) {
      resolved = path.join(process.env.HOME || '', dir.slice(2));
    } else if (dir.startsWith('%APPDATA%/')) {
      resolved = path.join(process.env.APPDATA || '', dir.slice(10));
    }
    return path.resolve(resolved);
  }

  async initialize(): Promise<void> {
    if (!this.config.enabled) {
      logger.info('Cache disabled');
      return;
    }

    // Ensure directory exists
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    this.db = new Database(this.dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');

    this.createTables();
    this.createIndexes();

    // Load stats
    this.loadStats();

    logger.info({ path: this.dbPath }, 'Cache initialized');
  }

  private createTables(): void {
    this.db!.exec(`
      CREATE TABLE IF NOT EXISTS cache_entries (
        key TEXT PRIMARY KEY,
        image_hash TEXT NOT NULL,
        prompt TEXT NOT NULL,
        model TEXT NOT NULL,
        tool TEXT NOT NULL,
        params_hash TEXT NOT NULL,
        result TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        accessed_at INTEGER NOT NULL,
        access_count INTEGER DEFAULT 0,
        size_bytes INTEGER NOT NULL,
        model_version TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS cache_stats (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        hit_count INTEGER DEFAULT 0,
        miss_count INTEGER DEFAULT 0
      );

      INSERT OR IGNORE INTO cache_stats (id, hit_count, miss_count) VALUES (1, 0, 0);
    `);
  }

  private createIndexes(): void {
    this.db!.exec(`
      CREATE INDEX IF NOT EXISTS idx_cache_image_hash ON cache_entries(image_hash);
      CREATE INDEX IF NOT EXISTS idx_cache_model ON cache_entries(model);
      CREATE INDEX IF NOT EXISTS idx_cache_tool ON cache_entries(tool);
      CREATE INDEX IF NOT EXISTS idx_cache_created ON cache_entries(created_at);
      CREATE INDEX IF NOT EXISTS idx_cache_accessed ON cache_entries(accessed_at);
    `);
  }

  private loadStats(): void {
    const row = this.db!.prepare('SELECT hit_count, miss_count FROM cache_stats WHERE id = 1').get() as
      | { hit_count: number; miss_count: number }
      | undefined;
    if (row) {
      this.stats.hits = row.hit_count;
      this.stats.misses = row.miss_count;
    }
  }

  private saveStats(): void {
    this.db!.prepare('UPDATE cache_stats SET hit_count = ?, miss_count = ? WHERE id = 1').run(
      this.stats.hits,
      this.stats.misses
    );
  }

  get(key: string): CacheEntry | null {
    if (!this.config.enabled || !this.db) return null;

    const row = this.db
      .prepare('SELECT * FROM cache_entries WHERE key = ?')
      .get(key) as CacheEntry | undefined;

    if (!row) {
      this.stats.misses++;
      this.saveStats();
      return null;
    }

    // Check TTL
    const ttlMs = this.config.ttl_days * 24 * 60 * 60 * 1000;
    if (Date.now() - row.created_at > ttlMs) {
      this.delete(key);
      this.stats.misses++;
      this.saveStats();
      return null;
    }

    // Update access stats
    this.db
      .prepare('UPDATE cache_entries SET accessed_at = ?, access_count = access_count + 1 WHERE key = ?')
      .run(Date.now(), key);

    this.stats.hits++;
    this.saveStats();

    return row;
  }

  set(key: string, entry: Omit<CacheEntry, 'key' | 'created_at' | 'accessed_at' | 'access_count' | 'size_bytes'> & { result: any }): void {
    if (!this.config.enabled || !this.db) return;

    const now = Date.now();
    const resultStr = JSON.stringify(entry.result);
    const sizeBytes = Buffer.byteLength(resultStr, 'utf8');

    // Check size limit
    this.enforceSizeLimit(sizeBytes);

    const fullEntry: CacheEntry = {
      key,
      created_at: now,
      accessed_at: now,
      access_count: 1,
      size_bytes: sizeBytes,
      ...entry,
      result: resultStr,
    };

    this.db
      .prepare(
        `INSERT OR REPLACE INTO cache_entries
         (key, image_hash, prompt, model, tool, params_hash, result, created_at, accessed_at, access_count, size_bytes, model_version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        fullEntry.key,
        fullEntry.image_hash,
        fullEntry.prompt,
        fullEntry.model,
        fullEntry.tool,
        fullEntry.params_hash,
        fullEntry.result,
        fullEntry.created_at,
        fullEntry.accessed_at,
        fullEntry.access_count,
        fullEntry.size_bytes,
        fullEntry.model_version
      );
  }

  delete(key: string): void {
    if (!this.db) return;
    this.db.prepare('DELETE FROM cache_entries WHERE key = ?').run(key);
  }

  private enforceSizeLimit(newEntrySize: number): void {
    if (!this.db) return;

    const maxSize = this.config.max_size_gb * 1024 * 1024 * 1024;
    const currentSize = this.getTotalSize();

    if (currentSize + newEntrySize > maxSize) {
      // Evict LRU entries until we have space
      const toEvict = currentSize + newEntrySize - maxSize;
      let evicted = 0;

      const rows = this.db
        .prepare('SELECT key, size_bytes FROM cache_entries ORDER BY accessed_at ASC')
        .all() as { key: string; size_bytes: number }[];

      for (const row of rows) {
        if (evicted >= toEvict) break;
        this.delete(row.key);
        evicted += row.size_bytes;
      }

      logger.debug({ evicted_bytes: evicted }, 'Cache eviction completed');
    }
  }

  private getTotalSize(): number {
    if (!this.db) return 0;
    const row = this.db.prepare('SELECT SUM(size_bytes) as total FROM cache_entries').get() as
      | { total: number }
      | undefined;
    return row?.total || 0;
  }

  getStats(): CacheStats {
    if (!this.db) {
      return {
        total_entries: 0,
        total_size_bytes: 0,
        hit_count: this.stats.hits,
        miss_count: this.stats.misses,
        hit_rate: 0,
        oldest_entry: null,
        newest_entry: null,
      };
    }

    const totalEntries = this.db.prepare('SELECT COUNT(*) as count FROM cache_entries').get() as { count: number };
    const totalSize = this.getTotalSize();
    const oldest = this.db.prepare('SELECT MIN(created_at) as min FROM cache_entries').get() as { min: number | null };
    const newest = this.db.prepare('SELECT MAX(created_at) as max FROM cache_entries').get() as { max: number | null };

    const total = this.stats.hits + this.stats.misses;

    return {
      total_entries: totalEntries.count,
      total_size_bytes: totalSize,
      hit_count: this.stats.hits,
      miss_count: this.stats.misses,
      hit_rate: total > 0 ? this.stats.hits / total : 0,
      oldest_entry: oldest?.min || null,
      newest_entry: newest?.max || null,
    };
  }

  clear(): void {
    if (!this.db) return;
    this.db.prepare('DELETE FROM cache_entries').run();
    this.stats = { hits: 0, misses: 0 };
    this.saveStats();
  }

  async shutdown(): Promise<void> {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  // Warm cache on startup with common patterns
  async warm(entries: Array<{ key: string; entry: CacheEntry }>): Promise<void> {
    if (!this.config.enabled || !this.config.warm_on_startup) return;

    logger.info({ count: entries.length }, 'Warming cache');
    for (const { key, entry } of entries) {
      this.set(key, entry);
    }
  }
}