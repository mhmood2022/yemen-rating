import { supabase } from '../lib/supabase';

export interface HelpFaqItem {
  q: string;
  a: string;
}

export interface HelpArticleRecord {
  id: string;
  slug: string;
  category: string;
  title: string;
  summary: string;
  content: string;
  faq_items: HelpFaqItem[];
  sort_order: number;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

function normalizeArticle(r: any): HelpArticleRecord {
  let faqs: HelpFaqItem[] = [];
  try {
    if (Array.isArray(r.faq_items)) faqs = r.faq_items;
    else if (typeof r.faq_items === 'string') faqs = JSON.parse(r.faq_items);
  } catch {}
  return { ...r, faq_items: faqs };
}

export async function getPublishedHelpArticles(): Promise<{ articles: HelpArticleRecord[]; tableMissing: boolean }> {
  const { data, error } = await supabase
    .from('help_articles')
    .select('*')
    .eq('is_published', true)
    .order('sort_order', { ascending: true });

  if (error) {
    const missing = error.code === 'PGRST205' || String(error.message || '').includes('help_articles');
    return { articles: [], tableMissing: missing };
  }
  return { articles: (data || []).map(normalizeArticle), tableMissing: false };
}

export async function adminGetAllHelpArticles(): Promise<{ articles: HelpArticleRecord[]; tableMissing: boolean }> {
  const { data, error } = await supabase
    .from('help_articles')
    .select('*')
    .order('sort_order', { ascending: true });

  if (error) {
    const missing = error.code === 'PGRST205' || String(error.message || '').includes('help_articles');
    return { articles: [], tableMissing: missing };
  }
  return { articles: (data || []).map(normalizeArticle), tableMissing: false };
}

export async function adminUpsertHelpArticle(article: Partial<HelpArticleRecord> & {
  slug: string;
  category: string;
  title: string;
  content: string;
}): Promise<{ ok: boolean; error?: string }> {
  const payload = {
    slug: article.slug.trim(),
    category: article.category.trim(),
    title: article.title.trim(),
    summary: String(article.summary || '').trim(),
    content: article.content.trim(),
    faq_items: article.faq_items || [],
    sort_order: Number(article.sort_order || 0),
    is_published: article.is_published !== false,
    updated_at: new Date().toISOString(),
  };

  const { error } = article.id
    ? await supabase.from('help_articles').update(payload).eq('id', article.id)
    : await supabase.from('help_articles').insert(payload);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function adminDeleteHelpArticle(id: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase.from('help_articles').delete().eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
