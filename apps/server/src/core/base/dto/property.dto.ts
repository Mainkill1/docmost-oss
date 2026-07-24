import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';
import { BasePropertyType } from '../base.types';

const PROPERTY_TYPES: BasePropertyType[] = [
  'text',
  'longText',
  'number',
  'select',
  'status',
  'multiSelect',
  'date',
  'person',
  'file',
  'page',
  'checkbox',
  'url',
  'email',
  'formula',
  'createdAt',
  'lastEditedAt',
  'lastEditedBy',
];

export class CreatePropertyDto {
  @IsString()
  pageId: string;

  @IsString()
  name: string;

  @IsIn(PROPERTY_TYPES)
  type: BasePropertyType;

  @IsOptional()
  @IsObject()
  typeOptions?: Record<string, any>;

  @IsOptional()
  @IsString()
  requestId?: string;
}

export class UpdatePropertyDto {
  @IsString()
  propertyId: string;

  @IsString()
  pageId: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsIn(PROPERTY_TYPES)
  type?: BasePropertyType;

  @IsOptional()
  @IsObject()
  typeOptions?: Record<string, any>;

  @IsOptional()
  @IsString()
  requestId?: string;
}

export class DeletePropertyDto {
  @IsString()
  propertyId: string;

  @IsString()
  pageId: string;

  @IsOptional()
  @IsString()
  requestId?: string;
}

export class ReorderPropertyDto {
  @IsString()
  propertyId: string;

  @IsString()
  pageId: string;

  @IsString()
  position: string;

  @IsOptional()
  @IsString()
  requestId?: string;
}
