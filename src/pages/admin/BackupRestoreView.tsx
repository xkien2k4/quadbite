import React, { useEffect, useRef, useState } from 'react';
import { Database, Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import { apiRequest, formatDateTime } from '../../lib/api.ts';
import { SystemBackupSummary } from '../../types.ts';
import { useApp } from '../../context/AppContext.tsx';

export const BackupRestoreView: React.FC = () => {
  const { notify, askConfirm, refreshPublicSettings } = useApp();
  const [backups, setBackups] = useState<SystemBackupSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState('');
  const [creating, setCreating] = useState(false);
  const [restoringId, setRestoringId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadBackups = async () => {
    try {
      setLoading(true);
      setBackups(await apiRequest<SystemBackupSummary[]>('/api/admin/backups'));
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải danh sách bản sao lưu.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBackups();
  }, []);

  const handleCreateBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setCreating(true);
      const created = await apiRequest<SystemBackupSummary>('/api/admin/backups', {
        method: 'POST',
        body: JSON.stringify({ label }),
      });
      notify(`Đã tạo bản sao lưu ${created.backupCode} thành công.`);
      setLabel('');
      await loadBackups();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Tạo bản sao lưu thất bại.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleDownload = async (b: SystemBackupSummary) => {
    try {
      const full = await apiRequest<Record<string, unknown>>(`/api/admin/backups/${b.id}/download`);
      const blob = new Blob([JSON.stringify(full, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${b.backupCode}_QuadBite.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify(`Đã tải xuống tệp ${b.backupCode}_QuadBite.json.`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Không thể tải tệp sao lưu.', 'error');
    }
  };

  const handleRestoreSnapshot = (b: SystemBackupSummary) => {
    askConfirm({
      title: 'Khôi phục dữ liệu hệ thống',
      message: `Khôi phục cấu hình, phân quyền, danh mục, món ăn, nguyên liệu và khuyến mãi từ bản sao lưu "${b.backupCode}"?`,
      confirmLabel: 'Khôi phục ngay',
      danger: true,
      onConfirm: async () => {
        try {
          setRestoringId(b.id);
          await apiRequest(`/api/admin/backups/${b.id}/restore`, { method: 'POST' });
          await refreshPublicSettings();
          notify(`Đã khôi phục dữ liệu từ bản sao lưu ${b.backupCode}.`);
        } catch (err: unknown) {
          notify(err instanceof Error ? err.message : 'Khôi phục dữ liệu thất bại.', 'error');
        } finally {
          setRestoringId(null);
        }
      },
    });
  };

  const handleFileUploadRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      askConfirm({
        title: 'Khôi phục từ tệp JSON tải lên',
        message: `Xác nhận khôi phục dữ liệu từ tệp "${file.name}"? Các cài đặt, danh mục, nguyên liệu, khuyến mãi và món ăn trùng mã sẽ được cập nhật lại.`,
        confirmLabel: 'Xác nhận khôi phục',
        danger: true,
        onConfirm: async () => {
          await apiRequest('/api/admin/backups/restore-json', {
            method: 'POST',
            body: JSON.stringify(parsed),
          });
          await refreshPublicSettings();
          notify(`Đã khôi phục dữ liệu thành công từ tệp ${file.name}.`);
        },
      });
    } catch {
      notify('Tệp JSON sao lưu không đúng định dạng.', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = (b: SystemBackupSummary) => {
    askConfirm({
      title: 'Xóa bản sao lưu',
      message: `Xóa bản sao lưu "${b.backupCode}" khỏi lịch sử?`,
      confirmLabel: 'Xóa',
      danger: true,
      onConfirm: async () => {
        await apiRequest(`/api/admin/backups/${b.id}`, { method: 'DELETE' });
        notify(`Đã xóa bản sao lưu ${b.backupCode}.`);
        await loadBackups();
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-[#111111]">Sao lưu & Khôi phục dữ liệu</h1>
          <p className="text-xs text-neutral-500 mt-0.5">
            Chụp nhanh toàn bộ cấu hình hệ thống, phân quyền, danh mục, thực đơn, kho nguyên liệu và khuyến mãi từ PostgreSQL.
          </p>
        </div>
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileUploadRestore}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral-400 bg-white px-4 py-1.5 text-xs font-semibold text-[#111111] hover:bg-neutral-50 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> Khôi phục từ file .JSON
          </button>
        </div>
      </div>

      {/* Create Backup Bar */}
      <form
        onSubmit={handleCreateBackup}
        className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
      >
        <div className="flex items-center gap-2 text-xs font-bold text-[#111111] shrink-0">
          <Database className="w-4 h-4 text-[#E60023]" />
          <span>Tạo bản sao lưu mới:</span>
        </div>
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Nhập mô tả bản sao lưu (VD: Trước khi cập nhật thực đơn tháng 12)"
          className="flex-1 rounded-xl border border-neutral-300 px-3 py-2 text-xs focus:border-[#111111] focus:outline-none"
        />
        <button
          type="submit"
          disabled={creating}
          className="rounded-xl bg-[#111111] hover:bg-neutral-800 px-5 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50 shrink-0"
        >
          {creating ? 'Đang sao lưu...' : 'Sao lưu ngay'}
        </button>
      </form>

      {/* Backups Table */}
      <div className="rounded-2xl border border-neutral-200 overflow-x-auto bg-white">
        <table className="w-full text-left border-collapse min-w-[820px] text-xs">
          <thead>
            <tr className="border-b border-neutral-200 font-bold text-[#111111]">
              <th className="py-3.5 px-4">Mã sao lưu</th>
              <th className="py-3.5 px-3">Mô tả</th>
              <th className="py-3.5 px-3">Nội dung bản ghi</th>
              <th className="py-3.5 px-3">Dung lượng</th>
              <th className="py-3.5 px-3">Người thực hiện</th>
              <th className="py-3.5 px-4 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-neutral-400">
                  Đang tải danh sách sao lưu...
                </td>
              </tr>
            ) : backups.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-neutral-500">
                  Chưa có bản sao lưu nào. Nhấn &ldquo;Sao lưu ngay&rdquo; để tạo bản sao lưu đầu tiên.
                </td>
              </tr>
            ) : (
              backups.map((b) => (
                <tr key={b.id} className="hover:bg-neutral-50/70">
                  <td className="py-3 px-4 font-mono font-bold text-[#111111]">
                    <div>{b.backupCode}</div>
                    <div className="text-[10px] font-sans font-normal text-neutral-400 tabular-nums">
                      {formatDateTime(b.createdAt)}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-semibold text-[#111111]">{b.label}</td>
                  <td className="py-3 px-3 text-neutral-600 tabular-nums">
                    {b.recordCounts.products ?? 0} món · {b.recordCounts.categories ?? 0} danh mục ·{' '}
                    {b.recordCounts.ingredients ?? 0} NL · {b.recordCounts.promotions ?? 0} KM
                  </td>
                  <td className="py-3 px-3 tabular-nums text-neutral-600">
                    {Math.max(1, Math.round(b.sizeBytes / 1024))} KB
                  </td>
                  <td className="py-3 px-3 text-neutral-600">{b.createdByName || 'Quản trị viên'}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDownload(b)}
                        className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 px-2.5 py-1 text-[11px] font-semibold hover:border-[#111111] cursor-pointer"
                      >
                        <Download className="w-3 h-3" /> Tải JSON
                      </button>
                      <button
                        type="button"
                        disabled={restoringId === b.id}
                        onClick={() => handleRestoreSnapshot(b)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#111111] hover:bg-neutral-800 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3 h-3" /> Khôi phục
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(b)}
                        className="rounded-lg bg-[#E60023] hover:bg-[#C8001E] p-1.5 text-white cursor-pointer"
                        title="Xóa bản sao lưu"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
