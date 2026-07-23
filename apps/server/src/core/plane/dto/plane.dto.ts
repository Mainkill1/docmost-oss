import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
} from 'class-validator';

export class ResolvePlaneReferenceDto {
  @IsUrl({ protocols: ['http', 'https'], require_tld: false })
  url: string;
}

export class SearchPlaneReferencesDto {
  @IsString()
  @IsNotEmpty()
  query: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(25)
  limit?: number;

  @IsOptional()
  @IsIn(['workspace', 'project', 'issue', 'cycle', 'module', 'page', 'view', 'all'])
  type?:
    | 'workspace'
    | 'project'
    | 'issue'
    | 'cycle'
    | 'module'
    | 'page'
    | 'view'
    | 'all';
}

export class LaunchPlaneEmbedDto {
  @IsString()
  @IsNotEmpty()
  token: string;
}

export class PlaneIdentityLifecycleDto {
  @IsString()
  @IsNotEmpty()
  token: string;
}

export class PlaneUnifiedSearchDto {
  @IsString()
  @IsNotEmpty()
  token: string;

  @IsString()
  @IsNotEmpty()
  query: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class PlanePageFilesDto {
  @IsString()
  @IsNotEmpty()
  token: string;

  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsString()
  typeGroup?: string;
}

export class PlanePageFileActionDto {
  @IsString()
  @IsNotEmpty()
  token: string;
}

export class PlanePageFileRenameDto extends PlanePageFileActionDto {
  @IsString()
  @IsNotEmpty()
  fileName: string;
}
