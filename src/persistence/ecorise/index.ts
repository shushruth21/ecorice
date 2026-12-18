export {
  ECORISE_SAVE_STORAGE_KEY,
  EcoRiseInMemoryDemoRepository,
  EcoRiseLocalStorageRepository,
  exportEcoRiseSaveJson,
  getBrowserLocalStorage,
  parseImportedEcoRiseSaveJson,
  type EcoRiseStorageLike,
} from './EcoRiseRepositories';
export {
  validateEcoRiseSaveEnvelope,
  type EcoRiseSaveValidationResult,
} from './ecoRiseSaveSchema';
export {
  LEGACY_BACKUP_CLASSIC_KEY,
  LEGACY_BACKUP_PREVIEW_KEY,
  LEGACY_CLASSIC_STORAGE_KEY,
  LEGACY_MIGRATION_DISMISSED_KEY,
  LEGACY_PREVIEW_STORAGE_KEY,
  backupLegacySaves,
  detectLegacySaves,
  markLegacyMigrationHandled,
  migrateSelectedLegacySave,
  startFreshWithLegacyBackup,
  type LegacyMigrationCandidate,
  type LegacyMigrationDetection,
  type LegacyMigrationExecutionResult,
  type LegacySaveSource,
} from './legacyMigration';
