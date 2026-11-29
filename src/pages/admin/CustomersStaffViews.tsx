import React, { useEffect, useState } from 'react';
import { History, Plus, Search, ShieldCheck, X } from 'lucide-react';
import { apiRequest, formatDateTime, formatVND, ORDER_STATUS_META } from '../../lib/api.ts';
import { CustomerSummary, Order, RoleDefinition, StaffMember } from '../../types.ts';
import { useApp } from '../../context/AppContext.tsx';

// ======================== CUSTOMERS ADMIN VIEW ========================

export const CustomersAdminView: React.FC<{ readOnly?: boolean }> = ({ readOnly = false }) => {
  const { notify } = useApp();
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerSummary | null>(null);
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', isActive: true });

  const [historyTarget, setHistoryTarget] = useState<CustomerSummary | null>(null);
  const [historyOrders, setHistoryOrders] = useState<Order[]>([]);

  const load = async () => {
    try {
      setLoading(true);
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      setCustomers(await apiRequest<CustomerSummary[]>(`/api/admin/customers${qs}`));
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải danh sách khách hàng.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [search]);

  const openHistory = async (c: CustomerSummary) => {
    setHistoryTarget(c);
    try {
      setHistoryOrders(await apiRequest<Order[]>(`/api/admin/customers/${c.id}/orders`));
    } catch {
      setHistoryOrders([]);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await apiRequest(`/api/admin/customers/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        notify('Đã cập nhật khách hàng.');
      } else {
        await apiRequest('/api/admin/customers', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        notify('Đã thêm khách hàng mới.');
      }
      setModalOpen(false);
      await load();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Lưu khách hàng thất bại.', 'error');
    }
  };

  const handleToggleLock = async (c: CustomerSummary) => {
    try {
      await apiRequest(`/api/admin/customers/${c.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !c.isActive }),
      });
      notify(c.isActive ? `Đã khóa tài khoản ${c.fullName}.` : `Đã mở khóa tài khoản ${c.fullName}.`);
      await load();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái khách hàng.', 'error');
    }
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-base font-bold text-[#111111]">Quản lý khách hàng</h1>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên, SĐT, email..."
            className="rounded-full border border-neutral-300 pl-8 pr-3 py-1.5 text-xs w-60 focus:border-[#111111] focus:outline-none"
          />
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-neutral-200 overflow-x-auto bg-white">
        <table className="w-full text-left border-collapse min-w-[820px]">
          <thead>
            <tr className="border-b border-neutral-200 text-xs font-bold text-[#111111]">
              <th className="py-3.5 px-4">ID</th>
              <th className="py-3.5 px-3">Khách hàng</th>
              <th className="py-3.5 px-3">Số điện thoại</th>
              <th className="py-3.5 px-3 text-center">Tổng đơn</th>
              <th className="py-3.5 px-3 text-right">Tổng đã mua</th>
              <th className="py-3.5 px-3">Trạng thái</th>
              <th className="py-3.5 px-4 text-right">Hành động</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 text-xs">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-neutral-400">
                  Đang tải khách hàng...
                </td>
              </tr>
            ) : (
              customers.map((c) => (
                <tr key={c.id} className="hover:bg-neutral-50/70">
                  <td className="py-3 px-4 font-semibold tabular-nums">{c.id}</td>
                  <td className="py-3 px-3">
                    <div className="font-bold text-[#111111]">{c.fullName}</div>
                    <div className="text-[11px] text-neutral-500">{c.email}</div>
                  </td>
                  <td className="py-3 px-3 tabular-nums">{c.phone || '—'}</td>
                  <td className="py-3 px-3 text-center font-semibold tabular-nums">{c.orderCount}</td>
                  <td className="py-3 px-3 text-right font-bold tabular-nums">{formatVND(c.totalSpent)}</td>
                  <td className="py-3 px-3">
                    <span className={c.isActive ? 'text-emerald-700 font-semibold' : 'text-[#E60023] font-semibold'}>
                      {c.isActive ? 'Hoạt động' : 'Đã khóa'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => openHistory(c)}
                        className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 px-2.5 py-1 text-xs font-medium hover:border-[#111111] cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" /> Lịch sử
                      </button>
                      {!readOnly && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(c);
                              setForm({ fullName: c.fullName, email: c.email, phone: c.phone || '', isActive: c.isActive });
                              setModalOpen(true);
                            }}
                            className="rounded-lg border border-neutral-400 px-3 py-1 text-xs font-medium hover:bg-neutral-50 cursor-pointer"
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleLock(c)}
                            className={`rounded-lg px-3 py-1 text-xs font-semibold text-white cursor-pointer ${
                              c.isActive ? 'bg-[#E60023] hover:bg-[#C8001E]' : 'bg-[#111111] hover:bg-neutral-800'
                            }`}
                          >
                            {c.isActive ? 'Khóa' : 'Mở khóa'}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {!readOnly && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setForm({ fullName: '', email: '', phone: '', isActive: true });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral-400 px-4 py-1.5 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm khách hàng
          </button>
        </div>
      )}

      {/* Add/Edit Customer Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleSave} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-neutral-200 space-y-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
              <h2 className="text-base font-bold">{editing ? 'Sửa thông tin khách hàng' : 'Thêm khách hàng'}</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              required
              type="text"
              value={form.fullName}
              onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
              placeholder="Họ và tên *"
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
            />
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="Email *"
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
            />
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              placeholder="Số điện thoại"
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold">
                Hủy
              </button>
              <button type="submit" className="rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                Lưu lại
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Customer History & Addresses Modal */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl border border-neutral-200 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
              <div>
                <h2 className="text-base font-bold">{historyTarget.fullName}</h2>
                <p className="text-xs text-neutral-500">
                  {historyTarget.email} · {historyTarget.phone || 'Chưa có SĐT'}
                </p>
              </div>
              <button type="button" onClick={() => setHistoryTarget(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4">
              <h3 className="text-xs font-bold text-neutral-500 uppercase">Địa chỉ đã lưu ({historyTarget.addresses.length})</h3>
              <div className="mt-2 space-y-2 text-xs">
                {historyTarget.addresses.length === 0 ? (
                  <p className="text-neutral-400">Chưa có địa chỉ.</p>
                ) : (
                  historyTarget.addresses.map((a) => (
                    <div key={a.id} className="rounded-xl border border-neutral-200 p-3">
                      <strong>{a.label}</strong> — {a.recipientName} ({a.phone}): {a.addressLine}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="mt-5">
              <h3 className="text-xs font-bold text-neutral-500 uppercase">Lịch sử đơn hàng ({historyOrders.length})</h3>
              <div className="mt-2 divide-y divide-neutral-100 text-xs">
                {historyOrders.length === 0 ? (
                  <p className="py-4 text-neutral-400">Khách hàng chưa đặt đơn nào.</p>
                ) : (
                  historyOrders.map((o) => (
                    <div key={o.id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <span className="font-mono font-bold">{o.orderCode}</span>{' '}
                        <span className="text-neutral-400">· {formatDateTime(o.createdAt)}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={ORDER_STATUS_META[o.status]?.textClass}>
                          {ORDER_STATUS_META[o.status]?.label}
                        </span>
                        <strong className="tabular-nums">{formatVND(o.totalAmount)}</strong>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ======================== STAFF MANAGEMENT VIEW ========================

export const StaffAdminView: React.FC = () => {
  const { user, notify, askConfirm } = useApp();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [form, setForm] = useState({
    username: '',
    fullName: '',
    email: '',
    phone: '',
    password: '',
    roleCode: 'staff',
    isActive: true,
  });

  const load = async () => {
    try {
      setLoading(true);
      setStaff(await apiRequest<StaffMember[]>('/api/admin/staff'));
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải danh sách nhân viên.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await apiRequest(`/api/admin/staff/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        notify('Đã cập nhật thông tin nhân viên.');
      } else {
        await apiRequest('/api/admin/staff', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        notify('Đã thêm nhân viên mới.');
      }
      setModalOpen(false);
      await load();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Lưu nhân viên thất bại.', 'error');
    }
  };

  const handleLock = (m: StaffMember) => {
    askConfirm({
      title: 'Khóa tài khoản nhân viên',
      message: `Khóa quyền đăng nhập của "${m.fullName}" (${m.username})?`,
      confirmLabel: 'Khóa tài khoản',
      danger: true,
      onConfirm: async () => {
        await apiRequest(`/api/admin/staff/${m.id}`, { method: 'DELETE' });
        notify(`Đã khóa tài khoản ${m.fullName}.`);
        await load();
      },
    });
  };

  return (
    <div>
      <h1 className="text-base font-bold text-[#111111]">Quản lý nhân viên</h1>
      <div className="mt-4 rounded-2xl border border-neutral-200 overflow-x-auto bg-white">
        <table className="w-full text-left border-collapse min-w-[780px]">
          <thead>
            <tr className="border-b border-neutral-200 text-xs font-bold text-[#111111]">
              <th className="py-3.5 px-4">ID</th>
              <th className="py-3.5 px-3">Họ tên</th>
              <th className="py-3.5 px-3">Tên đăng nhập</th>
              <th className="py-3.5 px-3">Email & SĐT</th>
              <th className="py-3.5 px-3">Vai trò</th>
              <th className="py-3.5 px-3">Trạng thái</th>
              <th className="py-3.5 px-4 text-right">Hành động</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 text-xs">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-neutral-400">
                  Đang tải...
                </td>
              </tr>
            ) : (
              staff.map((m) => (
                <tr key={m.id} className="hover:bg-neutral-50/70">
                  <td className="py-3 px-4 font-semibold tabular-nums">{m.id}</td>
                  <td className="py-3 px-3 font-bold text-[#111111]">{m.fullName}</td>
                  <td className="py-3 px-3 font-mono">{m.username}</td>
                  <td className="py-3 px-3">
                    <div>{m.email}</div>
                    <div className="text-neutral-500 tabular-nums">{m.phone || '—'}</div>
                  </td>
                  <td className="py-3 px-3 font-semibold">{m.roleName}</td>
                  <td className="py-3 px-3">
                    <span className={m.isActive ? 'text-emerald-700 font-semibold' : 'text-[#E60023] font-semibold'}>
                      {m.isActive ? 'Hoạt động' : 'Đã khóa'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex gap-1.5">
                      {(m.roleCode !== 'owner' || user?.roleCode === 'owner') && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(m);
                            setForm({
                              username: m.username,
                              fullName: m.fullName,
                              email: m.email,
                              phone: m.phone || '',
                              password: '',
                              roleCode: m.roleCode,
                              isActive: m.isActive,
                            });
                            setModalOpen(true);
                          }}
                          className="rounded-lg border border-neutral-400 px-3 py-1 text-xs font-medium cursor-pointer"
                        >
                          Sửa
                        </button>
                      )}
                      {m.id !== user?.id && m.isActive && (m.roleCode !== 'owner' || user?.roleCode === 'owner') && (
                        <button
                          type="button"
                          onClick={() => handleLock(m)}
                          className="rounded-lg bg-[#E60023] px-3 py-1 text-xs font-semibold text-white cursor-pointer"
                        >
                          Khóa
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4">
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm({ username: '', fullName: '', email: '', phone: '', password: '', roleCode: 'staff', isActive: true });
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-neutral-400 px-4 py-1.5 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Thêm nhân viên
        </button>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleSave} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-neutral-200 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
              <h2 className="text-base font-bold">{editing ? 'Cập nhật nhân viên' : 'Thêm nhân viên mới'}</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {!editing && (
              <input
                required
                type="text"
                value={form.username}
                onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                placeholder="Tên đăng nhập *"
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
              />
            )}
            <input
              required
              type="text"
              value={form.fullName}
              onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
              placeholder="Họ và tên *"
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
            />
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="Email *"
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
            />
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              placeholder="Số điện thoại"
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
            />
            <input
              required={!editing}
              minLength={editing ? undefined : 6}
              type="password"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              placeholder={editing ? 'Mật khẩu mới (để trống nếu giữ nguyên)' : 'Mật khẩu (>= 6 ký tự) *'}
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
            />
            <select
              disabled={editing?.id === user?.id}
              value={form.roleCode}
              onChange={(e) => setForm((f) => ({ ...f, roleCode: e.target.value }))}
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm bg-white disabled:opacity-50"
            >
              <option value="staff">Nhân viên tại quầy</option>
              <option value="kitchen">Nhân viên bếp</option>
              <option value="admin">Quản trị viên</option>
              {user?.roleCode === 'owner' && <option value="owner">Chủ cửa hàng</option>}
            </select>
            {editing && editing.id !== user?.id && (
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                  className="accent-[#111111]"
                />
                Tài khoản đang hoạt động
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold">
                Hủy
              </button>
              <button type="submit" className="rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                Lưu nhân viên
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

// ======================== ACCOUNTS & RBAC VIEW ========================

const PERMISSION_CATALOG: { key: string; label: string; group: string }[] = [
  { key: 'menu.read', label: 'Xem thực đơn', group: 'Khách hàng' },
  { key: 'order.create', label: 'Đặt món trực tuyến', group: 'Khách hàng' },
  { key: 'order.read_own', label: 'Xem trạng thái đơn cá nhân', group: 'Khách hàng' },
  { key: 'order.create_pos', label: 'Nhập đơn tại quầy (POS)', group: 'Nhân viên tại quầy' },
  { key: 'order.read_all', label: 'Quản lý đơn hàng', group: 'Nhân viên tại quầy' },
  { key: 'order.update_status', label: 'Cập nhật trạng thái đơn', group: 'Nhân viên tại quầy' },
  { key: 'order.print', label: 'In hóa đơn', group: 'Nhân viên tại quầy' },
  { key: 'order.print_kitchen', label: 'In phiếu chế biến', group: 'Nhân viên tại quầy' },
  { key: 'order.return_exchange', label: 'Xử lý đổi trả món', group: 'Nhân viên tại quầy' },
  { key: 'kitchen.view_queue', label: 'Xem danh sách món cần làm', group: 'Nhân viên bếp' },
  { key: 'kitchen.update_status', label: 'Cập nhật tiến độ chế biến', group: 'Nhân viên bếp' },
  { key: 'kitchen.notify_done', label: 'Gửi thông báo hoàn tất món', group: 'Nhân viên bếp' },
  { key: 'product.manage', label: 'Quản lý món ăn', group: 'Quản lý cửa hàng' },
  { key: 'category.manage', label: 'Quản lý menu & danh mục', group: 'Quản lý cửa hàng' },
  { key: 'promotion.manage', label: 'Quản lý khuyến mãi', group: 'Quản lý cửa hàng' },
  { key: 'staff.manage', label: 'Quản lý nhân viên', group: 'Quản lý cửa hàng' },
  { key: 'inventory.manage', label: 'Quản lý tồn kho nguyên liệu', group: 'Quản lý cửa hàng' },
  { key: 'report.read', label: 'Theo dõi doanh thu', group: 'Quản lý cửa hàng' },
  { key: 'report.orders', label: 'Xem báo cáo đơn hàng', group: 'Quản lý cửa hàng' },
  { key: 'account.manage', label: 'Quản lý tài khoản người dùng', group: 'Quản trị hệ thống' },
  { key: 'role.manage', label: 'Phân quyền người dùng', group: 'Quản trị hệ thống' },
  { key: 'settings.manage', label: 'Cấu hình hệ thống', group: 'Quản trị hệ thống' },
  { key: 'backup.manage', label: 'Sao lưu & khôi phục dữ liệu', group: 'Quản trị hệ thống' },
];

export const AccountsAdminView: React.FC = () => {
  const { user, notify } = useApp();
  const [tab, setTab] = useState<'accounts' | 'roles'>('accounts');
  const [accounts, setAccounts] = useState<StaffMember[]>([]);
  const [rolesList, setRolesList] = useState<RoleDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingRoleId, setSavingRoleId] = useState<number | null>(null);

  const load = async () => {
    try {
      setLoading(true);
      const [accs, rls] = await Promise.all([
        apiRequest<StaffMember[]>('/api/admin/accounts'),
        apiRequest<RoleDefinition[]>('/api/admin/roles'),
      ]);
      setAccounts(accs);
      setRolesList(rls);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải danh sách tài khoản và phân quyền.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const changeRole = async (accId: number, roleCode: string) => {
    try {
      await apiRequest(`/api/admin/staff/${accId}`, {
        method: 'PUT',
        body: JSON.stringify({ roleCode }),
      });
      notify('Đã cập nhật phân quyền tài khoản.');
      await load();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể đổi vai trò.', 'error');
    }
  };

  const toggleActive = async (acc: StaffMember) => {
    try {
      await apiRequest(`/api/admin/staff/${acc.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !acc.isActive }),
      });
      notify('Đã cập nhật trạng thái tài khoản.');
      await load();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể thay đổi trạng thái.', 'error');
    }
  };

  const toggleRolePermission = (roleId: number, permKey: string) => {
    setRolesList((prev) =>
      prev.map((r) => {
        if (r.id !== roleId) return r;
        const current = r.permissions ?? [];
        const exists = current.includes(permKey);
        return {
          ...r,
          permissions: exists ? current.filter((p) => p !== permKey) : [...current, permKey],
        };
      })
    );
  };

  const saveRolePermissions = async (role: RoleDefinition) => {
    try {
      setSavingRoleId(role.id);
      await apiRequest(`/api/admin/roles/${role.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: role.name,
          description: role.description,
          permissions: role.permissions,
        }),
      });
      notify(`Đã lưu phân quyền cho vai trò "${role.name}".`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Lưu phân quyền thất bại.', 'error');
    } finally {
      setSavingRoleId(null);
    }
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-[#111111]">Quản lý tài khoản & Phân quyền người dùng</h1>
          <p className="mt-0.5 text-xs text-neutral-500">
            Kiểm soát 5 vai trò: Khách hàng, Nhân viên tại quầy, Nhân viên bếp, Quản trị viên và Chủ cửa hàng.
          </p>
        </div>
        <div className="flex gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setTab('accounts')}
            className={`rounded-full px-4 py-1.5 font-semibold cursor-pointer ${
              tab === 'accounts' ? 'bg-[#111111] text-white' : 'border border-neutral-300 text-neutral-700'
            }`}
          >
            Tài khoản ({accounts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('roles')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-semibold cursor-pointer ${
              tab === 'roles' ? 'bg-[#111111] text-white' : 'border border-neutral-300 text-neutral-700'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Ma trận phân quyền ({rolesList.length})
          </button>
        </div>
      </div>

      {tab === 'accounts' ? (
        <div className="mt-4 rounded-2xl border border-neutral-200 overflow-x-auto bg-white">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-neutral-200 text-xs font-bold text-[#111111]">
                <th className="py-3.5 px-4">ID</th>
                <th className="py-3.5 px-3">Người dùng</th>
                <th className="py-3.5 px-3">Tài khoản</th>
                <th className="py-3.5 px-3">Phân quyền</th>
                <th className="py-3.5 px-3">Trạng thái</th>
                <th className="py-3.5 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-neutral-400">
                    Đang tải...
                  </td>
                </tr>
              ) : (
                accounts.map((acc) => (
                  <tr key={acc.id} className="hover:bg-neutral-50/70">
                    <td className="py-3 px-4 font-semibold tabular-nums">{acc.id}</td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-[#111111]">{acc.fullName}</div>
                      <div className="text-[11px] text-neutral-500">{acc.email}</div>
                    </td>
                    <td className="py-3 px-3 font-mono">{acc.username}</td>
                    <td className="py-3 px-3">
                      <select
                        disabled={acc.id === user?.id || (acc.roleCode === 'owner' && user?.roleCode !== 'owner')}
                        value={acc.roleCode}
                        onChange={(e) => changeRole(acc.id, e.target.value)}
                        className="rounded-lg border border-neutral-300 px-2.5 py-1 text-xs bg-white disabled:opacity-50"
                      >
                        <option value="customer">Khách hàng</option>
                        <option value="staff">Nhân viên tại quầy</option>
                        <option value="kitchen">Nhân viên bếp</option>
                        <option value="admin">Quản trị viên</option>
                        {user?.roleCode === 'owner' && <option value="owner">Chủ cửa hàng</option>}
                      </select>
                    </td>
                    <td className="py-3 px-3">
                      <span className={acc.isActive ? 'text-emerald-700 font-semibold' : 'text-[#E60023] font-semibold'}>
                        {acc.isActive ? 'Đang mở' : 'Đang khóa'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {acc.id !== user?.id && (acc.roleCode !== 'owner' || user?.roleCode === 'owner') && (
                        <button
                          type="button"
                          onClick={() => toggleActive(acc)}
                          className={`rounded-lg px-3 py-1 text-xs font-semibold text-white cursor-pointer ${
                            acc.isActive ? 'bg-[#E60023]' : 'bg-[#111111]'
                          }`}
                        >
                          {acc.isActive ? 'Khóa' : 'Mở khóa'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {rolesList.map((role) => {
            const isWildcard = (role.permissions ?? []).includes('*');
            const locked = role.code === 'owner' && user?.roleCode !== 'owner';
            return (
              <div key={role.id} className="rounded-2xl border border-neutral-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100">
                  <div>
                    <div className="text-sm font-bold text-[#111111]">
                      {role.name}{' '}
                      <span className="font-mono text-xs font-normal text-neutral-500">({role.code})</span>
                    </div>
                    <p className="text-xs text-neutral-500 mt-0.5">{role.description}</p>
                  </div>
                  {!isWildcard && !locked && (
                    <button
                      type="button"
                      disabled={savingRoleId === role.id}
                      onClick={() => saveRolePermissions(role)}
                      className="rounded-xl bg-[#111111] hover:bg-neutral-800 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                    >
                      {savingRoleId === role.id ? 'Đang lưu...' : 'Lưu phân quyền'}
                    </button>
                  )}
                </div>
                {isWildcard ? (
                  <p className="mt-3 text-xs text-neutral-600 font-medium">
                    Vai trò này sở hữu toàn quyền hệ thống (<code className="font-mono">*</code>).
                  </p>
                ) : (
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                    {PERMISSION_CATALOG.map((perm) => {
                      const checked = (role.permissions ?? []).includes(perm.key);
                      return (
                        <label
                          key={perm.key}
                          className={`flex items-center gap-2 rounded-xl border px-3 py-2 cursor-pointer ${
                            checked ? 'border-[#111111] bg-neutral-50 font-semibold' : 'border-neutral-200 text-neutral-600'
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={locked}
                            checked={checked}
                            onChange={() => toggleRolePermission(role.id, perm.key)}
                            className="accent-[#111111]"
                          />
                          <span className="truncate">{perm.label}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
