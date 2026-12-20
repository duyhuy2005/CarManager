import React, { useState } from 'react';
import { Button, Input } from 'antd';
import { Lock } from 'lucide-react';
import { authApi } from '../../api';

/** Trang mở từ đường dẫn trong thư đặt lại mật khẩu (?reset=mã) */
export const ResetPasswordPage: React.FC<{ token: string; onDone: () => void }> = ({ token, onDone }) => {
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (next.length < 8 || !/[A-Za-zÀ-ỹ]/.test(next) || !/[0-9]/.test(next)) {
      setError('Mật khẩu mới ít nhất 8 ký tự, có cả chữ và số.');
      return;
    }
    if (next !== confirm) {
      setError('Nhập lại mật khẩu chưa khớp.');
      return;
    }
    setSaving(true);
    try {
      const res = await authApi.resetPassword(token, next);
      setDone(res.message);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Chưa đặt được mật khẩu mới. Thử lại sau.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-12 bg-[#f9fafb]">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-7 shadow-xs space-y-4">
        <h1 className="text-xl font-bold text-slate-900">Đặt mật khẩu mới</h1>
        {done ? (
          <>
            <p className="text-sm text-slate-700 leading-relaxed" role="status">{done}</p>
            <Button type="primary" className="bg-[#00a550] hover:bg-[#008f45] w-full h-11 rounded-xl font-bold" onClick={onDone}>
              Đến trang đăng nhập
            </Button>
          </>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <p className="text-sm text-slate-600">Mật khẩu ít nhất 8 ký tự, có cả chữ và số. Sau khi đặt, mọi thiết bị đang đăng nhập sẽ phải đăng nhập lại.</p>
            <label className="block">
              <span className="block text-xs font-bold text-slate-700 mb-1.5">Mật khẩu mới</span>
              <Input.Password size="large" autoComplete="new-password" maxLength={100} prefix={<Lock className="w-4 h-4 text-slate-400" />}
                value={next} onChange={(e) => setNext(e.target.value)} autoFocus />
            </label>
            <label className="block">
              <span className="block text-xs font-bold text-slate-700 mb-1.5">Nhập lại mật khẩu mới</span>
              <Input.Password size="large" autoComplete="new-password" maxLength={100} prefix={<Lock className="w-4 h-4 text-slate-400" />}
                value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </label>
            {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
            <Button type="primary" htmlType="submit" loading={saving} className="bg-[#00a550] hover:bg-[#008f45] w-full h-11 rounded-xl font-bold">
              Lưu mật khẩu mới
            </Button>
            <button type="button" onClick={onDone} className="w-full text-xs text-slate-500 hover:text-slate-900 hover:underline cursor-pointer">
              Quay lại đăng nhập
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
