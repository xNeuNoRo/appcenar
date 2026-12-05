import assert from 'node:assert/strict';
import { test } from 'vitest';
import sharp from 'sharp';
import {
  InvalidImageError,
  MAX_UPLOAD_BYTES,
  normalizeImage,
} from '../../src/infrastructure/storage/image.js';

test('normaliza una imagen real y limita dimensiones', async () => {
  const source = await sharp({
    create: { width: 1000, height: 750, channels: 3, background: '#20543d' },
  })
    .png()
    .toBuffer();
  const result = await normalizeImage(source);
  const metadata = await sharp(result).metadata();
  assert.equal(metadata.format, 'webp');
  assert.equal(metadata.width, 512);
  assert.equal(metadata.height, 384);
  assert.equal(metadata.exif, undefined);
});

test('rechaza contenido falso, SVG y archivos demasiado grandes', async () => {
  for (const data of [
    Buffer.from('not an image'),
    Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>'),
    Buffer.alloc(MAX_UPLOAD_BYTES + 1),
  ]) {
    await assert.rejects(normalizeImage(data), InvalidImageError);
  }
});
