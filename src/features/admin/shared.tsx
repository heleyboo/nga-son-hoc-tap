"use client";
import { ChevronLeft, ChevronRight, ClipboardList, Gamepad2, Radio, Sparkles, Swords, Target, type LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { cx } from "@/features/arena/components/ui";
import { useToast } from "@/features/arena/components/Toast";
import { api } from "@/features/teacher/api";
import { gameBySlug } from "@/lib/modules";

export type Kind = "arena" | "practice" | "daily" | "assignment" | "live" | "game";
export type Role = "student" | "teacher" | "admin";

export const KINDS: { id: Kind; label: string; short: string; icon: LucideIcon }[] = [
  { id: "arena", label: "Đấu Trường — Thi đấu", short: "Thi đấu", icon: Swords },
  { id: "practice", label: "Đấu Trường — Luyện tập", short: "Luyện tập", icon: Target },
  { id: "daily", label: "Thử thách mỗi ngày", short: "Thử thách ngày", icon: Sparkles },
  { id: "assignment", label: "Bài giao", short: "Bài giao", icon: ClipboardList },
  { id: "live", label: "Lớp học trực tiếp", short: "Lớp trực tiếp", icon: Radio },
  { id: "game", label: "Trò chơi STEM", short: "Trò chơi", icon: Gamepad2 },
];
export const kindOf = (k: Kind) => KINDS.find((x) => x.id === k)!;

export const ROLE_LABEL: Record<Role, string> = { student: "Học sinh", teacher: "Giáo viên", admin: "Quản trị" };

export interface HistoryRow {
  kind: Kind; refId: number; userId: string | null; email: string | null;
  name: string; className: string | null; grade: number | null; detail: string | null;
  score: number | null; correct: number | null; total: number | null; durationSec: number | null; at: number;
}

/** Mô tả ngắn cho cột "Hoạt động" */
export function describe(r: HistoryRow): string {
  const d = r.detail ?? "";
  switch (r.kind) {
    case "arena": case "practice":
      return (d.startsWith("advanced") ? "Nâng cao" : "Cơ bản") + (d.endsWith(":retry") ? " · làm lại câu sai" : "");
    case "daily": return d === "unfinished" ? "Chưa làm xong" : d === "ranked" ? "Lượt tính điểm" : "Lượt không tính điểm";
    case "assignment": return d;
    case "live": return `Phòng ${d}`;
    case "game": return gameBySlug(d)?.title ?? d;
  }
}

/** Điểm hiển thị: bài giao lưu thang 10 × 100 */
export const scoreText = (r: HistoryRow) =>
  r.score === null ? "—" : r.kind === "assignment" ? `${(r.score / 100).toLocaleString("vi-VN")}/10` : r.score.toLocaleString("vi-VN");

export const durText = (s: number | null) => {
  if (s === null || s === undefined) return "—";
  if (s < 60) return `${s} giây`;
  const m = Math.floor(s / 60), r = s % 60;
  return m >= 60 ? `${Math.floor(m / 60)} giờ ${m % 60} phút` : r ? `${m} phút ${r} giây` : `${m} phút`;
};

export const field = "px-3 min-h-11 rounded-xl bg-white border-2 border-sky-100 focus:border-sky-brand outline-none font-semibold text-ink";

/** Tải JSON từ API quản trị; giữ dữ liệu cũ trong lúc tải lại để bảng không nhảy */
export function useAdminData<T>(url: string) {
  const toast = useToast();
  const [res, setRes] = useState<{ url: string; data: T } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ver, setVer] = useState(0);
  useEffect(() => {
    let alive = true;
    api<T>(url)
      .then((data) => { if (alive) { setRes({ url, data }); setErr(null); } })
      .catch((e: Error) => { if (alive) { setErr(e.message); toast(e.message, "info"); } });
    return () => { alive = false; };
  }, [url, ver, toast]);
  return { data: res?.data ?? null, loading: res?.url !== url && !err, err, reload: () => setVer((v) => v + 1) };
}

export function Pager({ page, total, pageSize, onPage }: { page: number; total: number; pageSize: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const btn = "grid place-items-center size-11 rounded-xl bg-white border border-sky-100 text-deep disabled:opacity-40 cursor-pointer disabled:cursor-default";
  return (
    <nav aria-label="Phân trang" className="flex items-center justify-center gap-3 p-3">
      <button className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Trang trước"><ChevronLeft className="size-5" aria-hidden /></button>
      <span className="font-bold text-ink-2 tabular-nums">Trang {page}/{pages}</span>
      <button className={btn} disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Trang sau"><ChevronRight className="size-5" aria-hidden /></button>
    </nav>
  );
}

/**
 * Biểu đồ cột một chuỗi (một trục, một màu). Mỗi cột có tooltip khi rê chuột/chạm,
 * nhãn trục X thưa dần theo số cột. Không dùng thư viện biểu đồ.
 */
export function BarChart({ bars, height = 180, label, tickEvery }: {
  bars: { key: string; axis: string; value: number; tip: ReactNode }[];
  height?: number; label: string; tickEvery?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...bars.map((b) => b.value));
  const nice = niceMax(max);
  const every = tickEvery ?? Math.max(1, Math.ceil(bars.length / 10));
  const gap = bars.length > 60 ? 1 : 2;
  return (
    <figure aria-label={label} className="select-none">
      <div className="flex gap-2">
        {/* trục Y: 0, giữa, đỉnh */}
        <div className="relative w-8 shrink-0 text-[11px] font-semibold text-ink-3 tabular-nums" style={{ height }} aria-hidden>
          {[nice, nice / 2, 0].map((v, i) => (
            <span key={i} className="absolute right-0 -translate-y-1/2" style={{ top: `${(i / 2) * 100}%` }}>{fmtShort(v)}</span>
          ))}
        </div>
        <div className="relative flex-1 min-w-0" style={{ height }} onMouseLeave={() => setHover(null)}>
          {[0, 0.5, 1].map((t) => <div key={t} className="absolute inset-x-0 border-t border-sky-100" style={{ top: `${t * 100}%` }} aria-hidden />)}
          <div className="absolute inset-0 flex items-end" style={{ gap }}>
            {bars.map((b, i) => (
              <button key={b.key} type="button" aria-label={`${b.axis}: ${b.value.toLocaleString("vi-VN")}`}
                onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} onClick={() => setHover(i)}
                className="relative flex-1 h-full flex items-end cursor-default outline-none group">
                <span className={cx("block w-full rounded-t-[4px] transition-colors", hover === i ? "bg-deep" : "bg-sky-brand/80")}
                  style={{ height: b.value ? `max(2px, ${(b.value / nice) * 100}%)` : 0 }} />
              </button>
            ))}
          </div>
          {hover !== null && bars[hover] && (
            // đặt cạnh cột đang trỏ (bên phải nếu cột ở nửa trái, ngược lại bên trái) để không che cột
            <div role="status" className="absolute z-20 top-1 pointer-events-none glass !bg-white/95 !rounded-xl px-3 py-2 text-sm shadow-lg min-w-36 whitespace-nowrap"
              style={hover < bars.length / 2
                ? { left: `calc(${((hover + 1) / bars.length) * 100}% + 8px)` }
                : { right: `calc(${(1 - hover / bars.length) * 100}% + 8px)` }}>
              {bars[hover].tip}
            </div>
          )}
        </div>
      </div>
      <div className="flex gap-2 mt-1" aria-hidden>
        <div className="w-8 shrink-0" />
        <div className="relative flex-1 h-4 text-[11px] font-semibold text-ink-3">
          {bars.map((b, i) => i % every === 0 && (
            <span key={b.key} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${((i + 0.5) / bars.length) * 100}%` }}>{b.axis}</span>
          ))}
        </div>
      </div>
    </figure>
  );
}

/** Thanh ngang (độ lớn) cho bảng xếp theo nhóm */
export function MeterRow({ label, value, max, sub, icon: Icon }: { label: ReactNode; value: number; max: number; sub?: ReactNode; icon?: LucideIcon }) {
  return (
    <li className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 py-1.5">
      <span className="flex items-center gap-2 font-semibold text-ink text-sm truncate">{Icon && <Icon className="size-4 shrink-0 text-deep" aria-hidden />}{label}</span>
      <span className="h-2.5 rounded-full bg-sky-100 overflow-hidden"><span className="block h-full rounded-full bg-sky-brand" style={{ width: `${max ? (value / max) * 100 : 0}%` }} /></span>
      <span className="text-right text-sm tabular-nums"><b className="text-ink">{value.toLocaleString("vi-VN")}</b>{sub && <span className="text-ink-3"> {sub}</span>}</span>
    </li>
  );
}

function niceMax(v: number) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 2 ? 2 : n <= 4 ? 4 : n <= 5 ? 5 : 10) * p;
}
const fmtShort = (v: number) => (v >= 10000 ? `${Math.round(v / 1000)}k` : v.toLocaleString("vi-VN"));
