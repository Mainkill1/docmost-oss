import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class ListBasesDto {
  @IsString()
  spaceId: string;

  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class CreateBaseDto {
  /** AGPL base-embed calls with parentPageId; a base is created as a child page. */
  @IsOptional()
  @IsString()
  parentPageId?: string;

  @IsOptional()
  @IsString()
  spaceId?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  icon?: string;

  @IsOptional()
  @IsString()
  pageId?: string;

  @IsOptional()
  @IsIn(['kanban'])
  template?: 'kanban';
}

export class BasePageIdDto {
  @IsString()
  pageId: string;
}

export class UpdateBaseDto {
  @IsString()
  pageId: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  icon?: string;
}

export class ConvertBaseDto {
  @IsString()
  pageId: string;

  @IsOptional()
  @IsIn(['kanban'])
  template?: 'kanban';
}
