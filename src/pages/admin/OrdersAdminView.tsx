import React, { useEffect, useState } from 'react';
import { Eye, Printer, Search, UtensilsCrossed, X } from 'lucide-react';
import {
  apiRequest,
  formatDateTime,
  formatVND,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../../lib/api.ts';
import { Order } from '../../types.ts';
import { useApp } from '../../context/AppContext.tsx';
import { FoodImage } from '../../components/FoodImage.tsx';

export const OrdersAdminView: React.FC = () => {
  const { notify, publicSettings } = useApp();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [kitchenSlipOrder, setKitchenSlipOrder] = useState<Order | null>(null);

  const loadOrders = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (dateFilter) params.set('date', dateFilter);
      const list = await apiRequest<Order[]>(`/api/admin/orders?${params.toString()}`);
      setOrders(list);
      if (selectedOrder) {
        const refreshed = list.find((o) => o.id === selectedOrder.id);
        if (refreshed) setSelectedOrder(refreshed);
      }
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải danh sách đơn hàng.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(loadOrders, 120);
    return () => clearTimeout(t);
  }, [search, statusFilter, dateFilter]);

  const handleUpdateStatus = async (orderId: number, nextStatus: string) => {
    try {
      setUpdatingId(orderId);
      const updated = await apiRequest<Order>(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      notify(`Đã cập nhật đơn ${updated.orderCode} -> ${ORDER_STATUS_META[nextStatus]?.label}`);
      setSelectedOrder((prev) => (prev && prev.id === orderId ? updated : prev));
      await loadOrders();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Cập nhật trạng thái thất bại.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div>
      <div className="no-print flex flex-col md:flex-row md:items-center justify-between gap-3">
        <h1 className="text-base font-bold text-[#111111]">Quản lý đơn hàng</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Mã đơn, tên khách, SĐT..."
              className="rounded-full border border-neutral-300 pl-8 pr-3 py-1.5 text-xs focus:border-[#111111] focus:outline-none w-52"
            />
          </div>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-full border border-neutral-300 px-3 py-1.5 text-xs bg-white"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-full border border-neutral-300 px-3 py-1.5 text-xs bg-white"
          >
            <option value="all">Tất cả trạng thái</option>
            {Object.entries(ORDER_STATUS_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="no-print mt-4 rounded-2xl border border-neutral-200 overflow-x-auto bg-white">
        <table className="w-full text-left border-collapse min-w-[960px]">
          <thead>
            <tr className="border-b border-neutral-200 text-xs font-bold text-[#111111]">
              <th className="py-3.5 px-4">Mã đơn</th>
              <th className="py-3.5 px-3">Khách hàng</th>
              <th className="py-3.5 px-3">Món ăn</th>
              <th className="py-3.5 px-3">Thanh toán</th>
              <th className="py-3.5 px-3 text-right">Tổng tiền</th>
              <th className="py-3.5 px-3">Trạng thái</th>
              <th className="py-3.5 px-3">Thời gian</th>
              <th className="py-3.5 px-4 text-right">Xử lý</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 text-xs text-neutral-800">
            {loading ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-neutral-400">
                  Đang tải đơn hàng...
                </td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-neutral-500">
                  Không có đơn hàng nào phù hợp.
                </td>
              </tr>
            ) : (
              orders.map((o) => {
                const meta = ORDER_STATUS_META[o.status] || { label: o.status, textClass: 'text-neutral-700', next: [] };
                const primaryNext = meta.next?.find((s) => s !== 'cancelled');
                return (
                  <tr key={o.id} className="hover:bg-neutral-50/70">
                    <td className="py-3 px-4 font-mono font-bold text-[#111111]">
                      <div>{o.orderCode}</div>
                      <div className="text-[10px] font-sans font-normal text-neutral-500">
                        {o.orderChannel === 'counter' ? 'Tại quầy (POS)' : 'Online'}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-[#111111]">{o.recipientName}</div>
                      <div className="text-[11px] text-neutral-500 tabular-nums">{o.recipientPhone}</div>
                    </td>
                    <td className="py-3 px-3 text-neutral-600 max-w-[200px]">
                      <div className="line-clamp-2">
                        {o.items.map((it) => `${it.productName} (${it.sizeName}) ×${it.quantity}`).join(', ')}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium uppercase text-[11px]">{o.paymentMethod}</div>
                      <div className="text-[11px] text-neutral-500">{PAYMENT_STATUS_LABELS[o.paymentStatus]}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-[#111111] tabular-nums">
                      {formatVND(o.totalAmount)}
                    </td>
                    <td className="py-3 px-3">
                      <span className={`font-bold ${meta.textClass}`}>{meta.label}</span>
                    </td>
                    <td className="py-3 px-3 text-neutral-500 tabular-nums">{formatDateTime(o.createdAt)}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {primaryNext && (
                          <button
                            type="button"
                            disabled={updatingId === o.id}
                            onClick={() => handleUpdateStatus(o.id, primaryNext)}
                            className="rounded-lg bg-[#111111] hover:bg-neutral-800 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
                          >
                            → {ORDER_STATUS_META[primaryNext]?.label}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(o)}
                          className="rounded-lg border border-neutral-300 bg-white p-1.5 text-neutral-700 hover:border-[#111111] cursor-pointer"
                          title="Chi tiết đơn hàng"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOrder(null);
                            setInvoiceOrder(null);
                            setKitchenSlipOrder(o);
                          }}
                          className="rounded-lg border border-neutral-300 bg-white p-1.5 text-neutral-700 hover:border-[#111111] cursor-pointer"
                          title="In phiếu chế biến"
                        >
                          <UtensilsCrossed className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOrder(null);
                            setKitchenSlipOrder(null);
                            setInvoiceOrder(o);
                          }}
                          className="rounded-lg border border-neutral-300 bg-white p-1.5 text-neutral-700 hover:border-[#111111] cursor-pointer"
                          title="In hóa đơn"
                        >
                          <Printer className="w-3.5 h-3.5" />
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

      {/* Order Detail & Workflow Modal */}
      {selectedOrder && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl border border-neutral-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
              <div>
                <h2 className="text-base font-bold text-[#111111]">Chi tiết đơn {selectedOrder.orderCode}</h2>
                <p className="text-xs text-neutral-500">Đặt lúc {formatDateTime(selectedOrder.createdAt)}</p>
              </div>
              <button type="button" onClick={() => setSelectedOrder(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-neutral-200 p-3.5 space-y-1">
                <div className="font-bold text-neutral-500">NGƯỜI NHẬN</div>
                <div className="font-bold text-sm text-[#111111]">{selectedOrder.recipientName}</div>
                <div>SĐT: {selectedOrder.recipientPhone}</div>
                <div>Địa chỉ: {selectedOrder.deliveryAddress}</div>
                {selectedOrder.customerNote && <div>Ghi chú: {selectedOrder.customerNote}</div>}
              </div>
              <div className="rounded-xl border border-neutral-200 p-3.5 space-y-1">
                <div className="font-bold text-neutral-500">THANH TOÁN & KHO</div>
                <div>{PAYMENT_METHOD_LABELS[selectedOrder.paymentMethod]}</div>
                <div>
                  Thanh toán: <strong>{PAYMENT_STATUS_LABELS[selectedOrder.paymentStatus]}</strong>
                </div>
                <div>
                  Trừ kho nguyên liệu: <strong>{selectedOrder.inventoryDeducted ? 'Đã trừ kho' : 'Chưa trừ kho'}</strong>
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-neutral-200 divide-y divide-neutral-100">
              {selectedOrder.items.map((item) => (
                <div key={item.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3">
                    <FoodImage src={item.productImage} alt={item.productName} className="w-10 h-10 rounded-lg" />
                    <div>
                      <div className="font-bold text-[#111111]">
                        {item.productName} ({item.sizeName})
                      </div>
                      <div className="text-neutral-500 tabular-nums">
                        {item.quantity} × {formatVND(item.unitPrice)}
                      </div>
                    </div>
                  </div>
                  <div className="font-bold tabular-nums">{formatVND(item.totalPrice)}</div>
                </div>
              ))}
              <div className="p-3 bg-neutral-50 flex justify-between text-sm font-extrabold">
                <span>Tổng cộng</span>
                <span className="text-[#E60023] tabular-nums">{formatVND(selectedOrder.totalAmount)}</span>
              </div>
            </div>

            {/* Valid next status actions */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-100">
              <div className="flex flex-wrap gap-2">
                {(ORDER_STATUS_META[selectedOrder.status]?.next ?? []).map((nextKey) => (
                  <button
                    key={nextKey}
                    type="button"
                    disabled={updatingId === selectedOrder.id}
                    onClick={() => handleUpdateStatus(selectedOrder.id, nextKey)}
                    className={`rounded-lg px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50 ${
                      nextKey === 'cancelled'
                        ? 'bg-[#E60023] hover:bg-[#C8001E]'
                        : 'bg-[#111111] hover:bg-neutral-800'
                    }`}
                  >
                    Chuyển sang: {ORDER_STATUS_META[nextKey]?.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedOrder;
                    setSelectedOrder(null);
                    setInvoiceOrder(null);
                    setKitchenSlipOrder(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3.5 py-2 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                >
                  <UtensilsCrossed className="w-3.5 h-3.5" /> In phiếu chế biến
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedOrder;
                    setSelectedOrder(null);
                    setKitchenSlipOrder(null);
                    setInvoiceOrder(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3.5 py-2 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> In hóa đơn
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable Invoice Modal */}
      {invoiceOrder && (
        <div className="print-modal fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="print-modal-card w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-neutral-200">
            <div className="text-center border-b border-dashed border-neutral-300 pb-4">
              <div className="font-brand text-3xl text-[#E60023]">QuadBite</div>
              <div className="text-xs font-semibold text-neutral-700 mt-1">{publicSettings.storeName}</div>
              <div className="text-[11px] text-neutral-500">{publicSettings.storeAddress}</div>
              <div className="text-[11px] text-neutral-500">Hotline: {publicSettings.storePhone}</div>
            </div>

            <div className="py-3 text-xs space-y-1 border-b border-dashed border-neutral-300">
              <div className="flex justify-between">
                <span>Mã hóa đơn:</span>
                <strong className="font-mono">{invoiceOrder.orderCode}</strong>
              </div>
              <div className="flex justify-between">
                <span>Ngày đặt:</span>
                <span>{formatDateTime(invoiceOrder.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span>Khách hàng:</span>
                <strong>{invoiceOrder.recipientName}</strong>
              </div>
              <div className="flex justify-between">
                <span>Điện thoại:</span>
                <span>{invoiceOrder.recipientPhone}</span>
              </div>
              <div>Địa chỉ: {invoiceOrder.deliveryAddress}</div>
            </div>

            <div className="py-3 text-xs space-y-2 border-b border-dashed border-neutral-300">
              {invoiceOrder.items.map((it) => (
                <div key={it.id} className="flex justify-between gap-2">
                  <span>
                    {it.productName} ({it.sizeName}) × {it.quantity}
                  </span>
                  <span className="font-semibold tabular-nums">{formatVND(it.totalPrice)}</span>
                </div>
              ))}
            </div>

            <div className="py-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span>Tạm tính</span>
                <span className="tabular-nums">{formatVND(invoiceOrder.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Phí giao hàng</span>
                <span className="tabular-nums">{formatVND(invoiceOrder.shippingFee)}</span>
              </div>
              {invoiceOrder.discountAmount > 0 && (
                <div className="flex justify-between">
                  <span>Giảm giá ({invoiceOrder.promotionCode})</span>
                  <span className="tabular-nums">-{formatVND(invoiceOrder.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-extrabold pt-2 border-t border-neutral-200">
                <span>TỔNG THANH TOÁN</span>
                <span className="tabular-nums">{formatVND(invoiceOrder.totalAmount)}</span>
              </div>
            </div>

            <div className="no-print mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInvoiceOrder(null)}
                className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> In ngay
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Printable Kitchen Prep Slip Modal (Phiếu chế biến) */}
      {kitchenSlipOrder && (
        <div className="print-modal fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="print-modal-card w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-neutral-200">
            <div className="text-center border-b-2 border-dashed border-neutral-900 pb-4">
              <div className="inline-flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-wider text-[#111111]">
                <UtensilsCrossed className="w-4 h-4" /> PHIẾU CHẾ BIẾN BẾP — QUADBITE
              </div>
              <div className="mt-1 font-mono text-lg font-extrabold text-[#111111]">{kitchenSlipOrder.orderCode}</div>
              <div className="text-xs text-neutral-500">{formatDateTime(kitchenSlipOrder.createdAt)}</div>
            </div>

            <div className="py-3 text-xs space-y-1 border-b border-dashed border-neutral-300">
              <div className="flex justify-between">
                <span>Kênh đơn:</span>
                <strong>{kitchenSlipOrder.orderChannel === 'counter' ? 'Tại quầy (POS)' : 'Đặt trực tuyến'}</strong>
              </div>
              <div className="flex justify-between">
                <span>Khách hàng:</span>
                <strong>{kitchenSlipOrder.recipientName}</strong>
              </div>
              <div>Phục vụ / Giao: {kitchenSlipOrder.deliveryAddress}</div>
              {kitchenSlipOrder.customerNote && (
                <div className="mt-1.5 rounded-lg bg-neutral-100 p-2 font-semibold text-[#111111]">
                  Ghi chú chế biến: {kitchenSlipOrder.customerNote}
                </div>
              )}
            </div>

            <div className="py-3 space-y-2.5">
              {kitchenSlipOrder.items.map((it) => (
                <div key={it.id} className="flex items-center justify-between gap-2 text-sm font-bold text-[#111111]">
                  <span>
                    {it.productName} <span className="font-normal text-neutral-600">({it.sizeName})</span>
                  </span>
                  <span className="rounded-lg bg-[#111111] text-white px-2.5 py-0.5 text-xs tabular-nums">
                    × {it.quantity}
                  </span>
                </div>
              ))}
            </div>

            <div className="no-print mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setKitchenSlipOrder(null)}
                className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> In phiếu chế biến
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
