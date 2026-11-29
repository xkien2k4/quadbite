import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import { apiRequest, getAuthToken, getCartSessionKey, setAuthToken } from '../lib/api.ts';
import { CartState, NotificationItem, PublicSettings, User } from '../types.ts';

interface ToastItem {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface ConfirmDialogState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  cart: CartState;
  cartLoading: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  publicSettings: PublicSettings;
  loginLocal: (identifier: string, password: string) => Promise<User>;
  registerLocal: (payload: {
    fullName: string;
    email: string;
    username?: string;
    phone?: string;
    password: string;
  }) => Promise<User>;
  loginWithGoogle: () => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshPublicSettings: () => Promise<void>;
  refreshCart: () => Promise<void>;
  addToCart: (productId: number, sizeName?: string, quantity?: number) => Promise<void>;
  updateCartQty: (itemId: number, quantity: number) => Promise<void>;
  removeCartItem: (itemId: number) => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: number) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  notify: (message: string, type?: 'success' | 'error' | 'info') => void;
  askConfirm: (opts: Omit<ConfirmDialogState, 'open'>) => void;
}

const defaultSettings: PublicSettings = {
  storeName: 'QuadBite Fast Food',
  storePhone: '1900 6868',
  storeEmail: 'lienhe@quadbite.vn',
  storeAddress: '171 Phan Đăng Lưu, Kiến An, Hải Phòng',
  openHours: '08:00 - 22:30',
  shippingFee: 0,
  freeShippingThreshold: 100000,
  bankName: 'VietinBank',
  bankAccount: '0936634399',
  ewalletEnabled: true,
  bankEnabled: true,
  paymentSimulationMode: true,
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cart, setCart] = useState<CartState>({ cartId: null, items: [], subtotal: 0 });
  const [cartLoading, setCartLoading] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [publicSettings, setPublicSettings] = useState<PublicSettings>(defaultSettings);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const askConfirm = useCallback((opts: Omit<ConfirmDialogState, 'open'>) => {
    setConfirmState({ ...opts, open: true });
  }, []);

  const refreshCart = useCallback(async () => {
    try {
      setCartLoading(true);
      const data = await apiRequest<CartState>('/api/cart');
      setCart(data);
    } catch {
      // keep existing cart state
    } finally {
      setCartLoading(false);
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!getAuthToken()) {
      setNotifications([]);
      return;
    }
    try {
      const list = await apiRequest<NotificationItem[]>('/api/notifications');
      setNotifications(list);
    } catch {
      // ignore if unauthorized
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      return;
    }
    try {
      const res = await apiRequest<{ user: User }>('/api/auth/me');
      setUser(res.user);
    } catch {
      setAuthToken(null);
      setUser(null);
    }
  }, []);

  const refreshPublicSettings = useCallback(async () => {
    try {
      const s = await apiRequest<PublicSettings>('/api/settings/public');
      setPublicSettings(s);
    } catch {
      // keep existing settings
    }
  }, []);

  // Load initial settings, auth state, and cart
  useEffect(() => {
    let active = true;
    apiRequest<PublicSettings>('/api/settings/public')
      .then((s) => active && setPublicSettings(s))
      .catch(() => {});

    const initAuth = async () => {
      try {
        if (getAuthToken()) {
          const res = await apiRequest<{ user: User }>('/api/auth/me');
          if (active) setUser(res.user);
        }
      } catch {
        setAuthToken(null);
      } finally {
        if (active) setAuthLoading(false);
      }
    };

    initAuth();
    refreshCart();

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && !getAuthToken()) {
        try {
          const idToken = await fbUser.getIdToken();
          setAuthToken(idToken, false);
          const res = await apiRequest<{ user: User }>('/api/auth/me');
          if (active) setUser(res.user);
        } catch {
          // ignore
        }
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [refreshCart]);

  useEffect(() => {
    if (user) {
      refreshNotifications();
    } else {
      setNotifications([]);
    }
  }, [user, refreshNotifications]);

  const mergeAndSyncCart = useCallback(async () => {
    try {
      const merged = await apiRequest<CartState>('/api/cart/merge', {
        method: 'POST',
        body: JSON.stringify({ sessionKey: getCartSessionKey() }),
      });
      setCart(merged);
    } catch {
      await refreshCart();
    }
  }, [refreshCart]);

  const loginLocal = useCallback(
    async (identifier: string, password: string) => {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      setAuthToken(res.token, true);
      setUser(res.user);
      await mergeAndSyncCart();
      await refreshNotifications();
      return res.user;
    },
    [mergeAndSyncCart, refreshNotifications]
  );

  const registerLocal = useCallback(
    async (payload: { fullName: string; email: string; username?: string; phone?: string; password: string }) => {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token, true);
      setUser(res.user);
      await mergeAndSyncCart();
      await refreshNotifications();
      return res.user;
    },
    [mergeAndSyncCart, refreshNotifications]
  );

  const loginWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await cred.user.getIdToken();
    setAuthToken(idToken, false);
    const res = await apiRequest<{ user: User }>('/api/auth/me');
    setUser(res.user);
    await mergeAndSyncCart();
    await refreshNotifications();
    return res.user;
  }, [mergeAndSyncCart, refreshNotifications]);

  const logout = useCallback(async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore if not firebase signed in
    }
    setAuthToken(null);
    setUser(null);
    setNotifications([]);
    await refreshCart();
    notify('Đã đăng xuất khỏi hệ thống.', 'info');
  }, [notify, refreshCart]);

  const addToCart = useCallback(
    async (productId: number, sizeName = 'Nhỏ', quantity = 1) => {
      if (!user) {
        throw new Error('AUTH_REQUIRED');
      }
      const data = await apiRequest<CartState>('/api/cart/items', {
        method: 'POST',
        body: JSON.stringify({ productId, sizeName, quantity }),
      });
      setCart(data);
      notify('Đã thêm món vào đơn hàng của bạn.');
    },
    [user, notify]
  );

  const updateCartQty = useCallback(
    async (itemId: number, quantity: number) => {
      try {
        const data = await apiRequest<CartState>(`/api/cart/items/${itemId}`, {
          method: 'PUT',
          body: JSON.stringify({ quantity }),
        });
        setCart(data);
      } catch (err: unknown) {
        notify(err instanceof Error ? err.message : 'Không thể cập nhật số lượng món.', 'error');
      }
    },
    [notify]
  );

  const removeCartItem = useCallback(
    async (itemId: number) => {
      try {
        const data = await apiRequest<CartState>(`/api/cart/items/${itemId}`, {
          method: 'DELETE',
        });
        setCart(data);
        notify('Đã xóa món khỏi giỏ hàng.', 'info');
      } catch (err: unknown) {
        notify(err instanceof Error ? err.message : 'Không thể xóa món khỏi giỏ hàng.', 'error');
      }
    },
    [notify]
  );

  const markNotificationRead = useCallback(
    async (id: number) => {
      try {
        await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      } catch (err: unknown) {
        notify(err instanceof Error ? err.message : 'Không thể cập nhật thông báo.', 'error');
      }
    },
    [notify]
  );

  const markAllNotificationsRead = useCallback(async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể cập nhật thông báo.', 'error');
    }
  }, [notify]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        cart,
        cartLoading,
        notifications,
        unreadCount,
        publicSettings,
        loginLocal,
        registerLocal,
        loginWithGoogle,
        logout,
        refreshUser,
        refreshPublicSettings,
        refreshCart,
        addToCart,
        updateCartQty,
        removeCartItem,
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        notify,
        askConfirm,
      }}
    >
      {children}

      {/* Minimalist Toast Stack */}
      <div className="no-print fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-xl px-4 py-3 text-sm font-medium shadow-lg border transition-all ${
              t.type === 'error'
                ? 'bg-white border-red-200 text-[#E60023]'
                : t.type === 'info'
                ? 'bg-white border-neutral-200 text-neutral-800'
                : 'bg-[#111111] border-[#111111] text-white'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>

      {/* Confirmation Dialog (never uses window.confirm) */}
      {confirmState?.open && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-neutral-200">
            <h3 className="text-lg font-bold text-[#111111]">{confirmState.title}</h3>
            <p className="mt-2 text-sm text-neutral-600 leading-relaxed">{confirmState.message}</p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={async () => {
                  try {
                    setConfirmBusy(true);
                    await confirmState.onConfirm();
                    setConfirmState(null);
                  } catch (err: unknown) {
                    notify(err instanceof Error ? err.message : 'Thao tác thất bại.', 'error');
                    setConfirmState(null);
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
                className={`rounded-lg px-4 py-2 text-sm font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 ${
                  confirmState.danger ? 'bg-[#E60023] hover:bg-[#C8001E]' : 'bg-[#111111] hover:bg-neutral-800'
                }`}
              >
                {confirmBusy ? 'Đang xử lý...' : confirmState.confirmLabel || 'Xác nhận'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
