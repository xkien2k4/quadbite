import React from 'react';
import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

interface CustomerFooterProps {
  onNavigate: (route: string) => void;
  onSelectSection: (section: 'all' | 'main' | 'dessert' | 'drink') => void;
}

export const CustomerFooter: React.FC<CustomerFooterProps> = ({ onNavigate, onSelectSection }) => {
  const { publicSettings } = useApp();

  const goMenuSection = (section: 'all' | 'main' | 'dessert' | 'drink') => {
    onSelectSection(section);
    onNavigate('/menu');
  };

  return (
    <footer className="no-print mx-auto max-w-[1440px] px-4 pt-6 pb-8">
      <div className="rounded-2xl bg-white p-6 sm:p-8 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="font-brand text-3xl text-[#E60023] leading-none cursor-pointer"
            >
              QuadBite
            </button>
            <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed max-w-sm">
              Hệ thống cửa hàng đồ ăn nhanh hiện đại, phục vụ món ăn nóng hổi từ nguyên liệu tươi
              sạch mỗi ngày cùng trải nghiệm đặt hàng trực tuyến nhanh chóng.
            </p>
          </div>

          {/* Menu Links */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-sm font-bold text-[#111111]">Thực đơn</h3>
            <ul className="space-y-2 text-xs sm:text-sm text-neutral-600">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/')}
                  className="hover:text-[#E60023] transition-colors cursor-pointer"
                >
                  Trang chủ
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => goMenuSection('main')}
                  className="hover:text-[#E60023] transition-colors cursor-pointer"
                >
                  Món ăn chính
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => goMenuSection('dessert')}
                  className="hover:text-[#E60023] transition-colors cursor-pointer"
                >
                  Tráng miệng
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => goMenuSection('drink')}
                  className="hover:text-[#E60023] transition-colors cursor-pointer"
                >
                  Đồ uống
                </button>
              </li>
            </ul>
          </div>

          {/* Customer Services */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-sm font-bold text-[#111111]">Hỗ trợ khách hàng</h3>
            <ul className="space-y-2 text-xs sm:text-sm text-neutral-600">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/checkout')}
                  className="hover:text-[#E60023] transition-colors cursor-pointer"
                >
                  Giỏ hàng & Thanh toán
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/track')}
                  className="hover:text-[#E60023] transition-colors cursor-pointer"
                >
                  Theo dõi đơn hàng
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/orders')}
                  className="hover:text-[#E60023] transition-colors cursor-pointer"
                >
                  Lịch sử đơn hàng
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/profile')}
                  className="hover:text-[#E60023] transition-colors cursor-pointer"
                >
                  Tài khoản & Sổ địa chỉ
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/contact')}
                  className="hover:text-[#E60023] transition-colors cursor-pointer"
                >
                  Liên hệ & Bản đồ
                </button>
              </li>
            </ul>
          </div>

          {/* Contact Details */}
          <div className="lg:col-span-3 space-y-3">
            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className="text-sm font-bold text-[#111111] hover:text-[#E60023] transition-colors cursor-pointer"
            >
              Liên hệ
            </button>
            <ul className="space-y-2.5 text-xs sm:text-sm text-neutral-600">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#E60023] shrink-0 mt-0.5" />
                <span>{publicSettings.storeAddress}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#E60023] shrink-0" />
                <span className="tabular-nums">{publicSettings.storePhone}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#E60023] shrink-0" />
                <span>{publicSettings.storeEmail}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-[#E60023] shrink-0" />
                <span>{publicSettings.openHours}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 pt-4 border-t border-neutral-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-neutral-500">
          <span>© {new Date().getFullYear()} {publicSettings.storeName}. Bảo lưu mọi quyền.</span>
          <span>Hệ thống quản lý & bán đồ ăn nhanh QuadBite</span>
        </div>
      </div>
    </footer>
  );
};
