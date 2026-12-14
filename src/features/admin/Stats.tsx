"use client";
import { Activity, CalendarDays, Loader2, UserPlus, UserRound, Users, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { cx } from "@/features/arena/components/ui";
import { fmtDate } from "@/features/teacher/api";
import { BarChart, KINDS, MeterRow, kindOf, useAdminData, type Kind } from "./shared";

interface StatsData {
  days: number; since: number;
  accounts: { total: number; teachers: number; admins: number; created: number; createdToday: number };
  totals: { plays: number; accounts: number; guestPlays: number; playsToday: number; accountsToday: number };
  allTime: { plays: number; accounts: number };
  byKind: { kind: Kind; plays: number; accounts: number; guestPlays: number }[];
  series: { day: string; plays: number; accounts: number; newAccounts: number; byKind: Partial<Record<Kind, number>> }[];
  byGrade: { grade: number; plays: number; accounts: number }[];
  byHour: { hour: number; plays: number }[];
  topClasses: { className: string; plays: number; accounts: number }[];
  topUsers: { id: string; name: string; email: string; className: string | null; plays: number; lastAt: number }[];
}

const PERIODS = [
  { days: 7, label: "7 ngày" }, { days: 30, label: "30 ngày" }, { days: 90, label: "90 ngày" }, { days: 365, label: "1 năm" },
];

const n = (v: number) => v.toLocaleString("vi-VN");
const dm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

export function Stats({ onUser }: { onUser: (id: string) => void }) {
  const [days, setDays] = useState(30);
  const { data: d, loading, err } = useAdminData<StatsData>(`/api/admin/stats?days=${days}`);
  const [metric, setMetric] = useState<"plays" | "accounts" | "newAccounts">("plays");

  if (err && !d) return <p role="alert" className="glass p-5 font-bold text-bad">{err}</p>;
  if (!d) return <div className="py-16 grid place-items-center"><Loader2 className="size-7 animate-spin text-sky-brand" aria-hidden /></div>;

  // 1 năm: gộp theo tuần cho dễ đọc
  const buckets = days > 90 ? groupWeeks(d.series) : d.series.map((s) => ({ ...s, label: dm(s.day), range: dm(s.day) }));
  const metricLabel = { plays: "Lượt tham gia", accounts: "Tài khoản hoạt động", newAccounts: "Tài khoản mới" }[metric];

  const tiles: { label: string; value: number; sub: string; icon: LucideIcon; tint: string }[] = [
    { label: "Tổng tài khoản", value: d.accounts.total, sub: `${n(d.accounts.teachers)} giáo viên · ${n(d.accounts.admins)} quản trị`, icon: Users, tint: "#7c3aed" },
    { label: `Tài khoản mới (${PERIODS.find((p) => p.days === days)?.label})`, value: d.accounts.created, sub: `hôm nay +${n(d.accounts.createdToday)}`, icon: UserPlus, tint: "#0891b2" },
    { label: "Tài khoản tham gia trong kỳ", value: d.totals.accounts, sub: `hôm nay ${n(d.totals.accountsToday)}`, icon: UserRound, tint: "#059669" },
    { label: "Lượt tham gia trong kỳ", value: d.totals.plays, sub: `hôm nay ${n(d.totals.playsToday)} · khách ${n(d.totals.guestPlays)}`, icon: Activity, tint: "#0284c7" },
  ];
  const kindMax = Math.max(1, ...d.byKind.map((k) => k.plays));
  const gradeMax = Math.max(1, ...d.byGrade.map((g) => g.plays));

  return (
    <div className={cx("space-y-5 transition-opacity", loading && "opacity-60")}>
      <div className="glass p-4 sm:p-5 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[220px]">
          <h2 className="font-black text-ink text-lg">Thống kê người tham gia</h2>
          <p className="text-sm text-ink-2">Từ {new Date(d.since * 1000).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} đến nay · mọi lúc: {n(d.allTime.plays)} lượt, {n(d.allTime.accounts)} tài khoản đã tham gia.</p>
        </div>
        <div role="group" aria-label="Kỳ thống kê" className="flex gap-1 p-1 rounded-2xl bg-white/70 border border-sky-100">
          {PERIODS.map((p) => (
            <button key={p.days} onClick={() => setDays(p.days)} aria-pressed={days === p.days}
              className={cx("min-h-10 px-3 rounded-xl font-bold text-sm whitespace-nowrap cursor-pointer", days === p.days ? "btn-primary" : "text-ink-2 hover:bg-white")}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tiles.map((t) => {
          const Icon = t.icon;
          return (
            <div key={t.label} className="glass !rounded-2xl p-4 flex items-start gap-3">
              <span className="grid place-items-center size-10 rounded-2xl shrink-0" style={{ background: `${t.tint}1a`, color: t.tint }}><Icon className="size-5" aria-hidden /></span>
              <span className="min-w-0">
                <span className="block font-black text-2xl text-ink tabular-nums">{n(t.value)}</span>
                <span className="block text-sm font-semibold text-ink-2 leading-tight">{t.label}</span>
                <span className="block mt-0.5 text-xs font-semibold text-ink-3">{t.sub}</span>
              </span>
            </div>
          );
        })}
      </div>

      <section className="glass p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <h3 className="flex-1 min-w-[200px] font-black text-ink text-lg flex items-center gap-2">
            <CalendarDays className="size-5 text-deep" aria-hidden /> {metricLabel} {days > 90 ? "mỗi tuần" : "mỗi ngày"}
          </h3>
          <div role="group" aria-label="Chỉ số" className="flex flex-wrap gap-1">
            {(["plays", "accounts", "newAccounts"] as const).map((m) => (
              <button key={m} onClick={() => setMetric(m)} aria-pressed={metric === m}
                className={cx("min-h-10 px-3 rounded-xl font-bold text-sm border cursor-pointer", metric === m ? "bg-white text-deep border-sky-200" : "text-ink-2 border-transparent hover:bg-white/70")}>
                {{ plays: "Lượt tham gia", accounts: "Tài khoản hoạt động", newAccounts: "Tài khoản mới" }[m]}
              </button>
            ))}
          </div>
        </div>
        <BarChart label={`${metricLabel} theo thời gian`} bars={buckets.map((b) => ({
          key: b.day, axis: b.label, value: b[metric],
          tip: (
            <>
              <p className="font-black text-ink">{b.range}</p>
              <p className="text-ink-2"><b className="text-ink tabular-nums">{n(b.plays)}</b> lượt · <b className="text-ink tabular-nums">{n(b.accounts)}</b> tài khoản{b.newAccounts ? ` · +${n(b.newAccounts)} mới` : ""}</p>
              {metric === "plays" && b.plays > 0 && (
                <ul className="mt-1 text-xs text-ink-2">
                  {KINDS.filter((k) => b.byKind[k.id]).map((k) => <li key={k.id}>{k.short}: <b className="text-ink">{n(b.byKind[k.id]!)}</b></li>)}
                </ul>
              )}
            </>
          ),
        }))} />
        {metric === "accounts" && days > 90 && <p className="mt-2 text-xs text-ink-3">Mỗi tuần cộng số tài khoản hoạt động của từng ngày (một người chơi 3 ngày được tính 3).</p>}
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-semibold text-deep">Xem số liệu dạng bảng</summary>
          <div className="mt-2 max-h-72 overflow-auto rounded-xl border border-sky-100 bg-white/70">
            <table className="w-full text-left tabular-nums">
              <thead className="sticky top-0 bg-sky-50 text-ink-2"><tr><th className="px-3 py-2">{days > 90 ? "Tuần" : "Ngày"}</th><th className="px-3 py-2 text-right">Lượt tham gia</th><th className="px-3 py-2 text-right">Tài khoản hoạt động</th><th className="px-3 py-2 text-right">Tài khoản mới</th></tr></thead>
              <tbody className="divide-y divide-sky-100">
                {[...buckets].reverse().map((b) => (
                  <tr key={b.day}><td className="px-3 py-1.5">{b.range}</td><td className="px-3 py-1.5 text-right">{n(b.plays)}</td><td className="px-3 py-1.5 text-right">{n(b.accounts)}</td><td className="px-3 py-1.5 text-right">{n(b.newAccounts)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <div className="grid lg:grid-cols-2 gap-5">
        <section className="glass p-5 sm:p-6">
          <h3 className="font-black text-ink text-lg">Theo hoạt động</h3>
          <p className="text-sm text-ink-3">Số lượt và số tài khoản khác nhau đã tham gia trong kỳ.</p>
          <ul className="mt-3">
            {d.byKind.map((k) => (
              <MeterRow key={k.kind} icon={kindOf(k.kind).icon} label={kindOf(k.kind).short} value={k.plays} max={kindMax}
                sub={`· ${n(k.accounts)} TK${k.guestPlays ? ` · ${n(k.guestPlays)} khách` : ""}`} />
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink-3">Trò chơi STEM chỉ ghi nhận tài khoản đã đăng nhập. Lớp trực tiếp không cần đăng nhập nên tính là khách.</p>
        </section>

        <section className="glass p-5 sm:p-6">
          <h3 className="font-black text-ink text-lg">Theo khối</h3>
          <p className="text-sm text-ink-3">Không gồm trò chơi STEM (không gắn khối).</p>
          {d.byGrade.length === 0 ? <p className="mt-4 text-ink-3">Chưa có dữ liệu.</p> : (
            <ul className="mt-3">
              {d.byGrade.map((g) => <MeterRow key={g.grade} label={`Khối ${g.grade}`} value={g.plays} max={gradeMax} sub={`· ${n(g.accounts)} TK`} />)}
            </ul>
          )}
          <h3 className="mt-5 font-black text-ink text-lg">Giờ trong ngày</h3>
          <p className="text-sm text-ink-3 mb-3">Lượt tham gia theo giờ (giờ Việt Nam).</p>
          <BarChart label="Lượt tham gia theo giờ trong ngày" height={110} tickEvery={3}
            bars={d.byHour.map((h) => ({ key: String(h.hour), axis: `${h.hour}h`, value: h.plays,
              tip: <><p className="font-black text-ink">{h.hour}:00 – {h.hour}:59</p><p className="text-ink-2"><b className="text-ink">{n(h.plays)}</b> lượt</p></> }))} />
        </section>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <section className="glass p-5 sm:p-6">
          <h3 className="font-black text-ink text-lg">Lớp tham gia nhiều nhất</h3>
          {d.topClasses.length === 0 ? <p className="mt-4 text-ink-3">Chưa có lượt nào ghi lớp.</p> : (
            <ol className="mt-3">
              {d.topClasses.map((c) => <MeterRow key={c.className} label={`Lớp ${c.className}`} value={c.plays} max={d.topClasses[0].plays} sub={`· ${n(c.accounts)} TK`} />)}
            </ol>
          )}
        </section>
        <section className="glass p-5 sm:p-6">
          <h3 className="font-black text-ink text-lg">Tài khoản tích cực nhất</h3>
          {d.topUsers.length === 0 ? <p className="mt-4 text-ink-3">Chưa có tài khoản nào tham gia trong kỳ.</p> : (
            <ol className="mt-3 divide-y divide-sky-100">
              {d.topUsers.map((u, i) => (
                <li key={u.id}>
                  <button onClick={() => onUser(u.id)} className="w-full flex items-center gap-3 py-2 text-left hover:bg-white/60 rounded-xl px-1 cursor-pointer">
                    <span className="w-6 text-center font-black text-ink-3">{i + 1}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-bold text-ink truncate">{u.name}{u.className && <span className="ml-1.5 text-xs text-ink-3">{u.className}</span>}</span>
                      <span className="block text-xs text-ink-3 truncate">{u.email} · gần nhất {fmtDate(u.lastAt)}</span>
                    </span>
                    <span className="font-black text-deep tabular-nums">{n(u.plays)}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

function groupWeeks(series: StatsData["series"]) {
  const out: (StatsData["series"][number] & { label: string; range: string })[] = [];
  for (let i = 0; i < series.length; i += 7) {
    const chunk = series.slice(i, i + 7);
    const byKind: Partial<Record<Kind, number>> = {};
    for (const s of chunk) for (const [k, v] of Object.entries(s.byKind) as [Kind, number][]) byKind[k] = (byKind[k] ?? 0) + v;
    out.push({
      day: chunk[0].day, label: dm(chunk[0].day), range: `${dm(chunk[0].day)} – ${dm(chunk[chunk.length - 1].day)}`,
      plays: chunk.reduce((a, s) => a + s.plays, 0), accounts: chunk.reduce((a, s) => a + s.accounts, 0),
      newAccounts: chunk.reduce((a, s) => a + s.newAccounts, 0), byKind,
    });
  }
  return out;
}
