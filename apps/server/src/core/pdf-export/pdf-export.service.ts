import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Readable } from 'stream';
import { fetch, FormData } from 'undici';
import { v7 as uuid7 } from 'uuid';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { UserRepo } from '@docmost/db/repos/user/user.repo';
import { FileTask, User, Workspace } from '@docmost/db/types/entity.types';
import { StorageService } from '../../integrations/storage/storage.service';
import { EnvironmentService } from '../../integrations/environment/environment.service';
import { DomainService } from '../../integrations/environment/domain.service';
import { TokenService } from '../auth/services/token.service';
import { JwtType } from '../auth/dto/jwt-payload';
import { QueueJob, QueueName } from '../../integrations/queue/constants';
import {
  FileTaskStatus,
  FileTaskType,
  getFileTaskFolderPath,
} from '../../integrations/import/utils/file.utils';
import { getPageTitle, sanitizeFileName } from '../../common/helpers';
import { PdfExportOptionsDto } from './dto/pdf-export.dto';

/** How long a finished export PDF is retained before cleanup removes it. */
const EXPORT_RETENTION_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class PdfExportService {
  private readonly logger = new Logger(PdfExportService.name);

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly storageService: StorageService,
    private readonly environmentService: EnvironmentService,
    private readonly domainService: DomainService,
    private readonly tokenService: TokenService,
    private readonly pageRepo: PageRepo,
    private readonly userRepo: UserRepo,
    @InjectQueue(QueueName.FILE_TASK_QUEUE)
    private readonly fileTaskQueue: Queue,
  ) {}

  /* ------------------------------------------------------------------ */
  /* Render endpoint — token-authenticated page content                 */
  /* ------------------------------------------------------------------ */

  /**
   * Resolves the title + body of a page for the isolated `/pdf-render` view.
   * Authenticated purely by the short-lived render token (JwtType.PDF_RENDER)
   * minted for this exact page — no session is involved, since this runs inside
   * the headless capture browser.
   */
  async getRenderContent(pageId: string, token: string) {
    let payload: { pageId: string; workspaceId: string };
    try {
      payload = await this.tokenService.verifyJwt(token, JwtType.PDF_RENDER);
    } catch {
      throw new UnauthorizedException('Invalid or expired render token');
    }

    if (payload.pageId !== pageId) {
      throw new UnauthorizedException('Render token does not match page');
    }

    const page = await this.pageRepo.findById(pageId, { includeContent: true });
    if (!page || page.deletedAt) {
      throw new NotFoundException('Page not found');
    }
    if (page.workspaceId !== payload.workspaceId) {
      throw new UnauthorizedException('Render token workspace mismatch');
    }

    return {
      pageId: page.id,
      title: getPageTitle(page.title),
      content: page.content,
    };
  }

  /* ------------------------------------------------------------------ */
  /* Create endpoint — enqueue an async export                          */
  /* ------------------------------------------------------------------ */

  /**
   * Creates a file-task and enqueues the PDF export job. The caller
   * (controller) is responsible for verifying the user may view the page.
   * The returned task's id is what the client polls via `/file-tasks/info`.
   */
  async createExportTask(opts: {
    pageId: string;
    options?: PdfExportOptionsDto;
    user: User;
    workspace: Workspace;
  }): Promise<FileTask> {
    const { pageId, options, user, workspace } = opts;

    const page = await this.pageRepo.findById(pageId);
    if (!page || page.deletedAt) {
      throw new NotFoundException('Page not found');
    }

    const fileTaskId = uuid7();
    const fileName =
      sanitizeFileName(getPageTitle(page.title), { preserveSpaces: true }) +
      '.pdf';
    // Storage key is fixed up-front so the worker knows exactly where to upload
    // and the download route knows exactly where to read.
    const filePath = `${getFileTaskFolderPath(
      FileTaskType.Export,
      workspace.id,
    )}/${fileTaskId}/${fileName}`;

    const metadata = {
      scope: options?.scope ?? 'page',
      theme: options?.theme ?? 'report',
      pageSize: options?.pageSize ?? 'a4',
      coverPage: options?.coverPage ?? true,
      footerStamp: options?.footerStamp ?? true,
    };

    const fileTask = await this.db
      .insertInto('fileTasks')
      .values({
        id: fileTaskId,
        type: FileTaskType.Export,
        source: 'pdf',
        status: FileTaskStatus.Processing,
        fileName,
        filePath,
        fileExt: 'pdf',
        pageId: page.id,
        metadata,
        creatorId: user.id,
        spaceId: page.spaceId,
        workspaceId: workspace.id,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    await this.fileTaskQueue.add(QueueJob.PDF_EXPORT_TASK, {
      fileTaskId,
    });

    return fileTask;
  }

  /* ------------------------------------------------------------------ */
  /* Worker — render via Gotenberg and store                            */
  /* ------------------------------------------------------------------ */

  /**
   * Runs on the file-task queue (via FileTaskProcessor). Renders the page to a
   * real PDF through Gotenberg's Chromium module and stores it, then marks the
   * task successful. Any throw here is caught by the processor, which marks the
   * task failed with the reason.
   */
  async generateAndStorePdf(fileTaskId: string): Promise<void> {
    const fileTask = await this.db
      .selectFrom('fileTasks')
      .selectAll()
      .where('id', '=', fileTaskId)
      .executeTakeFirst();

    if (!fileTask) {
      this.logger.warn(`Export file task ${fileTaskId} not found`);
      return;
    }
    if (fileTask.status === FileTaskStatus.Success) {
      return;
    }
    if (!fileTask.pageId) {
      throw new BadRequestException('Export task has no page');
    }

    const gotenbergUrl = this.environmentService.getGotenbergUrl();
    if (!gotenbergUrl) {
      throw new InternalServerErrorException(
        'GOTENBERG_URL is not configured; server-side PDF export is unavailable',
      );
    }

    const page = await this.pageRepo.findById(fileTask.pageId);
    if (!page || page.deletedAt) {
      throw new NotFoundException('Page not found');
    }

    const creator = fileTask.creatorId
      ? await this.userRepo.findById(fileTask.creatorId, fileTask.workspaceId)
      : null;
    if (!creator) {
      throw new UnauthorizedException('Export creator not found');
    }

    const metadata = (fileTask.metadata ?? {}) as {
      theme?: string;
      pageSize?: string;
    };
    const theme = metadata.theme ?? 'report';
    const size = metadata.pageSize ?? 'a4';

    // Page-scoped render token (authenticates the /pdf-export/render fetch).
    const renderToken = await this.tokenService.generatePdfRenderToken(
      page.id,
      page.workspaceId,
    );

    // Sessionless access token so subresources (images/attachments/code assets)
    // load inside the headless browser and appear in the captured PDF.
    const subresourceToken =
      await this.tokenService.generatePdfExportSubresourceToken(creator);

    const renderUrl = await this.buildRenderUrl({
      workspaceId: page.workspaceId,
      pageId: page.id,
      token: renderToken,
      theme,
      size,
    });

    const pdf = await this.convertUrlToPdf({
      gotenbergUrl,
      renderUrl,
      subresourceToken,
    });

    await this.storageService.upload(fileTask.filePath, pdf);

    await this.db
      .updateTable('fileTasks')
      .set({
        status: FileTaskStatus.Success,
        fileSize: pdf.length,
        errorMessage: null,
        updatedAt: new Date(),
      })
      .where('id', '=', fileTaskId)
      .execute();

    this.logger.debug(
      `Stored export PDF for task ${fileTaskId} (${pdf.length} bytes)`,
    );
  }

  /**
   * Builds the absolute URL of the app's own isolated render view that the
   * headless browser loads. Uses the workspace's public URL so a co-located
   * Gotenberg container reaches the app the same way a real browser would.
   */
  private async buildRenderUrl(opts: {
    workspaceId: string;
    pageId: string;
    token: string;
    theme: string;
    size: string;
  }): Promise<string> {
    const workspace = await this.db
      .selectFrom('workspaces')
      .select('hostname')
      .where('id', '=', opts.workspaceId)
      .executeTakeFirst();

    // PDF_RENDER_BASE_URL lets the internal render origin differ from the public
    // APP_URL — needed when Gotenberg reaches the app on an internal network host
    // (compose/k8s) or behind a reverse proxy. Falls back to the public URL.
    const origin =
      process.env.PDF_RENDER_BASE_URL?.replace(/\/$/, '') ||
      this.domainService.getUrl(workspace?.hostname);
    const basePath = this.environmentService.getAppBasePath();
    const query = new URLSearchParams({
      token: opts.token,
      theme: opts.theme,
      size: opts.size,
    });
    return `${origin}${basePath}/pdf-render/${opts.pageId}?${query.toString()}`;
  }

  /**
   * POSTs a multipart request to Gotenberg's Chromium URL-conversion route and
   * returns the PDF bytes. `emulatedMediaType=print` + `preferCssPageSize` make
   * the render view's themed `@page`/`@media print` rules drive the output, and
   * `waitForExpression` holds the capture until the page content has mounted.
   */
  private async convertUrlToPdf(opts: {
    gotenbergUrl: string;
    renderUrl: string;
    subresourceToken: string;
  }): Promise<Buffer> {
    const endpoint = `${opts.gotenbergUrl.replace(
      /\/+$/,
      '',
    )}/forms/chromium/convert/url`;

    const form = new FormData();
    form.append('url', opts.renderUrl);
    // Authenticate every subresource request the browser makes as the exporter.
    form.append(
      'extraHttpHeaders',
      JSON.stringify({ Cookie: `authToken=${opts.subresourceToken}` }),
    );
    form.append('emulatedMediaType', 'print');
    form.append('preferCssPageSize', 'true');
    form.append('printBackground', 'true');
    // Wait until the render view has fetched + mounted the page body.
    form.append(
      'waitForExpression',
      "document.querySelector('.pdf-render-surface') !== null",
    );

    let response;
    try {
      response = await fetch(endpoint, { method: 'POST', body: form });
    } catch (err) {
      throw new InternalServerErrorException(
        `Failed to reach Gotenberg at ${endpoint}: ${(err as Error).message}`,
      );
    }

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new InternalServerErrorException(
        `Gotenberg render failed (${response.status}): ${body.slice(0, 500)}`,
      );
    }

    return Buffer.from(await response.arrayBuffer());
  }

  /* ------------------------------------------------------------------ */
  /* Download endpoint — stream the stored PDF                          */
  /* ------------------------------------------------------------------ */

  /**
   * Verifies the download token and returns a readable stream + filename for a
   * finished export. Authenticated by the single-purpose download token, so a
   * plain browser navigation (no session header) can fetch the file.
   */
  async getDownloadFile(
    token: string,
  ): Promise<{ stream: Readable; fileName: string }> {
    let payload: { fileTaskId: string; workspaceId: string };
    try {
      payload = await this.tokenService.verifyJwt(
        token,
        JwtType.PDF_EXPORT_DOWNLOAD,
      );
    } catch {
      throw new UnauthorizedException('Invalid or expired download token');
    }

    const fileTask = await this.db
      .selectFrom('fileTasks')
      .selectAll()
      .where('id', '=', payload.fileTaskId)
      .executeTakeFirst();

    if (!fileTask || fileTask.workspaceId !== payload.workspaceId) {
      throw new NotFoundException('Export not found');
    }
    if (fileTask.status !== FileTaskStatus.Success) {
      throw new BadRequestException('Export is not ready');
    }

    const exists = await this.storageService.exists(fileTask.filePath);
    if (!exists) {
      throw new NotFoundException('Export file no longer available');
    }

    const stream = await this.storageService.readStream(fileTask.filePath);
    return { stream, fileName: fileTask.fileName };
  }

  /* ------------------------------------------------------------------ */
  /* Cleanup — invoked by the PDF_EXPORT_CLEANUP job                     */
  /* ------------------------------------------------------------------ */

  /**
   * Removes stored export PDFs (and their file-task rows) older than the
   * retention window. Best-effort: a failed storage delete is logged, not
   * fatal, so one bad object cannot block the sweep.
   */
  async cleanupExpiredExports(): Promise<void> {
    const cutoff = new Date(Date.now() - EXPORT_RETENTION_MS);

    const expired = await this.db
      .selectFrom('fileTasks')
      .selectAll()
      .where('type', '=', FileTaskType.Export)
      .where('createdAt', '<', cutoff)
      .execute();

    for (const task of expired) {
      try {
        if (task.filePath && (await this.storageService.exists(task.filePath))) {
          await this.storageService.delete(task.filePath);
        }
      } catch (err) {
        this.logger.error(
          `Failed to delete expired export ${task.id}: ${(err as Error).message}`,
        );
      }
      await this.db
        .deleteFrom('fileTasks')
        .where('id', '=', task.id)
        .execute();
    }

    if (expired.length) {
      this.logger.debug(`Cleaned up ${expired.length} expired export(s)`);
    }
  }
}
