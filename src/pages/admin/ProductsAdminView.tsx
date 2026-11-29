import React, { useEffect, useState } from 'react';
import { Eye, Plus, Search, Upload, X } from 'lucide-react';
import { apiRequest, formatVND } from '../../lib/api.ts';
import { Category, Ingredient, Product } from '../../types.ts';
import { useApp } from '../../context/AppContext.tsx';
import { FoodImage } from '../../components/FoodImage.tsx';

interface PaginatedProducts {
  items: Product[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export const ProductsAdminView: React.FC = () => {
  const { notify, askConfirm } = useApp();
  const [data, setData] = useState<PaginatedProducts>({
    items: [],
    total: 0,
    page: 1,
    pageSize: 5,
    totalPages: 1,
  });
  const [categories, setCategories] = useState<Category[]>([]);
  const [ingredientsList, setIngredientsList] = useState<Ingredient[]>([]);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  // Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [viewing, setViewing] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    name: '',
    categoryId: '',
    basePrice: '30000',
    priceMedium: '40000',
    priceLarge: '50000',
    discountPercent: '0',
    prepTimeMinutes: '15',
    shortDescription: '',
    description: '',
    imageUrl: '',
    isActive: true,
    isFeatured: false,
  });

  // Ingredient BOM recipe modal state
  const [recipeProduct, setRecipeProduct] = useState<Product | null>(null);
  const [recipeRows, setRecipeRows] = useState<{ ingredientId: number; quantityRequired: number }[]>([]);
  const [recipeSaving, setRecipeSaving] = useState(false);

  const loadList = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({ page: String(page), pageSize: '5' });
      if (search.trim()) params.set('search', search.trim());
      if (categoryId) params.set('categoryId', categoryId);
      const res = await apiRequest<PaginatedProducts>(`/api/admin/products?${params.toString()}`);
      setData(res);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải danh sách món ăn.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    apiRequest<Category[]>('/api/admin/categories').then(setCategories).catch(() => {});
    apiRequest<Ingredient[]>('/api/admin/ingredients').then(setIngredientsList).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(loadList, 120);
    return () => clearTimeout(t);
  }, [page, search, categoryId]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      name: '',
      categoryId: String(categories[0]?.id || ''),
      basePrice: '30000',
      priceMedium: '40000',
      priceLarge: '50000',
      discountPercent: '0',
      prepTimeMinutes: '15',
      shortDescription: '',
      description: '',
      imageUrl: '',
      isActive: true,
      isFeatured: false,
    });
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    const szSmall = p.sizes.find((s) => s.sizeName === 'Nhỏ')?.price ?? p.basePrice;
    const szMed = p.sizes.find((s) => s.sizeName === 'Vừa')?.price ?? p.basePrice + 10000;
    const szLarge = p.sizes.find((s) => s.sizeName === 'Lớn')?.price ?? p.basePrice + 20000;
    setForm({
      name: p.name,
      categoryId: String(p.categoryId),
      basePrice: String(szSmall),
      priceMedium: String(szMed),
      priceLarge: String(szLarge),
      discountPercent: String(p.discountPercent || 0),
      prepTimeMinutes: String(p.prepTimeMinutes || 15),
      shortDescription: p.shortDescription || '',
      description: p.description || '',
      imageUrl: p.imageUrl || '',
      isActive: p.isActive,
      isFeatured: p.isFeatured,
    });
    setModalOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        setUploading(true);
        const res = await apiRequest<{ imageUrl: string }>('/api/admin/upload', {
          method: 'POST',
          body: JSON.stringify({ dataUrl: reader.result }),
        });
        setForm((f) => ({ ...f, imageUrl: res.imageUrl }));
        notify('Đã tải ảnh món ăn lên thành công.');
      } catch (err: unknown) {
        notify(err instanceof Error ? err.message : 'Tải ảnh thất bại.', 'error');
      } finally {
        setUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const base = Number(form.basePrice);
    const payload = {
      name: form.name.trim(),
      categoryId: Number(form.categoryId),
      basePrice: base,
      discountPercent: Number(form.discountPercent) || 0,
      prepTimeMinutes: Number(form.prepTimeMinutes) || 15,
      shortDescription: form.shortDescription.trim(),
      description: form.description.trim() || form.shortDescription.trim(),
      imageUrl: form.imageUrl.trim(),
      isActive: form.isActive,
      isFeatured: form.isFeatured,
      sizes: [
        { sizeName: 'Nhỏ', price: base, isDefault: true },
        { sizeName: 'Vừa', price: Number(form.priceMedium) || base + 10000, isDefault: false },
        { sizeName: 'Lớn', price: Number(form.priceLarge) || base + 20000, isDefault: false },
      ],
    };

    try {
      setSaving(true);
      if (editing) {
        await apiRequest(`/api/admin/products/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('Đã cập nhật thông tin món ăn.');
      } else {
        await apiRequest('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Đã thêm món ăn mới thành công.');
      }
      setModalOpen(false);
      await loadList();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Lưu món ăn thất bại.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (p: Product) => {
    askConfirm({
      title: 'Xóa món ăn',
      message: `Bạn có chắc chắn muốn xóa món "${p.name}" khỏi thực đơn?`,
      confirmLabel: 'Xóa món ăn',
      danger: true,
      onConfirm: async () => {
        await apiRequest(`/api/admin/products/${p.id}`, { method: 'DELETE' });
        notify(`Đã xóa món "${p.name}".`);
        if (data.items.length === 1 && page > 1) {
          setPage((prev) => Math.max(1, prev - 1));
        } else {
          await loadList();
        }
      },
    });
  };

  const handleSaveRecipe = async () => {
    if (!recipeProduct) return;
    try {
      setRecipeSaving(true);
      const deduped = new Map<number, number>();
      for (const row of recipeRows) {
        if (row.ingredientId > 0 && Number.isFinite(row.quantityRequired) && row.quantityRequired > 0) {
          deduped.set(row.ingredientId, row.quantityRequired);
        }
      }
      await apiRequest(`/api/admin/products/${recipeProduct.id}/ingredients`, {
        method: 'PUT',
        body: JSON.stringify({
          items: Array.from(deduped.entries()).map(([ingredientId, quantityRequired]) => ({
            ingredientId,
            quantityRequired,
          })),
        }),
      });
      notify('Đã lưu định mức nguyên liệu cho món ăn.');
      setRecipeProduct(null);
      await loadList();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Lưu định mức nguyên liệu thất bại.', 'error');
    } finally {
      setRecipeSaving(false);
    }
  };

  return (
    <div>
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-base font-bold text-[#111111]">Quản lý món ăn</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm tên món..."
              className="rounded-full border border-neutral-300 pl-8 pr-3 py-1.5 text-xs focus:border-[#111111] focus:outline-none w-48"
            />
          </div>
          <select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
            className="rounded-full border border-neutral-300 px-3 py-1.5 text-xs bg-white focus:border-[#111111] focus:outline-none"
          >
            <option value="">Tất cả danh mục</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Data Table (Exact Demo Image 4 styling) */}
      <div className="mt-4 rounded-2xl border border-neutral-200 overflow-x-auto bg-white">
        <table className="w-full text-left border-collapse min-w-[920px]">
          <thead>
            <tr className="border-b border-neutral-200 text-xs font-bold text-[#111111]">
              <th className="py-3.5 px-4 w-12">ID</th>
              <th className="py-3.5 px-3 w-16">Ảnh</th>
              <th className="py-3.5 px-3 w-36">Tên món ăn</th>
              <th className="py-3.5 px-3 w-24">Danh mục</th>
              <th className="py-3.5 px-3 w-24">Giá</th>
              <th className="py-3.5 px-3 w-16">Giảm</th>
              <th className="py-3.5 px-3 w-20">Thời gian</th>
              <th className="py-3.5 px-3">Mô tả ngắn</th>
              <th className="py-3.5 px-3 w-28">Trạng thái</th>
              <th className="py-3.5 px-4 w-44 text-right">Hành động</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 text-xs text-neutral-800">
            {loading ? (
              <tr>
                <td colSpan={10} className="py-10 text-center text-neutral-400">
                  Đang tải danh sách món ăn...
                </td>
              </tr>
            ) : data.items.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-10 text-center text-neutral-500">
                  Chưa có món ăn nào phù hợp bộ lọc.
                </td>
              </tr>
            ) : (
              data.items.map((p) => (
                <tr key={p.id} className="hover:bg-neutral-50/70 transition-colors">
                  <td className="py-3 px-4 font-semibold tabular-nums">{p.id}</td>
                  <td className="py-3 px-3">
                    <FoodImage src={p.imageUrl} alt={p.name} className="w-12 h-12 rounded-xl" />
                  </td>
                  <td className="py-3 px-3 font-semibold text-[#111111]">
                    <div>{p.name}</div>
                    {p.isFeatured && <span className="text-[11px] text-[#E60023] font-medium">Nổi bật</span>}
                  </td>
                  <td className="py-3 px-3 text-neutral-600">{p.categoryName}</td>
                  <td className="py-3 px-3 font-medium tabular-nums">{formatVND(p.basePrice)}</td>
                  <td className="py-3 px-3 tabular-nums">{p.discountPercent}%</td>
                  <td className="py-3 px-3 tabular-nums">{p.prepTimeMinutes} phút</td>
                  <td className="py-3 px-3 text-neutral-600 max-w-xs">
                    <p className="line-clamp-2 leading-relaxed">{p.shortDescription}</p>
                  </td>
                  <td className="py-3 px-3">
                    <span className={p.isActive ? 'text-emerald-700 font-semibold' : 'text-neutral-400 font-medium'}>
                      {p.isActive ? 'Đang bán' : 'Ngừng bán'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setViewing(p)}
                        title="Xem chi tiết"
                        className="rounded-lg border border-neutral-300 bg-white p-1.5 text-neutral-600 hover:border-[#111111] cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRecipeProduct(p);
                          setRecipeRows(
                            (p.recipe ?? []).map((r) => ({
                              ingredientId: r.ingredientId,
                              quantityRequired: r.quantityRequired,
                            }))
                          );
                        }}
                        className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-medium text-neutral-700 hover:border-[#111111] cursor-pointer"
                      >
                        Định mức
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="rounded-lg border border-neutral-400 bg-white px-3 py-1 text-xs font-medium text-[#111111] hover:bg-neutral-50 cursor-pointer"
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p)}
                        className="rounded-lg bg-[#E60023] hover:bg-[#C8001E] px-3 py-1 text-xs font-semibold text-white cursor-pointer"
                      >
                        Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Bottom Bar: + Thêm món ăn left, Pagination right (Exact Demo Image 4!) */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-full border border-neutral-400 bg-white px-4 py-1.5 text-xs font-semibold text-[#111111] hover:bg-neutral-50 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Thêm món ăn</span>
        </button>

        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-neutral-700 tabular-nums">
            {data.page} | {data.totalPages}
          </span>
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="text-neutral-600 hover:text-[#111111] disabled:text-neutral-300 cursor-pointer"
          >
            Trước
          </button>
          <div className="flex items-center gap-1">
            {Array.from({ length: data.totalPages }).map((_, i) => {
              const num = i + 1;
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => setPage(num)}
                  className={`w-7 h-7 rounded-lg font-semibold tabular-nums cursor-pointer ${
                    num === page ? 'bg-[#111111] text-white' : 'text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  {num}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={page >= data.totalPages}
            onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
            className="text-neutral-700 hover:text-[#111111] disabled:text-neutral-300 font-medium cursor-pointer"
          >
            Sau
          </button>
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl border border-neutral-200 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
              <h2 className="text-base font-bold text-[#111111]">
                {editing ? `Chỉnh sửa món: ${editing.name}` : 'Thêm món ăn mới'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-neutral-500 hover:text-black cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Tên món ăn *</label>
                <input
                  required
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Danh mục *</label>
                <select
                  required
                  value={form.categoryId}
                  onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Giá cơ bản / Cỡ Nhỏ (VNĐ) *</label>
                <input
                  required
                  min={1000}
                  type="number"
                  value={form.basePrice}
                  onChange={(e) => setForm((f) => ({ ...f, basePrice: e.target.value }))}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Giá cỡ Vừa (VNĐ)</label>
                <input
                  min={1000}
                  type="number"
                  value={form.priceMedium}
                  onChange={(e) => setForm((f) => ({ ...f, priceMedium: e.target.value }))}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Giá cỡ Lớn (VNĐ)</label>
                <input
                  min={1000}
                  type="number"
                  value={form.priceLarge}
                  onChange={(e) => setForm((f) => ({ ...f, priceLarge: e.target.value }))}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Giảm giá (%)</label>
                  <input
                    min={0}
                    max={90}
                    type="number"
                    value={form.discountPercent}
                    onChange={(e) => setForm((f) => ({ ...f, discountPercent: e.target.value }))}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Chuẩn bị (phút)</label>
                  <input
                    min={1}
                    type="number"
                    value={form.prepTimeMinutes}
                    onChange={(e) => setForm((f) => ({ ...f, prepTimeMinutes: e.target.value }))}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Hình ảnh món ăn</label>
                <div className="flex items-center gap-3">
                  <FoodImage src={form.imageUrl} alt={form.name || 'Preview'} className="w-16 h-16 rounded-xl shrink-0" />
                  <div className="flex-1 space-y-2">
                    <input
                      type="text"
                      value={form.imageUrl}
                      onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))}
                      placeholder="Đường dẫn ảnh hoặc tải tệp từ máy"
                      className="w-full rounded-xl border border-neutral-300 px-3 py-1.5 text-xs"
                    />
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploading ? 'Đang tải lên...' : 'Tải ảnh từ máy tính'}</span>
                      <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                    </label>
                  </div>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Mô tả ngắn</label>
                <input
                  type="text"
                  value={form.shortDescription}
                  onChange={(e) => setForm((f) => ({ ...f, shortDescription: e.target.value }))}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Mô tả chi tiết</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center gap-6 pt-1">
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                    className="accent-[#111111]"
                  />
                  Đang kinh doanh
                </label>
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm((f) => ({ ...f, isFeatured: e.target.checked }))}
                    className="accent-[#111111]"
                  />
                  Đánh dấu món ăn nổi bật
                </label>
              </div>

              <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#111111] hover:bg-neutral-800 px-5 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Thêm món ăn'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product Detail Preview Modal */}
      {viewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-neutral-200">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
              <h3 className="text-base font-bold">Chi tiết món ăn #{viewing.id}</h3>
              <button type="button" onClick={() => setViewing(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 flex gap-4">
              <FoodImage src={viewing.imageUrl} alt={viewing.name} className="w-28 h-28 rounded-xl shrink-0" />
              <div className="text-sm space-y-1">
                <div className="font-bold text-base">{viewing.name}</div>
                <div className="text-xs text-neutral-500">
                  Danh mục: {viewing.categoryName} · Thời gian: {viewing.prepTimeMinutes} phút · Đã bán: {viewing.soldCount}
                </div>
                <div className="text-xs text-neutral-600 pt-1">{viewing.description}</div>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-neutral-100 text-xs space-y-1">
              <div className="font-bold text-neutral-700">Bảng giá kích cỡ:</div>
              <div className="flex flex-wrap gap-3">
                {viewing.sizes.map((s) => (
                  <span key={s.sizeName} className="tabular-nums text-neutral-700">
                    {s.sizeName}: <strong>{formatVND(s.price)}</strong>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Ingredient BOM Recipe Modal */}
      {recipeProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-neutral-200">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
              <h3 className="text-base font-bold">Định mức nguyên liệu: {recipeProduct.name}</h3>
              <button type="button" onClick={() => setRecipeProduct(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="mt-2 text-xs text-neutral-500">
              Khi đơn hàng được xác nhận/hoàn thành, kho nguyên liệu sẽ tự động trừ theo định mức (chỉ trừ 1 lần duy nhất cho mỗi đơn).
            </p>
            <div className="mt-4 space-y-2.5 max-h-64 overflow-y-auto">
              {recipeRows.map((row, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={row.ingredientId}
                    onChange={(e) =>
                      setRecipeRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, ingredientId: Number(e.target.value) } : r))
                      )
                    }
                    className="flex-1 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs bg-white"
                  >
                    {ingredientsList.map((ing) => (
                      <option key={ing.id} value={ing.id}>
                        {ing.code} - {ing.name} ({ing.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={row.quantityRequired}
                    onChange={(e) =>
                      setRecipeRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, quantityRequired: Number(e.target.value) } : r))
                      )
                    }
                    className="w-24 rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => setRecipeRows((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-xs text-[#E60023] px-2 cursor-pointer"
                  >
                    Xóa
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                setRecipeRows((prev) => [
                  ...prev,
                  { ingredientId: ingredientsList[0]?.id || 1, quantityRequired: 0.2 },
                ])
              }
              className="mt-3 text-xs font-semibold text-[#111111] underline cursor-pointer"
            >
              + Thêm nguyên liệu
            </button>
            <div className="mt-5 flex justify-end gap-2 pt-3 border-t border-neutral-100">
              <button
                type="button"
                onClick={() => setRecipeProduct(null)}
                className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={recipeSaving}
                onClick={handleSaveRecipe}
                className="rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {recipeSaving ? 'Đang lưu...' : 'Lưu định mức'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
