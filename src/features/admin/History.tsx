"use client";
import { Download, Loader2, RotateCcw, Search, UserRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, cx } from "@/features/arena/components/ui";
import { useToast } from "@/features/arena/components/Toast";
import { api, csvEsc, downloadText, fmtDate } from "@/features/teacher/api";
import {
  KINDS, Pager, ROLE_LABEL, describe, durText, field, kindOf, scoreText, useAdminData,
  type HistoryRow, type Kind, type Role,
} from "./shared";

interface UserInfo {
  id: string; name: string; nickname: string | null; email: string; className: string | null; role: string; image: string | null;
  createdAt: number; effectiveRole: Role; plays: number; byKind: { kind: Kind; plays: number }[];
  firstAt: number | null; lastAt: number | null; activeDays: number; lastSeenMs: number | null;
}
interface HistoryData { total: number; items: HistoryRow[]; page: number; pageSize: number; user: UserInfo | null }

type Filter = { kind: string; grade: string; who: string; from: string; to: string; q: string };
const EMPTY: Filter = { kind: "", grade: "", who: "", from: "", to: "", q: "" };
const PAGE_SIZE = 50;

const qs = (f: Filter, extra: Record<string, string>) => {
  const p = new URLSearchParams(extra);
  for (const [k, v] of Object.entries(f)) if (v) p.set(k, v);
  return p.toString();
};

export function History({ userId, onUser, onClearUser }: { userId: string | null; onUser: (id: string) => void; onClearUser: () => void }) {
  const toast = useToast();
  const [f, setF] = useState<Filter>(EMPTY);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const base: Record<string, string> = userId ? { userId } : {};
  const { data, loading } = useAdminData<HistoryData>(`/api/admin/history?${qs(f, { ...base, page: String(page), pageSize: String(PAGE_SIZE) })}`);

  // gõ tìm kiếm: chờ 300ms rồi mới lọc
  useEffect(() => {
    const t = setTimeout(() => { setF((cur) => (cur.q === search ? cur : { ...cur, q: search })); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);
  // đổi người đang xem → về trang 1 (đặt lại trong lúc render, không cần effect)
  const [shownUser, setShownUser] = useState(userId);
  if (shownUser !== userId) { setShownUser(userId); setPage(1); }

  const set = (k: keyof Filter) => (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => { setF({ ...f, [k]: e.target.value }); setPage(1); };
  const filtered = Object.values(f).some(Boolean);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const r = await api<HistoryData>(`/api/admin/history?${qs(f, { ...base, page: "1", pageSize: "10000" })}`);
      const head = ["Thời gian", "Hoạt động", "Chi tiết", "Tên", "Lớp", "Email (tài khoản)", "Khối", "Câu đúng", "Tổng câu", "Điểm", "Thời lượng (giây)"];
      const lines = [head.map(csvEsc).join(",")];
      for (const x of r.items) {
        lines.push([fmtDate(x.at), kindOf(x.kind).label, describe(x), x.name, x.className, x.email ?? "Khách", x.grade,
          x.correct, x.total, scoreText(x), x.durationSec].map(csvEsc).join(","));
      }
      downloadText(`lich-su-tham-gia-${new Date().toISOString().slice(0, 10)}.csv`, "﻿" + lines.join("\r\n"));
      if (r.total > r.items.length) toast(`Đã xuất ${r.items.length.toLocaleString("vi-VN")}/${r.total.toLocaleString("vi-VN")} dòng mới nhất. Lọc theo ngày để xuất phần còn lại.`, "info");
    } catch (e) { toast((e as Error).message, "info"); }
    finally { setExporting(false); }
  };

  const u = data?.user;
  return (
    <section className="space-y-4">
      {userId && (
        <div className="glass p-4 sm:p-5">
          {!u ? (
            <div className="flex items-center gap-3">
              <p className="flex-1 font-semibold text-ink-2">{data ? "Không tìm thấy tài khoản." : "Đang tải…"}</p>
              <Button size="sm" variant="soft" icon={X} onClick={onClearUser}>Xem mọi người</Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-start gap-4">
              {u.image
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={u.image} alt="" referrerPolicy="no-referrer" className="size-14 rounded-2xl object-cover" />
                : <span className="grid place-items-center size-14 rounded-2xl btn-primary font-black text-xl"><UserRound className="size-7" aria-hidden /></span>}
              <div className="flex-1 min-w-[220px]">
                <h2 className="font-black text-ink text-lg">{u.name}{u.nickname && u.nickname !== u.name && <span className="ml-2 text-sm font-bold text-ink-3">“{u.nickname}”</span>}</h2>
                <p className="text-sm text-ink-2">{u.email}{u.className && ` · Lớp ${u.className}`} · {ROLE_LABEL[u.effectiveRole]}</p>
                <p className="mt-1 text-sm text-ink-3">
                  Tạo tài khoản {fmtDate(u.createdAt)} · {u.plays.toLocaleString("vi-VN")} lượt tham gia trong {u.activeDays} ngày
                  {u.lastAt && <> · lần gần nhất {fmtDate(u.lastAt)}</>}
                  {u.lastSeenMs && <> · đăng nhập gần nhất {fmtDate(u.lastSeenMs)}</>}
                </p>
                {u.byKind.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {u.byKind.map((k) => <span key={k.kind} className="pill !py-0.5 !text-xs">{kindOf(k.kind).short}: {k.plays}</span>)}
                  </div>
                )}
              </div>
              <Button size="sm" variant="soft" icon={X} onClick={onClearUser}>Xem mọi người</Button>
            </div>
          )}
        </div>
      )}

      <div className="glass p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative flex-1 min-w-[220px]">
            <span className="sr-only">Tìm người tham gia</span>
            <Search className="size-4.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm theo tên, lớp, email…" className={cx(field, "w-full pl-9")} />
          </label>
          <select aria-label="Hoạt động" value={f.kind} onChange={set("kind")} className={cx(field, "cursor-pointer")}>
            <option value="">Mọi hoạt động</option>{KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
          <select aria-label="Khối" value={f.grade} onChange={set("grade")} className={cx(field, "cursor-pointer")}>
            <option value="">Mọi khối</option>{[6, 7, 8, 9].map((g) => <option key={g} value={g}>Khối {g}</option>)}
          </select>
          {!userId && (
            <select aria-label="Loại người tham gia" value={f.who} onChange={set("who")} className={cx(field, "cursor-pointer")}>
              <option value="">Tài khoản + khách</option><option value="account">Chỉ tài khoản</option><option value="guest">Chỉ khách</option>
            </select>
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm font-semibold text-ink-2">Từ <input type="date" value={f.from} onChange={set("from")} className={field} /></label>
          <label className="flex items-center gap-2 text-sm font-semibold text-ink-2">đến <input type="date" value={f.to} onChange={set("to")} className={field} /></label>
          {filtered && <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => { setF(EMPTY); setSearch(""); setPage(1); }}>Bỏ lọc</Button>}
          <span className="ml-auto text-sm font-semibold text-ink-3">{data ? `${data.total.toLocaleString("vi-VN")} lượt` : ""}</span>
          <Button size="sm" variant="soft" icon={exporting ? Loader2 : Download} disabled={exporting || !data?.total} onClick={() => void exportCsv()}>Tải CSV</Button>
        </div>
      </div>

      <div className="glass p-2 sm:p-3 relative min-h-40">
        {loading && <div className="absolute inset-0 grid place-items-center bg-white/40 z-10 rounded-[inherit]"><Loader2 className="size-7 animate-spin text-sky-brand" aria-hidden /></div>}
        {data && data.items.length === 0 && <p className="p-6 text-center text-ink-3 font-semibold">Chưa có lượt tham gia nào phù hợp bộ lọc.</p>}
        {data && data.items.length > 0 && (
          <>
            {/* màn hẹp: mỗi lượt một thẻ */}
            <ul className="sm:hidden divide-y divide-sky-100">
              {data.items.map((r) => (
                <li key={rowKey(r)} className="px-2 py-3 flex gap-3">
                  <div className="flex-1 min-w-0">
                    <Activity r={r} />
                    {!userId && <div className="mt-1"><Person r={r} onUser={onUser} /></div>}
                    <p className="mt-1 text-xs text-ink-3 tabular-nums">{fmtDate(r.at)} · {durText(r.durationSec)}</p>
                  </div>
                  <Result r={r} />
                </li>
              ))}
            </ul>
            <table className="max-sm:hidden w-full text-sm text-left">
              <thead className="text-ink-3 text-xs uppercase">
                <tr>
                  <th className="px-3 py-2 font-extrabold">Thời gian</th>
                  {!userId && <th className="px-3 py-2 font-extrabold">Người tham gia</th>}
                  <th className="px-3 py-2 font-extrabold">Hoạt động</th>
                  <th className="px-3 py-2 font-extrabold text-right">Kết quả</th>
                  <th className="px-3 py-2 font-extrabold text-right">Thời lượng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100">
                {data.items.map((r) => (
                  <tr key={rowKey(r)} className="align-top">
                    <td className="px-3 py-2.5 whitespace-nowrap text-ink-2 tabular-nums">{fmtDate(r.at)}</td>
                    {!userId && <td className="px-3 py-2.5 min-w-40"><Person r={r} onUser={onUser} /></td>}
                    <td className="px-3 py-2.5 min-w-44"><Activity r={r} /></td>
                    <td className="px-3 py-2.5"><Result r={r} /></td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap text-ink-2">{durText(r.durationSec)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        {data && <Pager page={page} total={data.total} pageSize={PAGE_SIZE} onPage={setPage} />}
      </div>
    </section>
  );
}

const rowKey = (r: HistoryRow) => `${r.kind}-${r.refId}-${r.name}-${r.at}`;

function Person({ r, onUser }: { r: HistoryRow; onUser: (id: string) => void }) {
  return (
    <>
      <span className="block font-bold text-ink">{r.name}{r.className && <span className="ml-1.5 text-xs text-ink-3">{r.className}</span>}</span>
      {r.email && r.userId
        ? <button onClick={() => onUser(r.userId!)} title="Xem lịch sử của tài khoản này"
            className="text-xs text-deep hover:underline break-all text-left cursor-pointer">{r.email}</button>
        : <span className="text-xs text-ink-3">Khách</span>}
    </>
  );
}

function Activity({ r }: { r: HistoryRow }) {
  const K = kindOf(r.kind);
  return (
    <>
      <span className="inline-flex items-center gap-1.5 font-bold text-ink"><K.icon className="size-4 text-deep shrink-0" aria-hidden />{K.short}{r.grade !== null && <span className="text-xs font-semibold text-ink-3">· Khối {r.grade}</span>}</span>
      <span className="block text-xs text-ink-3">{describe(r)}</span>
    </>
  );
}

function Result({ r }: { r: HistoryRow }) {
  return (
    <span className="block text-right whitespace-nowrap tabular-nums">
      <span className="block font-black text-deep">{scoreText(r)}</span>
      {r.total !== null && r.correct !== null && <span className="text-xs text-ink-3">{r.correct}/{r.total} câu đúng</span>}
    </span>
  );
}
