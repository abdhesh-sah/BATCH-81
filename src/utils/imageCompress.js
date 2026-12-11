// Client-side image validation, resizing, and WebP/JPEG compression before storage.

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
export const ALLOWED_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif';
export const MAX_RAW_BYTES = 20 * 1024 * 1024; // 20 MB raw guard
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB max uploaded file size (matches Supabase 'batch-photos' limit)

export function validateImageFile(file) {
  if (!file) throw new Error('Please choose an image file.');
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('Only JPG, PNG, WebP, or GIF images are supported.');
  }
  if (file.size <= 0) {
    throw new Error('Selected image file is empty.');
  }
  if (file.size > MAX_RAW_BYTES) {
    throw new Error(`Image is too large (max ${formatBytes(MAX_RAW_BYTES)} before compression).`);
  }
  return file;
}

export function assertUploadSize(blobOrBytes, maxBytes = MAX_UPLOAD_BYTES) {
  const size = typeof blobOrBytes === 'number' ? blobOrBytes : (blobOrBytes?.size ?? 0);
  if (size <= 0) throw new Error('Processed image is empty.');
  if (size > maxBytes) {
    throw new Error(`Image is ${formatBytes(size)}, which exceeds the ${formatBytes(maxBytes)} upload size limit.`);
  }
  return size;
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read compressed image.'));
    reader.readAsDataURL(blob);
  });
}

function loadImageEl(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Invalid or corrupted image file.')); };
    img.src = url;
  });
}

function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), mime, quality));
}

export async function compressImage(file, { maxDim = 1600, quality = 0.84, maxUploadBytes = MAX_UPLOAD_BYTES } = {}) {
  validateImageFile(file);

  // Keep small animated GIFs intact if within both 2 MB and upload limit
  if (file.type === 'image/gif' && file.size <= Math.min(2 * 1024 * 1024, maxUploadBytes)) {
    const dataUrl = await blobToDataUrl(file);
    return { blob: file, dataUrl, width: 0, height: 0, sizeBytes: file.size, mimeType: 'image/gif', ext: 'gif' };
  }

  const img = await loadImageEl(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH, 1));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, width, height);

  const encode = async (q) => {
    let mimeType = 'image/webp';
    let ext = 'webp';
    let out = await canvasToBlob(canvas, mimeType, q);
    if (!out || out.type !== 'image/webp') {
      mimeType = 'image/jpeg';
      ext = 'jpg';
      out = await canvasToBlob(canvas, mimeType, q);
    }
    return { blob: out, mimeType, ext };
  };

  let { blob, mimeType, ext } = await encode(quality);
  if (!blob) throw new Error('Could not process image in this browser.');

  // Step down quality if the first pass still exceeds the Supabase upload size limit
  for (const fallbackQuality of [0.72, 0.58, 0.45]) {
    if (blob.size <= maxUploadBytes) break;
    if (fallbackQuality >= quality) continue;
    const retry = await encode(fallbackQuality);
    if (retry.blob) {
      blob = retry.blob;
      mimeType = retry.mimeType;
      ext = retry.ext;
    }
  }

  assertUploadSize(blob, maxUploadBytes);

  const dataUrl = await blobToDataUrl(blob);
  return { blob, dataUrl, width, height, sizeBytes: blob.size, mimeType, ext };
}

export function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
