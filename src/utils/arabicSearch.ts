export function normalizeArabicSearch(raw: string): string {
  return String(raw || '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}\s.-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripArabicDefiniteArticle(token: string): string {
  const t = normalizeArabicSearch(token);
  if (t.length >= 4 && t.startsWith('ال')) return t.slice(2);
  if (t.length >= 5 && t.startsWith('وال')) return t.slice(3);
  if (t.length >= 5 && t.startsWith('بال')) return t.slice(3);
  if (t.length >= 5 && t.startsWith('لل')) return t.slice(2);
  return t;
}

export function tokenizeArabicQuery(raw: string): string[] {
  const norm = normalizeArabicSearch(raw);
  if (!norm) return [];
  return norm.split(' ').filter((t) => t.length >= 1);
}

function tokenSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (b.includes(a) || a.includes(b)) return 0.88;
  if (a.length < 3 || b.length < 3) return 0;
  if (Math.abs(a.length - b.length) > 3) return 0;
  let hits = 0;
  const maxLen = Math.max(a.length, b.length);
  const minLen = Math.min(a.length, b.length);
  for (let i = 0; i < minLen; i++) {
    if (a[i] === b[i] || (i + 1 < b.length && a[i] === b[i + 1]) || (i > 0 && a[i] === b[i - 1])) {
      hits++;
    }
  }
  return hits / maxLen;
}

export function fuzzyWordMatch(token: string, word: string): boolean {
  const t = normalizeArabicSearch(token);
  const w = normalizeArabicSearch(word);
  if (!t || !w) return false;
  if (w.includes(t) || t.includes(w)) return true;
  const ts = stripArabicDefiniteArticle(t);
  const ws = stripArabicDefiniteArticle(w);
  if (ts.length >= 2 && (ws.includes(ts) || w.includes(ts))) return true;
  if (t.length >= 4 && w.length >= 4 && tokenSimilarity(t, w) >= 0.72) return true;
  if (ts.length >= 4 && ws.length >= 4 && tokenSimilarity(ts, ws) >= 0.72) return true;
  return false;
}

export function scoreArabicMatch(haystack: string, rawQuery: string): number {
  const qNorm = normalizeArabicSearch(rawQuery);
  if (!qNorm) return 100;
  const hNorm = normalizeArabicSearch(haystack);
  if (!hNorm) return 0;
  if (hNorm === qNorm) return 100;
  if (hNorm.includes(qNorm)) return 92;

  const tokens = tokenizeArabicQuery(rawQuery);
  if (tokens.length === 0) return 100;
  const words = hNorm.split(' ').filter(Boolean);

  let matched = 0;
  let scoreSum = 0;

  for (const tok of tokens) {
    const bare = stripArabicDefiniteArticle(tok);
    if (hNorm.includes(tok) || (bare.length >= 2 && hNorm.includes(bare))) {
      matched += 1;
      scoreSum += 1;
      continue;
    }
    let best = 0;
    for (const w of words) {
      const sim = Math.max(tokenSimilarity(tok, w), bare.length >= 3 ? tokenSimilarity(bare, stripArabicDefiniteArticle(w)) : 0);
      if (sim >= 0.7) best = Math.max(best, sim * 0.85);
    }
    if (best > 0) {
      matched += 1;
      scoreSum += best;
    }
  }

  if (matched === 0) return 0;
  if (tokens.length === 1) return Math.round(scoreSum * 85);
  if (matched === tokens.length) return Math.round(70 + (scoreSum / tokens.length) * 20);
  if (matched / tokens.length >= 0.5) return Math.round((scoreSum / tokens.length) * 55);
  return 0;
}

export function matchesArabicSearch(haystack: string, rawQuery: string): boolean {
  if (!normalizeArabicSearch(rawQuery)) return true;
  return scoreArabicMatch(haystack, rawQuery) >= 25;
}

const GOV_ALIASES: Record<string, string[]> = {
  صنعاء: ['صنعاء', 'امانه العاصمه', 'حده', 'السبعين', 'التحرير', 'شملان', 'مذبح'],
  حضرموت: ['حضرموت', 'المكلا', 'سيئون', 'تريم', 'الشحر'],
  عدن: ['عدن', 'كريتر', 'خورمكسر', 'المنصوره', 'الشيخ عثمان', 'المعلا'],
  تعز: ['تعز', 'الحوبان', 'التربه'],
  اب: ['اب', 'يريم', 'العدين', 'جبله'],
  الحديده: ['الحديده', 'باجل', 'زبيد'],
};

export function matchesGovernorate(locationText: string, govFilter: string): boolean {
  if (!govFilter || govFilter === 'all') return true;
  const gNorm = normalizeArabicSearch(govFilter);
  const locNorm = normalizeArabicSearch(locationText);
  if (!gNorm) return true;
  if (!locNorm) return false;
  if (locNorm.includes(gNorm)) return true;
  const aliases = GOV_ALIASES[gNorm];
  if (aliases && aliases.some((a) => locNorm.includes(a))) return true;
  return false;
}
