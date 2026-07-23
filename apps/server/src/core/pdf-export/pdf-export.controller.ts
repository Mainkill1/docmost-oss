import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { FastifyReply } from 'fastify';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PageAccessService } from '../page/page-access/page-access.service';
import { PdfExportService } from './pdf-export.service';
import {
  CreatePdfExportDto,
  PdfExportDownloadDto,
  PdfRenderDto,
} from './dto/pdf-export.dto';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';
import { getPageTitle } from '../../common/helpers';

@Controller('pdf-export')
export class PdfExportController {
  constructor(
    private readonly pdfExportService: PdfExportService,
    private readonly pageRepo: PageRepo,
    private readonly pageAccessService: PageAccessService,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  /**
   * Isolated render content for the headless capture view. Authenticated by the
   * short-lived render token in the body — NOT the session — because it is
   * loaded inside Gotenberg's browser. Returns `{ pageId, title, content }`.
   */
  @HttpCode(HttpStatus.OK)
  @Post('render')
  async render(@Body() dto: PdfRenderDto) {
    return this.pdfExportService.getRenderContent(dto.pageId, dto.token);
  }

  /**
   * Triggers an async, server-rendered export. Session-authenticated and
   * page-view-scoped: only a user who can view the page may export it. Returns
   * the file-task the client polls via `/file-tasks/info`.
   */
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('create')
  async create(
    @Body() dto: CreatePdfExportDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const page = await this.pageRepo.findById(dto.pageId);
    if (!page || page.deletedAt) {
      throw new NotFoundException('Page not found');
    }

    // Enforces space/page-permission visibility for this user.
    await this.pageAccessService.validateCanView(page, user);

    const fileTask = await this.pdfExportService.createExportTask({
      pageId: dto.pageId,
      options: dto.options,
      user,
      workspace,
    });

    this.auditService.log({
      event: AuditEvent.PAGE_EXPORTED,
      resourceType: AuditResource.PAGE,
      resourceId: page.id,
      spaceId: page.spaceId,
      metadata: {
        title: getPageTitle(page.title),
        format: 'pdf',
        fileTaskId: fileTask.id,
        spaceId: page.spaceId,
      },
    });

    return fileTask;
  }

  /**
   * Streams a finished export PDF. Authenticated by the single-purpose download
   * token in the query string so a plain browser navigation downloads the file
   * with the server-set attachment filename.
   */
  @Get('download')
  async download(
    @Query() dto: PdfExportDownloadDto,
    @Res() res: FastifyReply,
  ) {
    const { stream, fileName } = await this.pdfExportService.getDownloadFile(
      dto.token,
    );

    res.headers({
      'Content-Type': 'application/pdf',
      'Content-Disposition':
        'attachment; filename="' + encodeURIComponent(fileName) + '"',
    });

    res.send(stream);
  }
}
