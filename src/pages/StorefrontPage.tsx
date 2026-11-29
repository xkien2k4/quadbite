import React, { useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { apiRequest, formatVND } from '../lib/api.ts';
import { Category, Product } from '../types.ts';
import { useApp } from '../context/AppContext.tsx';
import { CartSidebar } from '../components/CartSidebar.tsx';
import { FoodImage } from '../components/FoodImage.tsx';

interface StorefrontPageProps {
  activeSection: 'all' | 'main' | 'dessert' | 'drink';
  onSelectProduct: (productId: number) => void;
  onCheckout: () => void;
  onNavigateLogin: () => void;
  onNavigateRegister: () => void;
}

export const StorefrontPage: React.FC<StorefrontPageProps> = ({
  activeSection,
  onSelectProduct,
  onCheckout,
  onNavigateLogin,
  onNavigateRegister,
}) => {
  const { user, addToCart, notify } = useApp();
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'popular' | 'price_asc' | 'price_desc'>('popular');
  const [loading, setLoading] = useState(true);
  const [addingId, setAddingId] = useState<number | null>(null);

  useEffect(() => {
    apiRequest<Category[]>('/api/categories')
      .then(setCategories)
      .catch(() => {});
  }, []);

  // Reset specific category chip when switching top nav section
  useEffect(() => {
    setSelectedCategoryId(null);
  }, [activeSection]);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        const params = new URLSearchParams();
        if (search.trim()) params.set('search', search.trim());
        if (selectedCategoryId) params.set('categoryId', String(selectedCategoryId));
        if (activeSection !== 'all' && !selectedCategoryId) params.set('section', activeSection);
        params.set('sort', sort);
        const list = await apiRequest<Product[]>(`/api/products?${params.toString()}`);
        if (!cancelled) setProducts(list);
      } catch (err: unknown) {
        if (!cancelled) {
          notify(err instanceof Error ? err.message : 'Không thể tải thực đơn.', 'error');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, selectedCategoryId, activeSection, sort, notify]);

  const visibleCategories =
    activeSection === 'all' ? categories : categories.filter((c) => c.section === activeSection);

  const handleQuickAdd = async (e: React.MouseEvent, product: Product) => {
    e.stopPropagation();
    if (!product.isActive) return;
    if (!user) {
      notify('Vui lòng đăng nhập hoặc đăng ký tài khoản khách hàng để mua món.', 'info');
      onNavigateLogin();
      return;
    }
    try {
      setAddingId(product.id);
      const defaultSize = product.sizes.find((s) => s.isDefault)?.sizeName || product.sizes[0]?.sizeName || 'Nhỏ';
      await addToCart(product.id, defaultSize, 1);
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'AUTH_REQUIRED') {
        notify('Vui lòng đăng nhập hoặc đăng ký tài khoản khách hàng để mua món.', 'info');
        onNavigateLogin();
      } else {
        notify(err instanceof Error ? err.message : 'Không thể thêm món.', 'error');
      }
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Menu món ăn (Matches Demo Image 1) */}
        <section className="lg:col-span-9 rounded-2xl bg-white p-5 sm:p-6 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h1 className="text-lg font-bold text-[#111111]">Menu món ăn</h1>

            {/* Search & Sort Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm món ăn..."
                  className="w-full sm:w-56 rounded-full border border-neutral-300 bg-white pl-9 pr-3.5 py-1.5 text-sm text-[#111111] placeholder:text-neutral-400 focus:border-[#111111] focus:outline-none"
                />
              </div>

              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as 'popular' | 'price_asc' | 'price_desc')}
                aria-label="Sắp xếp món ăn"
                className="rounded-full border border-neutral-300 bg-white px-3.5 py-1.5 text-sm text-[#111111] focus:border-[#111111] focus:outline-none cursor-pointer"
              >
                <option value="popular">Phổ biến nhất</option>
                <option value="price_asc">Giá tăng dần</option>
                <option value="price_desc">Giá giảm dần</option>
              </select>
            </div>
          </div>

          {/* Category Filter Buttons (Demo Image 1 style: small outlined pills) */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategoryId(null)}
              className={`rounded-full px-3.5 py-1 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategoryId === null
                  ? 'bg-[#111111] text-white border-[#111111]'
                  : 'bg-white text-[#111111] border-neutral-400 hover:border-[#111111]'
              }`}
            >
              Tất cả
            </button>
            {visibleCategories.map((cat) => {
              const active = selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(active ? null : cat.id)}
                  className={`rounded-full px-3.5 py-1 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#111111] text-white border-[#111111]'
                      : 'bg-white text-[#111111] border-neutral-400 hover:border-[#111111]'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>

          {/* Product Grid (Matches Demo Image 1) */}
          {loading ? (
            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="rounded-2xl border border-neutral-200 p-3 animate-pulse">
                  <div className="aspect-square rounded-xl bg-neutral-100" />
                  <div className="mt-3 h-4 bg-neutral-100 rounded w-3/4" />
                  <div className="mt-2 h-3 bg-neutral-100 rounded w-full" />
                  <div className="mt-4 flex justify-between items-center">
                    <div className="h-4 bg-neutral-100 rounded w-16" />
                    <div className="w-8 h-8 rounded-full bg-neutral-100" />
                  </div>
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="mt-10 py-14 text-center rounded-2xl border border-dashed border-neutral-200">
              <p className="text-base font-semibold text-neutral-700">Không tìm thấy món ăn phù hợp</p>
              <p className="mt-1 text-sm text-neutral-500">Thử thay đổi từ khóa tìm kiếm hoặc chọn danh mục khác.</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedCategoryId(null);
                }}
                className="mt-4 rounded-full bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 cursor-pointer"
              >
                Xem toàn bộ thực đơn
              </button>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
              {products.map((product) => {
                const discountedPrice = Math.round(
                  product.basePrice * (1 - (product.discountPercent || 0) / 100)
                );
                return (
                  <article
                    key={product.id}
                    onClick={() => onSelectProduct(product.id)}
                    className="group rounded-2xl bg-white border border-neutral-200/90 p-3 shadow-[0_2px_8px_rgba(0,0,0,0.03)] hover:shadow-[0_6px_18px_rgba(0,0,0,0.07)] hover:-translate-y-0.5 transition-all duration-150 cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-neutral-100">
                      <FoodImage
                        src={product.imageUrl}
                        alt={product.name}
                        className="w-full h-full group-hover:scale-[1.03] transition-transform duration-200"
                      />
                    </div>

                    <div className="mt-3 flex-1 flex flex-col">
                      <h3 className="text-[15px] font-bold text-[#111111] leading-snug line-clamp-2">
                        {product.name}
                      </h3>
                      <p className="mt-1 text-xs text-neutral-500 line-clamp-1">
                        {product.shortDescription || product.description}
                      </p>

                      <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                        <div className="flex flex-col">
                          <span className="text-sm font-bold text-[#E60023] tabular-nums">
                            {formatVND(discountedPrice)}
                          </span>
                          {product.discountPercent > 0 && (
                            <span className="text-[11px] text-neutral-400 line-through tabular-nums">
                              {formatVND(product.basePrice)}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={addingId === product.id}
                          aria-label={`Thêm ${product.name} vào giỏ hàng`}
                          onClick={(e) => handleQuickAdd(e, product)}
                          className="w-8 h-8 rounded-full bg-[#E60023] hover:bg-[#C8001E] text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          <Plus className="w-4 h-4 stroke-[2.5]" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Đơn hàng của bạn (Matches Demo Image 1) */}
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
