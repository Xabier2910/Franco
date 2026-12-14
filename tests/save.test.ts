import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { canonicalJSON, checksumOf } from '../src/systems/checksum';
import { newGameState, SAVE_VERSION } from '../src/systems/gameState';
import { migrate, MigrationError } from '../src/systems/migrations';
import { makeEnvelope, openEnvelope, SaveManager, SAVE_FORMAT } from '../src/systems/save';
import { IDBStore, KVStore, MemoryStore, MirroredStore } from '../src/systems/storage';
import { AutosaveTimer } from '../src/systems/autosave';

describe('checksum', () => {
  it('no depende del orden de las claves', () => {
    expect(canonicalJSON({ b: 1, a: [1, { d: 2, c: 3 }] })).toBe('{"a":[1,{"c":3,"d":2}],"b":1}');
    expect(checksumOf({ a: 1, b: 2 })).toBe(checksumOf({ b: 2, a: 1 }));
  });
  it('cambia si cambia un dato', () => {
    const s = newGameState();
    const t = newGameState();
    t.money.dirty = 1;
    expect(checksumOf(s)).not.toBe(checksumOf(t));
  });
});

describe('SaveManager', () => {
  it('guarda y carga en 3 ranuras independientes', async () => {
    const m = new SaveManager(new MemoryStore());
    for (let i = 0; i < 3; i++) {
      const s = newGameState(`Jugador ${i}`);
      s.money.dirty = i * 100;
      await m.save(i, s);
    }
    for (let i = 0; i < 3; i++) {
      const r = await m.load(i);
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.state.player.name).toBe(`Jugador ${i}`);
        expect(r.state.money.dirty).toBe(i * 100);
      }
    }
    expect(await m.lastSlot()).toBe(2);
    expect((await m.list()).map((x) => x?.summary.name)).toEqual(['Jugador 0', 'Jugador 1', 'Jugador 2']);
  });

  it('rechaza ranuras inválidas', async () => {
    const m = new SaveManager(new MemoryStore());
    await expect(m.save(3, newGameState())).rejects.toThrow(RangeError);
  });

  it('ranura vacía', async () => {
    const r = await new SaveManager(new MemoryStore()).load(0);
    expect(r).toMatchObject({ ok: false, reason: 'empty' });
  });

  it('recupera de la copia de seguridad si la principal está dañada', async () => {
    const store = new MemoryStore();
    const m = new SaveManager(store);
    const a = newGameState();
    a.money.clean = 111;
    await m.save(0, a);
    const b = newGameState();
    b.money.clean = 222;
    await m.save(0, b);
    // Corrompemos la principal: cambiamos un dato sin actualizar el checksum
    const raw = JSON.parse(store.map.get('save:0')!);
    raw.data.money.clean = 999999;
    store.map.set('save:0', JSON.stringify(raw));
    const r = await m.load(0);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.source).toBe('backup');
      expect(r.state.money.clean).toBe(111);
    }
  });

  it('JSON truncado = corrupto', async () => {
    const store = new MemoryStore();
    store.map.set('save:1', '{"format":"francot');
    const r = await new SaveManager(store).load(1);
    expect(r).toMatchObject({ ok: false, reason: 'corrupt' });
  });

  it('exporta e importa entre ranuras', async () => {
    const m = new SaveManager(new MemoryStore());
    const s = newGameState('Exportado');
    s.xp = 4242;
    await m.save(0, s);
    const txt = await m.exportSlot(0);
    const r = await m.importToSlot(2, txt!);
    expect(r.ok).toBe(true);
    const l = await m.load(2);
    expect(l.ok && l.state.xp).toBe(4242);
  });

  it('importar un archivo ajeno falla sin tocar la ranura', async () => {
    const m = new SaveManager(new MemoryStore());
    const r = await m.importToSlot(0, JSON.stringify({ hola: 'mundo' }));
    expect(r.ok).toBe(false);
    expect((await m.load(0)).ok).toBe(false);
  });

  it('borrar ranura', async () => {
    const m = new SaveManager(new MemoryStore());
    await m.save(1, newGameState());
    await m.remove(1);
    expect((await m.load(1)).ok).toBe(false);
  });
});

describe('migraciones', () => {
  it('migra una partida v1 (saldo único) a la versión actual', () => {
    const v1 = { player: { name: 'Viejo', position: [0, 0, 0], heading: 0 }, cash: 500, clock: { day: 3, minutes: 10 },
      wanted: 0, suspicion: 0, xp: 10, flags: {}, playTimeSec: 99 };
    const env = { format: SAVE_FORMAT, version: 1, savedAt: '', slot: 0, summary: {}, checksum: checksumOf(v1), data: v1 };
    const r = openEnvelope(JSON.stringify(env));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.migratedFrom).toBe(1);
      expect(r.state.money).toEqual({ dirty: 0, clean: 500 });
      expect(r.state.debtToBeto).toBe(50000);
      expect((r.state as any).cash).toBeUndefined();
    }
  });
  it('no carga partidas de una versión futura', () => {
    expect(() => migrate({}, SAVE_VERSION + 1)).toThrow(MigrationError);
  });
  it('el sobre actual no necesita migración', () => {
    const r = openEnvelope(JSON.stringify(makeEnvelope(newGameState(), 0)));
    expect(r.ok && r.migratedFrom).toBeUndefined();
  });
});

describe('almacenes', () => {
  it('IndexedDB guarda y lee', async () => {
    const s = new IDBStore(indexedDB, 'test-db');
    await s.set('a', 'uno');
    expect(await s.get('a')).toBe('uno');
    await s.del('a');
    expect(await s.get('a')).toBeNull();
  });

  it('MirroredStore usa el respaldo si IndexedDB falla', async () => {
    const broken: KVStore = {
      get: () => Promise.reject(new Error('IDB roto')),
      set: () => Promise.reject(new Error('IDB roto')),
      del: () => Promise.reject(new Error('IDB roto')),
    };
    const fb = new MemoryStore();
    const m = new SaveManager(new MirroredStore(broken, fb));
    await m.save(0, newGameState('Respaldo'));
    const r = await m.load(0);
    expect(r.ok && r.state.player.name).toBe('Respaldo');
  });

  it('MirroredStore falla solo si fallan los dos', async () => {
    const broken: KVStore = { get: async () => null, set: () => Promise.reject(new Error('x')), del: async () => {} };
    await expect(new MirroredStore(broken, broken).set('k', 'v')).rejects.toThrow();
  });
});

describe('autoguardado', () => {
  it('dispara cada intervalo', () => {
    const t = new AutosaveTimer(60);
    let n = 0;
    for (let i = 0; i < 600; i++) if (t.tick(0.5)) n++;
    expect(n).toBe(5);
  });
});
