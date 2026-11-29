import React from 'react';
import { Store } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';

export type AdminSectionKey =
  | 'overview'
  | 'products'
  | 'categories'
  | 'pos'
  | 'orders'
  | 'returns'
  | 'order_reports'
  | 'customers'
  | 'staff'
  | 'promotions'
  | 'inventory'
  | 'payments'
  | 'analytics'
  | 'accounts'
  | 'settings'
  | 'backup'
  | 'kitchen_queue';

interface AdminLayoutProps {
  mode: 'admin' | 'staff' | 'kitchen';
  activeKey: AdminSectionKey;
  onSelect: (key: AdminSectionKey) => void;
  onBackToStore: () => void;
  children: React.ReactNode;
}

const ADMIN_MENU: { key: AdminSectionKey; label: string }[] = [
  { key: 'overview', label: 'Tổng quan' },
  { key: 'products', label: 'Quản lý món ăn' },
  { key: 'categories', label: 'Quản lý menu & danh mục' },
  { key: 'orders', label: 'Quản lý đơn hàng' },
  { key: 'returns', label: 'Xử lý đổi trả món' },
  { key: 'order_reports', label: 'Báo cáo đơn hàng' },
  { key: 'customers', label: 'Quản lý khách hàng' },
  { key: 'staff', label: 'Quản lý nhân viên' },
  { key: 'promotions', label: 'Quản lý khuyến mãi' },
  { key: 'inventory', label: 'Quản lý tồn kho' },
  { key: 'payments', label: 'Quản lý thanh toán' },
  { key: 'analytics', label: 'Theo dõi doanh thu' },
  { key: 'accounts', label: 'Tài khoản & Phân quyền' },
  { key: 'settings', label: 'Cấu hình hệ thống' },
  { key: 'backup', label: 'Sao lưu & Khôi phục' },
];

const STAFF_MENU: { key: AdminSectionKey; label: string }[] = [
  { key: 'pos', label: 'Nhập đơn tại quầy' },
  { key: 'orders', label: 'Quản lý đơn hàng' },
  { key: 'returns', label: 'Xử lý đổi trả món' },
  { key: 'customers', label: 'Tra cứu khách hàng' },
];

const KITCHEN_MENU: { key: AdminSectionKey; label: string }[] = [
  { key: 'kitchen_queue', label: 'Danh sách món cần làm' },
];

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  mode,
  activeKey,
  onSelect,
  onBackToStore,
  children,
}) => {
  const { user, logout } = useApp();
  const menuItems = mode === 'kitchen' ? KITCHEN_MENU : mode === 'staff' ? STAFF_MENU : ADMIN_MENU;

  return (
    <div className="min-h-screen bg-[#F5F6F8] p-3 sm:p-4">
      <div className="mx-auto max-w-[1480px] flex flex-col lg:flex-row gap-4 items-stretch min-h-[calc(100vh-2rem)]">
        {/* Left White Rounded Sidebar (Matches Demo Image 4) */}
        <aside className="no-print w-full lg:w-64 shrink-0 rounded-2xl bg-white p-4 shadow-[0_1px_4px_rgba(0,0,0,0.04)] border border-neutral-100 flex flex-col">
          <div className="px-2 pt-1 pb-4 flex items-center justify-between">
            <button
              type="button"
              onClick={onBackToStore}
              className="font-brand text-[28px] leading-none text-[#E60023] cursor-pointer hover:opacity-90"
            >
              QuadBite
            </button>
          </div>

          {user && (
            <div className="mx-1 mb-4 pb-3 border-b border-neutral-100 text-xs">
              <div className="font-bold text-[#111111] truncate">{user.fullName}</div>
              <div className="text-neutral-500 mt-0.5">{user.roleName}</div>
            </div>
          )}

          <nav className="flex-1 flex flex-row lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible pb-2 lg:pb-0">
            {menuItems.map((item) => {
              const active = activeKey === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelect(item.key)}
                  className={`text-left px-4 py-2.5 rounded-full text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#111111] text-white font-semibold'
                      : 'text-neutral-700 hover:bg-neutral-100 font-medium'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="mt-4 pt-3 border-t border-neutral-100 space-y-1">
            <button
              type="button"
              onClick={onBackToStore}
              className="w-full flex items-center gap-2 text-left px-4 py-2.5 rounded-full text-sm font-medium text-neutral-700 hover:bg-neutral-100 cursor-pointer"
            >
              <Store className="w-4 h-4" />
              <span>Trang bán hàng</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                await logout();
                onBackToStore();
              }}
              className="w-full text-left px-4 py-2.5 rounded-full text-sm font-semibold text-[#E60023] hover:bg-red-50 cursor-pointer"
            >
              Đăng xuất
            </button>
          </div>
        </aside>

        {/* Right White Content Container (Matches Demo Image 4) */}
        <main className="flex-1 min-w-0 rounded-2xl bg-white p-5 sm:p-6 shadow-[0_1px_4px_rgba(0,0,0,0.04)] border border-neutral-100">
          {children}
        </main>
      </div>
    </div>
  );
};
