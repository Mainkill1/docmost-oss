import {
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { FilterNode, IBaseSort } from '../base.types';

export class ListRowsDto {
  @IsString()
  pageId: string;

  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @IsOptional()
  @IsObject()
  filter?: FilterNode;

  @IsOptional()
  @IsArray()
  sorts?: IBaseSort[];
}

export class CreateRowDto {
  @IsString()
  pageId: string;

  @IsOptional()
  @IsObject()
  cells?: Record<string, any>;

  @IsOptional()
  @IsString()
  afterRowId?: string;

  @IsOptional()
  @IsString()
  position?: string;

  @IsOptional()
  @IsString()
  requestId?: string;
}

export class RowInfoDto {
  @IsString()
  rowId: string;

  @IsString()
  pageId: string;
}

export class UpdateRowDto {
  @IsString()
  rowId: string;

  @IsString()
  pageId: string;

  /** PATCH: a null value deletes the key (jsonb_set_many semantics). */
  @IsObject()
  cells: Record<string, any>;

  @IsOptional()
  @IsString()
  position?: string;

  @IsOptional()
  @IsString()
  requestId?: string;
}

export class DeleteRowDto {
  @IsString()
  rowId: string;

  @IsString()
  pageId: string;

  @IsOptional()
  @IsString()
  requestId?: string;
}

export class DeleteManyRowsDto {
  @IsString()
  pageId: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  rowIds: string[];

  @IsOptional()
  @IsString()
  requestId?: string;
}

export class ReorderRowDto {
  @IsString()
  rowId: string;

  @IsString()
  pageId: string;

  @IsString()
  position: string;

  @IsOptional()
  @IsString()
  requestId?: string;
}
