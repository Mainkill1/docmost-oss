import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import {
  LaunchPlaneEmbedDto,
  PlaneIdentityLifecycleDto,
  PlanePageFileActionDto,
  PlanePageFileRenameDto,
  PlanePageFilesDto,
  PlaneUnifiedSearchDto,
  ResolvePlaneReferenceDto,
  SearchPlaneReferencesDto,
} from './dto/plane.dto';
import { PlaneService } from './plane.service';
import { Public } from '../../common/decorators/public.decorator';
import { FastifyReply, FastifyRequest } from 'fastify';
import { EnvironmentService } from '../../integrations/environment/environment.service';
import { SkipTransform } from '../../common/decorators/skip-transform.decorator';
import { FileInterceptor } from '../../common/interceptors/file.interceptor';
import { StorageService } from '../../integrations/storage/storage.service';
import {
  getAttachmentContentDisposition,
  getMimeType,
} from '../../common/helpers';

@UseGuards(JwtAuthGuard)
@Controller('plane')
export class PlaneController {
  constructor(
    private readonly planeService: PlaneService,
    private readonly environmentService: EnvironmentService,
    private readonly storageService: StorageService,
  ) {}

  @Post('resolve')
  resolve(@Body() dto: ResolvePlaneReferenceDto) {
    return this.planeService.resolveUrl(dto.url);
  }

  @Post('search')
  search(@Body() dto: SearchPlaneReferencesDto) {
    return this.planeService.search(dto);
  }

  @Public()
  @SkipTransform()
  @Get('embed/launch')
  async launchEmbed(
    @Query() dto: LaunchPlaneEmbedDto,
    @Req() req: FastifyRequest,
    @Res({ passthrough: false }) res: FastifyReply,
  ) {
    const { authToken, redirectPath } = await this.planeService.launchEmbeddedWiki(
      dto.token,
      (req.raw as any).workspace,
    );

    res.setCookie('authToken', authToken, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      expires: this.environmentService.getCookieExpiresIn(),
      secure: this.environmentService.isHttps(),
    });

    return res.status(302).redirect(redirectPath);
  }

  @Public()
  @Post('identity/lifecycle')
  lifecycle(
    @Body() dto: PlaneIdentityLifecycleDto,
    @Req() req: FastifyRequest,
  ) {
    return this.planeService.applyIdentityLifecycle(
      dto.token,
      (req.raw as any).workspace,
    );
  }

  @Public()
  @Post('unified-search')
  unifiedSearch(
    @Body() dto: PlaneUnifiedSearchDto,
    @Req() req: FastifyRequest,
  ) {
    return this.planeService.unifiedSearch(
      dto.token,
      (req.raw as any).workspace,
      dto.query,
      dto.limit,
    );
  }

  @Public()
  @Post('files/page/list')
  pageFiles(@Body() dto: PlanePageFilesDto, @Req() req: FastifyRequest) {
    return this.planeService.listPageFiles(
      dto.token,
      (req.raw as any).workspace,
      {
        cursor: dto.cursor,
        limit: dto.limit,
        q: dto.q,
        typeGroup: dto.typeGroup,
      },
    );
  }

  @Public()
  @Post('files/page/upload')
  @UseInterceptors(FileInterceptor)
  async uploadPageFile(@Req() req: any, @Res() res: FastifyReply) {
    const file = await req.file({
      limits: { fields: 8, files: 1 },
    });
    const token = this.multipartFieldValue(file?.fields?.token);
    const uploaded = await this.planeService.uploadPageFile({
      token,
      workspace: (req.raw as any).workspace,
      file,
    });
    return res.send(uploaded);
  }

  @Public()
  @Post('files/:fileId/rename')
  renamePageFile(
    @Param('fileId') fileId: string,
    @Body() dto: PlanePageFileRenameDto,
    @Req() req: FastifyRequest,
  ) {
    return this.planeService.renamePageFile({
      token: dto.token,
      workspace: (req.raw as any).workspace,
      attachmentId: fileId,
      fileName: dto.fileName,
    });
  }

  @Public()
  @Post('files/:fileId/delete')
  async deletePageFile(
    @Param('fileId') fileId: string,
    @Body() dto: PlanePageFileActionDto,
    @Req() req: FastifyRequest,
  ) {
    await this.planeService.deletePageFile({
      token: dto.token,
      workspace: (req.raw as any).workspace,
      attachmentId: fileId,
    });
    return { deleted: true };
  }

  @Public()
  @SkipTransform()
  @Get('files/:fileId/download')
  async downloadPageFile(
    @Param('fileId') fileId: string,
    @Query('token') token: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: false }) res: FastifyReply,
  ) {
    const attachment = await this.planeService.getPageFileForDownload({
      token,
      workspace: (req.raw as any).workspace,
      attachmentId: fileId,
    });

    try {
      const fileStream = await this.storageService.readStream(
        attachment.filePath,
      );
      res.headers({
        'Content-Type':
          attachment.mimeType || getMimeType(attachment.fileExt),
        'Content-Disposition': getAttachmentContentDisposition(
          attachment.fileName,
        ),
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      });
      if (attachment.fileSize) {
        res.header('Content-Length', Number(attachment.fileSize));
      }
      return res.send(fileStream);
    } catch {
      throw new NotFoundException('File not found');
    }
  }

  private multipartFieldValue(field: any): string | undefined {
    if (Array.isArray(field)) {
      return this.multipartFieldValue(field[0]);
    }
    if (typeof field === 'string') return field;
    if (Buffer.isBuffer(field)) return field.toString('utf8');
    if (field?.value !== undefined) return String(field.value);
    return undefined;
  }
}
