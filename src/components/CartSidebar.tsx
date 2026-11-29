import React from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatVND } from '../lib/api.ts';
import { FoodImage } from './FoodImage.tsx';

interface CartSidebarProps {
  onCheckout: () => void;
  onNavigateLogin?: () => void;
  onNavigateRegister?: () => void;
}

export const CartSidebar: React.FC<CartSidebarProps> = ({
  onCheckout,
  onNavigateLogin,
  onNavigateRegister,
}) => {
  const { user, cart, cartLoading, updateCartQty, removeCartItem } = useApp();

  return (
    <aside className="rounded-2xl bg-white p-5 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100 flex flex-col lg:sticky lg:top-24 min-h-[420px]">
      <h2 className="text-base font-bold text-[#111111]">Đơn hàng của bạn</h2>

      {!user ? (
        <div className="flex-1 flex flex-col items-center justify-center py-10 text-center px-2">
          <p className="text-sm font-bold text-[#111111]">Yêu cầu tài khoản khách hàng</p>
          <p className="mt-1.5 text-xs text-neutral-500 leading-relaxed">
            Vui lòng đăng nhập hoặc đăng ký tài khoản để thêm món ăn vào giỏ hàng và đặt hàng.
          </p>
          <div className="mt-4 flex flex-col w-full gap-2">
            {onNavigateLogin && (
              <button
                type="button"
                onClick={onNavigateLogin}
                className="w-full rounded-xl bg-[#E60023] hover:bg-[#C8001E] py-2.5 text-xs font-bold text-white transition-colors cursor-pointer"
              >
                Đăng nhập để mua món
              </button>
            )}
            {onNavigateRegister && (
              <button
                type="button"
                onClick={onNavigateRegister}
                className="w-full rounded-xl border border-neutral-300 bg-white hover:border-[#111111] py-2.5 text-xs font-semibold text-[#111111] transition-colors cursor-pointer"
              >
                Đăng ký tài khoản mới
              </button>
            )}
          </div>
        </div>
      ) : cartLoading && cart.items.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-12 text-sm text-neutral-400">
          Đang tải giỏ hàng...
        </div>
      ) : cart.items.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
          <p className="text-sm font-medium text-neutral-600">Chưa có món ăn nào!</p>
          <p className="mt-1 text-xs text-neutral-400">Chọn món từ thực đơn bên trái để bắt đầu đặt hàng.</p>
        </div>
      ) : (
        <>
          <div className="mt-4 flex-1 space-y-3 overflow-y-auto max-h-[520px] pr-0.5">
            {cart.items.map((item) => (
              <div
                key={item.id}
                className="relative flex gap-3 rounded-xl border border-dashed border-neutral-200 p-3 hover:border-neutral-300 transition-colors"
              >
                <FoodImage
                  src={item.productImage}
                  alt={item.productName}
                  className="w-16 h-16 rounded-xl shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1 pr-6">
                    <h3 className="text-sm font-bold text-[#111111] truncate">{item.productName}</h3>
                    <span className="text-xs text-neutral-400 shrink-0">({item.sizeName})</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-neutral-500">
                    <span>Số lượng:</span>
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Giảm số lượng"
                        onClick={() => updateCartQty(item.id, item.quantity - 1)}
                        className="w-5 h-5 rounded-full bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center text-neutral-700 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-semibold text-[#111111] tabular-nums min-w-[16px] text-center">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Tăng số lượng"
                        onClick={() => updateCartQty(item.id, item.quantity + 1)}
                        className="w-5 h-5 rounded-full bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center text-neutral-700 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-1 text-xs text-neutral-600 tabular-nums">
                    Giá bán: <span className="font-semibold text-[#111111]">{formatVND(item.unitPrice)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Xóa món"
                  onClick={() => removeCartItem(item.id)}
                  className="absolute bottom-3 right-3 text-neutral-400 hover:text-[#E60023] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="mt-5 pt-4 border-t border-neutral-100">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-neutral-700">Tổng tiền (tạm tính):</span>
              <span className="text-base font-bold text-[#111111] tabular-nums">
                {formatVND(cart.subtotal)}
              </span>
            </div>
            <button
              type="button"
              onClick={onCheckout}
              className="mt-4 w-full rounded-xl bg-[#E60023] hover:bg-[#C8001E] py-3 text-sm font-bold text-white transition-colors cursor-pointer"
            >
              Đặt hàng
            </button>
          </div>
        </>
      )}
    </aside>
  );
};
