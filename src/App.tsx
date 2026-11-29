import React, { useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { CustomerHeader } from './components/CustomerHeader.tsx';
import { CustomerFooter } from './components/CustomerFooter.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { ContactPage } from './pages/ContactPage.tsx';
import { StorefrontPage } from './pages/StorefrontPage.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { CheckoutPage } from './pages/CheckoutPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import {
  NotificationsPage,
  OrderHistoryPage,
  OrderTrackingPage,
  ProfilePage,
} from './pages/CustomerAccountPages.tsx';
import { AdminLayout, AdminSectionKey } from './pages/admin/AdminLayout.tsx';
import { OverviewAnalyticsView } from './pages/admin/OverviewAnalyticsView.tsx';
import { ProductsAdminView } from './pages/admin/ProductsAdminView.tsx';
import { CategoriesAdminView } from './pages/admin/CategoriesAdminView.tsx';
import { OrdersAdminView } from './pages/admin/OrdersAdminView.tsx';
import {
  AccountsAdminView,
  CustomersAdminView,
  StaffAdminView,
} from './pages/admin/CustomersStaffViews.tsx';
import {
  InventoryAdminView,
  PaymentsAdminView,
  PromotionsAdminView,
  SettingsAdminView,
} from './pages/admin/PromotionsInventoryPaymentsViews.tsx';
import { PosCounterView } from './pages/admin/PosCounterView.tsx';
import { ReturnsAdminView } from './pages/admin/ReturnsAdminView.tsx';
import { KitchenBoardView } from './pages/admin/KitchenBoardView.tsx';
import { OrderReportView } from './pages/admin/OrderReportView.tsx';
import { BackupRestoreView } from './pages/admin/BackupRestoreView.tsx';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMessage: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMessage: error?.message || 'Đã xảy ra lỗi không mong muốn.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F6F8] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 p-6 sm:p-8 text-center shadow-sm">
            <div className="font-brand text-3xl text-[#E60023]">QuadBite</div>
            <h1 className="mt-4 text-lg font-bold text-[#111111]">Hệ thống gặp sự cố hiển thị</h1>
            <p className="mt-2 text-sm text-neutral-600 leading-relaxed">{this.state.errorMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 w-full rounded-xl bg-[#111111] hover:bg-neutral-800 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              Tải lại trang
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function QuadBiteRouter() {
  const { user, authLoading, logout } = useApp();
  const [route, setRoute] = useState<string>(() => window.location.pathname + window.location.search);
  const [activeSection, setActiveSection] = useState<'all' | 'main' | 'dessert' | 'drink'>('all');
  const [adminTab, setAdminTab] = useState<AdminSectionKey>('products');
  const [staffTab, setStaffTab] = useState<AdminSectionKey>('pos');
  const [kitchenTab, setKitchenTab] = useState<AdminSectionKey>('kitchen_queue');

  const navigate = (nextRoute: string) => {
    window.history.pushState({}, '', nextRoute);
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const [pathname, searchStr = ''] = route.split('?');
  const searchParams = new URLSearchParams(searchStr);

  const renderRoleDenied = (targetPortal: 'admin' | 'staff' | 'kitchen') => {
    const isAdminUser = Boolean(user && ['admin', 'owner'].includes(user.roleCode));
    const isStaffUser = Boolean(user && user.roleCode === 'staff');
    const isKitchenUser = Boolean(user && user.roleCode === 'kitchen');
    const title =
      targetPortal === 'admin'
        ? 'Không có quyền truy cập khu vực Quản trị'
        : targetPortal === 'kitchen'
        ? 'Không có quyền truy cập khu vực Bếp'
        : 'Không có quyền truy cập khu vực Nhân viên tại quầy';
    const description =
      targetPortal === 'admin'
        ? `Tài khoản hiện tại (${user?.fullName} — ${user?.roleName}) không thuộc nhóm Quản trị hệ thống.`
        : targetPortal === 'kitchen'
        ? `Tài khoản hiện tại (${user?.fullName} — ${user?.roleName}) không thuộc vai trò Nhân viên bếp. Vui lòng sử dụng đúng cổng phân quyền của bạn.`
        : `Tài khoản hiện tại (${user?.fullName} — ${user?.roleName}) không thuộc vai trò Nhân viên tại quầy. Vui lòng sử dụng đúng cổng phân quyền của bạn.`;

    return (
      <div className="min-h-screen bg-[#F5F6F8] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-[0_2px_10px_rgba(0,0,0,0.04)] p-6 sm:p-8 text-center">
          <div className="font-brand text-3xl text-[#E60023]">QuadBite</div>
          <h1 className="mt-4 text-lg font-bold text-[#111111]">{title}</h1>
          <p className="mt-2 text-sm text-neutral-600 leading-relaxed">{description}</p>
          <div className="mt-6 flex flex-col gap-2.5">
            {isAdminUser && targetPortal !== 'admin' && (
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="w-full rounded-xl bg-[#111111] hover:bg-neutral-800 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                Chuyển đến cổng Quản trị
              </button>
            )}
            {isStaffUser && targetPortal !== 'staff' && (
              <button
                type="button"
                onClick={() => navigate('/staff')}
                className="w-full rounded-xl bg-[#111111] hover:bg-neutral-800 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                Chuyển đến cổng Nhân viên tại quầy
              </button>
            )}
            {isKitchenUser && targetPortal !== 'kitchen' && (
              <button
                type="button"
                onClick={() => navigate('/kitchen')}
                className="w-full rounded-xl bg-[#111111] hover:bg-neutral-800 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                Chuyển đến cổng Bếp
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/menu')}
              className="w-full rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 py-2.5 text-sm font-semibold text-[#111111] transition-colors cursor-pointer"
            >
              Về trang bán hàng
            </button>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate(targetPortal === 'admin' ? '/admin' : targetPortal === 'kitchen' ? '/kitchen' : '/staff');
              }}
              className="w-full rounded-xl py-2 text-xs font-semibold text-[#E60023] hover:bg-red-50 transition-colors cursor-pointer"
            >
              Đăng xuất để đổi tài khoản
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Admin Portal Route (strictly requires admin or owner)
  if (pathname.startsWith('/admin')) {
    if (authLoading) {
      return (
        <div className="min-h-screen flex items-center justify-center text-sm text-neutral-500">
          Đang xác thực quyền truy cập...
        </div>
      );
    }
    if (!user) {
      return (
        <AuthPage
          portal="admin"
          onBack={() => navigate('/')}
          onSuccess={(role) => {
            if (['admin', 'owner'].includes(role)) navigate('/admin');
            else navigate('/menu');
          }}
        />
      );
    }
    if (!['admin', 'owner'].includes(user.roleCode)) {
      return renderRoleDenied('admin');
    }

    return (
      <AdminLayout
        mode="admin"
        activeKey={adminTab}
        onSelect={setAdminTab}
        onBackToStore={() => navigate('/menu')}
      >
        {adminTab === 'overview' && <OverviewAnalyticsView mode="overview" />}
        {adminTab === 'products' && <ProductsAdminView />}
        {adminTab === 'categories' && <CategoriesAdminView />}
        {adminTab === 'orders' && <OrdersAdminView />}
        {adminTab === 'returns' && <ReturnsAdminView />}
        {adminTab === 'customers' && <CustomersAdminView />}
        {adminTab === 'staff' && <StaffAdminView />}
        {adminTab === 'promotions' && <PromotionsAdminView />}
        {adminTab === 'inventory' && <InventoryAdminView />}
        {adminTab === 'payments' && <PaymentsAdminView />}
        {adminTab === 'order_reports' && <OrderReportView />}
        {adminTab === 'analytics' && <OverviewAnalyticsView mode="analytics" />}
        {adminTab === 'accounts' && <AccountsAdminView />}
        {adminTab === 'backup' && <BackupRestoreView />}
        {adminTab === 'settings' && <SettingsAdminView />}
      </AdminLayout>
    );
  }

  // Staff Portal Route (strictly requires staff role only)
  if (pathname.startsWith('/staff')) {
    if (authLoading) {
      return (
        <div className="min-h-screen flex items-center justify-center text-sm text-neutral-500">
          Đang xác thực quyền truy cập...
        </div>
      );
    }
    if (!user) {
      return (
        <AuthPage
          portal="staff"
          onBack={() => navigate('/')}
          onSuccess={(role) => {
            if (role === 'staff') navigate('/staff');
            else navigate('/menu');
          }}
        />
      );
    }
    if (user.roleCode !== 'staff') {
      return renderRoleDenied('staff');
    }

    return (
      <AdminLayout
        mode="staff"
        activeKey={staffTab}
        onSelect={setStaffTab}
        onBackToStore={() => navigate('/menu')}
      >
        {staffTab === 'pos' && <PosCounterView />}
        {staffTab === 'orders' && <OrdersAdminView />}
        {staffTab === 'returns' && <ReturnsAdminView />}
        {staffTab === 'customers' && <CustomersAdminView readOnly />}
      </AdminLayout>
    );
  }

  // Kitchen Portal Route (strictly requires kitchen role only)
  if (pathname.startsWith('/kitchen')) {
    if (authLoading) {
      return (
        <div className="min-h-screen flex items-center justify-center text-sm text-neutral-500">
          Đang xác thực quyền truy cập...
        </div>
      );
    }
    if (!user) {
      return (
        <AuthPage
          portal="kitchen"
          onBack={() => navigate('/')}
          onSuccess={(role) => {
            if (role === 'kitchen') navigate('/kitchen');
            else navigate('/menu');
          }}
        />
      );
    }
    if (user.roleCode !== 'kitchen') {
      return renderRoleDenied('kitchen');
    }

    return (
      <AdminLayout
        mode="kitchen"
        activeKey={kitchenTab}
        onSelect={setKitchenTab}
        onBackToStore={() => navigate('/menu')}
      >
        <KitchenBoardView />
      </AdminLayout>
    );
  }

  // Auth Route
  if (pathname === '/login' || pathname === '/register') {
    const portalParam = searchParams.get('portal');
    const portal =
      portalParam === 'admin'
        ? 'admin'
        : portalParam === 'staff'
        ? 'staff'
        : portalParam === 'kitchen'
        ? 'kitchen'
        : 'customer';
    return (
      <div className="min-h-screen bg-[#F5F6F8] flex flex-col">
        <CustomerHeader
          currentPath={pathname}
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          onNavigate={navigate}
        />
        <div className="flex-1">
          <AuthPage
            portal={portal}
            initialMode={pathname === '/register' ? 'register' : 'login'}
            onBack={() => navigate('/')}
            onSuccess={(role) => {
              if (portal === 'admin' && ['admin', 'owner'].includes(role)) navigate('/admin');
              else if (portal === 'staff' && role === 'staff') navigate('/staff');
              else if (portal === 'kitchen' && role === 'kitchen') navigate('/kitchen');
              else navigate('/menu');
            }}
          />
        </div>
        <CustomerFooter onNavigate={navigate} onSelectSection={setActiveSection} />
      </div>
    );
  }

  // Customer Storefront, Home, Detail, Checkout & Account Views
  const productMatch = /^\/product\/(\d+)$/.exec(pathname);
  const trackMatch = /^\/track(?:\/([^/]+))?$/.exec(pathname);

  return (
    <div className="min-h-screen bg-[#F5F6F8] flex flex-col">
      <CustomerHeader
        currentPath={pathname}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onNavigate={navigate}
      />

      <div className="flex-1">
        {pathname === '/' ? (
          <HomePage
            onGoToMenu={(sec = 'all') => {
              setActiveSection(sec);
              navigate('/menu');
            }}
            onSelectProduct={(id) => navigate(`/product/${id}`)}
            onGoToTrack={() => navigate('/track')}
            onNavigateLogin={() => navigate('/login')}
          />
        ) : pathname === '/contact' ? (
          <ContactPage
            onGoToMenu={() => {
              setActiveSection('all');
              navigate('/menu');
            }}
          />
        ) : productMatch ? (
          <ProductDetailPage
            productId={Number(productMatch[1])}
            onBack={() => navigate('/menu')}
            onSelectProduct={(id) => navigate(`/product/${id}`)}
            onCheckout={() => navigate('/checkout')}
            onNavigateLogin={() => navigate('/login')}
            onNavigateRegister={() => navigate('/register')}
          />
        ) : pathname === '/checkout' ? (
          authLoading ? (
            <div className="py-20 text-center text-sm text-neutral-500">Đang xác thực tài khoản...</div>
          ) : user ? (
            <CheckoutPage
              onBack={() => navigate('/menu')}
              onOrderSuccess={(code) => navigate(`/track/${code}`)}
            />
          ) : (
            <AuthPage
              portal="customer"
              notice="Vui lòng đăng nhập hoặc đăng ký tài khoản khách hàng để mua món và đặt hàng."
              onBack={() => navigate('/menu')}
              onSuccess={() => navigate('/checkout')}
            />
          )
        ) : pathname === '/profile' ? (
          authLoading ? (
            <div className="py-20 text-center text-sm text-neutral-500">Đang xác thực tài khoản...</div>
          ) : user ? (
            <ProfilePage onBack={() => navigate('/menu')} />
          ) : (
            <AuthPage portal="customer" onBack={() => navigate('/')} onSuccess={() => navigate('/profile')} />
          )
        ) : pathname === '/orders' ? (
          authLoading ? (
            <div className="py-20 text-center text-sm text-neutral-500">Đang xác thực tài khoản...</div>
          ) : user ? (
            <OrderHistoryPage onBack={() => navigate('/menu')} onTrackOrder={(code) => navigate(`/track/${code}`)} />
          ) : (
            <AuthPage portal="customer" onBack={() => navigate('/')} onSuccess={() => navigate('/orders')} />
          )
        ) : trackMatch ? (
          <OrderTrackingPage initialOrderCode={trackMatch[1] || ''} onBack={() => navigate('/menu')} />
        ) : pathname === '/notifications' ? (
          authLoading ? (
            <div className="py-20 text-center text-sm text-neutral-500">Đang xác thực tài khoản...</div>
          ) : user ? (
            <NotificationsPage onBack={() => navigate('/menu')} onNavigate={navigate} />
          ) : (
            <AuthPage portal="customer" onBack={() => navigate('/')} onSuccess={() => navigate('/notifications')} />
          )
        ) : (
          <StorefrontPage
            activeSection={activeSection}
            onSelectProduct={(id) => navigate(`/product/${id}`)}
            onCheckout={() => navigate('/checkout')}
            onNavigateLogin={() => navigate('/login')}
            onNavigateRegister={() => navigate('/register')}
          />
        )}
      </div>

      <CustomerFooter onNavigate={navigate} onSelectSection={setActiveSection} />
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppProvider>
        <QuadBiteRouter />
      </AppProvider>
    </AppErrorBoundary>
  );
}
