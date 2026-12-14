"use client";
import { Eye, EyeOff, KeyRound, Loader2, LogIn } from "lucide-react";
import { useState, type FormEvent } from "react";
import { GoogleButton } from "@/features/arena/components/GoogleButton";
import { Button, cx } from "@/features/arena/components/ui";
import type { Me } from "@/features/arena/data/types";
import { useSession } from "@/features/arena/lib/session";

export const authField = "w-full px-3 min-h-12 rounded-xl bg-white border-2 border-sky-100 focus:border-sky-brand outline-none font-semibold text-ink";

/** Đường dẫn nội bộ an toàn từ ?next= (chặn chuyển hướng ra trang ngoài) */
export function safeNext(next: string | null | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/dang-nhap") ? next : null;
}

/** Sau khi đăng nhập: mật khẩu tạm → đổi mật khẩu; không thì về trang được yêu cầu hoặc trang theo quyền */
export function afterLogin(me: Me, next: string | null) {
  const dest = safeNext(next) ?? (me.isAdmin ? "/quan-tri" : me.isTeacher ? "/giao-vien" : "/");
  return me.mustChangePassword ? `/doi-mat-khau?next=${encodeURIComponent(dest)}` : dest;
}

/** Khung đăng nhập: Google (học sinh, giáo viên) + email/mật khẩu (tài khoản do nhà trường cấp) */
export function LoginPanel({ next, className, heading = "Đăng nhập" }: { next: string | null; className?: string; heading?: string }) {
  const { googleEnabled, signIn, signInEmail } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) { setErr("Nhập email và mật khẩu."); return; }
    setBusy(true); setErr(null);
    const r = await signInEmail(email, password);
    if ("error" in r) { setErr(r.error); setBusy(false); return; }
    location.assign(afterLogin(r.user, next));
  };

  return (
    <div className={cx("glass p-6 sm:p-7", className)}>
      <h1 className="font-black text-2xl text-ink text-center">{heading}</h1>

      {googleEnabled && (
        <>
          <p className="mt-2 text-center text-sm text-ink-2">Học sinh và thầy cô dùng tài khoản Google:</p>
          {/* Google quay về đúng trang hiện tại; trang /dang-nhap tự chuyển tiếp khi đã đăng nhập */}
          <GoogleButton className="mt-3 w-full" onClick={() => void signIn()} />
          <div className="my-5 flex items-center gap-3 text-xs font-bold uppercase text-ink-3" aria-hidden>
            <span className="h-px flex-1 bg-sky-100" /> hoặc <span className="h-px flex-1 bg-sky-100" />
          </div>
        </>
      )}

      <form onSubmit={submit} className={cx("space-y-3", !googleEnabled && "mt-4")} noValidate>
        <p className="text-sm text-ink-2 flex items-center gap-2"><KeyRound className="size-4 text-deep shrink-0" aria-hidden /> Tài khoản do nhà trường cấp (giáo viên, quản trị):</p>
        <label className="block">
          <span className="block text-sm font-bold text-ink mb-1">Email</span>
          <input type="email" autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} className={authField} required />
        </label>
        <label className="block">
          <span className="block text-sm font-bold text-ink mb-1">Mật khẩu</span>
          <span className="relative block">
            <input type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={cx(authField, "pr-12")} required />
            <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              className="absolute right-1 top-1/2 -translate-y-1/2 grid place-items-center size-10 rounded-lg text-ink-3 hover:text-deep cursor-pointer">
              {show ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
            </button>
          </span>
        </label>
        {err && <p role="alert" className="text-sm font-bold text-bad">{err}</p>}
        <Button type="submit" block icon={busy ? Loader2 : LogIn} disabled={busy}>{busy ? "Đang đăng nhập…" : "Đăng nhập"}</Button>
        <p className="text-xs text-ink-3 text-center">Quên mật khẩu? Nhờ quản trị viên của trường cấp lại mật khẩu tạm.</p>
      </form>
    </div>
  );
}
