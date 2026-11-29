import React, { useState, useRef, useEffect } from 'react';
import {
  Bell,
  ChefHat,
  ChevronDown,
  ClipboardList,
  LogOut,
  MapPin,
  Search,
  Shield,
  ShoppingBag,
  User as UserIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

interface CustomerHeaderProps {
  currentPath: string;
  activeSection: 'all' | 'main' | 'dessert' | 'drink';
  onSelectSection: (section: 'all' | 'main' | 'dessert' | 'drink') => void;
  onNavigate: (route: string) => void;
}

export const CustomerHeader: React.FC<CustomerHeaderProps> = ({
  currentPath,
  activeSection,
  onSelectSection,
  onNavigate,
}) => {
  const { user, cart, unreadCount, logout } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const totalItems = cart.items.reduce((sum, i) => sum + i.quantity, 0);

  // Strict role separation: staff -> "Nhân viên", kitchen -> "Bếp", admin/owner -> "Quản trị"
  const canAccessStaff = Boolean(user && user.roleCode === 'staff');
  const canAccessKitchen = Boolean(user && user.roleCode === 'kitchen');
  const canAccessAdmin = Boolean(user && ['admin', 'owner'].includes(user.roleCode));

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const navItems: { key: 'main' | 'dessert' | 'drink'; label: string }[] = [
    { key: 'main', label: 'Món ăn chính' },
    { key: 'dessert', label: 'Tráng miệng' },
    { key: 'drink', label: 'Đồ uống' },
  ];

  const isHome = currentPath === '/';
  const isMenu = currentPath === '/menu';
  const isContact = currentPath === '/contact';

  return (
    <header className="no-print sticky top-0 z-30 bg-[#F5F6F8]/95 backdrop-blur-sm pt-3 px-4">
      <div className="mx-auto max-w-[1440px] rounded-2xl bg-white px-5 py-3 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100 flex flex-wrap items-center justify-between gap-4">
        {/* Left: Brand Logo QuadBite */}
        <button
          type="button"
          onClick={() => {
            onSelectSection('all');
            onNavigate('/');
          }}
          className="font-brand text-[28px] leading-none text-[#E60023] tracking-tight whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
        >
          QuadBite
        </button>

        {/* Center: Primary Navigation Links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-semibold">
          <button
            type="button"
            onClick={() => {
              onSelectSection('all');
              onNavigate('/');
            }}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
              isHome
                ? 'text-[#E60023] border-b-2 border-[#E60023]'
                : 'text-[#111111] hover:text-[#E60023]'
            }`}
          >
            Trang chủ
          </button>

          {navItems.map((item) => {
            const isActive = isMenu && activeSection === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  onSelectSection(isActive ? 'all' : item.key);
                  onNavigate('/menu');
                }}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                  isActive
                    ? 'text-[#E60023] border-b-2 border-[#E60023]'
                    : 'text-[#111111] hover:text-[#E60023]'
                }`}
              >
                {item.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onNavigate('/contact')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
              isContact
                ? 'text-[#E60023] border-b-2 border-[#E60023]'
                : 'text-[#111111] hover:text-[#E60023]'
            }`}
          >
            Liên hệ
          </button>
        </nav>

        {/* Right: Account + Giỏ hàng + Conditional Nhân viên / Quản trị */}
        <div className="flex items-center gap-2.5 shrink-0">
          {user ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="flex items-center gap-2.5 rounded-full py-1 pl-2 pr-2 hover:bg-neutral-100 transition-colors cursor-pointer"
              >
                <div className="hidden sm:block text-right leading-tight">
                  <div className="text-xs font-bold text-[#111111] max-w-[130px] truncate">{user.fullName}</div>
                  <div className="text-[11px] text-neutral-500 max-w-[140px] truncate">{user.email}</div>
                </div>
                <div className="relative w-9 h-9 rounded-full bg-neutral-900 text-white flex items-center justify-center text-xs font-bold overflow-hidden shrink-0">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.fullName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    user.fullName.slice(0, 1).toUpperCase()
                  )}
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#E60023] text-[10px] font-bold text-white flex items-center justify-center">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-neutral-500 hidden sm:block" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-white border border-neutral-200 shadow-lg py-2 z-50">
                  <div className="px-4 py-2 border-b border-neutral-100">
                    <p className="text-sm font-bold text-[#111111] truncate">{user.fullName}</p>
                    <p className="text-xs text-neutral-500 truncate">
                      {user.roleName} · {user.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onNavigate('/profile');
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    <UserIcon className="w-4 h-4" /> Thông tin cá nhân
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onNavigate('/orders');
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    <ClipboardList className="w-4 h-4" /> Lịch sử đơn hàng
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onNavigate('/track');
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    <Search className="w-4 h-4" /> Theo dõi đơn hàng
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onNavigate('/notifications');
                    }}
                    className="w-full flex items-center justify-between px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Bell className="w-4 h-4" /> Thông báo
                    </span>
                    {unreadCount > 0 && (
                      <span className="text-xs font-bold text-[#E60023] tabular-nums">{unreadCount} mới</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onNavigate('/profile?tab=addresses');
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    <MapPin className="w-4 h-4" /> Sổ địa chỉ nhận hàng
                  </button>
                  <div className="my-1 border-t border-neutral-100" />
                  <button
                    type="button"
                    onClick={async () => {
                      setMenuOpen(false);
                      await logout();
                      onNavigate('/');
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-[#E60023] hover:bg-red-50 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" /> Đăng xuất
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="rounded-full border border-neutral-300 bg-white px-4 py-2 text-xs font-semibold text-[#111111] hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Đăng nhập
            </button>
          )}

          {/* Red Giỏ hàng Button */}
          <button
            type="button"
            onClick={() => onNavigate('/checkout')}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#E60023] hover:bg-[#C8001E] text-white px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Giỏ hàng</span>
            {totalItems > 0 && (
              <span className="ml-0.5 rounded-full bg-white/20 px-1.5 py-0.2 text-[11px] tabular-nums">
                {totalItems}
              </span>
            )}
          </button>

          {/* Black Nhân viên Button — ONLY shown for staff */}
          {canAccessStaff && (
            <button
              type="button"
              onClick={() => onNavigate('/staff')}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] hover:bg-neutral-800 text-white px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span>Nhân viên</span>
            </button>
          )}

          {/* Black Bếp Button — ONLY shown for kitchen staff */}
          {canAccessKitchen && (
            <button
              type="button"
              onClick={() => onNavigate('/kitchen')}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] hover:bg-neutral-800 text-white px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ChefHat className="w-3.5 h-3.5" />
              <span>Bếp</span>
            </button>
          )}

          {/* Black Quản trị Button — ONLY shown for admin / owner */}
          {canAccessAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] hover:bg-neutral-800 text-white px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Quản trị</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile navigation bar */}
      <div className="md:hidden mx-auto max-w-[1440px] mt-2 flex items-center justify-center gap-5 bg-white rounded-xl py-2 px-4 border border-neutral-100 text-xs font-semibold overflow-x-auto">
        <button
          type="button"
          onClick={() => {
            onSelectSection('all');
            onNavigate('/');
          }}
          className={`whitespace-nowrap ${isHome ? 'text-[#E60023]' : 'text-[#111111]'}`}
        >
          Trang chủ
        </button>
        {navItems.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => {
              onSelectSection(isMenu && activeSection === item.key ? 'all' : item.key);
              onNavigate('/menu');
            }}
            className={`whitespace-nowrap ${isMenu && activeSection === item.key ? 'text-[#E60023]' : 'text-[#111111]'}`}
          >
            {item.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onNavigate('/contact')}
          className={`whitespace-nowrap ${isContact ? 'text-[#E60023]' : 'text-[#111111]'}`}
        >
          Liên hệ
        </button>
      </div>
    </header>
  );
};
