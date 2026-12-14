"use client";
import { BarChart3, GraduationCap, History as HistoryIcon, Loader2, ShieldAlert, Users as UsersIcon, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { GoogleButton } from "@/features/arena/components/GoogleButton";
import { TopBar } from "@/features/arena/components/TopBar";
import { cx } from "@/features/arena/components/ui";
import { useSession } from "@/features/arena/lib/session";
import { setUrlParam, useUrlParam } from "@/features/live/shared";
import { History } from "./History";
import { Stats } from "./Stats";
import { Users } from "./Users";

const TABS: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "thong-ke", label: "Thống kê", icon: BarChart3 },
  { id: "lich-su", label: "Lịch sử tham gia", icon: HistoryIcon },
  { id: "tai-khoan", label: "Tài khoản", icon: UsersIcon },
];

/** Trang quản trị (/quan-tri): thống kê người tham gia, lịch sử tham gia, phân quyền. Quyền được kiểm tra lại ở mọi API. */
export function AdminApp() {
  const { me, ready, googleEnabled, signIn } = useSession();
  const tab = useUrlParam("tab") ?? "thong-ke";
  const userId = useUrlParam("nguoi");

  const goTab = (t: string) => { setUrlParam("nguoi", null); setUrlParam("tab", t); };
  const openUser = (id: string) => { setUrlParam("tab", "lich-su"); setUrlParam("nguoi", id); window.scrollTo({ top: 0 }); };

  return (
    <>
      <TopBar brand={{ title: "QUẢN TRỊ", subtitle: "Web Học Tập THCS Nga Sơn", href: "/" }} />
      <main className="container-arena pb-10">
        {!ready ? (
          <div className="py-24 grid place-items-center"><Loader2 className="size-8 animate-spin text-sky-brand" aria-hidden /></div>
        ) : !me?.isAdmin ? (
          <div className="glass max-w-lg mx-auto mt-10 p-7 text-center">
            <ShieldAlert className="size-12 mx-auto text-amber-600" aria-hidden />
            <h1 className="mt-3 font-black text-2xl text-ink">Khu vực dành cho quản trị viên</h1>
            {!me ? (<>
              <p className="mt-2 text-ink-2">Đăng nhập bằng tài khoản Google đã được cấp quyền quản trị.</p>
              {googleEnabled
                ? <GoogleButton className="mt-5" onClick={() => void signIn()} />
                : <p className="mt-4 text-sm text-ink-3">Máy chủ chưa cấu hình đăng nhập Google.</p>}
            </>) : (
              <p className="mt-2 text-ink-2">
                Tài khoản <b>{me.name}</b> chưa có quyền quản trị. Thêm email vào <code className="text-sm">ADMIN_EMAILS</code> trong cấu hình máy chủ, hoặc nhờ một quản trị viên cấp quyền.
              </p>
            )}
            <Link href="/" className="mt-5 inline-block text-sm font-semibold text-ink-3 hover:text-deep">Về trang chủ</Link>
          </div>
        ) : (
          <>
            <nav aria-label="Mục quản trị" className="mt-1 mb-5 flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
              {TABS.map((t) => {
                const Icon = t.icon;
                const on = tab === t.id;
                return (
                  <button key={t.id} onClick={() => goTab(t.id)} aria-current={on ? "page" : undefined}
                    className={cx("inline-flex items-center gap-2 min-h-11 px-4 rounded-2xl font-bold whitespace-nowrap transition cursor-pointer",
                      on ? "bg-white text-deep shadow-[0_10px_24px_-14px_rgba(2,132,199,.6)] border border-sky-200" : "text-ink-2 hover:bg-white/70")}>
                    <Icon className="size-4.5" aria-hidden /> {t.label}
                  </button>
                );
              })}
              <Link href="/giao-vien" className="ml-auto inline-flex items-center gap-2 min-h-11 px-4 rounded-2xl font-bold whitespace-nowrap text-ink-2 hover:bg-white/70">
                <GraduationCap className="size-4.5" aria-hidden /> Trang giáo viên
              </Link>
            </nav>
            {tab === "thong-ke" && <Stats onUser={openUser} />}
            {tab === "lich-su" && <History userId={userId} onUser={openUser} onClearUser={() => setUrlParam("nguoi", null)} />}
            {tab === "tai-khoan" && <Users onUser={openUser} />}
          </>
        )}
      </main>
    </>
  );
}
