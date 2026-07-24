import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export type FileFolderScope = 'space' | 'page';

/**
 * `parentId` / `folderId` accept three states over the wire:
 *   - omitted (undefined) -> "not provided" (keep current on update; root on browse)
 *   - null                -> explicit scope root
 *   - uuid                -> that folder
 * `@IsOptional()` skips validation for both undefined and null, so an explicit
 * null is preserved and distinguishable from undefined in the service.
 */
export class ListFoldersDto {
  @IsNotEmpty()
  @IsUUID()
  spaceId: string;

  @IsOptional()
  @IsUUID()
  pageId?: string;

  @IsOptional()
  @IsUUID()
  parentId?: string | null;
}

export class CreateFolderDto {
  @IsNotEmpty()
  @IsUUID()
  spaceId: string;

  @IsOptional()
  @IsUUID()
  pageId?: string;

  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name: string;

  @IsIn(['space', 'page'])
  scope: FileFolderScope;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;
}

export class UpdateFolderDto {
  @IsNotEmpty()
  @IsUUID()
  folderId: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2147483647)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isArchived?: boolean;
}

export class DeleteFolderDto {
  @IsNotEmpty()
  @IsUUID()
  folderId: string;

  @IsOptional()
  @IsIn(['reparent', 'cascade'])
  strategy?: 'reparent' | 'cascade';
}

export class BrowserDto {
  @IsNotEmpty()
  @IsUUID()
  spaceId: string;

  @IsOptional()
  @IsUUID()
  pageId?: string;

  @IsOptional()
  @IsUUID()
  folderId?: string | null;
}

export class MoveFileDto {
  @IsNotEmpty()
  @IsUUID()
  attachmentId: string;

  @IsOptional()
  @IsUUID()
  folderId?: string | null;
}
