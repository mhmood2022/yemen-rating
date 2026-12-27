import JSZip from 'jszip';
import { supabase } from '../../lib/supabase';

export interface ZipImageIndex {
  files: Map<string, JSZip.JSZipObject>;
  uploadedUrls: Map<string, string>;
  totalImages: number;
}

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|svg)$/i;

function normalizeKey(name: string): string {
  return name.trim().toLowerCase().replace(/\\/g, '/');
}

export async function indexZipImages(zipFile: File): Promise<ZipImageIndex> {
  const zip = await JSZip.loadAsync(zipFile);
  const files = new Map<string, JSZip.JSZipObject>();
  let totalImages = 0;

  zip.forEach((relativePath, entry) => {
    if (entry.dir || relativePath.startsWith('__MACOSX')) return;
    if (!IMAGE_EXT_RE.test(relativePath)) return;
    totalImages += 1;
    const normFull = normalizeKey(relativePath);
    const baseName = normFull.split('/').pop() || normFull;
    const stem = baseName.replace(IMAGE_EXT_RE, '');
    files.set(normFull, entry);
    if (!files.has(baseName)) files.set(baseName, entry);
    if (!files.has(stem)) files.set(stem, entry);
  });

  return { files, uploadedUrls: new Map(), totalImages };
}

function guessMime(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  return 'image/jpeg';
}

export async function resolveImageRef(
  refValue: string,
  bucket: 'businesses' | 'market-media',
  jobId: string,
  zipIndex?: ZipImageIndex | null
): Promise<string | null> {
  const raw = String(refValue || '').trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (!zipIndex) return null;

  const key = normalizeKey(raw);
  const cached = zipIndex.uploadedUrls.get(`${bucket}:${key}`);
  if (cached) return cached;

  const entry = zipIndex.files.get(key) || zipIndex.files.get(key.split('/').pop() || key);
  if (!entry) return null;

  const blob = await entry.async('blob');
  const safeBase = (entry.name.split('/').pop() || 'image.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `bulk-import/${jobId}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${safeBase}`;

  let targetBucket: 'businesses' | 'market-media' = bucket;
  let { error } = await supabase.storage.from(targetBucket).upload(storagePath, blob, {
    contentType: guessMime(safeBase),
    upsert: false,
  });
  if (error && targetBucket !== 'market-media') {
    targetBucket = 'market-media';
    const retry = await supabase.storage.from(targetBucket).upload(storagePath, blob, {
      contentType: guessMime(safeBase),
      upsert: false,
    });
    error = retry.error;
  }
  if (error) throw new Error(`فشل رفع الصورة (${raw}): ${error.message}`);

  const { data } = supabase.storage.from(targetBucket).getPublicUrl(storagePath);
  const url = data?.publicUrl || null;
  if (url) zipIndex.uploadedUrls.set(`${bucket}:${key}`, url);
  return url;
}
