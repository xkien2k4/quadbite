import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, Plus, X } from 'lucide-react';
import {
  apiRequest,
  formatDateTime,
  formatVND,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../../lib/api.ts';
import { Ingredient, InventoryTransaction, PaymentRecord, Promotion } from '../../types.ts';
import { useApp } from '../../context/AppContext.tsx';

// ======================== PROMOTIONS ADMIN VIEW ========================

export const PromotionsAdminView: React.FC = () => {
  const { notify, askConfirm } = useApp();
  const [list, setList] = useState<Promotion[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Promotion | null>(null);
  const [form, setForm] = useState({
    code: '',
    name: '',
    description: '',
    discountType: 'percent' as 'percent' | 'fixed',
    discountValue: '10',
    minOrderAmount: '50000',
    maxDiscountAmount: '50000',
    maxUses: '200',
    startsAt: new Date().toISOString().slice(0, 10),
    endsAt: new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10),
    isActive: true,
  });

  const load = async () => {
    try {
      setLoading(true);
      setList(await apiRequest<Promotion[]>('/api/admin/promotions'));
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải danh sách khuyến mãi.', 'error');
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
        ...form,
        discountValue: Number(form.discountValue),
        minOrderAmount: Number(form.minOrderAmount) || 0,
        maxDiscountAmount: form.maxDiscountAmount ? Number(form.maxDiscountAmount) : null,
        maxUses: form.maxUses ? Number(form.maxUses) : null,
      };
      if (editing) {
        await apiRequest(`/api/admin/promotions/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        notify('Đã cập nhật khuyến mãi.');
      } else {
        await apiRequest('/api/admin/promotions', { method: 'POST', body: JSON.stringify(payload) });
        notify('Đã tạo mã khuyến mãi mới.');
      }
      setModalOpen(false);
      await load();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Lưu khuyến mãi thất bại.', 'error');
    }
  };

  return (
    <div>
      <h1 className="text-base font-bold text-[#111111]">Quản lý khuyến mãi</h1>
      <div className="mt-4 rounded-2xl border border-neutral-200 overflow-x-auto bg-white">
        <table className="w-full text-left border-collapse min-w-[880px]">
          <thead>
            <tr className="border-b border-neutral-200 text-xs font-bold text-[#111111]">
              <th className="py-3.5 px-4">Mã</th>
              <th className="py-3.5 px-3">Chương trình</th>
              <th className="py-3.5 px-3">Mức giảm</th>
              <th className="py-3.5 px-3">Đơn tối thiểu</th>
              <th className="py-3.5 px-3 text-center">Lượt dùng</th>
              <th className="py-3.5 px-3">Thời hạn</th>
              <th className="py-3.5 px-3">Trạng thái</th>
              <th className="py-3.5 px-4 text-right">Hành động</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 text-xs">
            {loading ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-neutral-400">
                  Đang tải...
                </td>
              </tr>
            ) : (
              list.map((p) => (
                <tr key={p.id} className="hover:bg-neutral-50/70">
                  <td className="py-3 px-4 font-mono font-bold text-[#E60023]">{p.code}</td>
                  <td className="py-3 px-3">
                    <div className="font-bold text-[#111111]">{p.name}</div>
                    <div className="text-[11px] text-neutral-500">{p.description}</div>
                  </td>
                  <td className="py-3 px-3 font-semibold tabular-nums">
                    {p.discountType === 'percent' ? `${p.discountValue}%` : formatVND(p.discountValue)}
                  </td>
                  <td className="py-3 px-3 tabular-nums">{formatVND(p.minOrderAmount)}</td>
                  <td className="py-3 px-3 text-center tabular-nums">
                    {p.usedCount} / {p.maxUses ?? '∞'}
                  </td>
                  <td className="py-3 px-3 text-neutral-600 tabular-nums">
                    {String(p.startsAt).slice(0, 10)} → {String(p.endsAt).slice(0, 10)}
                  </td>
                  <td className="py-3 px-3">
                    <span className={p.isActive ? 'text-emerald-700 font-semibold' : 'text-neutral-400'}>
                      {p.isActive ? 'Đang chạy' : 'Tạm ngưng'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(p);
                          setForm({
                            code: p.code,
                            name: p.name,
                            description: p.description || '',
                            discountType: p.discountType,
                            discountValue: String(p.discountValue),
                            minOrderAmount: String(p.minOrderAmount),
                            maxDiscountAmount: p.maxDiscountAmount ? String(p.maxDiscountAmount) : '',
                            maxUses: p.maxUses ? String(p.maxUses) : '',
                            startsAt: String(p.startsAt).slice(0, 10),
                            endsAt: String(p.endsAt).slice(0, 10),
                            isActive: p.isActive,
                          });
                          setModalOpen(true);
                        }}
                        className="rounded-lg border border-neutral-400 px-3 py-1 text-xs font-medium cursor-pointer"
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          askConfirm({
                            title: 'Xóa mã khuyến mãi',
                            message: `Xóa mã "${p.code}"?`,
                            danger: true,
                            onConfirm: async () => {
                              await apiRequest(`/api/admin/promotions/${p.id}`, { method: 'DELETE' });
                              notify('Đã xóa khuyến mãi.');
                              load();
                            },
                          })
                        }
                        className="rounded-lg bg-[#E60023] px-3 py-1 text-xs font-semibold text-white cursor-pointer"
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
            setForm({
              code: '',
              name: '',
              description: '',
              discountType: 'percent',
              discountValue: '10',
              minOrderAmount: '50000',
              maxDiscountAmount: '50000',
              maxUses: '100',
              startsAt: new Date().toISOString().slice(0, 10),
              endsAt: new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10),
              isActive: true,
            });
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-neutral-400 px-4 py-1.5 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Tạo mã giảm giá
        </button>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleSave} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-neutral-200 grid grid-cols-2 gap-3">
            <div className="col-span-2 flex items-center justify-between pb-2 border-b border-neutral-100">
              <h2 className="text-base font-bold">{editing ? 'Sửa mã giảm giá' : 'Tạo mã giảm giá'}</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Mã khuyến mãi *</label>
              <input
                required
                type="text"
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Tên chương trình *</label>
              <input
                required
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Loại giảm</label>
              <select
                value={form.discountType}
                onChange={(e) => setForm((f) => ({ ...f, discountType: e.target.value as 'percent' | 'fixed' }))}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm bg-white"
              >
                <option value="percent">Theo phần trăm (%)</option>
                <option value="fixed">Số tiền cố định (VNĐ)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Giá trị giảm *</label>
              <input
                required
                min={1}
                max={form.discountType === 'percent' ? 100 : undefined}
                type="number"
                value={form.discountValue}
                onChange={(e) => setForm((f) => ({ ...f, discountValue: e.target.value }))}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Đơn tối thiểu (VNĐ)</label>
              <input
                type="number"
                min={0}
                value={form.minOrderAmount}
                onChange={(e) => setForm((f) => ({ ...f, minOrderAmount: e.target.value }))}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Số lượt tối đa</label>
              <input
                type="number"
                min={1}
                value={form.maxUses}
                onChange={(e) => setForm((f) => ({ ...f, maxUses: e.target.value }))}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Ngày bắt đầu</label>
              <input
                type="date"
                value={form.startsAt}
                onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Ngày kết thúc</label>
              <input
                type="date"
                value={form.endsAt}
                onChange={(e) => setForm((f) => ({ ...f, endsAt: e.target.value }))}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>
            <label className="col-span-2 flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                className="accent-[#111111]"
              />
              Kích hoạt chương trình khuyến mãi
            </label>
            <div className="col-span-2 flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold">
                Hủy
              </button>
              <button type="submit" className="rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                Lưu khuyến mãi
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

// ======================== INVENTORY ADMIN VIEW ========================

export const InventoryAdminView: React.FC = () => {
  const { notify, askConfirm } = useApp();
  const [tab, setTab] = useState<'stock' | 'history'>('stock');
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Ingredient | null>(null);
  const [form, setForm] = useState({
    code: '',
    name: '',
    unit: 'kg',
    stockQuantity: '10',
    minStockLevel: '5',
    importPrice: '50000',
    expiryDate: '',
  });

  const [txnTarget, setTxnTarget] = useState<{ ing: Ingredient; type: 'import' | 'export' } | null>(null);
  const [txnQty, setTxnQty] = useState('5');
  const [txnCost, setTxnCost] = useState('');
  const [txnNote, setTxnNote] = useState('');

  const load = async () => {
    try {
      setLoading(true);
      const [ings, txns] = await Promise.all([
        apiRequest<Ingredient[]>('/api/admin/ingredients'),
        apiRequest<InventoryTransaction[]>('/api/admin/inventory/transactions'),
      ]);
      setIngredients(ings);
      setTransactions(txns);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải dữ liệu kho nguyên liệu.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const lowStock = ingredients.filter((i) => i.stockQuantity <= i.minStockLevel);

  const handleSaveIng = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await apiRequest(`/api/admin/ingredients/${editing.id}`, { method: 'PUT', body: JSON.stringify(form) });
        notify('Đã cập nhật nguyên liệu.');
      } else {
        await apiRequest('/api/admin/ingredients', { method: 'POST', body: JSON.stringify(form) });
        notify('Đã thêm nguyên liệu mới.');
      }
      setModalOpen(false);
      await load();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Lưu nguyên liệu thất bại.', 'error');
    }
  };

  const handleTxn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txnTarget) return;
    try {
      await apiRequest(`/api/admin/ingredients/${txnTarget.ing.id}/transaction`, {
        method: 'POST',
        body: JSON.stringify({
          type: txnTarget.type,
          quantity: Number(txnQty),
          unitCost: Number(txnCost) || txnTarget.ing.importPrice,
          note: txnNote,
        }),
      });
      notify(txnTarget.type === 'import' ? 'Đã nhập kho thành công.' : 'Đã xuất kho thành công.');
      setTxnTarget(null);
      setTxnNote('');
      await load();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Giao dịch kho thất bại.', 'error');
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-base font-bold text-[#111111]">Quản lý kho nguyên liệu</h1>
        <div className="flex gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setTab('stock')}
            className={`rounded-full px-4 py-1.5 font-semibold cursor-pointer ${
              tab === 'stock' ? 'bg-[#111111] text-white' : 'border border-neutral-300 text-neutral-700'
            }`}
          >
            Danh mục tồn kho ({ingredients.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`rounded-full px-4 py-1.5 font-semibold cursor-pointer ${
              tab === 'history' ? 'bg-[#111111] text-white' : 'border border-neutral-300 text-neutral-700'
            }`}
          >
            Lịch sử nhập xuất ({transactions.length})
          </button>
        </div>
      </div>

      {lowStock.length > 0 && (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50/50 px-4 py-2.5 text-xs text-[#E60023] font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Cảnh báo {lowStock.length} nguyên liệu dưới mức tối thiểu:{' '}
            {lowStock.map((i) => `${i.name} (${i.stockQuantity}/${i.minStockLevel} ${i.unit})`).join(', ')}
          </span>
        </div>
      )}

      {tab === 'stock' ? (
        <>
          <div className="mt-4 rounded-2xl border border-neutral-200 overflow-x-auto bg-white">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="border-b border-neutral-200 text-xs font-bold text-[#111111]">
                  <th className="py-3.5 px-4">Mã NL</th>
                  <th className="py-3.5 px-3">Tên nguyên liệu</th>
                  <th className="py-3.5 px-3">ĐVT</th>
                  <th className="py-3.5 px-3 text-right">Tồn kho</th>
                  <th className="py-3.5 px-3 text-right">Tối thiểu</th>
                  <th className="py-3.5 px-3 text-right">Giá nhập</th>
                  <th className="py-3.5 px-3">Hạn sử dụng</th>
                  <th className="py-3.5 px-4 text-right">Hành động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-neutral-400">
                      Đang tải...
                    </td>
                  </tr>
                ) : (
                  ingredients.map((ing) => {
                    const isLow = ing.stockQuantity <= ing.minStockLevel;
                    return (
                      <tr key={ing.id} className="hover:bg-neutral-50/70">
                        <td className="py-3 px-4 font-mono font-bold">{ing.code}</td>
                        <td className="py-3 px-3 font-bold text-[#111111]">
                          {ing.name}
                          {isLow && <span className="ml-2 text-[11px] text-[#E60023]">Sắp hết</span>}
                        </td>
                        <td className="py-3 px-3">{ing.unit}</td>
                        <td
                          className={`py-3 px-3 text-right font-bold tabular-nums ${
                            isLow ? 'text-[#E60023]' : 'text-[#111111]'
                          }`}
                        >
                          {ing.stockQuantity}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-neutral-500">{ing.minStockLevel}</td>
                        <td className="py-3 px-3 text-right tabular-nums">{formatVND(ing.importPrice)}</td>
                        <td className="py-3 px-3 text-neutral-600 tabular-nums">{ing.expiryDate || '—'}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setTxnTarget({ ing, type: 'import' });
                                setTxnQty('10');
                                setTxnCost(String(ing.importPrice));
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#111111] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              <ArrowDownCircle className="w-3 h-3" /> Nhập
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTxnTarget({ ing, type: 'export' });
                                setTxnQty('2');
                                setTxnCost('0');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-neutral-400 px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                            >
                              <ArrowUpCircle className="w-3 h-3" /> Xuất
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditing(ing);
                                setForm({
                                  code: ing.code,
                                  name: ing.name,
                                  unit: ing.unit,
                                  stockQuantity: String(ing.stockQuantity),
                                  minStockLevel: String(ing.minStockLevel),
                                  importPrice: String(ing.importPrice),
                                  expiryDate: ing.expiryDate || '',
                                });
                                setModalOpen(true);
                              }}
                              className="rounded-lg border border-neutral-300 px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                            >
                              Sửa
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                askConfirm({
                                  title: 'Xóa nguyên liệu',
                                  message: `Xóa nguyên liệu "${ing.name}" khỏi kho?`,
                                  danger: true,
                                  onConfirm: async () => {
                                    await apiRequest(`/api/admin/ingredients/${ing.id}`, { method: 'DELETE' });
                                    load();
                                  },
                                })
                              }
                              className="rounded-lg bg-[#E60023] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              Xóa
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setForm({
                  code: `NL-${String(ingredients.length + 1).padStart(3, '0')}`,
                  name: '',
                  unit: 'kg',
                  stockQuantity: '10',
                  minStockLevel: '5',
                  importPrice: '50000',
                  expiryDate: '',
                });
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-neutral-400 px-4 py-1.5 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Thêm nguyên liệu
            </button>
          </div>
        </>
      ) : (
        <div className="mt-4 rounded-2xl border border-neutral-200 overflow-x-auto bg-white">
          <table className="w-full text-left border-collapse min-w-[780px] text-xs">
            <thead>
              <tr className="border-b border-neutral-200 font-bold text-[#111111]">
                <th className="py-3 px-4">Thời gian</th>
                <th className="py-3 px-3">Nguyên liệu</th>
                <th className="py-3 px-3">Loại</th>
                <th className="py-3 px-3 text-right">Số lượng</th>
                <th className="py-3 px-3">Ghi chú</th>
                <th className="py-3 px-4">Người thực hiện</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {transactions.map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 px-4 text-neutral-500 tabular-nums">{formatDateTime(t.createdAt)}</td>
                  <td className="py-2.5 px-3 font-semibold">
                    {t.ingredientCode} - {t.ingredientName}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className={t.type === 'import' ? 'text-emerald-700 font-semibold' : 'text-[#E60023] font-semibold'}>
                      {t.type === 'import' ? 'Nhập kho' : t.type === 'order_deduct' ? 'Trừ theo đơn' : 'Xuất kho'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold tabular-nums">
                    {t.type === 'import' ? '+' : '-'}
                    {t.quantity} {t.unit}
                  </td>
                  <td className="py-2.5 px-3 text-neutral-600">{t.note || '—'}</td>
                  <td className="py-2.5 px-4 text-neutral-600">{t.actorName || 'Hệ thống'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add/Edit Ingredient Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleSaveIng} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-neutral-200 grid grid-cols-2 gap-3">
            <div className="col-span-2 flex items-center justify-between pb-2 border-b border-neutral-100">
              <h2 className="text-base font-bold">{editing ? 'Cập nhật nguyên liệu' : 'Thêm nguyên liệu'}</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input required value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} placeholder="Mã NL *" className="rounded-xl border border-neutral-300 px-3 py-2 text-sm font-mono" />
            <input required value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))} placeholder="Đơn vị (kg, quả...)" className="rounded-xl border border-neutral-300 px-3 py-2 text-sm" />
            <input required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Tên nguyên liệu *" className="col-span-2 rounded-xl border border-neutral-300 px-3 py-2 text-sm" />
            <input type="number" step="0.1" value={form.stockQuantity} onChange={(e) => setForm((f) => ({ ...f, stockQuantity: e.target.value }))} placeholder="Tồn kho" className="rounded-xl border border-neutral-300 px-3 py-2 text-sm tabular-nums" />
            <input type="number" step="0.1" value={form.minStockLevel} onChange={(e) => setForm((f) => ({ ...f, minStockLevel: e.target.value }))} placeholder="Mức tối thiểu" className="rounded-xl border border-neutral-300 px-3 py-2 text-sm tabular-nums" />
            <input type="number" value={form.importPrice} onChange={(e) => setForm((f) => ({ ...f, importPrice: e.target.value }))} placeholder="Giá nhập (VNĐ)" className="rounded-xl border border-neutral-300 px-3 py-2 text-sm tabular-nums" />
            <input type="date" value={form.expiryDate} onChange={(e) => setForm((f) => ({ ...f, expiryDate: e.target.value }))} className="rounded-xl border border-neutral-300 px-3 py-2 text-sm" />
            <div className="col-span-2 flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold">Hủy</button>
              <button type="submit" className="rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Lưu</button>
            </div>
          </form>
        </div>
      )}

      {/* Import / Export Stock Modal */}
      {txnTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleTxn} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-neutral-200 space-y-3">
            <h2 className="text-base font-bold">
              {txnTarget.type === 'import' ? 'Nhập kho' : 'Xuất kho'}: {txnTarget.ing.name}
            </h2>
            <p className="text-xs text-neutral-500">
              Tồn kho hiện tại: <strong>{txnTarget.ing.stockQuantity} {txnTarget.ing.unit}</strong>
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Số lượng ({txnTarget.ing.unit}) *</label>
              <input
                required
                type="number"
                step="0.1"
                min="0.1"
                value={txnQty}
                onChange={(e) => setTxnQty(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            {txnTarget.type === 'import' && (
              <div>
                <label className="block text-xs font-semibold mb-1">Đơn giá nhập (VNĐ)</label>
                <input
                  type="number"
                  value={txnCost}
                  onChange={(e) => setTxnCost(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold mb-1">Ghi chú phiếu kho</label>
              <input
                type="text"
                value={txnNote}
                onChange={(e) => setTxnNote(e.target.value)}
                placeholder="VD: Nhập hàng nhà cung cấp A / Xuất bếp ca sáng"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setTxnTarget(null)} className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold">Hủy</button>
              <button type="submit" className="rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                Xác nhận {txnTarget.type === 'import' ? 'nhập kho' : 'xuất kho'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

// ======================== PAYMENTS ADMIN VIEW ========================

export const PaymentsAdminView: React.FC = () => {
  const { notify } = useApp();
  const [list, setList] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      setLoading(true);
      setList(await apiRequest<PaymentRecord[]>('/api/admin/payments'));
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải danh sách giao dịch thanh toán.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updatePayment = async (id: number, status: string) => {
    try {
      await apiRequest(`/api/admin/payments/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify(`Đã cập nhật trạng thái thanh toán -> ${PAYMENT_STATUS_LABELS[status]}`);
      await load();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Cập nhật trạng thái thanh toán thất bại.', 'error');
    }
  };

  return (
    <div>
      <h1 className="text-base font-bold text-[#111111]">Quản lý thanh toán</h1>
      <div className="mt-4 rounded-2xl border border-neutral-200 overflow-x-auto bg-white">
        <table className="w-full text-left border-collapse min-w-[900px] text-xs">
          <thead>
            <tr className="border-b border-neutral-200 font-bold text-[#111111]">
              <th className="py-3.5 px-4">Mã giao dịch</th>
              <th className="py-3.5 px-3">Đơn hàng</th>
              <th className="py-3.5 px-3">Phương thức</th>
              <th className="py-3.5 px-3 text-right">Số tiền</th>
              <th className="py-3.5 px-3">Trạng thái</th>
              <th className="py-3.5 px-3">Thời gian TT</th>
              <th className="py-3.5 px-4 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-neutral-400">
                  Đang tải...
                </td>
              </tr>
            ) : (
              list.map((p) => (
                <tr key={p.id} className="hover:bg-neutral-50/70">
                  <td className="py-3 px-4 font-mono font-bold">
                    {p.transactionCode}
                    {p.isSimulated && <div className="text-[10px] font-sans text-neutral-400">Chuyển khoản trực tuyến</div>}
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-mono font-semibold">{p.orderCode}</div>
                    <div className="text-neutral-500">{p.recipientName}</div>
                  </td>
                  <td className="py-3 px-3">{PAYMENT_METHOD_LABELS[p.method] || p.method}</td>
                  <td className="py-3 px-3 text-right font-bold tabular-nums">{formatVND(p.amount)}</td>
                  <td className="py-3 px-3">
                    <span
                      className={
                        p.status === 'paid'
                          ? 'text-emerald-700 font-bold'
                          : p.status === 'refunded'
                          ? 'text-[#E60023] font-bold'
                          : 'text-amber-700 font-semibold'
                      }
                    >
                      {PAYMENT_STATUS_LABELS[p.status] || p.status}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-neutral-500 tabular-nums">
                    {p.paidAt ? formatDateTime(p.paidAt) : p.refundedAt ? `Hoàn: ${formatDateTime(p.refundedAt)}` : '—'}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex gap-1.5">
                      {p.status !== 'paid' && p.status !== 'refunded' && (
                        <button
                          type="button"
                          onClick={() => updatePayment(p.id, 'paid')}
                          className="rounded-lg bg-[#111111] px-3 py-1 text-xs font-semibold text-white cursor-pointer"
                        >
                          Xác nhận đã thu
                        </button>
                      )}
                      {p.status === 'paid' && (
                        <button
                          type="button"
                          onClick={() => updatePayment(p.id, 'refunded')}
                          className="rounded-lg bg-[#E60023] px-3 py-1 text-xs font-semibold text-white cursor-pointer"
                        >
                          Ghi nhận hoàn tiền
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ======================== SETTINGS & ACTIVITY LOGS VIEW ========================

export const SettingsAdminView: React.FC = () => {
  const { notify, refreshPublicSettings } = useApp();
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [logs, setLogs] = useState<
    { id: number; actorName: string; actorRole: string; action: string; details: string; createdAt: string }[]
  >([]);
  const [saving, setSaving] = useState(false);

  const loadSettingsData = () => {
    apiRequest<Record<string, string>>('/api/admin/settings').then(setSettings).catch(() => {});
    apiRequest<typeof logs>('/api/admin/activity-logs').then(setLogs).catch(() => {});
  };

  useEffect(() => {
    loadSettingsData();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      await refreshPublicSettings();
      loadSettingsData();
      notify('Đã lưu cài đặt hệ thống.');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Lưu cài đặt thất bại.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-base font-bold text-[#111111]">Cài đặt hệ thống & Nhật ký hoạt động</h1>

      <form onSubmit={handleSave} className="rounded-2xl border border-neutral-200 p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1">Tên cửa hàng</label>
          <input
            type="text"
            value={settings.store_name || ''}
            onChange={(e) => setSettings((s) => ({ ...s, store_name: e.target.value }))}
            className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1">Hotline</label>
          <input
            type="text"
            value={settings.store_phone || ''}
            onChange={(e) => setSettings((s) => ({ ...s, store_phone: e.target.value }))}
            className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-neutral-700 mb-1">Địa chỉ cửa hàng</label>
          <input
            type="text"
            value={settings.store_address || ''}
            onChange={(e) => setSettings((s) => ({ ...s, store_address: e.target.value }))}
            className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1">Phí giao hàng mặc định (VNĐ)</label>
          <input
            type="number"
            value={settings.shipping_fee || '0'}
            onChange={(e) => setSettings((s) => ({ ...s, shipping_fee: e.target.value }))}
            className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1">Miễn phí giao hàng từ (VNĐ)</label>
          <input
            type="number"
            value={settings.free_shipping_threshold || '100000'}
            onChange={(e) => setSettings((s) => ({ ...s, free_shipping_threshold: e.target.value }))}
            className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1">Ngân hàng nhận chuyển khoản</label>
          <input
            type="text"
            value={settings.bank_name || ''}
            onChange={(e) => setSettings((s) => ({ ...s, bank_name: e.target.value }))}
            className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1">Số tài khoản nhận</label>
          <input
            type="text"
            value={settings.bank_account || ''}
            onChange={(e) => setSettings((s) => ({ ...s, bank_account: e.target.value }))}
            className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm font-mono"
          />
        </div>

        <div className="md:col-span-2 flex flex-wrap gap-6 pt-1 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.bank_enabled !== 'false'}
              onChange={(e) => setSettings((s) => ({ ...s, bank_enabled: String(e.target.checked) }))}
              className="accent-[#111111]"
            />
            Bật thanh toán chuyển khoản ngân hàng (mặc định luôn bật COD)
          </label>
        </div>

        <div className="md:col-span-2 flex justify-end pt-2 border-t border-neutral-100">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#111111] hover:bg-neutral-800 px-6 py-2.5 text-xs font-semibold text-white cursor-pointer"
          >
            {saving ? 'Đang lưu...' : 'Lưu cài đặt hệ thống'}
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-neutral-200 overflow-x-auto bg-white">
        <div className="px-4 py-3 border-b border-neutral-200 text-sm font-bold text-[#111111]">
          Nhật ký hoạt động gần đây
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-neutral-100 text-neutral-500">
              <th className="py-2.5 px-4">Thời gian</th>
              <th className="py-2.5 px-3">Người thực hiện</th>
              <th className="py-2.5 px-3">Hành động</th>
              <th className="py-2.5 px-4">Chi tiết</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {logs.slice(0, 20).map((log) => (
              <tr key={log.id}>
                <td className="py-2.5 px-4 text-neutral-500 tabular-nums">{formatDateTime(log.createdAt)}</td>
                <td className="py-2.5 px-3 font-semibold">
                  {log.actorName} <span className="text-neutral-400">({log.actorRole})</span>
                </td>
                <td className="py-2.5 px-3 font-mono text-[11px]">{log.action}</td>
                <td className="py-2.5 px-4 text-neutral-600">{log.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
