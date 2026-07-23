export const ApiKeyScope = {
  WikiRead: 'wiki:read',
  WikiWrite: 'wiki:write',
  FilesRead: 'files:read',
  FilesWrite: 'files:write',
  SearchRead: 'search:read',
  SpacesWrite: 'spaces:write',
} as const;

export const DEFAULT_API_KEY_SCOPES = [
  ApiKeyScope.WikiRead,
  ApiKeyScope.WikiWrite,
  ApiKeyScope.FilesRead,
  ApiKeyScope.FilesWrite,
  ApiKeyScope.SearchRead,
  ApiKeyScope.SpacesWrite,
];

export type ApiKeyScopeValue = (typeof ApiKeyScope)[keyof typeof ApiKeyScope];
