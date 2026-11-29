import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Download, Printer } from 'lucide-react';
import { apiRequest, exportToExcelCSV, formatDateTime, formatVND, ORDER_STATUS_META } from '../../lib/api.ts';
import { AnalyticsData } from '../../types.ts';
import { useApp } from '../../context/AppContext.tsx';

interface OverviewAnalyticsViewProps {
  mode: 'overview' | 'analytics';
}

const CHART_COLORS = ['#111111', '#E60023', '#525252', '#A3A3A3', '#D4D4D4', '#737373'];

export const OverviewAnalyticsView: React.FC<OverviewAnalyticsViewProps> = ({ mode }) => {
  const { user, notify } = useApp();
  const [preset, setPreset] = useState<'today' | '7d' | '30d' | 'month' | 'year' | 'custom'>('30d');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [revGranularity, setRevGranularity] = useState<'day' | 'month' | 'year'>('day');
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({ preset });
      if (preset === 'custom' && fromDate) params.set('from', fromDate);
      if (preset === 'custom' && toDate) params.set('to', toDate);
      const res = await apiRequest<AnalyticsData>(`/api/admin/analytics?${params.toString()}`);
      setData(res);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải báo cáo thống kê.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [preset, fromDate, toDate]);

  const handleExportCSV = () => {
    if (!data) return;
    exportToExcelCSV(
      `QuadBite_BaoCao_${preset}`,
      ['Mã đơn', 'Khách hàng', 'Trạng thái', 'Phương thức', 'Tổng tiền (VNĐ)', 'Thời gian'],
      data.recentOrders.map((o) => [
        o.orderCode,
        o.recipientName,
        ORDER_STATUS_META[o.status]?.label || o.status,
        o.paymentMethod.toUpperCase(),
        o.totalAmount,
        formatDateTime(o.createdAt),
      ])
    );
    notify('Đã xuất file báo cáo Excel (.csv).');
  };

  const revenueSeries =
    revGranularity === 'month'
      ? data?.revenueByMonth ?? []
      : revGranularity === 'year'
      ? data?.revenueByYear ?? []
      : data?.revenueByDay ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-[#111111]">
            {mode === 'overview' ? 'Tổng quan cửa hàng QuadBite' : 'Thống kê doanh thu & Báo cáo'}
          </h1>
          <p className="text-xs text-neutral-500 mt-0.5">
            Dữ liệu tổng hợp trực tiếp từ cơ sở dữ liệu PostgreSQL.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {(['today', '7d', '30d', 'month', 'year', 'custom'] as const).map((p) => {
            const labels: Record<string, string> = {
              today: 'Hôm nay',
              '7d': '7 ngày',
              '30d': '30 ngày',
              month: 'Tháng này',
              year: 'Năm nay',
              custom: 'Tùy chọn',
            };
            return (
              <button
                key={p}
                type="button"
                onClick={() => setPreset(p)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                  preset === p
                    ? 'bg-[#111111] text-white border-[#111111]'
                    : 'bg-white text-neutral-700 border-neutral-300 hover:border-[#111111]'
                }`}
              >
                {labels[p]}
              </button>
            );
          })}

          {preset === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-lg border border-neutral-300 px-2.5 py-1 text-xs"
              />
              <span className="text-xs text-neutral-400">đến</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-lg border border-neutral-300 px-2.5 py-1 text-xs"
              />
            </div>
          )}

          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral-400 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#111111] hover:bg-neutral-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Xuất Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Xuất PDF
          </button>
        </div>
      </div>

      {loading || !data ? (
        <div className="py-16 text-center text-sm text-neutral-400">Đang tổng hợp dữ liệu...</div>
      ) : (
        <>
          {/* Clean Compact KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            <div className="rounded-2xl border border-neutral-200 p-4">
              <div className="text-xs text-neutral-500">Tổng doanh thu</div>
              <div className="mt-1.5 text-lg font-extrabold text-[#E60023] tabular-nums">
                {formatVND(data.summary.totalRevenue)}
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 p-4">
              <div className="text-xs text-neutral-500">Tổng đơn hàng</div>
              <div className="mt-1.5 text-lg font-extrabold text-[#111111] tabular-nums">
                {data.summary.totalOrders}
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 p-4">
              <div className="text-xs text-neutral-500">Đang xử lý</div>
              <div className="mt-1.5 text-lg font-extrabold text-[#111111] tabular-nums">
                {data.summary.processingOrders}
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 p-4">
              <div className="text-xs text-neutral-500">Đã hoàn thành</div>
              <div className="mt-1.5 text-lg font-extrabold text-emerald-700 tabular-nums">
                {data.summary.completedOrders}
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 p-4">
              <div className="text-xs text-neutral-500">Khách hàng</div>
              <div className="mt-1.5 text-lg font-extrabold text-[#111111] tabular-nums">
                {data.summary.totalCustomers}
              </div>
            </div>
            <div className="rounded-2xl border border-neutral-200 p-4">
              <div className="text-xs text-neutral-500">
                {user?.roleCode === 'owner' ? 'Lợi nhuận ước tính' : 'Món đang bán'}
              </div>
              <div className="mt-1.5 text-lg font-extrabold text-[#111111] tabular-nums">
                {user?.roleCode === 'owner'
                  ? formatVND(data.summary.estimatedProfit)
                  : data.summary.activeProducts}
              </div>
            </div>
          </div>

          {/* Low Stock Warning Strip (if any) */}
          {data.lowStockIngredients.length > 0 && (
            <div className="rounded-2xl border border-red-200 bg-red-50/50 p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-[#E60023]">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Cảnh báo kho: {data.lowStockIngredients.length} nguyên liệu sắp hết —{' '}
                  {data.lowStockIngredients
                    .map((i) => `${i.name} (còn ${i.stockQuantity} ${i.unit})`)
                    .join(', ')}
                </span>
              </div>
            </div>
          )}

          {/* Charts Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Revenue Chart */}
            <div className="xl:col-span-8 rounded-2xl border border-neutral-200 p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-[#111111]">Biểu đồ doanh thu</h2>
                <div className="flex gap-1 text-xs">
                  {(['day', 'month', 'year'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setRevGranularity(g)}
                      className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer ${
                        revGranularity === g ? 'bg-[#111111] text-white' : 'text-neutral-600 hover:bg-neutral-100'
                      }`}
                    >
                      {g === 'day' ? 'Theo ngày' : g === 'month' ? 'Theo tháng' : 'Theo năm'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-64 w-full">
                {revenueSeries.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-neutral-400">
                    Chưa có dữ liệu doanh thu trong khoảng thời gian này.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={revenueSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#ececec" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                      <Tooltip formatter={(val) => formatVND(Number(val))} />
                      <Bar dataKey="revenue" name="Doanh thu" fill="#E60023" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Orders by Status */}
            <div className="xl:col-span-4 rounded-2xl border border-neutral-200 p-5">
              <h2 className="text-sm font-bold text-[#111111] mb-4">Đơn hàng theo trạng thái</h2>
              <div className="h-52 w-full">
                {(() => {
                  const activeStatusData = data.ordersByStatus.filter((s) => s.count > 0);
                  if (activeStatusData.length === 0) {
                    return (
                      <div className="h-full flex items-center justify-center text-xs text-neutral-400">
                        Chưa có đơn hàng trong khoảng thời gian này.
                      </div>
                    );
                  }
                  return (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={activeStatusData}
                          dataKey="count"
                          nameKey="label"
                          innerRadius={45}
                          outerRadius={75}
                          paddingAngle={2}
                        >
                          {activeStatusData.map((entry, idx) => (
                            <Cell key={entry.status} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  );
                })()}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs">
                {data.ordersByStatus.map((s) => (
                  <div key={s.status} className="flex justify-between text-neutral-600">
                    <span>{s.label}</span>
                    <strong className="text-[#111111] tabular-nums">{s.count}</strong>
                  </div>
                ))}
              </div>
            </div>

            {/* Top Selling Products */}
            <div className="xl:col-span-6 rounded-2xl border border-neutral-200 p-5">
              <h2 className="text-sm font-bold text-[#111111] mb-3">Top món ăn bán chạy</h2>
              <div className="divide-y divide-neutral-100 text-xs">
                {data.topProducts.length === 0 ? (
                  <div className="py-6 text-center text-neutral-400">Chưa có dữ liệu món bán.</div>
                ) : (
                  data.topProducts.map((tp, idx) => (
                    <div key={tp.name} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-neutral-100 text-[11px] font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-semibold text-[#111111] truncate">{tp.name}</span>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <span className="text-neutral-500 mr-3">{tp.quantity} phần</span>
                        <strong className="text-[#111111]">{formatVND(tp.revenue)}</strong>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Revenue by Category */}
            <div className="xl:col-span-6 rounded-2xl border border-neutral-200 p-5">
              <h2 className="text-sm font-bold text-[#111111] mb-3">Doanh thu theo danh mục</h2>
              <div className="h-56 w-full">
                {data.revenueByCategory.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-neutral-400">
                    Chưa có dữ liệu danh mục.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.revenueByCategory} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#ececec" />
                      <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                      <YAxis type="category" dataKey="category" width={85} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val) => formatVND(Number(val))} />
                      <Bar dataKey="revenue" name="Doanh thu" fill="#111111" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* Recent Orders Table on Overview */}
          {mode === 'overview' && (
            <div className="rounded-2xl border border-neutral-200 overflow-x-auto">
              <div className="px-4 py-3 border-b border-neutral-200 text-sm font-bold text-[#111111]">
                Đơn hàng gần đây
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-100 text-neutral-500">
                    <th className="py-2.5 px-4">Mã đơn</th>
                    <th className="py-2.5 px-3">Khách hàng</th>
                    <th className="py-2.5 px-3">Trạng thái</th>
                    <th className="py-2.5 px-3 text-right">Tổng tiền</th>
                    <th className="py-2.5 px-4 text-right">Thời gian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {data.recentOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 px-4 font-mono font-bold">{o.orderCode}</td>
                      <td className="py-2.5 px-3">{o.recipientName}</td>
                      <td className={`py-2.5 px-3 font-semibold ${ORDER_STATUS_META[o.status]?.textClass}`}>
                        {ORDER_STATUS_META[o.status]?.label || o.status}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold tabular-nums">{formatVND(o.totalAmount)}</td>
                      <td className="py-2.5 px-4 text-right text-neutral-500 tabular-nums">
                        {formatDateTime(o.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
};
