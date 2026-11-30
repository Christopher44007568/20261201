/// <reference lib="webworker" />

import { sha256 } from '@noble/hashes/sha2.js';
import type { WorkerRequest, WorkerResponse } from './types';

const encoder = new TextEncoder();

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function readSample(file: File, sampleSize: number): Promise<string> {
  const size = Math.max(sampleSize, 1024);
  const segments: Array<{ offset: number; length: number }> = [];
  if (file.size <= size * 3) {
    segments.push({ offset: 0, length: file.size });
  } else {
    segments.push(
      { offset: 0, length: size },
      { offset: Math.floor((file.size - size) / 2), length: size },
      { offset: file.size - size, length: size },
    );
  }

  const hash = sha256.create();
  hash.update(encoder.encode(`sample-v1:${file.size}:${sampleSize}\n`));
  for (const segment of segments) {
    const buffer = await file.slice(segment.offset, segment.offset + segment.length).arrayBuffer();
    hash.update(encoder.encode(`${segment.offset}:${segment.length}\n`));
    hash.update(new Uint8Array(buffer));
  }
  return toHex(hash.digest());
}

async function readFull(file: File, bufferSize: number): Promise<string> {
  const chunkSize = Math.max(bufferSize, 64 * 1024);
  const hash = sha256.create();
  let offset = 0;
  while (offset < file.size) {
    const end = Math.min(offset + chunkSize, file.size);
    const buffer = await file.slice(offset, end).arrayBuffer();
    hash.update(new Uint8Array(buffer));
    offset = end;
  }
  const digest = toHex(hash.digest());
  return digest;
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  try {
    if (request.kind === 'sample') {
      const digest = await readSample(request.file, request.sampleSize);
      self.postMessage({
        id: request.id,
        ok: true,
        digest,
        bytesRead: Math.min(request.file.size, request.sampleSize * 3),
      } satisfies WorkerResponse);
    } else {
      const digest = await readFull(request.file, request.bufferSize);
      self.postMessage({
        id: request.id,
        ok: true,
        digest,
        bytesRead: request.file.size,
      } satisfies WorkerResponse);
    }
  } catch (error) {
    self.postMessage({
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    } satisfies WorkerResponse);
  }
};
