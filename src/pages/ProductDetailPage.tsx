import React, { useEffect, useState } from 'react';
import { ArrowLeft, Minus, Plus, Star } from 'lucide-react';
import { apiRequest, formatDateTime, formatVND } from '../lib/api.ts';
import { Product } from '../types.ts';
import { useApp } from '../context/AppContext.tsx';
import { CartSidebar } from '../components/CartSidebar.tsx';
import { FoodImage } from '../components/FoodImage.tsx';

interface ProductDetailPageProps {
  productId: number;
  onBack: () => void;
  onSelectProduct: (id: number) => void;
  onCheckout: () => void;
  onNavigateLogin: () => void;
  onNavigateRegister?: () => void;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  productId,
  onBack,
  onSelectProduct,
  onCheckout,
  onNavigateLogin,
  onNavigateRegister,
}) => {
  const { user, addToCart, notify } = useApp();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSize, setSelectedSize] = useState<string>('Nhỏ');
  const [quantity, setQuantity] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  // Review state
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  const loadProduct = async () => {
    try {
      setLoading(true);
      const data = await apiRequest<Product>(`/api/products/${productId}`);
      setProduct(data);
      const defaultSize = data.sizes.find((s) => s.isDefault)?.sizeName || data.sizes[0]?.sizeName || 'Nhỏ';
      setSelectedSize(defaultSize);
      setQuantity(1);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải chi tiết món ăn.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProduct();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [productId]);

  const sizeOrder = ['Lớn', 'Vừa', 'Nhỏ'];
  const orderedSizes = product
    ? [...product.sizes].sort((a, b) => sizeOrder.indexOf(a.sizeName) - sizeOrder.indexOf(b.sizeName))
    : [];

  const activeSizeObj = product?.sizes.find((s) => s.sizeName === selectedSize) ?? product?.sizes[0];
  const unitPrice = product
    ? Math.round((activeSizeObj?.price ?? product.basePrice) * (1 - (product.discountPercent || 0) / 100))
    : 0;
  const lineTotal = unitPrice * quantity;

  const handleAdd = async () => {
    if (!product || !product.isActive) return;
    if (!user) {
      notify('Vui lòng đăng nhập hoặc đăng ký tài khoản khách hàng để mua món.', 'info');
      onNavigateLogin();
      return;
    }
    try {
      setSubmitting(true);
      await addToCart(product.id, selectedSize, quantity);
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'AUTH_REQUIRED') {
        notify('Vui lòng đăng nhập hoặc đăng ký tài khoản khách hàng để mua món.', 'info');
        onNavigateLogin();
      } else {
        notify(err instanceof Error ? err.message : 'Không thể thêm vào giỏ hàng.', 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onNavigateLogin();
      return;
    }
    if (!comment.trim()) {
      notify('Vui lòng nhập nội dung đánh giá.', 'error');
      return;
    }
    try {
      setReviewBusy(true);
      await apiRequest('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({ productId, rating, comment: comment.trim() }),
      });
      setComment('');
      setRating(5);
      notify('Cảm ơn bạn đã gửi đánh giá món ăn!');
      await loadProduct();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Gửi đánh giá thất bại.', 'error');
    } finally {
      setReviewBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left & Middle combined white container (Matches Demo Image 2) */}
        <section className="lg:col-span-9 rounded-2xl bg-white p-5 sm:p-6 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#111111]">Chi tiết món ăn</h2>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-full border border-neutral-400 bg-white px-4 py-1.5 text-xs font-medium text-[#111111] hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại trang trước</span>
            </button>
          </div>

          {loading || !product ? (
            <div className="mt-6 grid grid-cols-1 md:grid-cols-12 gap-6 animate-pulse">
              <div className="md:col-span-5 aspect-square rounded-2xl bg-neutral-100" />
              <div className="md:col-span-7 space-y-4">
                <div className="h-8 bg-neutral-100 rounded w-2/3" />
                <div className="h-24 bg-neutral-100 rounded w-full" />
                <div className="h-10 bg-neutral-100 rounded w-1/2" />
              </div>
            </div>
          ) : (
            <>
              <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                {/* Large Dish Photo */}
                <div className="md:col-span-5">
                  <div className="aspect-square w-full overflow-hidden rounded-2xl bg-neutral-100 border border-neutral-100">
                    <FoodImage src={product.imageUrl} alt={product.name} className="w-full h-full" />
                  </div>
                </div>

                {/* Dish Information & Purchase Module */}
                <div className="md:col-span-7 flex flex-col min-h-full">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111111] tracking-tight">
                      {product.name}
                    </h1>
                    <span className="text-sm font-medium text-neutral-500">
                      ({product.prepTimeMinutes} phút chế biến)
                    </span>
                  </div>

                  <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
                    {product.description || product.shortDescription}
                  </p>

                  {!product.isActive && (
                    <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-medium text-[#E60023]">
                      Món ăn này hiện đã ngừng kinh doanh và không thể thêm vào giỏ hàng.
                    </div>
                  )}

                  {/* Size Selector (Matches Demo Image 2: Lớn / Vừa / Nhỏ with dashed outline inactive & solid black active) */}
                  <div className="mt-8">
                    <div className="text-xs font-bold uppercase tracking-wide text-neutral-500">KÍCH CỠ</div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                      {orderedSizes.map((sz) => {
                        const isSelected = selectedSize === sz.sizeName;
                        return (
                          <button
                            key={sz.sizeName}
                            type="button"
                            disabled={!product.isActive}
                            onClick={() => setSelectedSize(sz.sizeName)}
                            className={`rounded-lg px-5 py-1.5 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                              isSelected
                                ? 'bg-[#111111] text-white border border-[#111111]'
                                : 'bg-white text-[#111111] border border-dashed border-neutral-400 hover:border-[#111111]'
                            }`}
                          >
                            {sz.sizeName}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quantity Stepper + Wide Black Add-to-Cart Button (Matches Demo Image 2) */}
                  <div className="mt-8 flex flex-wrap items-center gap-4">
                    <div className="inline-flex items-center gap-3">
                      <button
                        type="button"
                        disabled={!product.isActive || quantity <= 1}
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="w-9 h-9 rounded-full bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center text-[#111111] transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="text-base font-bold text-[#111111] tabular-nums min-w-[24px] text-center">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        disabled={!product.isActive}
                        onClick={() => setQuantity((q) => q + 1)}
                        className="w-9 h-9 rounded-full bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center text-[#111111] transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={!product.isActive || submitting}
                      onClick={handleAdd}
                      className="flex-1 min-w-[240px] rounded-full bg-[#111111] hover:bg-neutral-800 text-white px-6 py-3 text-sm font-semibold flex items-center justify-center gap-4 transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <span className="tabular-nums font-bold">{formatVND(lineTotal)}</span>
                      <span className="opacity-40">|</span>
                      <span>{submitting ? 'Đang thêm...' : 'Thêm vào giỏ hàng'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Recommended Dishes (Demo Image 2 bottom section - Real clickable cards!) */}
              {product.recommended && product.recommended.length > 0 && (
                <div className="mt-10 pt-6 border-t border-neutral-100">
                  <h3 className="text-base font-bold text-[#111111]">Món ăn được gợi ý</h3>
                  <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {product.recommended.map((rec) => (
                      <div
                        key={rec.id}
                        onClick={() => onSelectProduct(rec.id)}
                        className="rounded-xl border border-neutral-200 p-2.5 hover:shadow-md transition-all cursor-pointer flex flex-col"
                      >
                        <FoodImage src={rec.imageUrl} alt={rec.name} className="aspect-square w-full rounded-lg" />
                        <div className="mt-2.5 text-sm font-bold text-[#111111] line-clamp-1">{rec.name}</div>
                        <div className="mt-1 text-xs font-bold text-[#E60023] tabular-nums">
                          {formatVND(rec.basePrice)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Customer Reviews Section */}
              <div className="mt-10 pt-6 border-t border-neutral-100">
                <h3 className="text-base font-bold text-[#111111]">
                  Đánh giá món ăn ({product.reviews?.length ?? 0})
                </h3>

                <form onSubmit={handleReviewSubmit} className="mt-4 rounded-xl border border-neutral-200 p-4 bg-neutral-50/50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#111111]">Chia sẻ cảm nhận của bạn</span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          className="p-0.5 cursor-pointer"
                          aria-label={`${star} sao`}
                        >
                          <Star
                            className={`w-5 h-5 ${
                              star <= rating ? 'fill-amber-400 text-amber-400' : 'text-neutral-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    rows={2}
                    placeholder={
                      user
                        ? 'Món ăn có hợp khẩu vị của bạn không?'
                        : 'Đăng nhập để gửi đánh giá món ăn...'
                    }
                    className="mt-3 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-[#111111] focus:border-[#111111] focus:outline-none"
                  />
                  <div className="mt-3 flex justify-end">
                    <button
                      type="submit"
                      disabled={reviewBusy}
                      className="rounded-full bg-[#111111] hover:bg-neutral-800 px-5 py-2 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {user ? (reviewBusy ? 'Đang gửi...' : 'Gửi đánh giá') : 'Đăng nhập để đánh giá'}
                    </button>
                  </div>
                </form>

                {product.reviews && product.reviews.length > 0 ? (
                  <div className="mt-4 divide-y divide-neutral-100">
                    {product.reviews.map((rev) => (
                      <div key={rev.id} className="py-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#111111]">{rev.userName}</span>
                          <span className="text-xs text-neutral-400">{formatDateTime(rev.createdAt)}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3.5 h-3.5 ${
                                s <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-neutral-200'
                              }`}
                            />
                          ))}
                        </div>
                        <p className="mt-1.5 text-sm text-neutral-600">{rev.comment}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-neutral-500">Chưa có đánh giá nào cho món này.</p>
                )}
              </div>
            </>
          )}
        </section>

        {/* Right: Đơn hàng của bạn (Live synchronized!) */}
        <div className="lg:col-span-3">
          <CartSidebar
            onCheckout={onCheckout}
            onNavigateLogin={onNavigateLogin}
            onNavigateRegister={onNavigateRegister}
          />
        </div>
      </div>
    </div>
  );
};
