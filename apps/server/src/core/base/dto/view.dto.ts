import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';
import { BaseViewType, IBaseViewConfig } from '../base.types';

const VIEW_TYPES: BaseViewType[] = ['table', 'kanban', 'calendar'];

export class ListViewsDto {
  @IsString()
  pageId: string;
}

export class CreateViewDto {
  @IsString()
  pageId: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsIn(VIEW_TYPES)
  type?: BaseViewType;

  @IsOptional()
  @IsObject()
  config?: IBaseViewConfig;
}

export class UpdateViewDto {
  @IsString()
  viewId: string;

  @IsString()
  pageId: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsIn(VIEW_TYPES)
  type?: BaseViewType;

  /** Shallow patch merged over the stored config. */
  @IsOptional()
  @IsObject()
  config?: Partial<IBaseViewConfig>;

  @IsOptional()
  @IsString()
  position?: string;
}

export class DeleteViewDto {
  @IsString()
  viewId: string;

  @IsString()
  pageId: string;
}
