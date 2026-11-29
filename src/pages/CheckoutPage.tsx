import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Copy, Edit3, Minus, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { apiRequest, formatVND } from '../lib/api.ts';
import { Address, Order } from '../types.ts';
import { useApp } from '../context/AppContext.tsx';
import { FoodImage } from '../components/FoodImage.tsx';

interface CheckoutPageProps {
  onBack: () => void;
  onOrderSuccess: (orderCode: string) => void;
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({ onBack, onOrderSuccess }) => {
  const { user, cart, publicSettings, updateCartQty, removeCartItem, refreshCart, refreshNotifications, notify, askConfirm } = useApp();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestAddress, setGuestAddress] = useState('');
  const [guestLabel, setGuestLabel] = useState('Nhà riêng');

  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'bank'>('cod');
  const [customerNote, setCustomerNote] = useState('');
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; discountAmount: number; name: string } | null>(null);
  const [promoError, setPromoError] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);

  const [placingOrder, setPlacingOrder] = useState(false);
  const idempotencyRef = useRef<string>(`ord_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);

  // Address Management Modal
  const [addrModalOpen, setAddrModalOpen] = useState(false);
  const [editingAddr, setEditingAddr] = useState<Address | null>(null);
  const [addrForm, setAddrForm] = useState({
    label: 'Nhà riêng',
    recipientName: '',
    phone: '',
    addressLine: '',
    note: '',
    isDefault: false,
  });

  // Bank Transfer Confirmation Modal
  const [pendingOnlineOrder, setPendingOnlineOrder] = useState<Order | null>(null);
  const [simPayBusy, setSimPayBusy] = useState(false);

  const loadAddresses = async () => {
    if (!user) return;
    try {
      const list = await apiRequest<Address[]>('/api/addresses');
      setAddresses(list);
      setSelectedAddressId((prev) => {
        if (prev && list.some((a) => a.id === prev)) return prev;
        const def = list.find((a) => a.isDefault) || list[0];
        return def ? def.id : null;
      });
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAddresses();
  }, [user]);

  const subtotal = cart.subtotal;
  const shippingFee =
    subtotal === 0 ? 0 : subtotal >= publicSettings.freeShippingThreshold ? 0 : publicSettings.shippingFee;
  const discountAmount = appliedPromo ? Math.min(appliedPromo.discountAmount, subtotal) : 0;
  const finalTotal = Math.max(0, subtotal + shippingFee - discountAmount);

  // Re-validate applied promo whenever cart subtotal changes
  useEffect(() => {
    if (!appliedPromo) return;
    if (subtotal <= 0) {
      setAppliedPromo(null);
      return;
    }
    let cancelled = false;
    apiRequest<{ promotion: { code: string; name: string }; discountAmount: number }>(
      '/api/promotions/validate',
      {
        method: 'POST',
        body: JSON.stringify({ code: appliedPromo.code, subtotal }),
      }
    )
      .then((res) => {
        if (!cancelled && res.discountAmount !== appliedPromo.discountAmount) {
          setAppliedPromo({
            code: res.promotion.code,
            name: res.promotion.name,
            discountAmount: res.discountAmount,
          });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setAppliedPromo(null);
          setPromoError(err instanceof Error ? err.message : 'Mã giảm giá không còn áp dụng cho giá trị đơn hàng hiện tại.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [subtotal, appliedPromo?.code]);

  const handleApplyPromo = async () => {
    setPromoError('');
    if (!promoCodeInput.trim()) {
      setPromoError('Vui lòng nhập mã giảm giá.');
      return;
    }
    try {
      setPromoBusy(true);
      const res = await apiRequest<{ promotion: { code: string; name: string }; discountAmount: number }>(
        '/api/promotions/validate',
        {
          method: 'POST',
          body: JSON.stringify({ code: promoCodeInput.trim(), subtotal }),
        }
      );
      setAppliedPromo({
        code: res.promotion.code,
        name: res.promotion.name,
        discountAmount: res.discountAmount,
      });
      notify(`Đã áp dụng mã ${res.promotion.code} (-${formatVND(res.discountAmount)})`);
    } catch (err: unknown) {
      setAppliedPromo(null);
      setPromoError(err instanceof Error ? err.message : 'Mã giảm giá không hợp lệ.');
    } finally {
      setPromoBusy(false);
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingAddr) {
        await apiRequest(`/api/addresses/${editingAddr.id}`, {
          method: 'PUT',
          body: JSON.stringify(addrForm),
        });
        notify('Đã cập nhật địa chỉ giao hàng.');
      } else {
        await apiRequest('/api/addresses', {
          method: 'POST',
          body: JSON.stringify(addrForm),
        });
        notify('Đã thêm địa chỉ giao hàng mới.');
      }
      setEditingAddr(null);
      setAddrForm({ label: 'Nhà riêng', recipientName: user?.fullName || '', phone: user?.phone || '', addressLine: '', note: '', isDefault: false });
      await loadAddresses();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể lưu địa chỉ.', 'error');
    }
  };

  const handleDeleteAddress = (addr: Address) => {
    askConfirm({
      title: 'Xóa địa chỉ nhận hàng',
      message: `Bạn có chắc muốn xóa địa chỉ "${addr.label} - ${addr.addressLine}"?`,
      confirmLabel: 'Xóa địa chỉ',
      danger: true,
      onConfirm: async () => {
        await apiRequest(`/api/addresses/${addr.id}`, { method: 'DELETE' });
        notify('Đã xóa địa chỉ.');
        await loadAddresses();
      },
    });
  };

  const handleSetDefaultAddr = async (addrId: number) => {
    try {
      await apiRequest(`/api/addresses/${addrId}/default`, { method: 'PATCH' });
      notify('Đã đặt làm địa chỉ mặc định.');
      await loadAddresses();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể cập nhật địa chỉ mặc định.', 'error');
    }
  };

  const handlePlaceOrder = async () => {
    if (cart.items.length === 0) {
      notify('Giỏ hàng đang trống.', 'error');
      return;
    }

    let recipientName = guestName.trim();
    let recipientPhone = guestPhone.trim();
    let deliveryAddress = guestAddress.trim();
    let addressLabel = guestLabel;

    if (user && selectedAddressId) {
      const chosen = addresses.find((a) => a.id === selectedAddressId);
      if (chosen) {
        recipientName = chosen.recipientName;
        recipientPhone = chosen.phone;
        deliveryAddress = chosen.addressLine;
        addressLabel = chosen.label;
      }
    }

    if (!recipientName || !recipientPhone || !deliveryAddress) {
      notify('Vui lòng chọn hoặc nhập đầy đủ thông tin người nhận hàng.', 'error');
      return;
    }

    try {
      setPlacingOrder(true);
      const res = await apiRequest<{ order: Order }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey: idempotencyRef.current,
          recipientName,
          recipientPhone,
          deliveryAddress,
          addressLabel,
          customerNote: customerNote.trim(),
          paymentMethod,
          promotionCode: appliedPromo?.code || undefined,
        }),
      });

      // Regenerate idempotency key for future orders
      idempotencyRef.current = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      await refreshCart();
      await refreshNotifications();

      if (paymentMethod !== 'cod') {
        setPendingOnlineOrder(res.order);
      } else {
        notify(`Đặt hàng thành công! Mã đơn: ${res.order.orderCode}`);
        onOrderSuccess(res.order.orderCode);
      }
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Đặt hàng thất bại.', 'error');
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleConfirmSimulatedPayment = async () => {
    if (!pendingOnlineOrder) return;
    try {
      setSimPayBusy(true);
      await apiRequest(`/api/orders/${pendingOnlineOrder.id}/simulate-pay`, { method: 'POST' });
      const code = pendingOnlineOrder.orderCode;
      setPendingOnlineOrder(null);
      notify(`Đã ghi nhận xác nhận chuyển khoản cho đơn #${code}!`);
      await refreshNotifications();
      onOrderSuccess(code);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Xác nhận thanh toán thất bại.', 'error');
    } finally {
      setSimPayBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4">
      <div className="rounded-2xl bg-white p-5 sm:p-6 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100">
        {/* Header Bar (Matches Demo Image 3) */}
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-lg font-bold text-[#111111]">Thông tin chi tiết đơn hàng</h1>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral-400 bg-white px-4 py-1.5 text-xs font-medium text-[#111111] hover:bg-neutral-50 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại trang trước</span>
          </button>
        </div>

        {cart.items.length === 0 && !pendingOnlineOrder ? (
          <div className="mt-8 py-16 text-center rounded-2xl border border-dashed border-neutral-200">
            <p className="text-base font-bold text-[#111111]">Giỏ hàng của bạn đang trống</p>
            <p className="mt-1 text-sm text-neutral-500">Hãy quay lại thực đơn QuadBite để chọn món ăn yêu thích.</p>
            <button
              type="button"
              onClick={onBack}
              className="mt-5 rounded-full bg-[#E60023] hover:bg-[#C8001E] px-6 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              Quay lại chọn món
            </button>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT AREA (~65% - Demo Image 3) */}
            <div className="lg:col-span-8 space-y-5">
              {/* 1. Order Items Box */}
              <div className="rounded-2xl border border-neutral-200 overflow-hidden bg-white">
                <div className="hidden sm:grid grid-cols-12 gap-3 px-5 py-3.5 border-b border-neutral-200 text-xs font-bold text-[#111111]">
                  <div className="col-span-6">Thông tin món ăn</div>
                  <div className="col-span-2 text-center">Số lượng</div>
                  <div className="col-span-3 text-right">Thành tiền</div>
                  <div className="col-span-1 text-center">Hành động</div>
                </div>

                <div className="divide-y divide-neutral-100">
                  {cart.items.map((item) => (
                    <div
                      key={item.id}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center px-5 py-4"
                    >
                      <div className="sm:col-span-6 flex items-center gap-3.5">
                        <FoodImage
                          src={item.productImage}
                          alt={item.productName}
                          className="w-16 h-16 rounded-xl shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-1.5">
                            <h3 className="text-sm font-bold text-[#111111] truncate">{item.productName}</h3>
                            <span className="text-xs text-neutral-400 shrink-0">({item.sizeName})</span>
                          </div>
                          <p className="mt-0.5 text-xs text-neutral-500 line-clamp-2">
                            {item.shortDescription}
                          </p>
                        </div>
                      </div>

                      <div className="sm:col-span-2 flex sm:justify-center">
                        <div className="inline-flex items-center gap-3 rounded-full border border-neutral-400 px-3 py-1">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.id, item.quantity - 1)}
                            className="text-neutral-700 hover:text-[#E60023] cursor-pointer"
                            aria-label="Giảm"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-sm font-semibold tabular-nums min-w-[16px] text-center">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.id, item.quantity + 1)}
                            className="text-neutral-700 hover:text-[#E60023] cursor-pointer"
                            aria-label="Tăng"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="sm:col-span-3 sm:text-right text-sm font-bold text-[#111111] tabular-nums">
                        {formatVND(item.unitPrice * item.quantity)}
                      </div>

                      <div className="sm:col-span-1 flex sm:justify-center">
                        <button
                          type="button"
                          onClick={() => removeCartItem(item.id)}
                          className="text-neutral-500 hover:text-[#E60023] p-1 cursor-pointer"
                          aria-label="Xóa món"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 2. Payment Method Box (COD & Bank Transfer) */}
              <div className="rounded-2xl border border-neutral-200 p-5 bg-white">
                <h2 className="text-sm font-bold text-[#111111]">Thông tin thanh toán</h2>
                <div className="mt-3.5 space-y-2.5 text-sm text-neutral-700">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'cod'}
                      onChange={() => setPaymentMethod('cod')}
                      className="accent-[#111111] w-4 h-4"
                    />
                    <span>Thanh toán khi nhận hàng (COD)</span>
                  </label>

                  {publicSettings.bankEnabled && (
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === 'bank'}
                        onChange={() => setPaymentMethod('bank')}
                        className="accent-[#111111] w-4 h-4"
                      />
                      <span>Thanh toán chuyển khoản ({publicSettings.bankName})</span>
                    </label>
                  )}
                </div>

                {paymentMethod === 'bank' && (
                  <div className="mt-3 rounded-xl bg-neutral-50 border border-neutral-200 px-4 py-3 text-xs text-neutral-600 space-y-1.5">
                    <div className="font-semibold text-[#111111]">Thông tin chuyển khoản ngân hàng</div>
                    <div>
                      Ngân hàng: <span className="font-bold text-[#111111]">{publicSettings.bankName}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span>Số tài khoản:</span>
                      <span className="font-mono font-bold text-[#111111] text-sm">{publicSettings.bankAccount}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(publicSettings.bankAccount);
                            notify('Đã sao chép số tài khoản ngân hàng.');
                          } catch {
                            notify('Không thể sao chép tự động.', 'info');
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-neutral-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#111111] hover:border-[#111111] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Sao chép STK</span>
                      </button>
                    </div>
                    <div className="text-neutral-500 pt-0.5">
                      Sau khi nhấn Xác nhận đặt hàng, hệ thống sẽ hiển thị mã QR và nội dung chuyển khoản theo mã đơn hàng của bạn.
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Customer Note Box (Matches Demo Image 3) */}
              <div className="rounded-2xl border border-neutral-200 p-5 bg-white">
                <textarea
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  rows={4}
                  placeholder="Nhắc nhở tới nhà hàng (ghi chú món ăn, yêu cầu đặc biệt, lưu ý khi giao hàng...)"
                  className="w-full resize-none text-sm text-[#111111] placeholder:text-neutral-400 focus:outline-none"
                />
              </div>
            </div>

            {/* RIGHT AREA (~35% - Demo Image 3) */}
            <div className="lg:col-span-4 space-y-5">
              {/* 1. Recipient Address Selector */}
              <div className="rounded-2xl border border-neutral-200 p-5 bg-white">
                <h2 className="text-sm font-bold text-[#111111]">Địa chỉ người nhận</h2>

                {user ? (
                  <>
                    {addresses.length === 0 ? (
                      <div className="mt-3 rounded-xl border border-dashed border-neutral-300 p-4 text-center text-xs text-neutral-500">
                        Chưa có địa chỉ nào được lưu. Nhấn Quản lý địa chỉ để thêm mới.
                      </div>
                    ) : (
                      <div className="mt-3 space-y-3">
                        {addresses.map((addr) => {
                          const selected = selectedAddressId === addr.id;
                          return (
                            <div
                              key={addr.id}
                              onClick={() => setSelectedAddressId(addr.id)}
                              className={`relative rounded-xl p-3.5 cursor-pointer transition-all ${
                                selected
                                  ? 'border-2 border-[#111111] bg-white'
                                  : 'border border-neutral-200 bg-neutral-50/70 hover:bg-neutral-50'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-sm font-bold text-[#111111]">{addr.label}</span>
                                {selected && <CheckCircle2 className="w-4 h-4 text-[#111111]" />}
                              </div>
                              <div className="mt-1.5 text-xs font-bold text-[#111111]">{addr.recipientName}</div>
                              <div className="text-xs font-semibold text-neutral-700 tabular-nums">{addr.phone}</div>
                              <div className="mt-1 text-xs text-neutral-500">{addr.addressLine}</div>
                              {addr.note && <div className="mt-1 text-[11px] text-neutral-400">Ghi chú: {addr.note}</div>}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="mt-4 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAddr(null);
                          setAddrForm({
                            label: 'Nhà riêng',
                            recipientName: user.fullName,
                            phone: user.phone || '',
                            addressLine: '',
                            note: '',
                            isDefault: addresses.length === 0,
                          });
                          setAddrModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-neutral-400 bg-white px-4 py-1.5 text-xs font-semibold text-[#111111] hover:bg-neutral-50 cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>Quản lý địa chỉ</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="mt-3 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-600 mb-1">Loại địa chỉ</label>
                      <div className="flex gap-2">
                        {['Nhà riêng', 'Công ty', 'Khách sạn'].map((lbl) => (
                          <button
                            key={lbl}
                            type="button"
                            onClick={() => setGuestLabel(lbl)}
                            className={`rounded-lg px-3 py-1 text-xs font-medium border cursor-pointer ${
                              guestLabel === lbl
                                ? 'bg-[#111111] text-white border-[#111111]'
                                : 'bg-white text-neutral-700 border-neutral-300'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Họ tên người nhận *"
                      className="w-full rounded-xl border border-neutral-300 px-3.5 py-2 text-sm focus:border-[#111111] focus:outline-none"
                    />
                    <input
                      type="tel"
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="Số điện thoại *"
                      className="w-full rounded-xl border border-neutral-300 px-3.5 py-2 text-sm focus:border-[#111111] focus:outline-none"
                    />
                    <textarea
                      rows={2}
                      value={guestAddress}
                      onChange={(e) => setGuestAddress(e.target.value)}
                      placeholder="Địa chỉ giao hàng chi tiết *"
                      className="w-full rounded-xl border border-neutral-300 px-3.5 py-2 text-sm focus:border-[#111111] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* 2. Payment Summary Box (Matches Demo Image 3) */}
              <div className="rounded-2xl border border-neutral-200 p-5 bg-white">
                <h2 className="text-sm font-bold text-[#111111]">Số tiền cần thanh toán</h2>

                <div className="mt-3 flex items-center gap-2">
                  <input
                    type="text"
                    value={promoCodeInput}
                    onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                    placeholder="Nhập mã giảm giá"
                    className="flex-1 min-w-0 rounded-full border border-neutral-400 px-4 py-2 text-xs text-[#111111] placeholder:text-neutral-400 focus:border-[#111111] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={promoBusy}
                    onClick={handleApplyPromo}
                    className="rounded-full bg-[#111111] hover:bg-neutral-800 px-5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {promoBusy ? '...' : 'Áp dụng'}
                  </button>
                </div>

                {promoError && <p className="mt-1.5 text-xs text-[#E60023]">{promoError}</p>}
                {appliedPromo && (
                  <div className="mt-2 flex items-center justify-between text-xs text-emerald-700 bg-emerald-50 rounded-lg px-3 py-1.5">
                    <span>
                      Mã <strong>{appliedPromo.code}</strong>: {appliedPromo.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedPromo(null);
                        setPromoCodeInput('');
                      }}
                      className="text-neutral-500 hover:text-[#E60023] ml-2 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <p className="mt-2 text-[11px] text-neutral-400">
                  Mã gợi ý: QUADBITE10, GIAM15K, COMBO20
                </p>

                <div className="mt-4 space-y-2.5 text-sm border-t border-neutral-100 pt-4">
                  <div className="flex items-center justify-between text-neutral-600">
                    <span>Tạm tính</span>
                    <span className="font-semibold text-[#111111] tabular-nums">{formatVND(subtotal)}</span>
                  </div>
                  <div className="flex items-center justify-between text-neutral-600">
                    <span>Phí giao hàng</span>
                    <span className="font-semibold text-[#111111] tabular-nums">{formatVND(shippingFee)}</span>
                  </div>
                  <div className="flex items-center justify-between text-neutral-600">
                    <span>Giảm giá</span>
                    <span className="font-semibold text-emerald-700 tabular-nums">
                      -{formatVND(discountAmount)}
                    </span>
                  </div>
                  <div className="pt-3 border-t border-neutral-200 flex items-center justify-between">
                    <span className="font-bold text-[#111111]">Tổng thanh toán</span>
                    <span className="text-lg font-extrabold text-[#E60023] tabular-nums">
                      {formatVND(finalTotal)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={placingOrder || cart.items.length === 0}
                  onClick={handlePlaceOrder}
                  className="mt-5 w-full rounded-xl bg-[#E60023] hover:bg-[#C8001E] py-3 text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  {placingOrder ? 'Đang xử lý đơn hàng...' : 'Xác nhận đặt hàng'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Address Management Modal */}
      {addrModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl border border-neutral-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
              <h3 className="text-base font-bold text-[#111111]">Quản lý địa chỉ nhận hàng</h3>
              <button type="button" onClick={() => setAddrModalOpen(false)} className="p-1 text-neutral-500 hover:text-black cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAddress} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-neutral-50 p-4 rounded-xl border border-neutral-200">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Nhãn địa chỉ</label>
                <select
                  value={addrForm.label}
                  onChange={(e) => setAddrForm((f) => ({ ...f, label: e.target.value }))}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="Nhà riêng">Nhà riêng</option>
                  <option value="Công ty">Công ty</option>
                  <option value="Khách sạn">Khách sạn</option>
                  <option value="Khác">Khác</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Họ tên người nhận *</label>
                <input
                  required
                  type="text"
                  value={addrForm.recipientName}
                  onChange={(e) => setAddrForm((f) => ({ ...f, recipientName: e.target.value }))}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Số điện thoại *</label>
                <input
                  required
                  type="tel"
                  value={addrForm.phone}
                  onChange={(e) => setAddrForm((f) => ({ ...f, phone: e.target.value }))}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Ghi chú địa chỉ</label>
                <input
                  type="text"
                  value={addrForm.note}
                  onChange={(e) => setAddrForm((f) => ({ ...f, note: e.target.value }))}
                  placeholder="Tầng, cổng, hướng dẫn..."
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Địa chỉ chi tiết *</label>
                <input
                  required
                  type="text"
                  value={addrForm.addressLine}
                  onChange={(e) => setAddrForm((f) => ({ ...f, addressLine: e.target.value }))}
                  placeholder="Số nhà, đường, phường/xã, quận/huyện, thành phố"
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2 flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addrForm.isDefault}
                    onChange={(e) => setAddrForm((f) => ({ ...f, isDefault: e.target.checked }))}
                    className="accent-[#111111]"
                  />
                  Đặt làm địa chỉ mặc định
                </label>
                <div className="flex gap-2">
                  {editingAddr && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAddr(null);
                        setAddrForm({ label: 'Nhà riêng', recipientName: user?.fullName || '', phone: user?.phone || '', addressLine: '', note: '', isDefault: false });
                      }}
                      className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium"
                    >
                      Hủy sửa
                    </button>
                  )}
                  <button
                    type="submit"
                    className="rounded-lg bg-[#111111] px-4 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800 cursor-pointer"
                  >
                    {editingAddr ? 'Lưu thay đổi' : 'Thêm địa chỉ'}
                  </button>
                </div>
              </div>
            </form>

            <div className="mt-4 space-y-2.5">
              {addresses.map((addr) => (
                <div key={addr.id} className="flex items-start justify-between gap-3 rounded-xl border border-neutral-200 p-3.5">
                  <div>
                    <div className="text-sm font-bold text-[#111111]">
                      {addr.label}{' '}
                      {addr.isDefault && <span className="text-xs font-medium text-[#E60023]">· Mặc định</span>}
                    </div>
                    <div className="text-xs text-neutral-700">
                      {addr.recipientName} · {addr.phone}
                    </div>
                    <div className="text-xs text-neutral-500 mt-0.5">{addr.addressLine}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!addr.isDefault && (
                      <button
                        type="button"
                        onClick={() => handleSetDefaultAddr(addr.id)}
                        className="rounded-lg border border-neutral-300 px-2.5 py-1 text-xs hover:bg-neutral-50 cursor-pointer"
                      >
                        Mặc định
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAddr(addr);
                        setAddrForm({
                          label: addr.label,
                          recipientName: addr.recipientName,
                          phone: addr.phone,
                          addressLine: addr.addressLine,
                          note: addr.note || '',
                          isDefault: addr.isDefault,
                        });
                      }}
                      className="p-1.5 text-neutral-600 hover:text-[#111111] cursor-pointer"
                      aria-label="Sửa"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAddress(addr)}
                      className="p-1.5 text-neutral-500 hover:text-[#E60023] cursor-pointer"
                      aria-label="Xóa"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Bank Transfer Payment Confirmation Modal */}
      {pendingOnlineOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-neutral-200 max-h-[92vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-[#111111]">Thanh toán chuyển khoản ({publicSettings.bankName})</h3>
            <p className="mt-1 text-xs text-neutral-500">
              Quét mã QR hoặc chuyển khoản đúng số tiền kèm nội dung mã đơn hàng bên dưới để hoàn tất thanh toán.
            </p>

            {/* VietQR Code for VietinBank */}
            <div className="mt-3 flex justify-center">
              <img
                src={`https://img.vietqr.io/image/ICB-${publicSettings.bankAccount.replace(/\D/g, '') || '0936634399'}-compact2.png?amount=${pendingOnlineOrder.totalAmount}&addInfo=${encodeURIComponent(`QUADBITE ${pendingOnlineOrder.orderCode}`)}`}
                alt={`Mã QR chuyển khoản ${publicSettings.bankName} ${publicSettings.bankAccount}`}
                className="w-56 h-auto rounded-xl border border-neutral-200 bg-white"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            </div>

            <div className="mt-4 rounded-xl bg-neutral-50 border border-neutral-200 p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-neutral-500">Mã đơn hàng:</span>
                <span className="font-mono font-bold text-[#111111]">{pendingOnlineOrder.orderCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Ngân hàng:</span>
                <span className="font-bold text-[#111111]">{publicSettings.bankName}</span>
              </div>
              <div className="flex justify-between items-center gap-2">
                <span className="text-neutral-500">Số tài khoản:</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-[#111111]">{publicSettings.bankAccount}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(publicSettings.bankAccount);
                        notify('Đã sao chép STK.');
                      } catch {
                        // ignore
                      }
                    }}
                    className="p-1 rounded-md hover:bg-neutral-200 text-neutral-600 cursor-pointer"
                    aria-label="Sao chép số tài khoản"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Nội dung CK:</span>
                <span className="font-mono text-xs font-bold text-[#111111]">QUADBITE {pendingOnlineOrder.orderCode}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-neutral-200">
                <span className="font-bold">Số tiền:</span>
                <span className="font-extrabold text-[#E60023] tabular-nums">
                  {formatVND(pendingOnlineOrder.totalAmount)}
                </span>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={simPayBusy}
                onClick={handleConfirmSimulatedPayment}
                className="w-full rounded-xl bg-[#E60023] hover:bg-[#C8001E] py-3 text-sm font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {simPayBusy ? 'Đang xác nhận giao dịch...' : 'Tôi đã chuyển khoản'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const code = pendingOnlineOrder.orderCode;
                  setPendingOnlineOrder(null);
                  notify(`Đơn hàng #${code} đã được lưu (chờ xác nhận chuyển khoản).`, 'info');
                  onOrderSuccess(code);
                }}
                className="w-full rounded-xl border border-neutral-300 bg-white py-2.5 text-sm font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Để sau — Xem theo dõi đơn hàng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
