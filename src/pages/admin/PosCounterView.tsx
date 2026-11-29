import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Minus, Plus, Printer, Search, Trash2, UtensilsCrossed, X } from 'lucide-react';
import { apiRequest, formatDateTime, formatVND } from '../../lib/api.ts';
import { Category, Order, Product, Promotion } from '../../types.ts';
import { useApp } from '../../context/AppContext.tsx';
import { FoodImage } from '../../components/FoodImage.tsx';

interface PosCartItem {
  key: string;
  productId: number;
  productName: string;
  productImage: string;
  sizeName: string;
  unitPrice: number;
  quantity: number;
}

export const PosCounterView: React.FC = () => {
  const { notify, publicSettings } = useApp();
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedCat, setSelectedCat] = useState<number | 'all'>('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<PosCartItem[]>([]);

  // Counter order metadata
  const [serviceType, setServiceType] = useState<'dine_in' | 'takeaway'>('dine_in');
  const [tableNumber, setTableNumber] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'bank'>('cod');
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'unpaid'>('paid');
  const [promoCode, setPromoCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const idempotencyRef = useRef<string>(`pos_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);

  // Size picker modal for a dish
  const [pickingProduct, setPickingProduct] = useState<Product | null>(null);
  // Post-order printable modal (invoice or kitchen slip)
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [printMode, setPrintMode] = useState<'invoice' | 'kitchen'>('invoice');

  useEffect(() => {
    const loadMenu = async () => {
      try {
        setLoading(true);
        const res = await apiRequest<{ categories: Category[]; products: Product[]; promotions: Promotion[] }>(
          '/api/admin/pos/menu'
        );
        setCategories(res.categories);
        setProducts(res.products);
        setPromotions(res.promotions);
      } catch (err: unknown) {
        notify(err instanceof Error ? err.message : 'Không thể tải thực đơn tại quầy.', 'error');
      } finally {
        setLoading(false);
      }
    };
    loadMenu();
  }, []);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCat !== 'all' && p.categoryId !== selectedCat) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.categoryName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, selectedCat, search]);

  const addItemToCart = (prod: Product, sizeName: string, rawPrice: number) => {
    const unitPrice = prod.discountPercent > 0 ? Math.round(rawPrice * (1 - prod.discountPercent / 100)) : rawPrice;
    const key = `${prod.id}__${sizeName}`;
    setCart((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) => (i.key === key ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        {
          key,
          productId: prod.id,
          productName: prod.name,
          productImage: prod.imageUrl,
          sizeName,
          unitPrice,
          quantity: 1,
        },
      ];
    });
    setPickingProduct(null);
  };

  const quickAdd = (prod: Product) => {
    const defaultSize = prod.sizes.find((s) => s.isDefault) || prod.sizes[0];
    addItemToCart(prod, defaultSize?.sizeName || 'Nhỏ', defaultSize?.price || prod.basePrice);
  };

  const updateQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.key === key ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0)
    );
  };

  const subtotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

  const matchedPromo = useMemo(() => {
    const code = promoCode.trim().toUpperCase();
    if (!code) return null;
    const now = new Date();
    const found = promotions.find(
      (p) =>
        p.code === code &&
        p.isActive &&
        now >= new Date(p.startsAt) &&
        now <= new Date(p.endsAt) &&
        subtotal >= p.minOrderAmount &&
        (!p.maxUses || p.usedCount < p.maxUses)
    );
    return found || null;
  }, [promoCode, promotions, subtotal]);

  const discountAmount = useMemo(() => {
    if (!matchedPromo) return 0;
    let d =
      matchedPromo.discountType === 'percent'
        ? Math.round((subtotal * matchedPromo.discountValue) / 100)
        : matchedPromo.discountValue;
    if (matchedPromo.maxDiscountAmount) d = Math.min(d, matchedPromo.maxDiscountAmount);
    return Math.min(d, subtotal);
  }, [matchedPromo, subtotal]);

  const totalAmount = Math.max(0, subtotal - discountAmount);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      notify('Vui lòng chọn ít nhất 1 món ăn.', 'error');
      return;
    }
    if (promoCode.trim() && !matchedPromo) {
      notify('Mã giảm giá không hợp lệ hoặc chưa đạt giá trị đơn tối thiểu. Vui lòng kiểm tra hoặc xóa mã.', 'error');
      return;
    }
    try {
      setSubmitting(true);
      const order = await apiRequest<Order>('/api/admin/orders/pos', {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey: idempotencyRef.current,
          items: cart.map((i) => ({ productId: i.productId, sizeName: i.sizeName, quantity: i.quantity })),
          recipientName: recipientName.trim() || 'Khách lẻ tại quầy',
          recipientPhone: recipientPhone.trim() || 'Tại quầy',
          serviceType,
          tableNumber,
          customerNote,
          paymentMethod,
          paymentStatus,
          promotionCode: matchedPromo ? matchedPromo.code : '',
        }),
      });
      idempotencyRef.current = `pos_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      notify(`Đã tạo đơn tại quầy ${order.orderCode} và gửi xuống bếp!`);
      setCreatedOrder(order);
      setPrintMode('invoice');
      setCart([]);
      setTableNumber('');
      setRecipientName('');
      setRecipientPhone('');
      setCustomerNote('');
      setPromoCode('');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Tạo đơn tại quầy thất bại.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-100">
        <div>
          <h1 className="text-base font-bold text-[#111111]">Nhập đơn tại quầy (POS)</h1>
          <p className="text-xs text-neutral-500 mt-0.5">
            Tạo đơn trực tiếp cho khách ăn tại chỗ hoặc mang về — tự động chuyển phiếu chế biến xuống Bếp.
          </p>
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm nhanh tên món..."
            className="rounded-full border border-neutral-300 pl-8 pr-3 py-1.5 text-xs focus:border-[#111111] focus:outline-none w-56"
          />
        </div>
      </div>

      <div className="no-print mt-4 grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Menu catalog */}
        <div className="xl:col-span-7 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCat('all')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border cursor-pointer ${
                selectedCat === 'all'
                  ? 'bg-[#111111] text-white border-[#111111]'
                  : 'bg-white text-neutral-700 border-neutral-300 hover:border-[#111111]'
              }`}
            >
              Tất cả ({products.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(cat.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border cursor-pointer ${
                  selectedCat === cat.id
                    ? 'bg-[#111111] text-white border-[#111111]'
                    : 'bg-white text-neutral-700 border-neutral-300 hover:border-[#111111]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-neutral-400">Đang tải thực đơn...</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[640px] overflow-y-auto pr-1">
              {filteredProducts.map((prod) => (
                <div
                  key={prod.id}
                  className="rounded-2xl border border-neutral-200 bg-white p-2.5 flex flex-col justify-between hover:border-neutral-400 transition-colors"
                >
                  <div onClick={() => setPickingProduct(prod)} className="cursor-pointer">
                    <div className="aspect-[4/3] rounded-xl overflow-hidden bg-neutral-100">
                      <FoodImage src={prod.imageUrl} alt={prod.name} className="w-full h-full object-cover" />
                    </div>
                    <div className="mt-2 font-bold text-xs text-[#111111] line-clamp-1">{prod.name}</div>
                    <div className="text-[11px] text-neutral-500">{prod.categoryName}</div>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-1">
                    <div className="min-w-0">
                      <span className="text-xs font-extrabold text-[#E60023] tabular-nums">
                        {formatVND(
                          prod.discountPercent > 0
                            ? Math.round(prod.basePrice * (1 - prod.discountPercent / 100))
                            : prod.basePrice
                        )}
                      </span>
                      {prod.discountPercent > 0 && (
                        <span className="ml-1 text-[10px] text-neutral-400 line-through tabular-nums">
                          {formatVND(prod.basePrice)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPickingProduct(prod)}
                        className="rounded-lg border border-neutral-300 px-2 py-1 text-[10px] font-semibold text-neutral-700 hover:border-[#111111] cursor-pointer"
                      >
                        Size
                      </button>
                      <button
                        type="button"
                        onClick={() => quickAdd(prod)}
                        className="w-6 h-6 rounded-full bg-[#E60023] hover:bg-[#C8001E] text-white flex items-center justify-center cursor-pointer"
                        title="Thêm nhanh cỡ Nhỏ"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Counter Ticket Form */}
        <form
          onSubmit={handleSubmitOrder}
          className="xl:col-span-5 rounded-2xl border border-neutral-200 bg-white p-4 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
            <h2 className="text-sm font-bold text-[#111111]">Đơn hàng tại quầy</h2>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs font-medium text-neutral-500 hover:text-[#E60023] cursor-pointer"
              >
                Xóa tất cả
              </button>
            )}
          </div>

          {/* Service Type */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => setServiceType('dine_in')}
              className={`rounded-xl py-2 font-semibold border cursor-pointer ${
                serviceType === 'dine_in'
                  ? 'bg-[#111111] text-white border-[#111111]'
                  : 'bg-white text-neutral-700 border-neutral-300'
              }`}
            >
              Ăn tại chỗ
            </button>
            <button
              type="button"
              onClick={() => setServiceType('takeaway')}
              className={`rounded-xl py-2 font-semibold border cursor-pointer ${
                serviceType === 'takeaway'
                  ? 'bg-[#111111] text-white border-[#111111]'
                  : 'bg-white text-neutral-700 border-neutral-300'
              }`}
            >
              Mang về
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            {serviceType === 'dine_in' && (
              <input
                type="text"
                value={tableNumber}
                onChange={(e) => setTableNumber(e.target.value)}
                placeholder="Số bàn (VD: 05)"
                className="rounded-xl border border-neutral-300 px-3 py-2 focus:border-[#111111] focus:outline-none"
              />
            )}
            <input
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="Tên khách (tùy chọn)"
              className={`rounded-xl border border-neutral-300 px-3 py-2 focus:border-[#111111] focus:outline-none ${
                serviceType === 'takeaway' ? 'col-span-1' : ''
              }`}
            />
            <input
              type="tel"
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              placeholder="SĐT khách (tùy chọn)"
              className={`rounded-xl border border-neutral-300 px-3 py-2 focus:border-[#111111] focus:outline-none ${
                serviceType === 'dine_in' ? 'col-span-2' : ''
              }`}
            />
          </div>

          {/* Cart Items */}
          <div className="max-h-56 overflow-y-auto divide-y divide-neutral-100 border border-neutral-100 rounded-xl px-3">
            {cart.length === 0 ? (
              <div className="py-8 text-center text-xs text-neutral-400">
                Chưa có món nào. Chọn món ở danh sách bên trái.
              </div>
            ) : (
              cart.map((item) => (
                <div key={item.key} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-[#111111] truncate">
                      {item.productName} <span className="font-normal text-neutral-500">({item.sizeName})</span>
                    </div>
                    <div className="text-neutral-500 tabular-nums">{formatVND(item.unitPrice)}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateQty(item.key, -1)}
                      className="w-6 h-6 rounded-full border border-neutral-300 flex items-center justify-center hover:bg-neutral-100 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-5 text-center font-bold tabular-nums">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.key, 1)}
                      className="w-6 h-6 rounded-full border border-neutral-300 flex items-center justify-center hover:bg-neutral-100 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateQty(item.key, -item.quantity)}
                      className="ml-1 text-neutral-400 hover:text-[#E60023] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <input
            type="text"
            value={customerNote}
            onChange={(e) => setCustomerNote(e.target.value)}
            placeholder="Ghi chú gửi bếp (ít cay, không hành...)"
            className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs focus:border-[#111111] focus:outline-none"
          />

          <div className="grid grid-cols-2 gap-2 text-xs">
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as 'cod' | 'bank')}
              className="rounded-xl border border-neutral-300 px-3 py-2 bg-white"
            >
              <option value="cod">Tiền mặt tại quầy</option>
              <option value="bank">Chuyển khoản ({publicSettings.bankName})</option>
            </select>
            <select
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value as 'paid' | 'unpaid')}
              className="rounded-xl border border-neutral-300 px-3 py-2 bg-white"
            >
              <option value="paid">Đã thu tiền</option>
              <option value="unpaid">Thu sau</option>
            </select>
          </div>

          <div>
            <div className="flex gap-2">
              <input
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                placeholder="Mã giảm giá (VD: QUADBITE10)"
                className="flex-1 rounded-xl border border-neutral-300 px-3 py-2 text-xs font-mono"
              />
              {matchedPromo && (
                <span className="inline-flex items-center text-xs font-semibold text-emerald-700 px-2">
                  -{formatVND(discountAmount)}
                </span>
              )}
            </div>
            {promoCode.trim() && !matchedPromo && (
              <p className="mt-1 text-[11px] text-[#E60023]">
                Mã chưa hợp lệ, đã hết hạn hoặc đơn chưa đạt giá trị tối thiểu.
              </p>
            )}
          </div>

          <div className="pt-2 border-t border-neutral-100 space-y-1 text-xs">
            <div className="flex justify-between text-neutral-600">
              <span>Tạm tính</span>
              <span className="tabular-nums">{formatVND(subtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Giảm giá ({matchedPromo?.code})</span>
                <span className="tabular-nums">-{formatVND(discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-extrabold text-[#111111] pt-1">
              <span>Tổng thanh toán</span>
              <span className="text-[#E60023] tabular-nums">{formatVND(totalAmount)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || cart.length === 0}
            className="w-full rounded-xl bg-[#E60023] hover:bg-[#C8001E] py-3 text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Đang tạo đơn...' : 'Xác nhận đơn & Gửi bếp'}
          </button>
        </form>
      </div>

      {/* Size Picker Modal */}
      {pickingProduct && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl border border-neutral-200">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
              <h3 className="text-sm font-bold text-[#111111]">Chọn kích cỡ — {pickingProduct.name}</h3>
              <button type="button" onClick={() => setPickingProduct(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {pickingProduct.sizes.map((s) => {
                const finalPrice =
                  pickingProduct.discountPercent > 0
                    ? Math.round(s.price * (1 - pickingProduct.discountPercent / 100))
                    : s.price;
                return (
                  <button
                    key={s.sizeName}
                    type="button"
                    onClick={() => addItemToCart(pickingProduct, s.sizeName, s.price)}
                    className="w-full flex items-center justify-between rounded-xl border border-neutral-200 hover:border-[#111111] px-4 py-3 text-sm cursor-pointer"
                  >
                    <span className="font-semibold text-[#111111]">Cỡ {s.sizeName}</span>
                    <span className="font-bold text-[#E60023] tabular-nums">
                      {formatVND(finalPrice)}
                      {pickingProduct.discountPercent > 0 && (
                        <span className="ml-1.5 text-xs font-normal text-neutral-400 line-through">
                          {formatVND(s.price)}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Post-Order Receipt / Kitchen Prep Slip Modal */}
      {createdOrder && (
        <div className="print-modal fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="print-modal-card w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-neutral-200">
            <div className="no-print flex items-center justify-between pb-3 border-b border-neutral-100">
              <div className="flex items-center gap-2 text-emerald-700 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4" /> Đã tạo đơn & gửi xuống bếp
              </div>
              <div className="flex gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPrintMode('invoice')}
                  className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                    printMode === 'invoice' ? 'bg-[#111111] text-white' : 'border border-neutral-300 text-neutral-700'
                  }`}
                >
                  Hóa đơn
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMode('kitchen')}
                  className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                    printMode === 'kitchen' ? 'bg-[#111111] text-white' : 'border border-neutral-300 text-neutral-700'
                  }`}
                >
                  Phiếu chế biến
                </button>
              </div>
            </div>

            {printMode === 'invoice' ? (
              <div className="mt-3">
                <div className="text-center border-b border-dashed border-neutral-300 pb-3">
                  <div className="font-brand text-3xl text-[#E60023]">QuadBite</div>
                  <div className="text-xs font-semibold text-neutral-700 mt-1">{publicSettings.storeName}</div>
                  <div className="text-[11px] text-neutral-500">{publicSettings.storeAddress}</div>
                </div>
                <div className="py-3 text-xs space-y-1 border-b border-dashed border-neutral-300">
                  <div className="flex justify-between">
                    <span>Mã đơn (Tại quầy):</span>
                    <strong className="font-mono">{createdOrder.orderCode}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Thời gian:</span>
                    <span>{formatDateTime(createdOrder.createdAt)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Phục vụ:</span>
                    <strong>{createdOrder.deliveryAddress}</strong>
                  </div>
                </div>
                <div className="py-3 text-xs space-y-1.5 border-b border-dashed border-neutral-300">
                  {createdOrder.items.map((it) => (
                    <div key={it.id} className="flex justify-between">
                      <span>
                        {it.productName} ({it.sizeName}) × {it.quantity}
                      </span>
                      <span className="font-semibold tabular-nums">{formatVND(it.totalPrice)}</span>
                    </div>
                  ))}
                </div>
                <div className="py-3 flex justify-between text-sm font-extrabold">
                  <span>TỔNG THANH TOÁN</span>
                  <span className="tabular-nums">{formatVND(createdOrder.totalAmount)}</span>
                </div>
              </div>
            ) : (
              <div className="mt-3">
                <div className="text-center border-b-2 border-dashed border-neutral-900 pb-3">
                  <div className="inline-flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-wider text-[#111111]">
                    <UtensilsCrossed className="w-4 h-4" /> PHIẾU CHẾ BIẾN BẾP
                  </div>
                  <div className="mt-1 font-mono text-base font-extrabold">{createdOrder.orderCode}</div>
                  <div className="text-xs text-neutral-600">{formatDateTime(createdOrder.createdAt)}</div>
                </div>
                <div className="py-2.5 text-xs border-b border-dashed border-neutral-300 space-y-1">
                  <div>
                    <strong>Hình thức:</strong> {createdOrder.deliveryAddress}
                  </div>
                  <div>
                    <strong>Khách hàng:</strong> {createdOrder.recipientName}
                  </div>
                  {createdOrder.customerNote && (
                    <div className="rounded-lg bg-neutral-100 p-2 font-semibold text-[#111111]">
                      Ghi chú bếp: {createdOrder.customerNote}
                    </div>
                  )}
                </div>
                <div className="py-3 space-y-2.5">
                  {createdOrder.items.map((it) => (
                    <div key={it.id} className="flex items-center justify-between text-sm font-bold text-[#111111]">
                      <span>
                        {it.productName} <span className="font-medium text-neutral-600">({it.sizeName})</span>
                      </span>
                      <span className="rounded-lg bg-[#111111] text-white px-2.5 py-0.5 text-xs tabular-nums">
                        × {it.quantity}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="no-print mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreatedOrder(null)}
                className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />{' '}
                {printMode === 'invoice' ? 'In hóa đơn' : 'In phiếu chế biến'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
