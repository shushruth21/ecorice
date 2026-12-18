import type { ValidatedEcoRiseWorldCatalog } from '../../content/schemas/ecoRiseContentSchema';
import type { EcoRiseGameState } from '../../simulation/ecorise';
import {
  CURRENT_SAVE_SCHEMA_VERSION,
  type PersistenceResult,
  type SaveEnvelope,
  type SaveRepository,
} from '../interfaces/SaveRepository';
import { validateEcoRiseSaveEnvelope } from './ecoRiseSaveSchema';

/**
 * Unified persistence repositories for EcoRise:
 * - EcoRiseLocalStorageRepository (`ecorise_save_v1`): normal player progress
 * - EcoRiseInMemoryDemoRepository: strictly isolated Judge Demo Mode (ZERO localStorage I/O)
 * - Validated JSON Export / Import helpers
 */

export const ECORISE_SAVE_STORAGE_KEY = 'ecorise_save_v1';

export interface EcoRiseStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export function getBrowserLocalStorage(): EcoRiseStorageLike | null {
  try {
    if (
      typeof window !== 'undefined' &&
      window.localStorage &&
      typeof window.localStorage.getItem === 'function' &&
      typeof window.localStorage.setItem === 'function'
    ) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export class EcoRiseLocalStorageRepository implements SaveRepository<EcoRiseGameState> {
  private readonly catalog: ValidatedEcoRiseWorldCatalog;
  private readonly storageKey: string;
  private readonly storage: EcoRiseStorageLike | null;

  public constructor(
    catalog: ValidatedEcoRiseWorldCatalog,
    storage: EcoRiseStorageLike | null = getBrowserLocalStorage(),
    storageKey: string = ECORISE_SAVE_STORAGE_KEY,
  ) {
    this.catalog = catalog;
    this.storage = storage;
    this.storageKey = storageKey;
  }

  public load(): PersistenceResult<SaveEnvelope<EcoRiseGameState>> {
    if (!this.storage) {
      return {
        ok: false,
        error: 'STORAGE_UNAVAILABLE',
        message: 'Local browser storage is unavailable.',
      };
    }

    let raw: string | null;
    try {
      raw = this.storage.getItem(this.storageKey);
    } catch {
      return {
        ok: false,
        error: 'STORAGE_UNAVAILABLE',
        message: 'Failed to read EcoRise save from localStorage.',
      };
    }

    if (raw === null) {
      return {
        ok: false,
        error: 'NOT_FOUND',
        message: 'No saved EcoRise forest found yet.',
      };
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      return {
        ok: false,
        error: 'CORRUPTED_DATA',
        message: 'Saved EcoRise JSON is malformed.',
      };
    }

    const validation = validateEcoRiseSaveEnvelope(parsedJson, this.catalog);
    if (!validation.ok) {
      return {
        ok: false,
        error: validation.error,
        message: validation.errors.join('; '),
      };
    }

    return { ok: true, value: validation.envelope };
  }

  public save(envelope: SaveEnvelope<EcoRiseGameState>): PersistenceResult<void> {
    if (!this.storage) {
      return {
        ok: false,
        error: 'STORAGE_UNAVAILABLE',
        message: 'Local browser storage is unavailable.',
      };
    }

    const validation = validateEcoRiseSaveEnvelope(envelope, this.catalog);
    if (!validation.ok) {
      return {
        ok: false,
        error: 'WRITE_FAILED',
        message: `Refused to persist invalid EcoRise save: ${validation.errors.join('; ')}`,
      };
    }

    try {
      this.storage.setItem(this.storageKey, JSON.stringify(validation.envelope));
      return { ok: true, value: undefined };
    } catch {
      return {
        ok: false,
        error: 'WRITE_FAILED',
        message: 'Browser storage quota exceeded or write blocked.',
      };
    }
  }

  public clear(): PersistenceResult<void> {
    if (!this.storage) {
      return {
        ok: false,
        error: 'STORAGE_UNAVAILABLE',
        message: 'Local browser storage is unavailable.',
      };
    }

    try {
      if (typeof this.storage.removeItem === 'function') {
        this.storage.removeItem(this.storageKey);
      } else {
        this.storage.setItem(this.storageKey, '');
      }
      return { ok: true, value: undefined };
    } catch {
      return {
        ok: false,
        error: 'WRITE_FAILED',
        message: 'Failed to clear EcoRise save from localStorage.',
      };
    }
  }
}

/**
 * Strictly isolated in-memory repository for Judge Demo Mode.
 * Zero localStorage reads or writes — demo shortcuts and demo play can NEVER mutate normal saves.
 */
export class EcoRiseInMemoryDemoRepository implements SaveRepository<EcoRiseGameState> {
  private readonly catalog: ValidatedEcoRiseWorldCatalog;
  private serializedEnvelope: string | null = null;

  public constructor(catalog: ValidatedEcoRiseWorldCatalog) {
    this.catalog = catalog;
  }

  public load(): PersistenceResult<SaveEnvelope<EcoRiseGameState>> {
    if (this.serializedEnvelope === null) {
      return {
        ok: false,
        error: 'NOT_FOUND',
        message: 'No active Judge Demo Mode snapshot in memory.',
      };
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(this.serializedEnvelope);
    } catch {
      return {
        ok: false,
        error: 'CORRUPTED_DATA',
        message: 'Demo snapshot JSON is corrupted.',
      };
    }

    const validation = validateEcoRiseSaveEnvelope(parsedJson, this.catalog);
    if (!validation.ok) {
      return {
        ok: false,
        error: validation.error,
        message: validation.errors.join('; '),
      };
    }

    return { ok: true, value: validation.envelope };
  }

  public save(envelope: SaveEnvelope<EcoRiseGameState>): PersistenceResult<void> {
    const validation = validateEcoRiseSaveEnvelope(envelope, this.catalog);
    if (!validation.ok) {
      return {
        ok: false,
        error: 'WRITE_FAILED',
        message: `Refused to store invalid demo envelope: ${validation.errors.join('; ')}`,
      };
    }

    this.serializedEnvelope = JSON.stringify(validation.envelope);
    return { ok: true, value: undefined };
  }

  public clear(): PersistenceResult<void> {
    this.serializedEnvelope = null;
    return { ok: true, value: undefined };
  }
}

/**
 * Exports a strictly validated JSON backup string of the player's normal EcoRise save.
 */
export function exportEcoRiseSaveJson(
  state: EcoRiseGameState,
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
): PersistenceResult<string> {
  const envelope: SaveEnvelope<EcoRiseGameState> = {
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    savedAtMs: Math.trunc(nowMs),
    mode: 'normal',
    payload: state,
  };

  const validation = validateEcoRiseSaveEnvelope(envelope, catalog);
  if (!validation.ok) {
    return {
      ok: false,
      error: 'CORRUPTED_DATA',
      message: `Cannot export invalid save: ${validation.errors.join('; ')}`,
    };
  }

  return {
    ok: true,
    value: JSON.stringify(validation.envelope, null, 2),
  };
}

/**
 * Parses and strictly validates an imported JSON save string before replacing any state.
 */
export function parseImportedEcoRiseSaveJson(
  rawJson: string,
  catalog: ValidatedEcoRiseWorldCatalog,
): PersistenceResult<SaveEnvelope<EcoRiseGameState>> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      error: 'CORRUPTED_DATA',
      message: 'Import file is not valid JSON.',
    };
  }

  const validation = validateEcoRiseSaveEnvelope(parsed, catalog);
  if (!validation.ok) {
    return {
      ok: false,
      error: validation.error,
      message: `Import validation failed: ${validation.errors.join('; ')}`,
    };
  }

  return {
    ok: true,
    value: {
      ...validation.envelope,
      mode: 'normal',
    },
  };
}
