import type { FileKind } from './types.js';

const MIME_BY_EXTENSION: Record<string, string> = {
  bmp: 'image/bmp',
  csv: 'text/csv',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  gif: 'image/gif',
  gz: 'application/gzip',
  htm: 'text/html',
  html: 'text/html',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  json: 'application/json',
  md: 'text/markdown',
  mp3: 'audio/mpeg',
  mp4: 'video/mp4',
  odp: 'application/vnd.oasis.opendocument.presentation',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odt: 'application/vnd.oasis.opendocument.text',
  pdf: 'application/pdf',
  png: 'image/png',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  rar: 'application/vnd.rar',
  rtf: 'application/rtf',
  svg: 'image/svg+xml',
  tar: 'application/x-tar',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  txt: 'text/plain',
  wav: 'audio/wav',
  webp: 'image/webp',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xml: 'application/xml',
  zip: 'application/zip',
  '7z': 'application/x-7z-compressed',
};

const KIND_BY_EXTENSION: Record<string, FileKind> = {
  bmp: 'image', gif: 'image', jpeg: 'image', jpg: 'image', png: 'image',
  svg: 'image', tif: 'image', tiff: 'image', webp: 'image',
  csv: 'document', doc: 'document', docx: 'document', odp: 'document',
  ods: 'document', odt: 'document', pdf: 'document', ppt: 'document',
  pptx: 'document', rtf: 'document', xls: 'document', xlsx: 'document',
  htm: 'text', html: 'text', json: 'text', md: 'text', txt: 'text', xml: 'text',
  gz: 'archive', rar: 'archive', tar: 'archive', zip: 'archive', '7z': 'archive',
  mp3: 'audio', wav: 'audio', mp4: 'video',
};

export const FILE_KIND_LABELS: Record<FileKind, string> = {
  image: '图像',
  document: '文档',
  text: '文本',
  archive: '压缩包',
  audio: '音频',
  video: '视频',
  other: '其他',
};

export function extensionOf(name: string): string {
  const index = name.lastIndexOf('.');
  if (index <= 0 || index === name.length - 1) return '';
  return name.slice(index + 1).toLowerCase();
}

export function kindOf(extension: string): FileKind {
  return KIND_BY_EXTENSION[extension.toLowerCase()] ?? 'other';
}

export function mimeTypeOf(file: File, extension: string): string {
  return file.type || MIME_BY_EXTENSION[extension.toLowerCase()] || 'application/octet-stream';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}
