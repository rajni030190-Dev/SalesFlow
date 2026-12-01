/**
 * SalesFlow CRM – Multi-Tenant In-Memory Cache
 * Strictly enforces organization-scoped cache key boundaries to prevent cross-tenant data leakage.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class TenantScopedCache {
  private cache = new Map<string, CacheEntry<any>>();
  private maxItems: number;

  constructor(maxItems: number = 1000) {
    this.maxItems = maxItems;
  }

  private buildKey(organizationId: string, namespace: string, key: string): string {
    if (!organizationId) {
      throw new Error('TenantScopedCache: organizationId is required to prevent cross-tenant cache bleeding');
    }
    return `${organizationId}:${namespace}:${key}`;
  }

  get<T>(organizationId: string, namespace: string, key: string): T | null {
    const fullKey = this.buildKey(organizationId, namespace, key);
    const entry = this.cache.get(fullKey);

    if (!entry) {
      return null;
    }

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(fullKey);
      return null;
    }

    return entry.value as T;
  }

  set<T>(organizationId: string, namespace: string, key: string, value: T, ttlSeconds: number = 60): void {
    if (this.cache.size >= this.maxItems) {
      // Evict oldest 10%
      const keysToDelete = Array.from(this.cache.keys()).slice(0, Math.floor(this.maxItems * 0.1));
      for (const k of keysToDelete) {
        this.cache.delete(k);
      }
    }

    const fullKey = this.buildKey(organizationId, namespace, key);
    this.cache.set(fullKey, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  invalidate(organizationId: string, namespace: string, key: string): void {
    const fullKey = this.buildKey(organizationId, namespace, key);
    this.cache.delete(fullKey);
  }

  invalidateNamespace(organizationId: string, namespace: string): void {
    const prefix = `${organizationId}:${namespace}:`;
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
      }
    }
  }

  clear(): void {
    this.cache.clear();
  }

  size(): number {
    return this.cache.size;
  }
}

export const tenantCache = new TenantScopedCache();
