import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Plus, RefreshCw, X } from 'lucide-react';
import { apiRequest, formatDateTime, formatVND } from '../../lib/api.ts';
import { Order, OrderReturnRecord, Product } from '../../types.ts';
import { useApp } from '../../context/AppContext.tsx';

const RETURN_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'Chờ duyệt', cls: 'text-amber-700' },
  approved: { label: 'Đã duyệt', cls: 'text-blue-700' },
  completed: { label: 'Đã hoàn tất', cls: 'text-emerald-700' },
  rejected: { label: 'Từ chối', cls: 'text-[#E60023]' },
};

export const ReturnsAdminView: React.FC = () => {
  const { notify } = useApp();
  const [returns, setReturns] = useState<OrderReturnRecord[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [quantity, setQuantity] = useState('1');
  const [type, setType] = useState<'exchange' | 'refund'>('exchange');
  const [reason, setReason] = useState('');
  const [replacementProductName, setReplacementProductName] = useState('');
  const [replacementSizeName, setReplacementSizeName] = useState('Nhỏ');
  const [refundAmount, setRefundAmount] = useState('0');
  const [note, setNote] = useState('');

  const loadData = async () => {
    try {
      setLoading(true);
      const [retList, ordList, menuRes] = await Promise.all([
        apiRequest<OrderReturnRecord[]>('/api/admin/returns'),
        apiRequest<Order[]>('/api/admin/orders'),
        apiRequest<{ products: Product[] }>('/api/admin/pos/menu'),
      ]);
      setReturns(retList);
      setOrders(ordList.filter((o) => o.status !== 'cancelled'));
      setProducts(menuRes.products);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải danh sách đổi trả món.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectedOrder = orders.find((o) => String(o.id) === selectedOrderId) || null;
  const selectedItem = selectedOrder?.items.find((i) => String(i.id) === selectedItemId) || null;

  useEffect(() => {
    if (selectedItem) {
      const qty = Math.min(selectedItem.quantity, Math.max(1, Number(quantity) || 1));
      setRefundAmount(String(selectedItem.unitPrice * qty));
      setReplacementSizeName(selectedItem.sizeName);
    }
  }, [selectedItem, quantity]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !selectedItem) {
      notify('Vui lòng chọn đơn hàng và món cần xử lý.', 'error');
      return;
    }
    try {
      setSubmitting(true);
      await apiRequest('/api/admin/returns', {
        method: 'POST',
        body: JSON.stringify({
          orderId: selectedOrder.id,
          orderItemId: selectedItem.id,
          quantity: Number(quantity) || 1,
          type,
          reason,
          replacementProductName: type === 'exchange' ? replacementProductName : '',
          replacementSizeName: type === 'exchange' ? replacementSizeName : '',
          refundAmount: type === 'refund' ? Number(refundAmount) || 0 : 0,
          note,
        }),
      });
      notify(type === 'exchange' ? 'Đã lập phiếu đổi món thành công.' : 'Đã lập phiếu trả món & hoàn tiền.');
      setModalOpen(false);
      setSelectedOrderId('');
      setSelectedItemId('');
      setReason('');
      setReplacementProductName('');
      setNote('');
      await loadData();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể lập phiếu đổi trả.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-[#111111]">Xử lý đổi trả món</h1>
          <p className="text-xs text-neutral-500 mt-0.5">
            Ghi nhận đổi món thay thế hoặc trả món hoàn tiền cho đơn tại quầy và đơn giao hàng.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 px-3.5 py-1.5 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Làm mới
          </button>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] hover:bg-neutral-800 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Tạo phiếu đổi trả
          </button>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-neutral-200 overflow-x-auto bg-white">
        <table className="w-full text-left border-collapse min-w-[920px] text-xs">
          <thead>
            <tr className="border-b border-neutral-200 font-bold text-[#111111]">
              <th className="py-3.5 px-4">Mã phiếu</th>
              <th className="py-3.5 px-3">Đơn hàng & Khách</th>
              <th className="py-3.5 px-3">Món đổi / trả</th>
              <th className="py-3.5 px-3">Hình thức xử lý</th>
              <th className="py-3.5 px-3">Lý do</th>
              <th className="py-3.5 px-3 text-right">Hoàn tiền</th>
              <th className="py-3.5 px-3">Nhân viên XL</th>
              <th className="py-3.5 px-4">Trạng thái</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {loading ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-neutral-400">
                  Đang tải dữ liệu...
                </td>
              </tr>
            ) : returns.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-neutral-500">
                  Chưa có phiếu đổi trả món nào. Nhấn &ldquo;Tạo phiếu đổi trả&rdquo; khi khách yêu cầu hỗ trợ.
                </td>
              </tr>
            ) : (
              returns.map((r) => {
                const st = RETURN_STATUS_LABELS[r.status] || { label: r.status, cls: 'text-neutral-700' };
                return (
                  <tr key={r.id} className="hover:bg-neutral-50/70">
                    <td className="py-3 px-4 font-mono font-bold text-[#111111]">
                      <div>{r.returnCode}</div>
                      <div className="text-[10px] font-sans font-normal text-neutral-400 tabular-nums">
                        {formatDateTime(r.createdAt)}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono font-semibold">{r.orderCode}</div>
                      <div className="text-neutral-500">{r.recipientName}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-[#111111]">
                        {r.productName} ({r.sizeName}) × {r.quantity}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      {r.type === 'exchange' ? (
                        <div>
                          <span className="font-bold text-[#111111]">Đổi món mới</span>
                          <div className="text-neutral-600">
                            → {r.replacementProductName} ({r.replacementSizeName})
                          </div>
                        </div>
                      ) : (
                        <span className="font-bold text-[#E60023]">Trả món & hoàn tiền</span>
                      )}
                    </td>
                    <td className="py-3 px-3 max-w-[200px] text-neutral-600">
                      <div>{r.reason}</div>
                      {r.note && <div className="text-[11px] text-neutral-400">Ghi chú: {r.note}</div>}
                    </td>
                    <td className="py-3 px-3 text-right font-bold tabular-nums text-[#E60023]">
                      {r.refundAmount > 0 ? formatVND(r.refundAmount) : '—'}
                    </td>
                    <td className="py-3 px-3 text-neutral-600">{r.processedByName || '—'}</td>
                    <td className="py-3 px-4">
                      <span className={`font-bold ${st.cls}`}>{st.label}</span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Create Return / Exchange Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-neutral-200 space-y-3.5 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-[#E60023]" />
                <h2 className="text-base font-bold text-[#111111]">Lập phiếu xử lý đổi trả món</h2>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">1. Chọn đơn hàng *</label>
              <select
                required
                value={selectedOrderId}
                onChange={(e) => {
                  setSelectedOrderId(e.target.value);
                  setSelectedItemId('');
                }}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
              >
                <option value="">-- Chọn mã đơn hàng --</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderCode} — {o.recipientName} ({formatVND(o.totalAmount)})
                  </option>
                ))}
              </select>
            </div>

            {selectedOrder && (
              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">2. Món cần đổi / trả *</label>
                  <select
                    required
                    value={selectedItemId}
                    onChange={(e) => {
                      setSelectedItemId(e.target.value);
                      setQuantity('1');
                    }}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
                  >
                    <option value="">-- Chọn món trong đơn --</option>
                    {selectedOrder.items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.productName} ({it.sizeName}) × {it.quantity} — {formatVND(it.unitPrice)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Số lượng</label>
                  <input
                    required
                    type="number"
                    min={1}
                    max={selectedItem?.quantity || 1}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs tabular-nums"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">3. Hình thức xử lý *</label>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setType('exchange')}
                  className={`rounded-xl py-2 font-semibold border cursor-pointer ${
                    type === 'exchange'
                      ? 'bg-[#111111] text-white border-[#111111]'
                      : 'bg-white text-neutral-700 border-neutral-300'
                  }`}
                >
                  Đổi sang món mới
                </button>
                <button
                  type="button"
                  onClick={() => setType('refund')}
                  className={`rounded-xl py-2 font-semibold border cursor-pointer ${
                    type === 'refund'
                      ? 'bg-[#E60023] text-white border-[#E60023]'
                      : 'bg-white text-neutral-700 border-neutral-300'
                  }`}
                >
                  Trả món & hoàn tiền
                </button>
              </div>
            </div>

            {type === 'exchange' ? (
              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Món đổi thay thế *</label>
                  <select
                    required
                    value={replacementProductName}
                    onChange={(e) => setReplacementProductName(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
                  >
                    <option value="">-- Chọn món thay thế --</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name} ({formatVND(p.basePrice)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Kích cỡ</label>
                  <select
                    value={replacementSizeName}
                    onChange={(e) => setReplacementSizeName(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
                  >
                    <option value="Nhỏ">Nhỏ</option>
                    <option value="Vừa">Vừa</option>
                    <option value="Lớn">Lớn</option>
                  </select>
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Số tiền hoàn lại (VNĐ) *</label>
                <input
                  required
                  type="number"
                  min={0}
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm font-bold tabular-nums"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Lý do đổi / trả *</label>
              <input
                required
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="VD: Giao nhầm món, món bị nguội, khách muốn đổi vị..."
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Ghi chú thêm</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ghi chú nội bộ cho quầy hoặc bếp (tùy chọn)"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-[#111111] hover:bg-neutral-800 px-5 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Đang lưu...' : 'Xác nhận xử lý'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
