import React, { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Clock, Flame, Printer, RefreshCw, UtensilsCrossed, X } from 'lucide-react';
import { apiRequest, formatDateTime, ORDER_STATUS_META } from '../../lib/api.ts';
import { KitchenQueueData, Order } from '../../types.ts';
import { useApp } from '../../context/AppContext.tsx';

export const KitchenBoardView: React.FC = () => {
  const { notify } = useApp();
  const [data, setData] = useState<KitchenQueueData | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<'active' | 'done'>('active');
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);

  // Notify-done modal with optional kitchen note
  const [notifyTarget, setNotifyTarget] = useState<Order | null>(null);
  const [kitchenNote, setKitchenNote] = useState('');

  // Kitchen prep slip modal
  const [slipOrder, setSlipOrder] = useState<Order | null>(null);

  const loadQueue = async () => {
    try {
      setLoading(true);
      const res = await apiRequest<KitchenQueueData>('/api/admin/kitchen/queue');
      setData(res);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải danh sách món cần làm.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQueue();
    const interval = setInterval(loadQueue, 20000);
    return () => clearInterval(interval);
  }, []);

  const handleStartCooking = async (order: Order) => {
    try {
      setBusyOrderId(order.id);
      await apiRequest(`/api/admin/kitchen/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'preparing', note: 'Bếp đã tiếp nhận và bắt đầu chế biến' }),
      });
      notify(`Đơn ${order.orderCode} đã chuyển sang Đang chuẩn bị.`);
      await loadQueue();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Cập nhật trạng thái thất bại.', 'error');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleConfirmNotifyDone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifyTarget) return;
    try {
      setBusyOrderId(notifyTarget.id);
      await apiRequest(`/api/admin/kitchen/orders/${notifyTarget.id}/notify-done`, {
        method: 'POST',
        body: JSON.stringify({ note: kitchenNote }),
      });
      notify(`Đã gửi thông báo hoàn tất món cho đơn ${notifyTarget.orderCode} tới Quầy & Khách hàng!`);
      setNotifyTarget(null);
      setKitchenNote('');
      await loadQueue();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể gửi thông báo hoàn tất.', 'error');
    } finally {
      setBusyOrderId(null);
    }
  };

  const displayedOrders = (data?.orders ?? []).filter((o) =>
    filterTab === 'active' ? ['confirmed', 'preparing'].includes(o.status) : !['confirmed', 'preparing'].includes(o.status)
  );

  const getElapsedMinutes = (iso: string) => {
    const diff = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
    return diff < 60 ? `${diff} phút` : `${Math.floor(diff / 60)}g ${diff % 60}p`;
  };

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-[#111111]">Bảng điều phối bếp (KDS)</h1>
          <p className="text-xs text-neutral-500 mt-0.5">
            Theo dõi danh sách món cần làm, cập nhật tiến độ chế biến và gửi thông báo hoàn tất món cho quầy & khách.
          </p>
        </div>
        <button
          type="button"
          onClick={loadQueue}
          className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-4 py-1.5 text-xs font-semibold hover:bg-neutral-50 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Cập nhật ngay
        </button>
      </div>

      {/* KPI Strip */}
      <div className="no-print grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-neutral-200 p-4">
          <div className="text-xs text-neutral-500">Đơn chờ chế biến</div>
          <div className="mt-1 text-xl font-extrabold text-[#E60023] tabular-nums">
            {data?.summary.waitingCount ?? 0}
          </div>
        </div>
        <div className="rounded-2xl border border-neutral-200 p-4">
          <div className="text-xs text-neutral-500">Đang chế biến</div>
          <div className="mt-1 text-xl font-extrabold text-[#111111] tabular-nums">
            {data?.summary.preparingCount ?? 0}
          </div>
        </div>
        <div className="rounded-2xl border border-neutral-200 p-4">
          <div className="text-xs text-neutral-500">Tổng phần món cần làm</div>
          <div className="mt-1 text-xl font-extrabold text-[#111111] tabular-nums">
            {data?.summary.totalDishesPending ?? 0}
          </div>
        </div>
        <div className="rounded-2xl border border-neutral-200 p-4">
          <div className="text-xs text-neutral-500">Đã hoàn tất hôm nay</div>
          <div className="mt-1 text-xl font-extrabold text-emerald-700 tabular-nums">
            {data?.summary.readyTodayCount ?? 0}
          </div>
        </div>
      </div>

      <div className="no-print grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Aggregated Dishes To Cook */}
        <div className="xl:col-span-4 rounded-2xl border border-neutral-200 bg-white p-4">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
            <h2 className="text-sm font-bold text-[#111111]">Tổng hợp món cần làm</h2>
            <span className="text-xs font-semibold text-neutral-500 tabular-nums">
              {data?.aggregatedItems.length ?? 0} loại
            </span>
          </div>
          {loading ? (
            <div className="py-10 text-center text-xs text-neutral-400">Đang tải...</div>
          ) : !data || data.aggregatedItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-neutral-500">
              Hiện tại không có món nào đang chờ chế biến.
            </div>
          ) : (
            <div className="mt-2 divide-y divide-neutral-100">
              {data.aggregatedItems.map((agg) => (
                <div key={agg.key} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-[#111111] truncate">{agg.productName}</div>
                    <div className="text-[11px] text-neutral-500">
                      Cỡ {agg.sizeName} · {agg.orderCodes.length} đơn
                    </div>
                  </div>
                  <span className="rounded-lg bg-[#111111] text-white px-2.5 py-1 text-xs font-extrabold tabular-nums shrink-0">
                    × {agg.totalQuantity}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Order Tickets */}
        <div className="xl:col-span-8 space-y-3">
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setFilterTab('active')}
              className={`rounded-full px-4 py-1.5 font-semibold cursor-pointer ${
                filterTab === 'active'
                  ? 'bg-[#111111] text-white'
                  : 'border border-neutral-300 text-neutral-700 bg-white'
              }`}
            >
              Đang chờ & Đang nấu ({(data?.summary.waitingCount ?? 0) + (data?.summary.preparingCount ?? 0)})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('done')}
              className={`rounded-full px-4 py-1.5 font-semibold cursor-pointer ${
                filterTab === 'done'
                  ? 'bg-[#111111] text-white'
                  : 'border border-neutral-300 text-neutral-700 bg-white'
              }`}
            >
              Đã báo hoàn tất hôm nay ({data?.summary.readyTodayCount ?? 0})
            </button>
          </div>

          {loading ? (
            <div className="py-16 text-center text-xs text-neutral-400">Đang tải phiếu chế biến...</div>
          ) : displayedOrders.length === 0 ? (
            <div className="rounded-2xl border border-neutral-200 bg-white py-14 text-center text-xs text-neutral-500">
              {filterTab === 'active'
                ? 'Tất cả đơn hàng đã được chế biến xong!'
                : 'Chưa có đơn hoàn tất nào trong hôm nay.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {displayedOrders.map((order) => {
                const isPreparing = order.status === 'preparing';
                const isConfirmed = order.status === 'confirmed';
                const statusMeta = ORDER_STATUS_META[order.status];
                return (
                  <div
                    key={order.id}
                    className={`rounded-2xl border p-4 bg-white flex flex-col justify-between gap-3 ${
                      isPreparing ? 'border-[#E60023]' : 'border-neutral-200'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-neutral-100">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-extrabold text-sm text-[#111111]">{order.orderCode}</span>
                            <span className="text-[11px] font-semibold text-neutral-500">
                              {order.orderChannel === 'counter' ? 'Tại quầy' : 'Online'}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-neutral-500 flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {getElapsedMinutes(order.createdAt)} · {order.recipientName}
                          </div>
                        </div>
                        <span className={`text-xs font-bold ${statusMeta?.textClass || 'text-neutral-700'}`}>
                          {statusMeta?.label || order.status}
                        </span>
                      </div>

                      <div className="mt-3 space-y-2">
                        {order.items.map((it) => (
                          <div key={it.id} className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#111111]">
                              {it.productName}{' '}
                              <span className="font-normal text-neutral-500">({it.sizeName})</span>
                            </span>
                            <span className="font-extrabold text-[#111111] tabular-nums">× {it.quantity}</span>
                          </div>
                        ))}
                      </div>

                      {order.customerNote && (
                        <div className="mt-3 rounded-xl bg-neutral-100 px-3 py-2 text-xs text-neutral-800">
                          <strong>Ghi chú khách:</strong> {order.customerNote}
                        </div>
                      )}

                      {order.kitchenNotifiedAt && (
                        <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Đã báo hoàn tất lúc {formatDateTime(order.kitchenNotifiedAt)}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-2">
                        {isConfirmed && (
                          <button
                            type="button"
                            disabled={busyOrderId === order.id}
                            onClick={() => handleStartCooking(order)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] hover:bg-neutral-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                          >
                            <Flame className="w-3.5 h-3.5" /> Bắt đầu chế biến
                          </button>
                        )}
                        {(isConfirmed || isPreparing) && (
                          <button
                            type="button"
                            disabled={busyOrderId === order.id}
                            onClick={() => {
                              setNotifyTarget(order);
                              setKitchenNote('');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#E60023] hover:bg-[#C8001E] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                          >
                            <BellRing className="w-3.5 h-3.5" /> Báo hoàn tất món
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setSlipOrder(order)}
                        className="rounded-lg border border-neutral-300 p-2 text-neutral-700 hover:border-[#111111] cursor-pointer"
                        title="In phiếu chế biến"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Confirm Kitchen Completion Notification Modal */}
      {notifyTarget && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleConfirmNotifyDone}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-neutral-200 space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
              <h2 className="text-base font-bold text-[#111111]">Gửi thông báo hoàn tất món</h2>
              <button type="button" onClick={() => setNotifyTarget(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-neutral-600">
              Đơn hàng <strong className="font-mono text-[#111111]">{notifyTarget.orderCode}</strong> (
              {notifyTarget.recipientName}) sẽ chuyển sang sẵn sàng bàn giao và gửi thông báo tới{' '}
              <strong>Nhân viên tại quầy</strong> cùng <strong>Khách hàng</strong>.
            </p>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Lời nhắn từ bếp (tùy chọn)</label>
              <input
                type="text"
                value={kitchenNote}
                onChange={(e) => setKitchenNote(e.target.value)}
                placeholder="VD: Đã ra đủ món nóng hổi, quầy nhận ngay tại cửa số 1"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs focus:border-[#111111] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNotifyTarget(null)}
                className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busyOrderId === notifyTarget.id}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E60023] hover:bg-[#C8001E] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5" /> Gửi thông báo hoàn tất
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Printable Kitchen Prep Slip Modal */}
      {slipOrder && (
        <div className="print-modal fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="print-modal-card w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-neutral-200">
            <div className="text-center border-b-2 border-dashed border-neutral-900 pb-3">
              <div className="inline-flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-wider text-[#111111]">
                <UtensilsCrossed className="w-4 h-4" /> PHIẾU CHẾ BIẾN BẾP — QUADBITE
              </div>
              <div className="mt-1 font-mono text-lg font-extrabold">{slipOrder.orderCode}</div>
              <div className="text-xs text-neutral-600">{formatDateTime(slipOrder.createdAt)}</div>
            </div>
            <div className="py-3 text-xs border-b border-dashed border-neutral-300 space-y-1">
              <div>
                <strong>Kênh đơn:</strong> {slipOrder.orderChannel === 'counter' ? 'Tại quầy' : 'Đặt trực tuyến'}
              </div>
              <div>
                <strong>Phục vụ / Giao:</strong> {slipOrder.deliveryAddress}
              </div>
              {slipOrder.customerNote && (
                <div className="rounded-lg bg-neutral-100 p-2 font-semibold">Ghi chú: {slipOrder.customerNote}</div>
              )}
            </div>
            <div className="py-3 space-y-2.5">
              {slipOrder.items.map((it) => (
                <div key={it.id} className="flex items-center justify-between text-sm font-bold text-[#111111]">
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
                onClick={() => setSlipOrder(null)}
                className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> In phiếu ngay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
