import React, { useState, useEffect, useMemo } from 'react';
import { FolderTree, Search, Plus, Trash2, Tag, X, Check, Loader2, Edit3, Eye, EyeOff } from 'lucide-react';
import { supabase } from '../../../lib/supabase';

interface DBCategory {
  id: string;
  name: string;
  slug: string;
  icon?: string;
  sort_order?: number;
  parent_id?: string | null;
  category_level?: string | null;
  is_active?: boolean;
  description?: string | null;
  type?: string | null;
  created_at?: string;
}

export const CategoriesManager: React.FC = () => {
  const [categories, setCategories] = useState<DBCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<DBCategory | null>(null);
  const [saving, setSaving] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatSlug, setNewCatSlug] = useState('');
  const [newParentId, setNewParentId] = useState<string>('');
  const [newLevel, setNewLevel] = useState<'main' | 'sub'>('sub');
  const [newSortOrder, setNewSortOrder] = useState<number>(10);
  const [newIsActive, setNewIsActive] = useState<boolean>(true);
  const [newDescription, setNewDescription] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadCategories = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });
      if (error) throw error;
      setCategories(data || []);
    } catch (err) {
      console.error('Error fetching categories:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCategories();
  }, []);

  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const openCreateModal = () => {
    setEditingCat(null);
    setNewCatName('');
    setNewCatSlug('');
    setNewParentId('');
    setNewLevel('sub');
    setNewSortOrder(10);
    setNewIsActive(true);
    setNewDescription('');
    setErrorMessage(null);
    setIsModalOpen(true);
  };

  const openEditModal = (cat: DBCategory) => {
    setEditingCat(cat);
    setNewCatName(cat.name || '');
    setNewCatSlug(cat.slug || '');
    setNewParentId(cat.parent_id || '');
    setNewLevel((cat.category_level as 'main' | 'sub') || (cat.parent_id ? 'sub' : 'main'));
    setNewSortOrder(Number(cat.sort_order ?? 10));
    setNewIsActive(cat.is_active !== false);
    setNewDescription(cat.description || '');
    setErrorMessage(null);
    setIsModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) {
      setErrorMessage('يرجى كتابة اسم التصنيف بالعربية');
      return;
    }

    const slug =
      newCatSlug.trim() ||
      newCatName
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '-');

    setSaving(true);
    setErrorMessage(null);

    try {
      const payload: Record<string, any> = {
        name: newCatName.trim(),
        slug,
        parent_id: newParentId || null,
        category_level: newLevel,
        sort_order: Number(newSortOrder) || 0,
        is_active: newIsActive,
        description: newDescription.trim() || null,
      };

      if (editingCat) {
        const { error } = await supabase
          .from('categories')
          .update(payload)
          .eq('id', editingCat.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('categories').insert([
          {
            ...payload,
            icon: 'Tag',
            type: 'entity',
          },
        ]);
        if (error) throw error;
      }

      setIsModalOpen(false);
      await loadCategories();
    } catch (err: any) {
      setErrorMessage(err?.message || 'تعذر حفظ التصنيف، يرجى المحاولة لاحقاً');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (cat: DBCategory) => {
    try {
      const next = !(cat.is_active !== false);
      const { error } = await supabase
        .from('categories')
        .update({ is_active: next })
        .eq('id', cat.id);
      if (error) throw error;
      setCategories((prev) => prev.map((c) => (c.id === cat.id ? { ...c, is_active: next } : c)));
    } catch (err: any) {
      alert('تعذر تغيير حالة التصنيف: ' + (err?.message || ''));
    }
  };

  const handleDeleteCategory = async (cat: DBCategory) => {
    if (!window.confirm(`هل أنت متأكد من حذف التصنيف "${cat.name}"؟`)) return;
    try {
      const { error } = await supabase.from('categories').delete().eq('id', cat.id);
      if (error) throw error;
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
    } catch (err: any) {
      alert('تعذر حذف التصنيف: ' + (err?.message || 'قد يكون مرتبطاً بمنشآت حالية'));
    }
  };

  const filtered = categories.filter(
    (c) =>
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.slug.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div dir="rtl" className="p-4 sm:p-6 lg:p-8 space-y-6 font-['Cairo',sans-serif] text-white">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-[#2F3336]">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
            <FolderTree className="text-[#E5B800]" /> إدارة التصنيفات والتخصصات الرسمية
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            أضف أو عدّل تخصصات المصانع والورش وبقية المنشآت مباشرة دون تعديل برمجي (مرتبطة تلقائياً بالأدلة).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-2 rounded-xl bg-[#161D2B] border border-[#2F3336] text-xs font-mono font-bold text-[#E5B800]">
            {categories.length} تصنيف
          </span>
          <button
            onClick={openCreateModal}
            className="px-4 py-2 bg-[#E5B800] hover:bg-[#e6b200] text-black font-black text-xs rounded-xl flex items-center gap-1.5 transition shadow-md"
          >
            <Plus size={16} /> إضافة تصنيف / تخصص
          </button>
        </div>
      </div>

      <div className="bg-[#0B0F17] p-3.5 rounded-2xl border border-[#2F3336] flex items-center gap-3">
        <Search size={16} className="text-gray-400" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="ابحث باسم التصنيف أو المعرف (slug)..."
          className="w-full bg-transparent text-xs text-white placeholder-gray-500 outline-none"
        />
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-gray-400">جاري جلب التصنيفات من Supabase...</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((cat) => {
            const parent = cat.parent_id ? catById.get(cat.parent_id) : null;
            const active = cat.is_active !== false;
            return (
              <div
                key={cat.id}
                className={`bg-[#0B0F17] border rounded-2xl p-3.5 flex items-center justify-between gap-2 transition-colors shadow-sm ${
                  active ? 'border-[#2F3336] hover:border-[#E5B800]/40' : 'border-rose-500/30 opacity-75'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#161D2B] flex items-center justify-center text-[#E5B800] shrink-0">
                    <Tag size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h4 className="font-bold text-white text-xs truncate">{cat.name}</h4>
                      {!active && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 text-[9px] font-bold">
                          مخفي
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-gray-400 font-mono block truncate">{cat.slug}</span>
                    {parent && (
                      <span className="text-[10px] text-[#E5B800]/90 block truncate">ضمن: {parent.name}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => handleToggleActive(cat)}
                    title={active ? 'إخفاء التصنيف' : 'تفعيل التصنيف'}
                    className="p-1.5 text-zinc-400 hover:text-[#E5B800] transition"
                  >
                    {active ? <Eye size={14} /> : <EyeOff size={14} />}
                  </button>
                  <button
                    onClick={() => openEditModal(cat)}
                    title="تعديل التصنيف"
                    className="p-1.5 text-zinc-400 hover:text-white transition"
                  >
                    <Edit3 size={14} />
                  </button>
                  <button
                    onClick={() => handleDeleteCategory(cat)}
                    title="حذف التصنيف"
                    className="p-1.5 text-zinc-500 hover:text-red-400 transition"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="w-full max-w-md bg-[#000000] border border-[#2F3336] rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#2F3336]">
              <h3 className="font-black text-sm text-white">
                {editingCat ? `تعديل التصنيف: ${editingCat.name}` : 'إضافة تصنيف أو تخصص جديد'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            {errorMessage && (
              <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-xs">
                {errorMessage}
              </div>
            )}

            <form onSubmit={handleSaveCategory} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="text-gray-300 font-bold">اسم التصنيف / التخصص (بالعربية) *</label>
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="مثال: مصانع مواد البناء، ورش صيانة الأجهزة..."
                  className="w-full p-2.5 bg-[#161D2B] border border-[#2F3336] rounded-xl text-white outline-none focus:border-[#E5B800]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-gray-300 font-bold">المعرف الرابطي بالإنجليزية (Slug)</label>
                <input
                  type="text"
                  value={newCatSlug}
                  onChange={(e) => setNewCatSlug(e.target.value)}
                  placeholder="لتخصصات المصانع: factories-building | للورش: workshops-appliances"
                  className="w-full p-2.5 bg-[#161D2B] border border-[#2F3336] rounded-xl text-white outline-none font-mono text-[11px] focus:border-[#E5B800]"
                />
                <p className="text-[10px] text-gray-400">
                  ابدأ بـ <code className="text-[#E5B800]">factories-</code> للمصانع أو{' '}
                  <code className="text-[#E5B800]">workshops-</code> للورش ليظهر تلقائياً في الدليل.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-gray-300 font-bold">التصنيف الأب (اختياري)</label>
                  <select
                    value={newParentId}
                    onChange={(e) => setNewParentId(e.target.value)}
                    className="w-full p-2.5 bg-[#161D2B] border border-[#2F3336] rounded-xl text-white outline-none focus:border-[#E5B800]"
                  >
                    <option value="">تصنيف رئيسي مستقل</option>
                    {categories
                      .filter((c) => c.id !== editingCat?.id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.slug})
                        </option>
                      ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-gray-300 font-bold">المستوى والترتيب</label>
                  <div className="flex gap-1.5">
                    <select
                      value={newLevel}
                      onChange={(e) => setNewLevel(e.target.value as 'main' | 'sub')}
                      className="flex-1 p-2.5 bg-[#161D2B] border border-[#2F3336] rounded-xl text-white outline-none"
                    >
                      <option value="sub">فرعي</option>
                      <option value="main">رئيسي</option>
                    </select>
                    <input
                      type="number"
                      value={newSortOrder}
                      onChange={(e) => setNewSortOrder(Number(e.target.value))}
                      className="w-16 p-2.5 bg-[#161D2B] border border-[#2F3336] rounded-xl text-white text-center outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-gray-300 font-bold">وصف مختصر (اختياري)</label>
                <input
                  type="text"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="وصف التخصص..."
                  className="w-full p-2.5 bg-[#161D2B] border border-[#2F3336] rounded-xl text-white outline-none focus:border-[#E5B800]"
                />
              </div>

              <label className="flex items-center gap-2 text-gray-300 font-bold cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={newIsActive}
                  onChange={(e) => setNewIsActive(e.target.checked)}
                  className="accent-[#E5B800]"
                />
                <span>التصنيف مفعّل وظاهر في الأدلة</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#2F3336]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[#161D2B] text-gray-300 font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#E5B800] hover:bg-[#e6b200] text-black font-black flex items-center gap-1.5"
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  <span>{saving ? 'جاري الحفظ...' : 'حفظ'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
