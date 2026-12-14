/** Almacén clave-valor asíncrono. Hay implementación IndexedDB, localStorage y memoria (tests). */
export interface KVStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  del(key: string): Promise<void>;
}

export class MemoryStore implements KVStore {
  map = new Map<string, string>();
  async get(k: string) { return this.map.get(k) ?? null; }
  async set(k: string, v: string) { this.map.set(k, v); }
  async del(k: string) { this.map.delete(k); }
}

export class LocalStore implements KVStore {
  constructor(private ls: Storage, private prefix = 'fg:') {}
  async get(k: string) { return this.ls.getItem(this.prefix + k); }
  async set(k: string, v: string) { this.ls.setItem(this.prefix + k, v); }
  async del(k: string) { this.ls.removeItem(this.prefix + k); }
}

export class IDBStore implements KVStore {
  private dbp: Promise<IDBDatabase>;
  constructor(idb: IDBFactory, name = 'francotirador-galdakao') {
    this.dbp = new Promise((res, rej) => {
      const req = idb.open(name, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('kv');
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  }
  private async tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.dbp;
    return new Promise((res, rej) => {
      const t = db.transaction('kv', mode);
      const r = fn(t.objectStore('kv'));
      t.oncomplete = () => res(r.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  }
  async get(k: string) { return ((await this.tx('readonly', (s) => s.get(k))) as string | undefined) ?? null; }
  async set(k: string, v: string) { await this.tx('readwrite', (s) => s.put(v, k)); }
  async del(k: string) { await this.tx('readwrite', (s) => s.delete(k)); }
}

/**
 * Escribe en ambos almacenes y lee del principal; si el principal falla o no tiene el dato, usa el respaldo.
 * Safari en modo privado o con poco espacio puede tirar IndexedDB: así no se pierde la partida.
 */
export class MirroredStore implements KVStore {
  constructor(private primary: KVStore, private fallback: KVStore) {}
  async get(k: string) {
    try {
      const v = await this.primary.get(k);
      if (v !== null) return v;
    } catch { /* usa el respaldo */ }
    try { return await this.fallback.get(k); } catch { return null; }
  }
  async set(k: string, v: string) {
    const results = await Promise.allSettled([this.primary.set(k, v), this.fallback.set(k, v)]);
    if (results.every((r) => r.status === 'rejected')) throw new Error('No se pudo guardar en ningún almacén');
  }
  async del(k: string) {
    await Promise.allSettled([this.primary.del(k), this.fallback.del(k)]);
  }
}
