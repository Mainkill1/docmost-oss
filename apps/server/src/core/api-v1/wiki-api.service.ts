import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Page, Template } from '@docmost/db/types/entity.types';
import {
  htmlToJson,
  jsonToHtml,
  jsonToMarkdown,
  jsonToNode,
  jsonToText,
} from '../../collaboration/collaboration.util';
import { ContentFormat } from '../page/dto/create-page.dto';
import { getPageTitle } from '../../common/helpers';
import { markdownToHtml } from '@docmost/editor-ext';

@Injectable()
export class WikiApiService {
  private readonly logger = new Logger(WikiApiService.name);

  serializePage(page: Page, format: ContentFormat = 'markdown') {
    let content = page.content;
    if (page.content && format !== 'json') {
      content =
        format === 'html'
          ? jsonToHtml(page.content)
          : jsonToMarkdown(page.content);
    }

    return {
      id: page.id,
      slugId: page.slugId,
      title: getPageTitle(page.title),
      icon: page.icon,
      spaceId: page.spaceId,
      parentPageId: page.parentPageId,
      createdAt: page.createdAt,
      updatedAt: page.updatedAt,
      deletedAt: page.deletedAt,
      content,
      format,
      url: `/p/${page.slugId}`,
    };
  }

  serializeTemplate(template: Template, format: ContentFormat = 'markdown') {
    let content = template.content;
    if (template.content && format !== 'json') {
      content =
        format === 'html'
          ? jsonToHtml(template.content)
          : jsonToMarkdown(template.content);
    }

    return {
      id: template.id,
      title: template.title,
      description: template.description,
      icon: template.icon,
      spaceId: template.spaceId,
      workspaceId: template.workspaceId,
      creatorId: template.creatorId,
      lastUpdatedById: template.lastUpdatedById,
      createdAt: template.createdAt,
      updatedAt: template.updatedAt,
      content,
      format,
    };
  }

  async parseContent(
    content: string | object,
    format: ContentFormat = 'markdown',
  ): Promise<any> {
    let prosemirrorJson: any;

    switch (format) {
      case 'markdown': {
        if (typeof content !== 'string') {
          throw new BadRequestException('Markdown content must be a string');
        }
        const html = await markdownToHtml(content as string);
        prosemirrorJson = htmlToJson(html as string);
        break;
      }
      case 'html': {
        if (typeof content !== 'string') {
          throw new BadRequestException('HTML content must be a string');
        }
        prosemirrorJson = htmlToJson(content as string);
        break;
      }
      case 'json':
      default: {
        prosemirrorJson = content;
        break;
      }
    }

    try {
      jsonToNode(prosemirrorJson);
    } catch (err: any) {
      this.logger.warn(
        `Invalid v1 wiki content payload for ${format}: ${err?.message}`,
      );
      throw new BadRequestException('Invalid content format');
    }

    return prosemirrorJson;
  }

  textContent(content: unknown): string | null {
    if (!content || typeof content !== 'object') return null;
    return jsonToText(content as any);
  }
}
