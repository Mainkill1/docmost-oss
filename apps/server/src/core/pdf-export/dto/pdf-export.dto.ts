import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';

/**
 * Body for `POST /pdf-export/render`.
 *
 * This endpoint is loaded by the isolated `/pdf-render/:pageId` view running
 * inside the headless (Gotenberg/Chromium) browser. It is authenticated solely
 * by the short-lived render token — NOT the session — so the token is required.
 */
export class PdfRenderDto {
  @IsNotEmpty()
  @IsUUID()
  pageId: string;

  @IsNotEmpty()
  @IsString()
  token: string;
}

/**
 * The user-tunable export options the client sends. Mirrors the client's
 * `IPdfExportOptions`. Only `theme`/`pageSize` currently influence the
 * server-rendered output (they are forwarded to the render view as query
 * params); the rest are persisted with the task for parity/forwards-compat.
 */
export class PdfExportOptionsDto {
  @IsOptional()
  @IsIn(['page', 'subtree', 'space'])
  scope?: string;

  @IsOptional()
  @IsIn(['compact', 'report', 'handbook'])
  theme?: string;

  @IsOptional()
  @IsIn(['a4', 'letter'])
  pageSize?: string;

  @IsOptional()
  @IsBoolean()
  coverPage?: boolean;

  @IsOptional()
  @IsBoolean()
  footerStamp?: boolean;
}

/**
 * Body for `POST /pdf-export/create` — triggers the async, server-rendered
 * export. Returns the file-task the client then polls via `/file-tasks/info`.
 */
export class CreatePdfExportDto {
  @IsNotEmpty()
  @IsUUID()
  pageId: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => PdfExportOptionsDto)
  options?: PdfExportOptionsDto;
}

/**
 * Query for `GET /pdf-export/download` — streams the finished PDF. Authenticated
 * by the single-purpose, longer-lived download token (distinct from the render
 * token) so a plain browser navigation downloads the file.
 */
export class PdfExportDownloadDto {
  @IsNotEmpty()
  @IsString()
  token: string;
}
