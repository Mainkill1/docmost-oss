import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { AttachmentType } from '../attachment.constants';

export class AttachmentInfoDto {
  @IsNotEmpty()
  @IsUUID()
  attachmentId: string;
}

export class RemoveIconDto {
  @IsEnum(AttachmentType)
  @IsIn([
    AttachmentType.Avatar,
    AttachmentType.SpaceIcon,
    AttachmentType.WorkspaceIcon,
  ])
  @IsNotEmpty()
  type: AttachmentType;

  @IsOptional()
  @IsUUID()
  spaceId: string;
}

export class PageAttachmentsDto {
  @IsNotEmpty()
  @IsUUID()
  pageId: string;

  // undefined = all attachments on the page; null = only unfiled (root);
  // uuid = only attachments in that folder.
  @IsOptional()
  @IsUUID()
  folderId?: string | null;

  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class RenameAttachmentDto {
  @IsNotEmpty()
  @IsUUID()
  attachmentId: string;

  @IsNotEmpty()
  @IsString()
  fileName: string;
}

export class AttachmentActionDto {
  @IsNotEmpty()
  @IsUUID()
  attachmentId: string;
}

export class AttachmentLoggedActionDto extends AttachmentActionDto {
  @IsIn(['download', 'copy-link', 'permission-viewed'])
  @IsString()
  action: 'download' | 'copy-link' | 'permission-viewed';
}
