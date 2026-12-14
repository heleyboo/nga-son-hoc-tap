"use client";
import { History as HistoryIcon, KeyRound, Loader2, Search, ShieldCheck, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Modal, cx } from "@/features/arena/components/ui";
import { useToast } from "@/features/arena/components/Toast";
import { useSession } from "@/features/arena/lib/session";
import { api, fmtDate } from "@/features/teacher/api";
import { CredentialModal, NewTeacherModal, type Credential } from "./AccountForms";
import { Pager, ROLE_LABEL, field, useAdminData, type Role } from "./shared";

interface UserRow {
  id: string; name: string; nickname: string | null; email: string; className: string | null; role: string; image: string | null;
  createdAt: number; plays: number; lastAt: number | null; lastSeenMs: number | null;
  effectiveRole: Role; envRole: Role | null; hasPassword: boolean; mustChangePassword: boolean;
}
interface UsersData { total: number; items: UserRow[]; page: number; pageSize: number }

const PAGE_SIZE = 30;
const ROLE_TONE: Record<Role, string> = {
  student: "!bg-slate-100 !text-slate-700", teacher: "!bg-sky-50 !text-deep", admin: "!bg-violet-50 !text-violet-700",
};

export function Users({ onUser }: { onUser: (id: string) => void }) {
  const toast = useToast();
  const { me } = useSession();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [sort, setSort] = useState("recent");
  const [page, setPage] = useState(1);
  const [saving, setSaving] = useState<string | null>(null);
  const [pendingAdmin, setPendingAdmin] = useState<UserRow | null>(null);
  const [pendingReset, setPendingReset] = useState<UserRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [cred, setCred] = useState<Credential | null>(null);
  const params = new URLSearchParams({ sort, page: String(page), pageSize: String(PAGE_SIZE) });
  if (q) params.set("q", q);
  if (role) params.set("role", role);
  const { data, loading, reload } = useAdminData<UsersData>(`/api/admin/users?${params}`);

  useEffect(() => {
    const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const changeRole = async (u: UserRow, next: Role, confirmed = false) => {
    if (next === u.role) return;
    // cấp quyền quản trị phải xác nhận lại
    if (next === "admin" && !confirmed) { setPendingAdmin(u); return; }
    setSaving(u.id);
    try {
      await api(`/api/admin/users/${encodeURIComponent(u.id)}`, { method: "PATCH", body: { role: next } });
      toast(`Đã đổi quyền của ${u.name} thành ${ROLE_LABEL[next]}.`, "ok");
      reload();
    } catch (e) { toast((e as Error).message, "info"); }
    finally { setSaving(null); }
  };

  const resetPw = async (u: UserRow) => {
    setSaving(u.id);
    try {
      const r = await api<{ email: string; password: string }>(`/api/admin/users/${encodeURIComponent(u.id)}/password`, { body: {} });
      setCred({ ...r, name: u.name, kind: "reset" });
      reload();
    } catch (e) { toast((e as Error).message, "info"); }
    finally { setSaving(null); }
  };

  return (
    <section className="space-y-4">
      <div className="glass p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative flex-1 min-w-[220px]">
            <span className="sr-only">Tìm tài khoản</span>
            <Search className="size-4.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm theo tên, email, lớp…" className={cx(field, "w-full pl-9")} />
          </label>
          <select aria-label="Quyền" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} className={cx(field, "cursor-pointer")}>
            <option value="">Mọi quyền</option>{(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
          <select aria-label="Sắp xếp" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} className={cx(field, "cursor-pointer")}>
            <option value="recent">Hoạt động gần nhất</option><option value="plays">Tham gia nhiều nhất</option>
            <option value="created">Mới tạo</option><option value="name">Tên A → Z</option>
          </select>
          <span className="ml-auto text-sm font-semibold text-ink-3">{data ? `${data.total.toLocaleString("vi-VN")} tài khoản` : ""}</span>
          <Button size="sm" icon={UserPlus} onClick={() => setCreating(true)}>Thêm giáo viên</Button>
        </div>
        <p className="mt-2 text-xs text-ink-3">
          Bộ lọc quyền dựa trên quyền lưu trong cơ sở dữ liệu. Email trong <code>ADMIN_EMAILS</code> / <code>TEACHER_EMAILS</code> luôn có quyền tương ứng (ghi “theo cấu hình”), đổi ở đây không gỡ được.
        </p>
      </div>

      <div className="glass p-2 sm:p-3 relative min-h-40">
        {loading && <div className="absolute inset-0 grid place-items-center bg-white/40 z-10 rounded-[inherit]"><Loader2 className="size-7 animate-spin text-sky-brand" aria-hidden /></div>}
        {data && data.items.length === 0 && <p className="p-6 text-center text-ink-3 font-semibold">Không có tài khoản phù hợp.</p>}
        <ul className="divide-y divide-sky-100">
          {data?.items.map((u) => {
            const self = u.id === me?.id;
            return (
              <li key={u.id} className="p-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto] items-center">
                <div className="flex items-center gap-3 min-w-0">
                  {u.image
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={u.image} alt="" referrerPolicy="no-referrer" className="size-10 rounded-xl object-cover shrink-0" />
                    : <span className="grid place-items-center size-10 rounded-xl btn-primary font-black shrink-0">{u.name.charAt(0).toUpperCase()}</span>}
                  <div className="min-w-0">
                    <p className="font-bold text-ink truncate">
                      {u.name}{u.className && <span className="ml-1.5 text-xs text-ink-3">Lớp {u.className}</span>}
                      {self && <span className="ml-1.5 pill !py-0 !text-[11px]">Bạn</span>}
                    </p>
                    <p className="flex flex-wrap gap-1 my-0.5">
                      <span className="pill !py-0 !text-[11px] !bg-white !text-ink-2 border border-sky-100">{u.hasPassword ? "Đăng nhập bằng mật khẩu" : "Google"}</span>
                      {u.mustChangePassword && <span className="pill !py-0 !text-[11px] !bg-amber-50 !text-amber-800">Chưa đổi mật khẩu tạm</span>}
                    </p>
                    <p className="text-xs text-ink-3 truncate">{u.email}</p>
                    <p className="text-xs text-ink-3">
                      Tạo {fmtDate(u.createdAt)} · <b className="text-ink-2">{u.plays.toLocaleString("vi-VN")}</b> lượt
                      {u.lastAt ? <> · chơi gần nhất {fmtDate(u.lastAt)}</> : u.lastSeenMs ? <> · đăng nhập {fmtDate(u.lastSeenMs)}</> : null}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="sr-only" htmlFor={`role-${u.id}`}>Quyền của {u.name}</label>
                  <select id={`role-${u.id}`} value={(["student", "teacher", "admin"] as string[]).includes(u.role) ? u.role : "student"}
                    disabled={self || saving === u.id} onChange={(e) => void changeRole(u, e.target.value as Role)}
                    title={self ? "Không thể tự đổi quyền của chính mình" : undefined}
                    className={cx(field, "cursor-pointer min-h-10 text-sm disabled:opacity-60 disabled:cursor-default")}>
                    {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                  </select>
                  {u.envRole && <span className={cx("pill !py-0.5 !text-xs whitespace-nowrap", ROLE_TONE[u.envRole])}>{ROLE_LABEL[u.envRole]} theo cấu hình</span>}
                </div>
                <div className="flex flex-wrap gap-1.5 md:justify-end">
                  {u.hasPassword && !self && (
                    <Button size="sm" variant="ghost" icon={KeyRound} disabled={saving === u.id} onClick={() => setPendingReset(u)}>Cấp lại mật khẩu</Button>
                  )}
                  <Button size="sm" variant="soft" icon={HistoryIcon} onClick={() => onUser(u.id)}>Lịch sử</Button>
                </div>
              </li>
            );
          })}
        </ul>
        {data && <Pager page={page} total={data.total} pageSize={PAGE_SIZE} onPage={setPage} />}
      </div>

      <Modal open={!!pendingAdmin} onClose={() => setPendingAdmin(null)} title="Cấp quyền quản trị?">
        {pendingAdmin && (
          <div>
            <p className="text-ink-2">
              <b className="text-ink">{pendingAdmin.name}</b> ({pendingAdmin.email}) sẽ xem được email, lịch sử tham gia của mọi người và đổi quyền các tài khoản khác.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setPendingAdmin(null)}>Huỷ</Button>
              <Button icon={ShieldCheck} onClick={() => { const u = pendingAdmin; setPendingAdmin(null); void changeRole(u, "admin", true); }}>Cấp quyền quản trị</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!pendingReset} onClose={() => setPendingReset(null)} title="Cấp lại mật khẩu?">
        {pendingReset && (
          <div>
            <p className="text-ink-2">
              Tạo mật khẩu tạm mới cho <b className="text-ink">{pendingReset.name}</b> ({pendingReset.email}). Mật khẩu cũ không dùng được nữa, mọi thiết bị đang đăng nhập bị đăng xuất, và lần đăng nhập tới phải đặt mật khẩu mới.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setPendingReset(null)}>Huỷ</Button>
              <Button icon={KeyRound} onClick={() => { const u = pendingReset; setPendingReset(null); void resetPw(u); }}>Cấp mật khẩu tạm</Button>
            </div>
          </div>
        )}
      </Modal>

      <NewTeacherModal open={creating} onClose={() => setCreating(false)} onCreated={(c) => { setCred(c); reload(); }} />
      <CredentialModal cred={cred} onClose={() => setCred(null)} />
    </section>
  );
}

