import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Send,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';

interface ContactPageProps {
  onGoToMenu: () => void;
}

const CONTACT_SUBJECTS = [
  'Tư vấn & Đặt món',
  'Đặt bàn / Đặt tiệc số lượng lớn',
  'Hỗ trợ đơn hàng',
  'Góp ý chất lượng món ăn & dịch vụ',
  'Hợp tác / Tuyển dụng',
  'Khác',
];

export const ContactPage: React.FC<ContactPageProps> = ({ onGoToMenu }) => {
  const { user, publicSettings, notify } = useApp();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [subject, setSubject] = useState(CONTACT_SUBJECTS[0]);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedResult, setSubmittedResult] = useState<{
    code: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (user) {
      setFullName((prev) => prev || user.fullName || '');
      setPhone((prev) => prev || user.phone || '');
      setEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  const storeAddress = publicSettings.storeAddress || '171 Phan Đăng Lưu, Kiến An, Hải Phòng';
  const encodedAddress = encodeURIComponent(storeAddress);
  const googleMapsEmbedUrl =
    'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d17696.193439227383!2d106.61781905609128!3d20.80730723032874!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x314a7735d162afdb%3A0x70df39254ee1c357!2zVHLGsOG7nW5nIMSQ4bqhaSBo4buNYyBI4bqjaSBQaMOybmc!5e1!3m2!1svi!2s!4v1795079938684!5m2!1svi!2s';
  const googleMapsLinkUrl = `https://www.google.com/maps/search/?api=1&query=${encodedAddress}`;

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(storeAddress);
      notify('Đã sao chép địa chỉ cửa hàng.', 'success');
    } catch {
      notify('Không thể sao chép tự động, vui lòng bôi đen địa chỉ.', 'info');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (fullName.trim().length < 2) {
      setError('Vui lòng nhập họ và tên đầy đủ.');
      return;
    }
    if (phone.trim().length < 8) {
      setError('Vui lòng nhập số điện thoại hợp lệ.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    if (message.trim().length < 5) {
      setError('Vui lòng nhập nội dung cần liên hệ (tối thiểu 5 ký tự).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ id: number; code: string; message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          subject,
          message: message.trim(),
        }),
      });
      setSubmittedResult({ code: res.code, message: res.message });
      setMessage('');
      notify('Gửi thông tin liên hệ thành công!', 'success');
    } catch (err: any) {
      setError(err.message || 'Không thể gửi thông tin liên hệ. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-5 space-y-5">
      {/* Page Header */}
      <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111111] tracking-tight">
            Liên hệ {publicSettings.storeName}
          </h1>
          <p className="mt-2 text-sm text-neutral-600 max-w-2xl leading-relaxed">
            Ghé thưởng thức trực tiếp tại cửa hàng hoặc gửi lời nhắn cho chúng tôi nếu bạn cần tư
            vấn thực đơn, đặt đơn số lượng lớn, hỗ trợ đơn hàng hay góp ý chất lượng dịch vụ.
          </p>
        </div>
        <div className="shrink-0">
          <button
            type="button"
            onClick={onGoToMenu}
            className="rounded-full bg-[#111111] hover:bg-neutral-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            Xem thực đơn đặt món
          </button>
        </div>
      </section>

      {/* Main Content: Contact Form + Store Info */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Contact Form */}
        <div className="lg:col-span-7 rounded-2xl bg-white p-6 sm:p-8 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100">
          <h2 className="text-lg font-bold text-[#111111]">Gửi thông tin liên hệ</h2>
          <p className="mt-1 text-xs sm:text-sm text-neutral-500">
            Điền đầy đủ thông tin bên dưới, đội ngũ QuadBite sẽ phản hồi sớm nhất qua điện thoại
            hoặc email của bạn.
          </p>

          {submittedResult ? (
            <div className="mt-6 rounded-2xl border border-neutral-200 bg-neutral-50 p-6 space-y-3">
              <div className="flex items-center gap-2.5 text-[#111111]">
                <CheckCircle2 className="w-5 h-5 text-[#E60023] shrink-0" />
                <span className="font-bold text-base">Đã tiếp nhận yêu cầu liên hệ</span>
              </div>
              <p className="text-sm text-neutral-700 leading-relaxed">{submittedResult.message}</p>
              <div className="text-xs text-neutral-500">
                Mã tiếp nhận:{' '}
                <span className="font-mono font-bold text-[#111111]">{submittedResult.code}</span>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setSubmittedResult(null)}
                  className="rounded-full bg-[#111111] hover:bg-neutral-800 px-5 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  Gửi tin nhắn khác
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-[#E60023] font-medium">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Họ và tên <span className="text-[#E60023]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nhập họ và tên của bạn (VD: Nguyễn Văn An)"
                  className="w-full rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-[#111111] placeholder:text-neutral-400 focus:outline-none focus:border-[#111111] transition-colors"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                    Số điện thoại <span className="text-[#E60023]">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="VD: 0912 345 678"
                    className="w-full rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-[#111111] placeholder:text-neutral-400 focus:outline-none focus:border-[#111111] transition-colors tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                    Email <span className="text-[#E60023]">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="VD: ban@email.com"
                    className="w-full rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-[#111111] placeholder:text-neutral-400 focus:outline-none focus:border-[#111111] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Chủ đề liên hệ
                </label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:outline-none focus:border-[#111111] transition-colors"
                >
                  {CONTACT_SUBJECTS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Nội dung lời nhắn <span className="text-[#E60023]">*</span>
                </label>
                <textarea
                  required
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Nhập chi tiết yêu cầu, mã đơn hàng cần hỗ trợ hoặc góp ý của bạn..."
                  className="w-full rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-[#111111] placeholder:text-neutral-400 focus:outline-none focus:border-[#111111] transition-colors resize-y"
                />
              </div>

              <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-neutral-500">
                  Các trường có dấu <span className="text-[#E60023]">*</span> là bắt buộc.
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-full bg-[#E60023] hover:bg-[#C8001E] disabled:opacity-60 px-6 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? 'Đang gửi...' : 'Gửi thông tin liên hệ'}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Right: Store Information Card */}
        <div className="lg:col-span-5 rounded-2xl bg-white p-6 sm:p-8 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[#111111]">Thông tin cửa hàng</h2>
            <p className="mt-1 text-xs sm:text-sm text-neutral-500">
              Cửa hàng phục vụ tại chỗ, mang đi và giao hàng nhanh tận nơi.
            </p>
          </div>

          <div className="space-y-4 pt-2 border-t border-neutral-100">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-neutral-100 text-[#E60023] flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-neutral-500">Địa chỉ cửa hàng</div>
                <div className="mt-0.5 text-sm font-bold text-[#111111] leading-snug">
                  {storeAddress}
                </div>
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-[#E60023] transition-colors cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Sao chép địa chỉ</span>
                </button>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-neutral-100 text-[#E60023] flex items-center justify-center shrink-0">
                <Phone className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-neutral-500">Hotline đặt hàng & hỗ trợ</div>
                <div className="mt-0.5 text-sm font-bold text-[#111111] tabular-nums">
                  {publicSettings.storePhone}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-neutral-100 text-[#E60023] flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-neutral-500">Email chăm sóc khách hàng</div>
                <div className="mt-0.5 text-sm font-bold text-[#111111]">
                  {publicSettings.storeEmail}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-neutral-100 text-[#E60023] flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-neutral-500">Giờ mở cửa</div>
                <div className="mt-0.5 text-sm font-bold text-[#111111]">
                  {publicSettings.openHours}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Google Maps Embed Section */}
      <section className="rounded-2xl bg-white p-5 sm:p-6 shadow-[0_1px_4px_rgba(0,0,0,0.05)] border border-neutral-100 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#111111]">Bản đồ đến cửa hàng</h2>
            <p className="text-xs sm:text-sm text-neutral-600 flex items-center gap-1.5 mt-0.5">
              <MapPin className="w-4 h-4 text-[#E60023] shrink-0" />
              <span>{storeAddress}</span>
            </p>
          </div>
          <a
            href={googleMapsLinkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#E60023] hover:underline whitespace-nowrap"
          >
            <span>Xem trên Google Maps</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="w-full h-[360px] sm:h-[420px] rounded-xl overflow-hidden border border-neutral-200 bg-neutral-100">
          <iframe
            title={`Bản đồ QuadBite - ${storeAddress}`}
            src={googleMapsEmbedUrl}
            className="w-full h-full border-0"
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
      </section>
    </div>
  );
};
