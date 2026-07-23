import { SetMetadata } from '@nestjs/common';
import { ApiKeyScopeValue } from '../api-key/api-key.constants';

export const API_SCOPES_KEY = 'api_scopes';

export const RequireApiScopes = (...scopes: ApiKeyScopeValue[]) =>
  SetMetadata(API_SCOPES_KEY, scopes);
