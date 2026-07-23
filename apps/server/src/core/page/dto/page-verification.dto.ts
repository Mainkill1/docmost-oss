import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

import { PageIdDto } from './page.dto';
import { PaginationOptions } from '@docmost/db/pagination/pagination-options';

export const VERIFICATION_TYPES = ['expiring', 'qms'] as const;
export const VERIFICATION_MODES = ['period', 'fixed', 'indefinite'] as const;
export const VERIFICATION_PERIOD_UNITS = [
  'day',
  'week',
  'month',
  'year',
] as const;

export class CreateVerificationDto extends PageIdDto {
  @IsIn(VERIFICATION_TYPES)
  type: 'expiring' | 'qms';

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @IsUUID('all', { each: true })
  verifierIds: string[];

  @IsOptional()
  @IsIn(VERIFICATION_MODES)
  mode?: 'period' | 'fixed' | 'indefinite';

  @IsOptional()
  @IsInt()
  periodAmount?: number;

  @IsOptional()
  @IsIn(VERIFICATION_PERIOD_UNITS)
  periodUnit?: 'day' | 'week' | 'month' | 'year';

  @IsOptional()
  @IsDateString()
  fixedExpiresAt?: string;
}

export class UpdateVerificationDto extends PageIdDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @IsUUID('all', { each: true })
  verifierIds?: string[];

  @IsOptional()
  @IsIn(VERIFICATION_MODES)
  mode?: 'period' | 'fixed' | 'indefinite';

  @IsOptional()
  @IsInt()
  periodAmount?: number;

  @IsOptional()
  @IsIn(VERIFICATION_PERIOD_UNITS)
  periodUnit?: 'day' | 'week' | 'month' | 'year';

  @IsOptional()
  @IsDateString()
  fixedExpiresAt?: string;
}

export class RejectApprovalDto extends PageIdDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  comment?: string;
}

/**
 * Params for the tracked-pages list (`POST /pages/verifications`).
 * `cursor` / `beforeCursor` / `limit` / `query` come from PaginationOptions.
 * Space and type filters are part of the contract but not currently sent by
 * the settings screen.
 */
export class VerificationListDto extends PaginationOptions {
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  spaceIds?: string[];

  @IsOptional()
  @IsUUID()
  verifierId?: string;

  @IsOptional()
  @IsIn(VERIFICATION_TYPES)
  type?: 'expiring' | 'qms';
}
