"use client";
import { Check, Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { TopBar } from "@/features/arena/components/TopBar";
import { Button, cx } from "@/features/arena/components/ui";
import { useSession } from "@/features/arena/lib/session";
import { useUrlParam } from "@/features/live/shared";
import { api } from "@/features/teacher/api";
import { authField, afterLogin } from "./LoginPanel";

const MIN = 8;

/** /doi-mat-khau — bắt buộc ở lần đăng nhập đầu (mật khẩu tạm); cũng dùng để tự đổi mật khẩu bất cứ lúc nào */
export function ChangePasswordPage() {
  const { me, ready, refresh } = useSession();
  const next = useUrlParam("next");
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const rules = [
    { ok: pw.length >= MIN, text: `Ít nhất ${MIN} ký tự` },
    { ok: /[a-zA-Z]/.test(pw) && /\d/.test(pw), text: "Có cả chữ và số" },
    { ok: !!pw && pw !== cur, text: "Khác mật khẩu hiện tại" },
    { ok: !!pw && pw === pw2, text: "Nhập lại khớp" },
  ];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!cur) { setErr("Nhập mật khẩu hiện tại."); return; }
    const bad = rules.find((r) => !r.ok);
    if (bad) { setErr(`Mật khẩu mới chưa đạt: ${bad.text.toLowerCase()}.`); return; }
    setBusy(true); setErr(null);
    try {
      await api("/api/me/password", { body: { currentPassword: cur, newPassword: pw } });
      const u = await refresh();
      location.assign(u ? afterLogin(u, next) : "/");
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  const pwInput = (value: string, set: (v: string) => void, label: string, auto: string) => (
    <label className="block">
      <span className="block text-sm font-bold text-ink mb-1">{label}</span>
      <input type={show ? "text" : "password"} autoComplete={auto} value={value} onChange={(e) => set(e.target.value)} className={authField} />
    </label>
  );

  return (
    <>
      <TopBar brand={{ title: "ĐỔI MẬT KHẨU", subtitle: "Web Học Tập THCS Nga Sơn", href: "/" }} />
      <main className="container-arena pb-10">
        {!ready ? (
          <div className="py-24 grid place-items-center"><Loader2 className="size-8 animate-spin text-sky-brand" aria-hidden /></div>
        ) : !me ? (
          <div className="glass max-w-md mx-auto mt-6 p-7 text-center">
            <p className="font-bold text-ink">Bạn cần đăng nhập trước.</p>
            <Link href="/dang-nhap?next=/doi-mat-khau" className="mt-4 inline-flex items-center gap-2 min-h-12 px-5 rounded-[var(--radius-ctl)] btn-primary font-extrabold">Đăng nhập</Link>
          </div>
        ) : !me.hasPassword ? (
          <div className="glass max-w-md mx-auto mt-6 p-7 text-center">
            <p className="font-bold text-ink">Tài khoản này đăng nhập bằng Google nên không có mật khẩu riêng.</p>
            <p className="mt-2 text-sm text-ink-2">Mật khẩu được quản lý ở tài khoản Google của bạn.</p>
            <Link href="/" className="mt-4 inline-block text-sm font-semibold text-ink-3 hover:text-deep">Về trang chủ</Link>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="glass max-w-md mx-auto mt-6 p-6 sm:p-7 space-y-4">
            <div className="text-center">
              <span className="inline-grid place-items-center size-14 rounded-2xl bg-sky-50 text-deep"><ShieldCheck className="size-7" aria-hidden /></span>
              <h1 className="mt-3 font-black text-2xl text-ink">{me.mustChangePassword ? "Đặt mật khẩu mới" : "Đổi mật khẩu"}</h1>
              {me.mustChangePassword && (
                <p className="mt-1 text-sm text-ink-2">Bạn đang dùng mật khẩu tạm do nhà trường cấp. Hãy đặt mật khẩu riêng trước khi tiếp tục.</p>
              )}
            </div>
            {pwInput(cur, setCur, me.mustChangePassword ? "Mật khẩu tạm (đang dùng)" : "Mật khẩu hiện tại", "current-password")}
            {pwInput(pw, setPw, "Mật khẩu mới", "new-password")}
            {pwInput(pw2, setPw2, "Nhập lại mật khẩu mới", "new-password")}
            <button type="button" onClick={() => setShow((v) => !v)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-deep cursor-pointer">
              {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />} {show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            </button>
            <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm" aria-label="Yêu cầu mật khẩu">
              {rules.map((r) => (
                <li key={r.text} className={cx("flex items-center gap-1.5", r.ok ? "text-ok font-semibold" : "text-ink-3")}>
                  <Check className={cx("size-4 shrink-0", !r.ok && "opacity-30")} aria-hidden /> {r.text}
                  <span className="sr-only">{r.ok ? "(đạt)" : "(chưa đạt)"}</span>
                </li>
              ))}
            </ul>
            {err && <p role="alert" className="text-sm font-bold text-bad">{err}</p>}
            <Button type="submit" block icon={busy ? Loader2 : KeyRound} disabled={busy}>{busy ? "Đang lưu…" : "Lưu mật khẩu mới"}</Button>
            <p className="text-xs text-ink-3 text-center">Sau khi đổi, các thiết bị khác đang đăng nhập tài khoản này sẽ bị đăng xuất.</p>
          </form>
        )}
      </main>
    </>
  );
}
