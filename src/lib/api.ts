const CART_SESSION_KEY = 'quadbite_cart_session';
const LOCAL_AUTH_TOKEN_KEY = 'quadbite_session_token';

let memoryAuthToken: string | null = null;

export function getCartSessionKey(): string {
  let key = localStorage.getItem(CART_SESSION_KEY);
  if (!key) {
    key = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(CART_SESSION_KEY, key);
  }
  return key;
}

export function setAuthToken(token: string | null, persistLocal = false) {
  memoryAuthToken = token;
  try {
    if (token && persistLocal) {
      localStorage.setItem(LOCAL_AUTH_TOKEN_KEY, token);
      sessionStorage.setItem(LOCAL_AUTH_TOKEN_KEY, token);
    } else if (!token) {
      localStorage.removeItem(LOCAL_AUTH_TOKEN_KEY);
      sessionStorage.removeItem(LOCAL_AUTH_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors in restricted iframes
  }
}

export function getAuthToken(): string | null {
  if (memoryAuthToken) return memoryAuthToken;
  try {
    const saved = localStorage.getItem(LOCAL_AUTH_TOKEN_KEY) || sessionStorage.getItem(LOCAL_AUTH_TOKEN_KEY);
    if (saved) {
      memoryAuthToken = saved;
      return saved;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('x-cart-session', getCartSessionKey());

  const isAuthPublicCall = path.startsWith('/api/auth/login') || path.startsWith('/api/auth/register');
  const token = getAuthToken();
  if (token && !isAuthPublicCall && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Lỗi máy chủ (${res.status})`);
  }
  return data as T;
}

export function formatVND(amount: number | null | undefined): string {
  const n = Number(amount || 0);
  return `${n.toLocaleString('vi-VN')}đ`;
}

export function formatDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const ORDER_STATUS_META: Record<
  string,
  { label: string; textClass: string; dotClass: string; next?: string[] }
> = {
  pending: {
    label: 'Chờ xác nhận',
    textClass: 'text-amber-700',
    dotClass: 'bg-amber-500',
    next: ['confirmed', 'cancelled'],
  },
  confirmed: {
    label: 'Đã xác nhận',
    textClass: 'text-blue-700',
    dotClass: 'bg-blue-600',
    next: ['preparing', 'cancelled'],
  },
  preparing: {
    label: 'Đang chuẩn bị',
    textClass: 'text-indigo-700',
    dotClass: 'bg-indigo-600',
    next: ['delivering', 'cancelled'],
  },
  delivering: {
    label: 'Đang giao hàng',
    textClass: 'text-purple-700',
    dotClass: 'bg-purple-600',
    next: ['completed', 'cancelled'],
  },
  completed: {
    label: 'Đã hoàn thành',
    textClass: 'text-emerald-700',
    dotClass: 'bg-emerald-600',
    next: [],
  },
  cancelled: {
    label: 'Đã hủy',
    textClass: 'text-[#E60023]',
    dotClass: 'bg-[#E60023]',
    next: [],
  },
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cod: 'Thanh toán khi nhận hàng (COD)',
  bank: 'Thanh toán chuyển khoản',
  ewallet: 'Thanh toán chuyển khoản',
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  unpaid: 'Chưa thanh toán',
  pending: 'Chờ xác nhận',
  paid: 'Đã thanh toán',
  refunded: 'Đã hoàn tiền',
};

export function exportToExcelCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' + [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
