import React, { useEffect, useState } from 'react';
import { ArrowRight, Plus, Search } from 'lucide-react';
import { apiRequest, formatVND } from '../lib/api.ts';
import { Product } from '../types.ts';
import { useApp } from '../context/AppContext.tsx';
import { FoodImage } from '../components/FoodImage.tsx';

interface HomePageProps {
  onGoToMenu: (section?: 'all' | 'main' | 'dessert' | 'drink') => void;
  onSelectProduct: (productId: number) => void;
  onGoToTrack: () => void;
  onNavigateLogin: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  onGoToMenu,
  onSelectProduct,
  onGoToTrack,
  onNavigateLogin,
}) => {
  const { user, publicSettings, addToCart, notify } = useApp();
  const [featured, setFeatured] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [addingId, setAddingId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<Product[]>('/api/products?sort=popular')
      .then((list) => {
        if (active) setFeatured(list.slice(0, 8));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const heroProducts = featured.slice(0, 4);
  const showcaseProducts = featured.filter((p) => p.isFeatured).slice(0, 4);
  const displayProducts = showcaseProducts.length >= 4 ? showcaseProducts : featured.slice(0, 4);

  const handleQuickAdd = async (e: React.MouseEvent, product: Product) => {
    e.stopPropagation();
    if (!user) {
      notify('Vui lòng đăng nhập hoặc đăng ký tài khoản khách hàng để mua món.', 'info');
      onNavigateLogin();
      return;
    }
    try {
      setAddingId(product.id);
      const defaultSize =
        product.sizes.find((s) => s.isDefault)?.sizeName || product.sizes[0]?.sizeName || 'Nhỏ';
      await addToCart(product.id, defaultSize, 1);
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'AUTH_REQUIRED') {
        notify('Vui lòng đăng nhập hoặc đăng ký tài khoản khách hàng để mua món.', 'info');
        onNavigateLogin();
      } else {
        notify(err instanceof Error ? err.message : 'Không thể thêm món vào giỏ hàng.', 'error');
      }
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 space-y-5">
      {/* 1. Storefront Hero Introduction */}
      <section className="rounded-2xl bg-white p-6 sm:p-10 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-5">
            <div className="text-xs font-semibold text-neutral-500">
              {publicSettings.storeName} · Mở cửa {publicSettings.openHours}
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-[#111111] tracking-tight leading-[1.15] [text-wrap:balance]">
              Đồ ăn nhanh chuẩn vị, chế biến nóng ngay khi bạn đặt.
            </h1>

            <p className="text-sm sm:text-base text-neutral-600 leading-relaxed max-w-xl">
              QuadBite mang đến thực đơn tinh gọn từ cơm rang, sườn nướng, mì nước đến salad cá hồi,
              nước ép tươi và hoa quả theo mùa. Nguyên liệu tươi sạch được tuyển chọn mỗi ngày, đảm
              bảo hương vị trọn vẹn và giao nhanh tận nơi.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onGoToMenu('all')}
                className="inline-flex items-center gap-2 rounded-full bg-[#E60023] hover:bg-[#C8001E] px-6 py-3 text-sm font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Khám phá thực đơn</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onGoToTrack}
                className="inline-flex items-center gap-2 rounded-full border border-neutral-300 bg-white hover:border-[#111111] px-5 py-3 text-sm font-semibold text-[#111111] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Search className="w-4 h-4" />
                <span>Tra cứu đơn hàng</span>
              </button>
            </div>

            <div className="pt-4 border-t border-neutral-100 grid grid-cols-3 gap-4 max-w-lg">
              <div>
                <div className="text-lg sm:text-xl font-extrabold text-[#111111] tabular-nums">15–20 phút</div>
                <div className="text-xs text-neutral-500 mt-0.5">Thời gian chuẩn bị</div>
              </div>
              <div>
                <div className="text-lg sm:text-xl font-extrabold text-[#111111] tabular-nums">100% tươi</div>
                <div className="text-xs text-neutral-500 mt-0.5">Nguyên liệu trong ngày</div>
              </div>
              <div>
                <div className="text-lg sm:text-xl font-extrabold text-[#E60023] tabular-nums">
                  {formatVND(publicSettings.freeShippingThreshold)}
                </div>
                <div className="text-xs text-neutral-500 mt-0.5">Miễn phí giao hàng từ</div>
              </div>
            </div>
          </div>

          {/* Right Visual Showcase of Real Signature Dishes */}
          <div className="lg:col-span-6">
            <div className="grid grid-cols-2 gap-3.5">
              {heroProducts.length > 0 ? (
                heroProducts.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => onSelectProduct(item.id)}
                    className="group relative aspect-square rounded-2xl overflow-hidden bg-neutral-100 border border-neutral-100 cursor-pointer"
                  >
                    <FoodImage
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-full h-full group-hover:scale-[1.03] transition-transform duration-200"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-3.5 text-white">
                      <div className="text-sm font-bold leading-tight truncate">{item.name}</div>
                      <div className="text-xs font-semibold text-white/90 tabular-nums mt-0.5">
                        {formatVND(item.basePrice)}
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="aspect-square rounded-2xl bg-neutral-100 animate-pulse" />
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Featured Dishes Section (Live from DB) */}
      <section className="rounded-2xl bg-white p-6 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#111111]">Món ăn nổi bật tại QuadBite</h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Những hương vị được khách hàng yêu thích và đặt nhiều nhất mỗi ngày.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onGoToMenu('all')}
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 px-4 py-1.5 text-xs font-semibold text-[#111111] hover:border-[#111111] transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Xem toàn bộ thực đơn</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-4">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="rounded-2xl border border-neutral-200 p-3 animate-pulse">
                  <div className="aspect-square rounded-xl bg-neutral-100" />
                  <div className="mt-3 h-4 bg-neutral-100 rounded w-2/3" />
                  <div className="mt-2 h-3 bg-neutral-100 rounded w-full" />
                </div>
              ))
            : displayProducts.map((product) => (
                <article
                  key={product.id}
                  onClick={() => onSelectProduct(product.id)}
                  className="group rounded-2xl bg-white border border-neutral-200/90 p-3 shadow-[0_2px_8px_rgba(0,0,0,0.03)] hover:shadow-[0_6px_18px_rgba(0,0,0,0.07)] hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col"
                >
                  <div className="aspect-square w-full overflow-hidden rounded-xl bg-neutral-100">
                    <FoodImage
                      src={product.imageUrl}
                      alt={product.name}
                      className="w-full h-full group-hover:scale-[1.03] transition-transform duration-200"
                    />
                  </div>
                  <div className="mt-3 flex-1 flex flex-col">
                    <div className="text-[11px] text-neutral-400">
                      {product.categoryName} · {product.prepTimeMinutes} phút
                    </div>
                    <h3 className="mt-0.5 text-[15px] font-bold text-[#111111] line-clamp-1">
                      {product.name}
                    </h3>
                    <p className="mt-1 text-xs text-neutral-500 line-clamp-1">
                      {product.shortDescription}
                    </p>
                    <div className="mt-auto pt-3 flex items-center justify-between">
                      <span className="text-sm font-bold text-[#E60023] tabular-nums">
                        {formatVND(product.basePrice)}
                      </span>
                      <button
                        type="button"
                        disabled={addingId === product.id}
                        aria-label={`Thêm ${product.name} vào giỏ hàng`}
                        onClick={(e) => handleQuickAdd(e, product)}
                        className="w-8 h-8 rounded-full bg-[#E60023] hover:bg-[#C8001E] text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-4 h-4 stroke-[2.5]" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
        </div>
      </section>

      {/* 3. Store Story & Values */}
      <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100">
        <h2 className="text-lg font-bold text-[#111111]">Về cửa hàng QuadBite</h2>
        <p className="mt-2 text-sm text-neutral-600 leading-relaxed max-w-3xl">
          Ra đời với mong muốn tối ưu trải nghiệm bữa ăn nhanh chất lượng cho sinh viên, nhân viên
          văn phòng và gia đình bận rộn, QuadBite kết hợp bếp mở tiêu chuẩn sạch sẽ với quy trình
          đặt món trực tuyến rõ ràng và minh bạch.
        </p>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-6 pt-5 border-t border-neutral-100">
          <div>
            <div className="text-xs font-bold text-[#E60023]">01. Nguyên liệu kiểm định</div>
            <h3 className="mt-1 text-sm font-bold text-[#111111]">Tươi mới mỗi sáng</h3>
            <p className="mt-1 text-xs text-neutral-500 leading-relaxed">
              Thịt, hải sản và rau quả nhập mới hằng ngày, kiểm soát chặt hạn sử dụng và định mức
              chế biến.
            </p>
          </div>
          <div>
            <div className="text-xs font-bold text-[#E60023]">02. Tùy chọn linh hoạt</div>
            <h3 className="mt-1 text-sm font-bold text-[#111111]">Đa dạng kích cỡ khẩu phần</h3>
            <p className="mt-1 text-xs text-neutral-500 leading-relaxed">
              Mỗi món đều có 3 kích cỡ Nhỏ, Vừa và Lớn phù hợp nhu cầu ăn nhẹ hoặc bữa chính đầy
              đủ.
            </p>
          </div>
          <div>
            <div className="text-xs font-bold text-[#E60023]">03. Giao hàng minh bạch</div>
            <h3 className="mt-1 text-sm font-bold text-[#111111]">Theo dõi từng trạng thái</h3>
            <p className="mt-1 text-xs text-neutral-500 leading-relaxed">
              Cập nhật tức thì từ lúc xác nhận, vào bếp, giao hàng đến khi hoàn tất kèm hóa đơn rõ
              ràng.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
