import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { Category } from '../../types.ts';
import { useApp } from '../../context/AppContext.tsx';

const SECTION_LABELS: Record<string, string> = {
  main: 'Món ăn chính',
  dessert: 'Tráng miệng',
  drink: 'Đồ uống',
};

export const CategoriesAdminView: React.FC = () => {
  const { notify, askConfirm } = useApp();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [form, setForm] = useState({
    name: '',
    section: 'main' as 'main' | 'dessert' | 'drink',
    description: '',
    sortOrder: '0',
    isActive: true,
  });

  const load = async () => {
    try {
      setLoading(true);
      setCategories(await apiRequest<Category[]>('/api/admin/categories'));
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải danh mục.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: form.name.trim(),
        section: form.section,
        description: form.description.trim(),
        sortOrder: Number(form.sortOrder) || 0,
        isActive: form.isActive,
      };
      if (editing) {
        await apiRequest(`/api/admin/categories/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('Đã cập nhật danh mục.');
      } else {
        await apiRequest('/api/admin/categories', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Đã thêm danh mục mới.');
      }
      setModalOpen(false);
      await load();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Lưu danh mục thất bại.', 'error');
    }
  };

  const handleDelete = (cat: Category) => {
    askConfirm({
      title: 'Xóa danh mục món ăn',
      message: `Bạn có chắc chắn muốn xóa danh mục "${cat.name}"? Hệ thống sẽ từ chối nếu vẫn còn món ăn thuộc danh mục này.`,
      confirmLabel: 'Xóa danh mục',
      danger: true,
      onConfirm: async () => {
        try {
          await apiRequest(`/api/admin/categories/${cat.id}`, { method: 'DELETE' });
          notify(`Đã xóa danh mục "${cat.name}".`);
          await load();
        } catch (err: unknown) {
          notify(err instanceof Error ? err.message : 'Không thể xóa danh mục.', 'error');
        }
      },
    });
  };

  return (
    <div>
      <h1 className="text-base font-bold text-[#111111]">Quản lý danh mục</h1>

      <div className="mt-4 rounded-2xl border border-neutral-200 overflow-x-auto bg-white">
        <table className="w-full text-left border-collapse min-w-[720px]">
          <thead>
            <tr className="border-b border-neutral-200 text-xs font-bold text-[#111111]">
              <th className="py-3.5 px-4 w-14">ID</th>
              <th className="py-3.5 px-3">Tên danh mục</th>
              <th className="py-3.5 px-3">Nhóm menu</th>
              <th className="py-3.5 px-3">Mô tả</th>
              <th className="py-3.5 px-3 text-center">Số món ăn</th>
              <th className="py-3.5 px-3">Trạng thái</th>
              <th className="py-3.5 px-4 text-right">Hành động</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 text-xs text-neutral-800">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-neutral-400">
                  Đang tải danh mục...
                </td>
              </tr>
            ) : (
              categories.map((cat) => (
                <tr key={cat.id} className="hover:bg-neutral-50/70">
                  <td className="py-3.5 px-4 font-semibold tabular-nums">{cat.id}</td>
                  <td className="py-3.5 px-3 font-bold text-[#111111]">{cat.name}</td>
                  <td className="py-3.5 px-3 text-neutral-600">{SECTION_LABELS[cat.section] || cat.section}</td>
                  <td className="py-3.5 px-3 text-neutral-600">{cat.description || '—'}</td>
                  <td className="py-3.5 px-3 text-center font-semibold tabular-nums">{cat.productCount ?? 0}</td>
                  <td className="py-3.5 px-3">
                    <span className={cat.isActive ? 'text-emerald-700 font-semibold' : 'text-neutral-400'}>
                      {cat.isActive ? 'Hoạt động' : 'Tạm ẩn'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(cat);
                          setForm({
                            name: cat.name,
                            section: cat.section,
                            description: cat.description || '',
                            sortOrder: String(cat.sortOrder || 0),
                            isActive: cat.isActive,
                          });
                          setModalOpen(true);
                        }}
                        className="rounded-lg border border-neutral-400 bg-white px-3 py-1 text-xs font-medium text-[#111111] hover:bg-neutral-50 cursor-pointer"
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(cat)}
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

      <div className="mt-4">
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm({ name: '', section: 'main', description: '', sortOrder: String(categories.length + 1), isActive: true });
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-neutral-400 bg-white px-4 py-1.5 text-xs font-semibold text-[#111111] hover:bg-neutral-50 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Thêm danh mục
        </button>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleSave} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-neutral-200 space-y-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
              <h2 className="text-base font-bold">{editing ? 'Cập nhật danh mục' : 'Thêm danh mục mới'}</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Tên danh mục *</label>
              <input
                required
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Nhóm hiển thị trên menu</label>
              <select
                value={form.section}
                onChange={(e) => setForm((f) => ({ ...f, section: e.target.value as 'main' | 'dessert' | 'drink' }))}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm bg-white"
              >
                <option value="main">Món ăn chính</option>
                <option value="dessert">Tráng miệng</option>
                <option value="drink">Đồ uống</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Mô tả danh mục</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                className="accent-[#111111]"
              />
              Kích hoạt hiển thị trên cửa hàng
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold">
                Hủy
              </button>
              <button type="submit" className="rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                Lưu danh mục
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
