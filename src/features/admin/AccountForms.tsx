"use client";
import { Check, Copy, KeyRound, Loader2, UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button, Modal, Note, cx } from "@/features/arena/components/ui";
import { api } from "@/features/teacher/api";
import { field } from "./shared";

export interface Credential { email: string; password: string; name: string; kind: "created" | "reset" }

/** Tạo tài khoản giáo viên: hệ thống tự sinh mật khẩu tạm, giáo viên phải đổi ở lần đăng nhập đầu */
export function NewTeacherModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (c: Credential) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [className, setClassName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const close = () => { setName(""); setEmail(""); setClassName(""); setErr(null); onClose(); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const r = await api<{ email: string; password: string }>("/api/admin/users", { body: { name, email, className: className || null } });
      onCreated({ ...r, name: name.trim(), kind: "created" });
      close();
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={close} title="Thêm tài khoản giáo viên">
      <form onSubmit={submit} className="space-y-3" noValidate>
        <label className="block">
          <span className="block text-sm font-bold text-ink mb-1">Họ và tên</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" className={cx(field, "w-full")} placeholder="Nguyễn Thị Hoa" data-autofocus />
        </label>
        <label className="block">
          <span className="block text-sm font-bold text-ink mb-1">Email đăng nhập</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" className={cx(field, "w-full")} placeholder="hoa.nt@thcsngason.online" />
        </label>
        <label className="block">
          <span className="block text-sm font-bold text-ink mb-1">Lớp chủ nhiệm <span className="font-semibold text-ink-3">(không bắt buộc)</span></span>
          <input value={className} onChange={(e) => setClassName(e.target.value)} autoComplete="off" className={cx(field, "w-full")} placeholder="8A" />
        </label>
        <p className="text-sm text-ink-2">Hệ thống tự tạo mật khẩu tạm. Giáo viên đăng nhập lần đầu sẽ phải đặt mật khẩu mới.</p>
        {err && <p role="alert" className="text-sm font-bold text-bad">{err}</p>}
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={close}>Huỷ</Button>
          <Button type="submit" icon={busy ? Loader2 : UserPlus} disabled={busy}>Tạo tài khoản</Button>
        </div>
      </form>
    </Modal>
  );
}

/** Hiện mật khẩu tạm đúng một lần (máy chủ không lưu bản rõ) */
export function CredentialModal({ cred, onClose }: { cred: Credential | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = cred
    ? `Web Học Tập THCS Nga Sơn\nĐăng nhập: ${location.origin}/dang-nhap\nEmail: ${cred.email}\nMật khẩu tạm: ${cred.password}\n(Lần đầu đăng nhập sẽ phải đặt mật khẩu mới.)`
    : "";
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* trình duyệt chặn: người dùng tự chép */ }
  };
  return (
    <Modal open={!!cred} onClose={() => { setCopied(false); onClose(); }} title={cred?.kind === "reset" ? "Mật khẩu tạm mới" : "Đã tạo tài khoản"}>
      {cred && (
        <div className="space-y-3">
          <p className="text-ink-2">Gửi thông tin này cho <b className="text-ink">{cred.name}</b>:</p>
          <dl className="rounded-2xl border border-sky-100 bg-white/80 p-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
            <dt className="text-sm font-semibold text-ink-3">Email</dt><dd className="font-bold text-ink break-all">{cred.email}</dd>
            <dt className="text-sm font-semibold text-ink-3">Mật khẩu tạm</dt><dd className="font-mono font-black text-lg text-deep tracking-wider select-all">{cred.password}</dd>
          </dl>
          <Note tone="amber" icon={KeyRound}>Mật khẩu chỉ hiện một lần này. Đóng cửa sổ là không xem lại được; cần thì bấm “Cấp lại mật khẩu”.</Note>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="soft" icon={copied ? Check : Copy} onClick={() => void copy()}>{copied ? "Đã chép" : "Chép để gửi"}</Button>
            <Button onClick={() => { setCopied(false); onClose(); }}>Xong</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
