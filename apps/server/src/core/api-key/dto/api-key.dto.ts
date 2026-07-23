import { IsArray, IsBoolean, IsDateString, IsIn, IsOptional, IsString } from 'class-validator';
import { ApiKeyScope, ApiKeyScopeValue, DEFAULT_API_KEY_SCOPES } from '../api-key.constants';

const API_KEY_SCOPES = Object.values(ApiKeyScope);

export class ApiKeyListDto {
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  limit?: number;
}

export class CreateApiKeyDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @IsOptional()
  @IsArray()
  @IsIn(API_KEY_SCOPES, { each: true })
  scopes?: ApiKeyScopeValue[] = DEFAULT_API_KEY_SCOPES;
}

export class UpdateApiKeyDto {
  @IsString()
  apiKeyId: string;

  @IsString()
  name: string;
}

export class RevokeApiKeyDto {
  @IsString()
  apiKeyId: string;
}

export class ApiScopeCheckDto {
  @IsOptional()
  @IsBoolean()
  adminView?: boolean;
}
