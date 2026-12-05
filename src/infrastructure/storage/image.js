import sharp from 'sharp';

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const IMAGE_CONTENT_TYPE = 'image/webp';

export class InvalidImageError extends Error {
  constructor() {
    super('Selecciona una imagen JPEG, PNG o WebP válida, de hasta 2 MB.');
    this.name = 'InvalidImageError';
  }
}

/**
 * Decodifica la imagen real, limita píxeles y elimina metadatos.
 * Se guarda una representación WebP pequeña, no el archivo original.
 *
 * @param {Buffer} input
 */
export async function normalizeImage(input) {
  if (!input.length || input.length > MAX_UPLOAD_BYTES) throw new InvalidImageError();

  try {
    const image = sharp(input, { limitInputPixels: 16_000_000, failOn: 'error' });
    const metadata = await image.metadata();
    if (
      !metadata.format ||
      !['jpeg', 'png', 'webp'].includes(metadata.format) ||
      (metadata.pages ?? 1) !== 1
    ) {
      throw new InvalidImageError();
    }

    return await image
      .autoOrient()
      .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw new InvalidImageError();
  }
}
