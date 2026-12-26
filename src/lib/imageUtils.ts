// ضغط الصورة داخل المتصفح قبل الرفع (أقصى عرض 1200 بكسل، WebP)
export const compressImage = (file: File, maxW = 1200, quality = 0.8): Promise<Blob> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxW / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      URL.revokeObjectURL(url);
      if (!ctx) return reject(new Error('canvas'));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/webp', quality);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('img'));
    };
    img.src = url;
  });


// ضغط الصورة مع توليد نسخة مصغرة خفيفة لقوائم الجوال
export const compressImageWithThumb = async (
  file: File,
  fullMaxW = 960,
  thumbMaxW = 420
): Promise<{ fullBlob: Blob; thumbBlob: Blob }> => {
  const [fullBlob, thumbBlob] = await Promise.all([
    compressImage(file, fullMaxW, 0.78),
    compressImage(file, thumbMaxW, 0.74),
  ]);
  return { fullBlob, thumbBlob };
};

// إزالة خلفية الصور البسيطة/الموحدة داخل المتصفح (خفيف ومتوافق مع الهواتف الضعيفة)
export const removeImageBackgroundPreview = (
  file: File,
  maxW = 1000
): Promise<{ ok: boolean; blob?: Blob; previewUrl?: string; reason?: string }> =>
  new Promise((resolve) => {
    const img = new Image();
    const srcUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const scale = Math.min(1, maxW / Math.max(1, img.width));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        URL.revokeObjectURL(srcUrl);
        if (!ctx) return resolve({ ok: false, reason: 'canvas_unavailable' });

        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        // أخذ عينة من زوايا وحواف الصورة لتقدير لون الخلفية
        const samples: Array<[number, number, number]> = [];
        const addSample = (x: number, y: number) => {
          const idx = (y * w + x) * 4;
          samples.push([data[idx], data[idx + 1], data[idx + 2]]);
        };
        for (let x = 0; x < w; x += Math.max(1, Math.floor(w / 12))) {
          addSample(x, 0);
          addSample(x, h - 1);
        }
        for (let y = 0; y < h; y += Math.max(1, Math.floor(h / 12))) {
          addSample(0, y);
          addSample(w - 1, y);
        }
        const avgR = samples.reduce((s, p) => s + p[0], 0) / samples.length;
        const avgG = samples.reduce((s, p) => s + p[1], 0) / samples.length;
        const avgB = samples.reduce((s, p) => s + p[2], 0) / samples.length;

        const colorDist = (idx: number) => {
          const dr = data[idx] - avgR;
          const dg = data[idx + 1] - avgG;
          const db = data[idx + 2] - avgB;
          return Math.sqrt(dr * dr + dg * dg + db * db);
        };

        // التحقق أن الحواف متجانسة فعلاً (خلفية مناسبة للتفريغ)
        const edgeMatches = samples.filter(([r, g, b]) => {
          const d = Math.sqrt((r - avgR) ** 2 + (g - avgG) ** 2 + (b - avgB) ** 2);
          return d < 55;
        }).length;
        if (edgeMatches / samples.length < 0.55) {
          return resolve({ ok: false, reason: 'complex_background' });
        }

        const total = w * h;
        const visited = new Uint8Array(total);
        const queue = new Int32Array(total);
        let qHead = 0;
        let qTail = 0;
        const hardThreshold = 42;
        const softThreshold = 68;

        const pushIfBg = (x: number, y: number) => {
          if (x < 0 || y < 0 || x >= w || y >= h) return;
          const pos = y * w + x;
          if (visited[pos]) return;
          const idx = pos * 4;
          if (colorDist(idx) <= softThreshold) {
            visited[pos] = 1;
            queue[qTail++] = pos;
          }
        };

        for (let x = 0; x < w; x++) {
          pushIfBg(x, 0);
          pushIfBg(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          pushIfBg(0, y);
          pushIfBg(w - 1, y);
        }

        let removedCount = 0;
        while (qHead < qTail) {
          const pos = queue[qHead++];
          const idx = pos * 4;
          const dist = colorDist(idx);
          if (dist <= hardThreshold) {
            data[idx + 3] = 0;
            removedCount++;
          } else {
            const alphaFactor = (dist - hardThreshold) / (softThreshold - hardThreshold);
            data[idx + 3] = Math.round(data[idx + 3] * Math.min(1, Math.max(0, alphaFactor)));
          }
          const x = pos % w;
          const y = (pos - x) / w;
          pushIfBg(x + 1, y);
          pushIfBg(x - 1, y);
          pushIfBg(x, y + 1);
          pushIfBg(x, y - 1);
        }

        const ratio = removedCount / total;
        if (ratio < 0.03 || ratio > 0.94) {
          return resolve({ ok: false, reason: 'unsuitable_ratio' });
        }

        ctx.putImageData(imgData, 0, 0);
        canvas.toBlob((blob) => {
          if (!blob) return resolve({ ok: false, reason: 'blob_failed' });
          resolve({ ok: true, blob, previewUrl: URL.createObjectURL(blob) });
        }, 'image/png');
      } catch {
        resolve({ ok: false, reason: 'processing_error' });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(srcUrl);
      resolve({ ok: false, reason: 'load_error' });
    };
    img.src = srcUrl;
  });
