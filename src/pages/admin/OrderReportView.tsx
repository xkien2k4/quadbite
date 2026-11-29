import React, { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  apiRequest,
  exportToExcelCSV,
  formatDateTime,
  formatVND,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
} from '../../lib/api.ts';
import { OrderReportData } from '../../types.ts';
import { useApp } from '../../context/AppContext.tsx';

export const OrderReportView: React.FC = () => {
  const { notify } = useApp();
  const [data, setData] = useState<OrderReportData | null>(null);
  const [loading, setLoading] = useState(true);

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');

  const loadReport = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (paymentFilter !== 'all') params.set('paymentMethod', paymentFilter);
      if (channelFilter !== 'all') params.set('orderChannel', channelFilter);
      const res = await apiRequest<OrderReportData>(`/api/admin/reports/orders?${params.toString()}`);
      setData(res);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải báo cáo đơn hàng.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [fromDate, toDate, statusFilter, paymentFilter, channelFilter]);

  const handleExport = () => {
    if (!data) return;
    exportToExcelCSV(
      'QuadBite_BaoCaoDonHang',
      ['Mã đơn', 'Kênh bán', 'Khách hàng', 'SĐT', 'Số món', 'Thanh toán', 'Trạng thái', 'Tổng tiền (VNĐ)', 'Thời gian'],
      data.orders.map((o) => [
        o.orderCode,
        o.orderChannel === 'counter' ? 'Tại quầy (POS)' : 'Online',
        o.recipientName,
        o.recipientPhone,
        o.items.reduce((s, i) => s + i.quantity, 0),
        PAYMENT_METHOD_LABELS[o.paymentMethod] || o.paymentMethod,
        ORDER_STATUS_META[o.status]?.label || o.status,
        o.totalAmount,
        formatDateTime(o.createdAt),
      ])
    );
    notify('Đã xuất báo cáo đơn hàng (.csv).');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-[#111111]">Báo cáo đơn hàng chi tiết</h1>
          <p className="text-xs text-neutral-500 mt-0.5">
            Phân tích đơn hàng theo kênh bán (Online / Tại quầy), trạng thái, phương thức thanh toán và đổi trả.
          </p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral-400 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#111111] hover:bg-neutral-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Xuất Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> In báo cáo
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="no-print rounded-2xl border border-neutral-200 p-3.5 flex flex-wrap items-center gap-2.5 text-xs bg-white">
        <div className="flex items-center gap-1.5">
          <span className="text-neutral-500">Từ ngày:</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-neutral-300 px-2.5 py-1.5"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-neutral-500">Đến ngày:</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-neutral-300 px-2.5 py-1.5"
          />
        </div>
        <select
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value)}
          className="rounded-lg border border-neutral-300 px-2.5 py-1.5 bg-white"
        >
          <option value="all">Mọi kênh bán</option>
          <option value="online">Đặt trực tuyến (Online)</option>
          <option value="counter">Đơn tại quầy (POS)</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-neutral-300 px-2.5 py-1.5 bg-white"
        >
          <option value="all">Mọi trạng thái</option>
          {Object.entries(ORDER_STATUS_META).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="rounded-lg border border-neutral-300 px-2.5 py-1.5 bg-white"
        >
          <option value="all">Mọi phương thức TT</option>
          <option value="cod">Tiền mặt / COD</option>
          <option value="bank">Chuyển khoản</option>
        </select>
      </div>

      {loading || !data ? (
        <div className="py-16 text-center text-xs text-neutral-400">Đang tổng hợp báo cáo đơn hàng...</div>
      ) : (
        <>
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            <div className="rounded-2xl border border-neutral-200 p-4">
              <div className="text-xs text-neutral-500">Tổng số đơn</div>
              <div className="mt-1 text-lg font-extrabold text-[#111111] tabular-nums">{data.summary.totalOrders}</div>
            </div>
            <div className="rounded-2xl border border-neutral-200 p-4">
              <div className="text-xs text-neutral-500">Doanh thu hợp lệ</div>
              <div className="mt-1 text-lg font-extrabold text-[#E60023] tabular-nums">
                {formatVND(data.summary.totalRevenue)}
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 p-4">
              <div className="text-xs text-neutral-500">Giá trị TB / đơn</div>
              <div className="mt-1 text-lg font-extrabold text-[#111111] tabular-nums">
                {formatVND(data.summary.avgOrderValue)}
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 p-4">
              <div className="text-xs text-neutral-500">Online / Tại quầy</div>
              <div className="mt-1 text-lg font-extrabold text-[#111111] tabular-nums">
                {data.summary.onlineOrders} / {data.summary.counterOrders}
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 p-4">
              <div className="text-xs text-neutral-500">Tỷ lệ hủy đơn</div>
              <div className="mt-1 text-lg font-extrabold text-[#111111] tabular-nums">{data.summary.cancelRate}%</div>
            </div>
            <div className="rounded-2xl border border-neutral-200 p-4">
              <div className="text-xs text-neutral-500">Đổi trả / Hoàn</div>
              <div className="mt-1 text-sm font-extrabold text-[#111111] tabular-nums">
                {data.summary.returnsCount} phiếu ({formatVND(data.summary.totalRefunded)})
              </div>
            </div>
          </div>

          {/* Breakdown Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
            <div className="rounded-2xl border border-neutral-200 p-4">
              <h2 className="text-sm font-bold text-[#111111] mb-3">Theo trạng thái</h2>
              <div className="space-y-2">
                {data.byStatus.map((row) => (
                  <div key={row.status} className="flex justify-between items-center">
                    <span className="text-neutral-600">{row.label}</span>
                    <span className="tabular-nums">
                      <strong>{row.count}</strong> · {formatVND(row.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 p-4">
              <h2 className="text-sm font-bold text-[#111111] mb-3">Theo kênh bán hàng</h2>
              <div className="space-y-2">
                {data.byChannel.map((row) => (
                  <div key={row.channel} className="flex justify-between items-center">
                    <span className="text-neutral-600">{row.label}</span>
                    <span className="tabular-nums">
                      <strong>{row.count}</strong> · {formatVND(row.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 p-4">
              <h2 className="text-sm font-bold text-[#111111] mb-3">Theo thanh toán</h2>
              <div className="space-y-2">
                {data.byPayment.map((row) => (
                  <div key={row.method} className="flex justify-between items-center">
                    <span className="text-neutral-600">{row.label}</span>
                    <span className="tabular-nums">
                      <strong>{row.count}</strong> · {formatVND(row.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Full Order Report Table */}
          <div className="rounded-2xl border border-neutral-200 overflow-x-auto bg-white">
            <table className="w-full text-left border-collapse min-w-[900px] text-xs">
              <thead>
                <tr className="border-b border-neutral-200 font-bold text-[#111111]">
                  <th className="py-3 px-4">Mã đơn</th>
                  <th className="py-3 px-3">Kênh</th>
                  <th className="py-3 px-3">Khách hàng</th>
                  <th className="py-3 px-3">Chi tiết món</th>
                  <th className="py-3 px-3">Thanh toán</th>
                  <th className="py-3 px-3">Trạng thái</th>
                  <th className="py-3 px-3 text-right">Tổng tiền</th>
                  <th className="py-3 px-4 text-right">Thời gian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {data.orders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-neutral-500">
                      Không có đơn hàng nào khớp bộ lọc.
                    </td>
                  </tr>
                ) : (
                  data.orders.map((o) => (
                    <tr key={o.id} className="hover:bg-neutral-50/70">
                      <td className="py-2.5 px-4 font-mono font-bold text-[#111111]">{o.orderCode}</td>
                      <td className="py-2.5 px-3">{o.orderChannel === 'counter' ? 'Tại quầy' : 'Online'}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold">{o.recipientName}</div>
                        <div className="text-[11px] text-neutral-500">{o.recipientPhone}</div>
                      </td>
                      <td className="py-2.5 px-3 text-neutral-600 max-w-[220px]">
                        <div className="line-clamp-1">
                          {o.items.map((it) => `${it.productName} ×${it.quantity}`).join(', ')}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 uppercase text-[11px]">{o.paymentMethod}</td>
                      <td className={`py-2.5 px-3 font-semibold ${ORDER_STATUS_META[o.status]?.textClass}`}>
                        {ORDER_STATUS_META[o.status]?.label || o.status}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold tabular-nums">{formatVND(o.totalAmount)}</td>
                      <td className="py-2.5 px-4 text-right text-neutral-500 tabular-nums">
                        {formatDateTime(o.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
