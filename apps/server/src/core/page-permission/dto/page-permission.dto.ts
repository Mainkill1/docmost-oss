import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  ValidateIf,
} from 'class-validator';

/** Page-scoped role wire values shared by the client contract. */
export const PAGE_ACCESS_ROLES = ['reader', 'writer'] as const;
export type PageAccessRole = (typeof PAGE_ACCESS_ROLES)[number];

/** Identifies the target page (internal UUID; slugId also resolves). */
export class PagePermissionPageIdDto {
  @IsString()
  @IsNotEmpty()
  pageId: string;
}

/** POST /pages/add-permission — grant a role to a batch of users and/or groups. */
export class AddPagePermissionDto extends PagePermissionPageIdDto {
  @IsIn(PAGE_ACCESS_ROLES)
  role: PageAccessRole;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  userIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  groupIds?: string[];
}

/** POST /pages/remove-permission — revoke access from a batch of users and/or groups. */
export class RemovePagePermissionDto extends PagePermissionPageIdDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  userIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  groupIds?: string[];
}

/** POST /pages/update-permission — re-role exactly one grantee (userId XOR groupId). */
export class UpdatePagePermissionDto extends PagePermissionPageIdDto {
  @IsIn(PAGE_ACCESS_ROLES)
  role: PageAccessRole;

  @ValidateIf((o) => !o.groupId)
  @IsUUID()
  userId?: string;

  @ValidateIf((o) => !o.userId)
  @IsUUID()
  groupId?: string;
}

/** POST /pages/permissions — cursor-paginated list of grantees. */
export class PagePermissionMembersDto extends PagePermissionPageIdDto {
  @IsOptional()
  @IsString()
  cursor?: string;
}
