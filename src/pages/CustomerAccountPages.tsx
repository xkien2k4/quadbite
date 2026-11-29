import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCircle2,
  MapPin,
  Package,
  Printer,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import {
  apiRequest,
  formatDateTime,
  formatVND,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../lib/api.ts';
import { Address, Order } from '../types.ts';
import { useApp } from '../context/AppContext.tsx';
import { FoodImage } from '../components/FoodImage.tsx';

// ======================== PROFILE & ADDRESSES PAGE ========================

export const ProfilePage: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const { user, refreshUser, notify, askConfirm } = useApp();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addrForm, setAddrForm] = useState({
    label: 'Nhà riêng',
    recipientName: user?.fullName || '',
    phone: user?.phone || '',
    addressLine: '',
    note: '',
    isDefault: false,
  });

  const loadAddresses = async () => {
    try {
      setAddresses(await apiRequest<Address[]>('/api/addresses'));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone || '');
      loadAddresses();
    }
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ fullName, phone }),
      });
      await refreshUser();
      notify('Đã cập nhật thông tin cá nhân.');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Cập nhật thất bại.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setPwBusy(true);
      await apiRequest('/api/auth/change-password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      notify('Đổi mật khẩu thành công.');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Đổi mật khẩu thất bại.', 'error');
    } finally {
      setPwBusy(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/addresses', { method: 'POST', body: JSON.stringify(addrForm) });
      setAddrForm({ label: 'Nhà riêng', recipientName: user?.fullName || '', phone: user?.phone || '', addressLine: '', note: '', isDefault: false });
      notify('Đã thêm địa chỉ giao hàng.');
      await loadAddresses();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể thêm địa chỉ.', 'error');
    }
  };

  if (!user) return null;

  return (
    <div className="mx-auto max-w-[1160px] px-4 py-4">
      <div className="rounded-2xl bg-white p-6 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100">
        <div className="flex items-center justify-between pb-4 border-b border-neutral-100">
          <h1 className="text-lg font-bold text-[#111111]">Thông tin cá nhân & Sổ địa chỉ</h1>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral-400 px-4 py-1.5 text-xs font-medium hover:bg-neutral-50 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại thực đơn
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-6">
            <form onSubmit={handleSaveProfile} className="rounded-2xl border border-neutral-200 p-5 space-y-3.5">
              <h2 className="text-sm font-bold text-[#111111]">Hồ sơ tài khoản</h2>
              <div className="text-xs text-neutral-500">
                Vai trò: <strong className="text-[#111111]">{user.roleName}</strong> · Email: {user.email}
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Họ và tên</label>
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Số điện thoại</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3.5 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#111111] hover:bg-neutral-800 px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                {saving ? 'Đang lưu...' : 'Lưu thông tin'}
              </button>
            </form>

            <form onSubmit={handleChangePassword} className="rounded-2xl border border-neutral-200 p-5 space-y-3.5">
              <h2 className="text-sm font-bold text-[#111111]">Đổi mật khẩu</h2>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Mật khẩu hiện tại"
                className="w-full rounded-xl border border-neutral-300 px-3.5 py-2 text-sm"
              />
              <input
                required
                minLength={6}
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mật khẩu mới (tối thiểu 6 ký tự)"
                className="w-full rounded-xl border border-neutral-300 px-3.5 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={pwBusy}
                className="rounded-xl border border-[#111111] px-5 py-2 text-xs font-semibold text-[#111111] hover:bg-neutral-50 cursor-pointer"
              >
                {pwBusy ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl border border-neutral-200 p-5">
              <h2 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                <MapPin className="w-4 h-4" /> Địa chỉ giao hàng ({addresses.length})
              </h2>

              <form onSubmit={handleAddAddress} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-neutral-50 p-4 rounded-xl border border-neutral-200">
                <select
                  value={addrForm.label}
                  onChange={(e) => setAddrForm((f) => ({ ...f, label: e.target.value }))}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="Nhà riêng">Nhà riêng</option>
                  <option value="Công ty">Công ty</option>
                  <option value="Khách sạn">Khách sạn</option>
                </select>
                <input
                  required
                  type="text"
                  value={addrForm.recipientName}
                  onChange={(e) => setAddrForm((f) => ({ ...f, recipientName: e.target.value }))}
                  placeholder="Tên người nhận *"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  required
                  type="tel"
                  value={addrForm.phone}
                  onChange={(e) => setAddrForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="Số điện thoại *"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={addrForm.note}
                  onChange={(e) => setAddrForm((f) => ({ ...f, note: e.target.value }))}
                  placeholder="Ghi chú"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  required
                  type="text"
                  value={addrForm.addressLine}
                  onChange={(e) => setAddrForm((f) => ({ ...f, addressLine: e.target.value }))}
                  placeholder="Địa chỉ chi tiết *"
                  className="sm:col-span-2 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
                />
                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="submit"
                    className="rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 cursor-pointer"
                  >
                    + Thêm địa chỉ mới
                  </button>
                </div>
              </form>

              <div className="mt-4 space-y-2.5">
                {addresses.map((a) => (
                  <div key={a.id} className="flex items-start justify-between gap-3 rounded-xl border border-neutral-200 p-3.5">
                    <div>
                      <div className="text-sm font-bold">
                        {a.label} {a.isDefault && <span className="text-xs text-[#E60023]">· Mặc định</span>}
                      </div>
                      <div className="text-xs text-neutral-700">
                        {a.recipientName} · {a.phone}
                      </div>
                      <div className="text-xs text-neutral-500 mt-0.5">{a.addressLine}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      {!a.isDefault && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiRequest(`/api/addresses/${a.id}/default`, { method: 'PATCH' });
                              notify('Đã đặt mặc định.');
                              await loadAddresses();
                            } catch (err: unknown) {
                              notify(err instanceof Error ? err.message : 'Không thể đặt địa chỉ mặc định.', 'error');
                            }
                          }}
                          className="rounded-lg border border-neutral-300 px-2.5 py-1 text-xs hover:bg-neutral-50 cursor-pointer"
                        >
                          Đặt mặc định
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          askConfirm({
                            title: 'Xóa địa chỉ',
                            message: `Xóa địa chỉ "${a.label}"?`,
                            danger: true,
                            onConfirm: async () => {
                              await apiRequest(`/api/addresses/${a.id}`, { method: 'DELETE' });
                              loadAddresses();
                            },
                          })
                        }
                        className="p-1.5 text-neutral-400 hover:text-[#E60023] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ======================== ORDER HISTORY PAGE ========================

export const OrderHistoryPage: React.FC<{
  onBack: () => void;
  onTrackOrder: (orderCode: string) => void;
}> = ({ onBack, onTrackOrder }) => {
  const { notify, askConfirm } = useApp();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewTarget, setReviewTarget] = useState<{ orderId: number; productId: number; productName: string } | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      setOrders(await apiRequest<Order[]>('/api/orders/my'));
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải lịch sử đơn hàng.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCancel = (order: Order) => {
    askConfirm({
      title: `Hủy đơn hàng #${order.orderCode}`,
      message: 'Bạn có chắc chắn muốn hủy đơn hàng này không?',
      confirmLabel: 'Xác nhận hủy đơn',
      danger: true,
      onConfirm: async () => {
        await apiRequest(`/api/orders/${order.id}/cancel`, { method: 'PATCH', body: JSON.stringify({}) });
        notify('Đã hủy đơn hàng.');
        await load();
      },
    });
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    try {
      setReviewBusy(true);
      await apiRequest('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          productId: reviewTarget.productId,
          orderId: reviewTarget.orderId,
          rating,
          comment,
        }),
      });
      setReviewTarget(null);
      setComment('');
      notify('Cảm ơn bạn đã đánh giá món ăn!');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể gửi đánh giá lúc này.', 'error');
    } finally {
      setReviewBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1160px] px-4 py-4">
      <div className="rounded-2xl bg-white p-6 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100">
        <div className="flex items-center justify-between pb-4 border-b border-neutral-100">
          <h1 className="text-lg font-bold text-[#111111]">Lịch sử đơn hàng của bạn</h1>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral-400 px-4 py-1.5 text-xs font-medium hover:bg-neutral-50 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại thực đơn
          </button>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-neutral-500">Đang tải danh sách đơn hàng...</div>
        ) : orders.length === 0 ? (
          <div className="py-14 text-center">
            <Package className="w-10 h-10 text-neutral-300 mx-auto" />
            <p className="mt-3 text-sm font-semibold text-neutral-700">Bạn chưa có đơn hàng nào</p>
            <button
              type="button"
              onClick={onBack}
              className="mt-4 rounded-full bg-[#E60023] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Đặt món ngay
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {orders.map((order) => {
              const meta = ORDER_STATUS_META[order.status] || { label: order.status, textClass: 'text-neutral-700' };
              return (
                <div key={order.id} className="rounded-2xl border border-neutral-200 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100">
                    <div className="flex items-center gap-3 text-sm">
                      <span className="font-mono font-bold text-[#111111]">{order.orderCode}</span>
                      <span className="text-neutral-300">·</span>
                      <span className="text-xs text-neutral-500">{formatDateTime(order.createdAt)}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-bold">
                      <span className={meta.textClass}>{meta.label}</span>
                      <span className="text-neutral-300">·</span>
                      <span className="text-neutral-600">{PAYMENT_STATUS_LABELS[order.paymentStatus]}</span>
                    </div>
                  </div>

                  <div className="mt-3 divide-y divide-neutral-100">
                    {order.items.map((item) => (
                      <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <FoodImage src={item.productImage} alt={item.productName} className="w-12 h-12 rounded-lg shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#111111] truncate">
                              {item.productName} <span className="text-xs text-neutral-400">({item.sizeName})</span>
                            </div>
                            <div className="text-xs text-neutral-500 tabular-nums">
                              SL: {item.quantity} × {formatVND(item.unitPrice)}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          {order.status === 'completed' && item.productId && (
                            <button
                              type="button"
                              onClick={() =>
                                setReviewTarget({
                                  orderId: order.id,
                                  productId: item.productId!,
                                  productName: item.productName,
                                })
                              }
                              className="rounded-lg border border-neutral-300 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:border-[#111111] cursor-pointer"
                            >
                              Đánh giá
                            </button>
                          )}
                          <span className="text-sm font-bold text-[#111111] tabular-nums">
                            {formatVND(item.totalPrice)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 pt-3 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-neutral-500">
                      {PAYMENT_METHOD_LABELS[order.paymentMethod]} · Giao tới: {order.deliveryAddress}
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-extrabold text-[#E60023] tabular-nums">
                        Tổng: {formatVND(order.totalAmount)}
                      </span>
                      {order.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => handleCancel(order)}
                          className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-[#E60023] hover:bg-red-50 cursor-pointer"
                        >
                          Hủy đơn
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onTrackOrder(order.orderCode)}
                        className="rounded-lg bg-[#111111] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800 cursor-pointer"
                      >
                        Chi tiết & Theo dõi
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleReviewSubmit} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-neutral-200">
            <h3 className="text-base font-bold text-[#111111]">Đánh giá: {reviewTarget.productName}</h3>
            <div className="mt-3 flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((s) => (
                <button key={s} type="button" onClick={() => setRating(s)} className="cursor-pointer">
                  <Star className={`w-6 h-6 ${s <= rating ? 'fill-amber-400 text-amber-400' : 'text-neutral-300'}`} />
                </button>
              ))}
            </div>
            <textarea
              required
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Chia sẻ trải nghiệm hương vị và chất lượng món ăn..."
              className="mt-3 w-full rounded-xl border border-neutral-300 p-3 text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={reviewBusy}
                className="rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {reviewBusy ? 'Đang gửi...' : 'Gửi đánh giá'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

// ======================== ORDER TRACKING PAGE ========================

const TRACK_STEPS = [
  { key: 'pending', label: 'Chờ xác nhận' },
  { key: 'confirmed', label: 'Đã xác nhận' },
  { key: 'preparing', label: 'Đang chuẩn bị' },
  { key: 'delivering', label: 'Đang giao hàng' },
  { key: 'completed', label: 'Đã hoàn thành' },
];

export const OrderTrackingPage: React.FC<{ initialOrderCode?: string; onBack: () => void }> = ({
  initialOrderCode = '',
  onBack,
}) => {
  const { user, notify } = useApp();
  const [codeInput, setCodeInput] = useState(initialOrderCode);
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(false);

  const searchOrder = async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    try {
      setLoading(true);
      setError('');
      const data = await apiRequest<Order>(`/api/orders/track/${encodeURIComponent(clean)}`);
      setOrder(data);
    } catch (err: unknown) {
      setOrder(null);
      setError(err instanceof Error ? err.message : 'Không tìm thấy đơn hàng.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialOrderCode) {
      setCodeInput(initialOrderCode);
      searchOrder(initialOrderCode);
    }
  }, [initialOrderCode]);

  const currentStepIdx = order ? TRACK_STEPS.findIndex((s) => s.key === order.status) : -1;

  return (
    <div className="mx-auto max-w-[1040px] px-4 py-4">
      <div className="rounded-2xl bg-white p-6 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-100">
          <h1 className="text-lg font-bold text-[#111111]">Theo dõi đơn hàng</h1>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral-400 px-4 py-1.5 text-xs font-medium hover:bg-neutral-50 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại thực đơn
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            searchOrder(codeInput);
          }}
          className="no-print mt-4 flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Nhập mã đơn hàng (VD: QB-20261119-0005)"
              className="w-full rounded-full border border-neutral-300 pl-10 pr-4 py-2.5 text-sm font-mono focus:border-[#111111] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="rounded-full bg-[#111111] hover:bg-neutral-800 px-6 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            {loading ? 'Đang tìm...' : 'Tra cứu'}
          </button>
        </form>

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-[#E60023]">
            {error}
          </div>
        )}

        {order && (
          <div className="mt-6 space-y-6">
            {/* Print-friendly Header */}
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs text-neutral-500">Mã đơn hàng</div>
                <div className="text-2xl font-mono font-extrabold text-[#111111]">{order.orderCode}</div>
                <div className="text-xs text-neutral-500 mt-0.5">Đặt lúc: {formatDateTime(order.createdAt)}</div>
              </div>
              <div className="no-print flex items-center gap-2">
                {user && order.paymentMethod !== 'cod' && order.paymentStatus !== 'paid' && order.status !== 'cancelled' && (
                  <button
                    type="button"
                    disabled={paying}
                    onClick={async () => {
                      setPaying(true);
                      try {
                        await apiRequest(`/api/orders/${order.id}/simulate-pay`, { method: 'POST' });
                        notify('Đã ghi nhận xác nhận chuyển khoản!');
                        await searchOrder(order.orderCode);
                      } catch (err: unknown) {
                        notify(err instanceof Error ? err.message : 'Không thể xác nhận thanh toán.', 'error');
                      } finally {
                        setPaying(false);
                      }
                    }}
                    className="rounded-xl bg-[#E60023] hover:bg-[#C8001E] px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                  >
                    {paying ? 'Đang xác nhận...' : 'Xác nhận đã chuyển khoản'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-300 px-4 py-2 text-xs font-semibold text-[#111111] hover:bg-neutral-50 cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> In hóa đơn
                </button>
              </div>
            </div>

            {/* Progress Stepper */}
            {order.status === 'cancelled' ? (
              <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm font-semibold text-[#E60023]">
                Đơn hàng này đã bị hủy.
              </div>
            ) : (
              <div className="grid grid-cols-5 gap-2">
                {TRACK_STEPS.map((st, idx) => {
                  const done = idx <= currentStepIdx;
                  return (
                    <div key={st.key} className="flex flex-col items-center text-center">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                          done ? 'bg-[#111111] text-white' : 'bg-neutral-100 text-neutral-400'
                        }`}
                      >
                        {done ? <Check className="w-4 h-4" /> : idx + 1}
                      </div>
                      <span
                        className={`mt-2 text-xs font-semibold ${
                          done ? 'text-[#111111]' : 'text-neutral-400'
                        }`}
                      >
                        {st.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Info & Items */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="rounded-xl border border-neutral-200 p-4 space-y-1">
                <div className="text-xs font-bold text-neutral-500">THÔNG TIN GIAO HÀNG</div>
                <div className="font-bold text-[#111111]">{order.recipientName}</div>
                <div className="text-neutral-700">{order.recipientPhone}</div>
                <div className="text-neutral-600">{order.deliveryAddress}</div>
                {order.customerNote && (
                  <div className="text-xs text-neutral-500 pt-1">Ghi chú: {order.customerNote}</div>
                )}
              </div>
              <div className="rounded-xl border border-neutral-200 p-4 space-y-1">
                <div className="text-xs font-bold text-neutral-500">THANH TOÁN</div>
                <div className="font-semibold text-[#111111]">{PAYMENT_METHOD_LABELS[order.paymentMethod]}</div>
                <div className="text-neutral-700">
                  Trạng thái: <strong>{PAYMENT_STATUS_LABELS[order.paymentStatus]}</strong>
                </div>
                {order.promotionCode && (
                  <div className="text-emerald-700 text-xs">Đã dùng mã: {order.promotionCode}</div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-neutral-200 overflow-hidden">
              <div className="divide-y divide-neutral-100">
                {order.items.map((item) => (
                  <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <FoodImage src={item.productImage} alt={item.productName} className="w-12 h-12 rounded-lg" />
                      <div>
                        <div className="text-sm font-bold text-[#111111]">
                          {item.productName} <span className="text-xs font-normal text-neutral-400">({item.sizeName})</span>
                        </div>
                        <div className="text-xs text-neutral-500 tabular-nums">
                          {item.quantity} × {formatVND(item.unitPrice)}
                        </div>
                      </div>
                    </div>
                    <div className="text-sm font-bold tabular-nums">{formatVND(item.totalPrice)}</div>
                  </div>
                ))}
              </div>
              <div className="bg-neutral-50 px-4 py-3 border-t border-neutral-200 space-y-1 text-sm">
                <div className="flex justify-between text-neutral-600">
                  <span>Tạm tính</span>
                  <span className="tabular-nums">{formatVND(order.subtotal)}</span>
                </div>
                <div className="flex justify-between text-neutral-600">
                  <span>Phí giao hàng</span>
                  <span className="tabular-nums">{formatVND(order.shippingFee)}</span>
                </div>
                {order.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Giảm giá</span>
                    <span className="tabular-nums">-{formatVND(order.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-extrabold text-base pt-2 border-t border-neutral-200">
                  <span>Tổng thanh toán</span>
                  <span className="text-[#E60023] tabular-nums">{formatVND(order.totalAmount)}</span>
                </div>
              </div>
            </div>

            {/* Status History Timeline */}
            {order.statusHistory && order.statusHistory.length > 0 && (
              <div className="no-print rounded-xl border border-neutral-200 p-4">
                <div className="text-xs font-bold text-neutral-500 mb-3">LỊCH SỬ CẬP NHẬT ĐƠN HÀNG</div>
                <div className="space-y-2.5">
                  {[...order.statusHistory].reverse().map((h, i) => (
                    <div key={i} className="flex items-start justify-between gap-3 text-xs">
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#111111] shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold text-[#111111]">
                            {ORDER_STATUS_META[h.status]?.label || h.status}
                          </span>{' '}
                          <span className="text-neutral-500">— {h.note} ({h.actor})</span>
                        </div>
                      </div>
                      <span className="text-neutral-400 shrink-0 tabular-nums">{formatDateTime(h.timestamp)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// ======================== NOTIFICATIONS PAGE ========================

export const NotificationsPage: React.FC<{ onBack: () => void; onNavigate: (route: string) => void }> = ({
  onBack,
  onNavigate,
}) => {
  const { notifications, markNotificationRead, markAllNotificationsRead } = useApp();

  return (
    <div className="mx-auto max-w-[900px] px-4 py-4">
      <div className="rounded-2xl bg-white p-6 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-100">
          <h1 className="text-lg font-bold text-[#111111] flex items-center gap-2">
            <Bell className="w-5 h-5" /> Thông báo của bạn
          </h1>
          <div className="flex items-center gap-2">
            {notifications.some((n) => !n.isRead) && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="rounded-full bg-[#111111] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                Đánh dấu tất cả đã đọc
              </button>
            )}
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-full border border-neutral-400 px-4 py-1.5 text-xs font-medium cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Quay lại
            </button>
          </div>
        </div>

        {notifications.length === 0 ? (
          <div className="py-12 text-center text-sm text-neutral-500">Bạn chưa có thông báo nào.</div>
        ) : (
          <div className="mt-4 divide-y divide-neutral-100">
            {notifications.map((n) => (
              <div
                key={n.id}
                onClick={async () => {
                  if (!n.isRead) await markNotificationRead(n.id);
                  if (n.linkUrl) onNavigate(n.linkUrl);
                }}
                className={`py-4 px-3 rounded-xl cursor-pointer transition-colors ${
                  n.isRead ? 'hover:bg-neutral-50' : 'bg-red-50/40 hover:bg-red-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm font-bold text-[#111111]">{n.title}</div>
                  <div className="text-xs text-neutral-400 tabular-nums shrink-0">{formatDateTime(n.createdAt)}</div>
                </div>
                <p className="mt-1 text-xs text-neutral-600">{n.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
