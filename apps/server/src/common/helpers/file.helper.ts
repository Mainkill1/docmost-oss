import * as mime from 'mime-types';
import * as path from 'node:path';

export function getMimeType(filePath: string): string {
  const ext = path.extname(filePath);
  return mime.contentType(ext) || 'application/octet-stream';
}

export function getAttachmentContentDisposition(fileName: string): string {
  const fallback = (fileName || 'download')
    .replace(/[^\x20-\x7E]/g, '_')
    .replace(/["\\]/g, '_')
    .slice(0, 255) || 'download';
  const encoded = encodeURIComponent(fileName || fallback).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
