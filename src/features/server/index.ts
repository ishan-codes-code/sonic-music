// Screens
export { AdminSongsScreen } from './screens/AdminSongsScreen';
export { AdminStorageScreen } from './screens/AdminStorageScreen';
export { AdminUsersScreen } from './screens/AdminUsersScreen';
export { ServerManagementScreen } from './screens/ServerManagementScreen';
export { ServerSetupScreen } from './screens/ServerSetupScreen';
export { SetupWizardScreen } from './screens/SetupWizardScreen';

// Hooks
export { useAdminSongs } from './hooks/useAdminSongs';
export type {
  AdminSongsDeleteFeedback,
  AdminSongsLoadError,
  AdminSongsLoadPhase,
} from './hooks/useAdminSongs';
export { useAdminUsers } from './hooks/useAdminUsers';
export type {
  AdminUsersActionFeedback,
  AdminUsersLoadError,
  AdminUsersLoadPhase,
  AdminUsersTab,
  PendingAdminUserAction,
} from './hooks/useAdminUsers';
export { useAdminStorage } from './hooks/useAdminStorage';
export type {
  AdminSavePhase,
  AdminStorageLoadError,
  AdminStorageLoadPhase,
} from './hooks/useAdminStorage';
export { useServerSetup } from './hooks/useServerSetup';
export { useServerSwitch } from './hooks/useServerSwitch';
export type { ServerSwitchPhase } from './hooks/useServerSwitch';
export { useSetupWizard } from './hooks/useSetupWizard';
export type {
  FinishPhase,
  SetupWizardStep,
} from './hooks/useSetupWizard';

// Store
export { useServerStore } from './store/serverStore';
export type { ServerStatus } from './store/serverStore';

// API
export {
  checkServerConnection,
  parseHealthPayload,
  parseStorageModes,
} from './api/serverValidation';
export type {
  HealthDbState,
  HealthPayload,
  HealthStorage,
  ServerCheckFailureCode,
  ServerCheckResult,
  StorageMode,
} from './api/serverValidation';
export {
  ADMIN_SONGS_DELETE_TIMEOUT_MS,
  ADMIN_SONGS_GET_TIMEOUT_MS,
  adminSongDisplaySubtitle,
  adminSongDisplayTitle,
  deleteAdminSong,
  filterAdminSongs,
  formatBytes,
  formatLastPlayed,
  getAdminSongs,
  invalidateAdminSongCaches,
  parseAdminSongDeleteResult,
  parseAdminSongEntry,
  parseAdminSongsList,
  removeAdminSongFromList,
  sortAdminSongs,
} from './api/adminSongsApi';
export type {
  AdminSongEntry,
  AdminSongSort,
  AdminSongsDeleteResult,
  AdminSongsHttpClient,
  AdminSongsList,
  AdminSongsLoadResult,
} from './api/adminSongsApi';
export {
  ADMIN_USERS_ACTION_TIMEOUT_MS,
  ADMIN_USERS_GET_TIMEOUT_MS,
  defaultAdminUserActionMessage,
  getAdminUsers,
  memberAdminUsers,
  parseAdminUserActionMessage,
  parseAdminUserEntry,
  parseAdminUsersList,
  pendingAdminUserCount,
  pendingAdminUsers,
  performAdminUserAction,
} from './api/adminUsersApi';
export type {
  AdminUserAction,
  AdminUserEntry,
  AdminUserRole,
  AdminUsersActionResult,
  AdminUsersHttpClient,
  AdminUsersLoadResult,
} from './api/adminUsersApi';
export {
  ADMIN_STORAGE_GET_TIMEOUT_MS,
  ADMIN_STORAGE_SAVE_TIMEOUT_MS,
  ADMIN_STORAGE_VALUE_KEYS,
  adminStorageModeLabel,
  buildAdminStoragePatch,
  getAdminStorage,
  hasAdminStorageChanges,
  isAdmin,
  missingAdminStorageFields,
  parseAdminSaveResult,
  parseAdminStorageInfo,
  planUnknownResultRetry,
  saveAdminStorage,
} from './api/adminStorageApi';
export type {
  AdminRequiredOptions,
  AdminStorageHttpClient,
  AdminStorageInfo,
  AdminStorageLoadResult,
  AdminStoragePatchInput,
  AdminStorageSaved,
  AdminStorageSaveResult,
  AdminStorageValueKey,
  UnknownRetryPlan,
  UnknownStorageCheck,
} from './api/adminStorageApi';
export {
  API_KEY_FIELD_KEYS,
  buildConfigPatch,
  getCurrentStorage,
  getSetupStatus,
  hasStoredStorageConfig,
  missingSetupFields,
  PLAYBACK_FIELD_KEYS,
  pollHealthUntilReady,
  R2_FIELD_KEYS,
  redactSecrets,
  requiredKeysForMode,
  saveSetupConfig,
  SETUP_CONFIG_KEYS,
  STORAGE_MODE_KEY,
  validateWorkerStreamUrl,
} from './api/setupApi';
export type {
  ApiKeyFieldKey,
  HealthPollOptions,
  HealthPollResult,
  PlaybackFieldKey,
  R2FieldKey,
  RequiredFieldOptions,
  SavedSetupConfig,
  SaveSetupConfigResult,
  SetupConfigKey,
  SetupStatusInfo,
  SetupStatusResult,
} from './api/setupApi';

// Utils
export {
  authGuardAction,
  consumePendingTarget,
  createAttemptGuard,
  isAuthRoute,
  isReviewUnchanged,
  isServerSetupRoute,
  isSetupWizardRoute,
  planConnectResult,
  planSetupCompletion,
  serverGuardAction,
  shouldInitAuth,
} from './utils/setupNavigation';
export type {
  AttemptGuard,
  AuthGuardSnapshot,
  AuthInitSnapshot,
  ConnectPlan,
  ConnectPlanOptions,
  GuardAuthStatus,
  GuardServerStatus,
  ServerGuardMemory,
  ServerGuardSnapshot,
  SetupNavAction,
  SetupNavHref,
  SetupNavMethod,
} from './utils/setupNavigation';
export {
  isLocalHostUrl,
  normalizeServerUrl,
  validateServerUrl,
} from './utils/serverConfig';
export type { ServerUrlErrorCode } from './utils/serverConfig';
export {
  clearStoredServerUrl,
  getStoredServerUrl,
  setStoredServerUrl,
} from './utils/serverStorage';
export { performServerSwitch } from './utils/serverSwitch';
export type { ServerSwitchDeps } from './utils/serverSwitch';
export { resetPlaybackForStorageChange } from './utils/adminStorageReset';
export type { AdminStorageResetDeps } from './utils/adminStorageReset';
export {
  getSessionGeneration,
  invalidateSession,
  onSessionInvalidated,
} from './utils/sessionGeneration';
