import {
  IsInt,
  IsIn,
  Max,
  MaxLength,
  IsOptional,
  Matches,
  Min,
  IsString,
  IsUUID,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ContentFormat } from '../../page/dto/create-page.dto';
import { ContentOperation } from '../../page/dto/update-page.dto';

export class V1ListPagesQuery {
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @IsString()
  beforeCursor?: string;

  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsUUID()
  parentPageId?: string;
}

export class V1PageFormatQuery {
  @IsOptional()
  @Transform(({ value }) => value?.toLowerCase() ?? 'markdown')
  @IsIn(['json', 'markdown', 'html'])
  format?: ContentFormat = 'markdown';
}

export class V1ListTemplatesQuery {
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @IsString()
  beforeCursor?: string;

  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsUUID()
  spaceId?: string;
}

export class V1TemplateFormatQuery extends V1PageFormatQuery {}

export class V1CreatePageDto {
  @IsUUID()
  spaceId: string;

  @IsOptional()
  @IsUUID()
  parentPageId?: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  content?: string | object;

  @ValidateIf((o) => o.content !== undefined)
  @Transform(({ value }) => value?.toLowerCase() ?? 'markdown')
  @IsIn(['json', 'markdown', 'html'])
  format?: ContentFormat = 'markdown';
}

export class V1CreateTemplateDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @ValidateIf((o) => o.icon !== null)
  @IsString()
  icon?: string | null;

  @IsOptional()
  @IsUUID()
  spaceId?: string;

  @IsOptional()
  content?: string | object;

  @ValidateIf((o) => o.content !== undefined)
  @Transform(({ value }) => value?.toLowerCase() ?? 'markdown')
  @IsIn(['json', 'markdown', 'html'])
  format?: ContentFormat = 'markdown';
}

export class V1UpdateTemplateDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @ValidateIf((o) => o.icon !== null)
  @IsString()
  icon?: string | null;

  @ValidateIf((o) => o.spaceId !== undefined && o.spaceId !== null)
  @IsUUID()
  spaceId?: string | null;

  @IsOptional()
  content?: string | object;

  @ValidateIf((o) => o.content !== undefined)
  @Transform(({ value }) => value?.toLowerCase() ?? 'markdown')
  @IsIn(['json', 'markdown', 'html'])
  format?: ContentFormat = 'markdown';
}

export class V1UseTemplateDto {
  @IsUUID()
  spaceId: string;

  @IsOptional()
  @IsUUID()
  parentPageId?: string;

  @IsOptional()
  @IsString()
  title?: string;
}

export class V1CreateSpaceDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @Matches(/^[a-z0-9][a-z0-9-]{0,62}$/)
  slug: string;
}

export class V1UpdatePageDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  content?: string | object;

  @ValidateIf((o) => o.content !== undefined)
  @Transform(({ value }) => value?.toLowerCase() ?? 'markdown')
  @IsIn(['json', 'markdown', 'html'])
  format?: ContentFormat = 'markdown';

  @ValidateIf((o) => o.content !== undefined)
  @Transform(({ value }) => value?.toLowerCase() ?? 'replace')
  @IsIn(['append', 'prepend', 'replace'])
  operation?: ContentOperation = 'replace';
}

export class V1SearchDto {
  @IsString()
  @MaxLength(200)
  query: string;

  @IsOptional()
  @IsUUID()
  spaceId?: string;

  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(0)
  @Max(10000)
  offset?: number;
}

export class V1UpdateAttachmentDto {
  @IsString()
  fileName: string;
}
