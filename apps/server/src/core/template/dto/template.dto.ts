import { IsOptional, IsString, IsUUID, ValidateIf } from 'class-validator';
import { PaginationOptions } from '@docmost/db/pagination/pagination-options';

export class ListTemplatesDto extends PaginationOptions {
  @IsOptional()
  @IsUUID()
  spaceId?: string;
}

export class TemplateIdDto {
  @IsUUID()
  templateId: string;
}

export class CreateTemplateDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  content?: unknown;

  @ValidateIf((o) => o.icon !== undefined && o.icon !== null)
  @IsString()
  icon?: string | null;

  @IsOptional()
  @IsUUID()
  spaceId?: string;
}

export class UpdateTemplateDto extends TemplateIdDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  content?: unknown;

  @ValidateIf((o) => o.icon !== undefined && o.icon !== null)
  @IsString()
  icon?: string | null;

  @ValidateIf((o) => o.spaceId !== undefined && o.spaceId !== null)
  @IsUUID()
  spaceId?: string | null;
}

export class UseTemplateDto extends TemplateIdDto {
  @IsUUID()
  spaceId: string;

  @IsOptional()
  @IsUUID()
  parentPageId?: string;
}
