import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, Mail, Phone, User as UserIcon } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { useApp } from '../context/AppContext.tsx';

interface AuthPageProps {
  portal?: 'customer' | 'staff' | 'kitchen' | 'admin';
  initialMode?: 'login' | 'register';
  notice?: string;
  onSuccess: (roleCode: string) => void;
  onBack: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  portal = 'customer',
  initialMode = 'login',
  notice,
  onSuccess,
  onBack,
}) => {
  const { loginLocal, registerLocal, logout, notify } = useApp();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setError('');
  }, [initialMode]);

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Register fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');

  // Forgot password fields
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [demoSentCode, setDemoSentCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      setBusy(true);
      const loggedUser = await loginLocal(identifier, password);
      if (portal === 'admin' && !['admin', 'owner'].includes(loggedUser.roleCode)) {
        await logout();
        setError('Tài khoản này không có quyền truy cập khu vực Quản trị.');
        return;
      }
      if (portal === 'staff' && loggedUser.roleCode !== 'staff') {
        await logout();
        setError('Khu vực Nhân viên tại quầy chỉ dành riêng cho tài khoản vai trò Nhân viên.');
        return;
      }
      if (portal === 'kitchen' && loggedUser.roleCode !== 'kitchen') {
        await logout();
        setError('Khu vực Bếp chỉ dành riêng cho tài khoản vai trò Nhân viên bếp.');
        return;
      }
      notify(`Xin chào ${loggedUser.fullName}!`);
      onSuccess(loggedUser.roleCode);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      setBusy(true);
      const created = await registerLocal({
        fullName,
        email,
        phone,
        password: regPassword,
      });
      notify(`Đăng ký thành công! Chào mừng ${created.fullName}.`);
      onSuccess(created.roleCode);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Đăng ký thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      setBusy(true);
      const res = await apiRequest<{ message: string; demoResetCode: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      });
      setDemoSentCode(res.demoResetCode);
      notify(res.message);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể gửi mã xác thực.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      setBusy(true);
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail, code: resetCode, newPassword }),
      });
      notify(res.message);
      setMode('login');
      setIdentifier(forgotEmail);
      setPassword('');
      setDemoSentCode('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể đặt lại mật khẩu.');
    } finally {
      setBusy(false);
    }
  };

  const portalTitle =
    portal === 'admin'
      ? 'Đăng nhập Quản trị hệ thống'
      : portal === 'staff'
      ? 'Đăng nhập Cổng Nhân viên tại quầy'
      : portal === 'kitchen'
      ? 'Đăng nhập Cổng Nhân viên bếp'
      : mode === 'register'
      ? 'Đăng ký tài khoản'
      : mode === 'forgot'
      ? 'Khôi phục mật khẩu'
      : 'Đăng nhập QuadBite';

  return (
    <div className="min-h-[calc(100vh-140px)] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-[0_2px_10px_rgba(0,0,0,0.04)] p-6 sm:p-8">
        <div className="flex items-center justify-between">
          <span className="font-brand text-3xl text-[#E60023]">QuadBite</span>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-[#111111] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại
          </button>
        </div>

        <h1 className="mt-5 text-xl font-bold text-[#111111]">{portalTitle}</h1>
        <p className="mt-1 text-xs text-neutral-500">
          Nhập thông tin tài khoản của bạn để tiếp tục sử dụng hệ thống QuadBite.
        </p>

        {portal === 'customer' && (
          <div className="mt-4 flex items-center gap-2 border-b border-neutral-100 pb-3 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`px-3 py-1.5 rounded-full cursor-pointer ${
                mode === 'login' ? 'bg-[#111111] text-white' : 'text-neutral-600 hover:bg-neutral-100'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`px-3 py-1.5 rounded-full cursor-pointer ${
                mode === 'register' ? 'bg-[#111111] text-white' : 'text-neutral-600 hover:bg-neutral-100'
              }`}
            >
              Đăng ký
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('forgot');
                setError('');
              }}
              className={`px-3 py-1.5 rounded-full cursor-pointer ${
                mode === 'forgot' ? 'bg-[#111111] text-white' : 'text-neutral-600 hover:bg-neutral-100'
              }`}
            >
              Quên mật khẩu
            </button>
          </div>
        )}

        {notice && (
          <div className="mt-4 rounded-xl bg-neutral-100 border border-neutral-200 px-3.5 py-2.5 text-xs font-medium text-neutral-700">
            {notice}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-[#E60023]">
            {error}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Email hoặc Tên đăng nhập</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  required
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Nhập email hoặc tên đăng nhập"
                  className="w-full rounded-xl border border-neutral-300 pl-10 pr-3.5 py-2.5 text-sm focus:border-[#111111] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Mật khẩu</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu"
                  className="w-full rounded-xl border border-neutral-300 pl-10 pr-10 py-2.5 text-sm focus:border-[#111111] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-[#111111] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#E60023] hover:bg-[#C8001E] py-3 text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="mt-5 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Họ và tên *</label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="w-full rounded-xl border border-neutral-300 pl-10 pr-3.5 py-2.5 text-sm focus:border-[#111111] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Email *</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@example.com"
                  className="w-full rounded-xl border border-neutral-300 pl-10 pr-3.5 py-2.5 text-sm focus:border-[#111111] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Số điện thoại</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0912345678"
                  className="w-full rounded-xl border border-neutral-300 pl-10 pr-3.5 py-2.5 text-sm focus:border-[#111111] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Mật khẩu (tối thiểu 6 ký tự) *</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  required
                  minLength={6}
                  type={showRegPassword ? 'text' : 'password'}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full rounded-xl border border-neutral-300 pl-10 pr-10 py-2.5 text-sm focus:border-[#111111] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowRegPassword((v) => !v)}
                  aria-label={showRegPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-[#111111] cursor-pointer"
                >
                  {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#E60023] hover:bg-[#C8001E] py-3 text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Đang tạo tài khoản...' : 'Tạo tài khoản'}
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <div className="mt-5 space-y-4">
            {!demoSentCode ? (
              <form onSubmit={handleRequestReset} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Email đã đăng ký</label>
                  <input
                    required
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="Nhập email tài khoản của bạn"
                    className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm focus:border-[#111111] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#111111] hover:bg-neutral-800 py-3 text-sm font-bold text-white cursor-pointer"
                >
                  {busy ? 'Đang gửi...' : 'Nhận mã xác thực khôi phục'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmReset} className="space-y-3.5">
                <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3 text-xs text-neutral-700">
                  Mã xác thực của bạn:{' '}
                  <span className="font-mono font-bold text-[#E60023] text-sm">{demoSentCode}</span>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Mã xác thực 6 số</label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      required
                      type="text"
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="Nhập mã 6 chữ số"
                      className="w-full rounded-xl border border-neutral-300 pl-10 pr-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Mật khẩu mới</label>
                  <input
                    required
                    minLength={6}
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự"
                    className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#E60023] hover:bg-[#C8001E] py-3 text-sm font-bold text-white cursor-pointer"
                >
                  Đặt lại mật khẩu
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
