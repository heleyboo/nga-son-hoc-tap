/**
 * Nghiệp vụ quản trị: thống kê số lượng người tham gia, lịch sử tham gia, quản lý tài khoản.
 * Mọi hàm ở đây giả định người gọi ĐÃ được kiểm tra quyền (xem requireAdmin).
 *
 * "Một lượt tham gia" gom từ 5 nguồn về cùng một dạng (xem PARTICIPATIONS):
 *   attempts (Đấu Trường thi đấu / luyện tập), daily_runs (thử thách ngày),
 *   assignment_submissions (bài giao), live_sessions.results (từng học sinh của lớp trực tiếp),
 *   game_plays (trò chơi STEM — chỉ tài khoản; khách lưu trên máy nên không có ở đây).
 * Mốc thời gian `at` tính bằng giây; ngày/giờ quy về giờ Việt Nam (UTC+7).
 */
import { eq, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { user } from "@/db/schema";
import { getSessionUser, isAdminEmail, isTeacherEmail, type SessionUser } from "./auth";
import { fail } from "./http";

/* ---------------- quyền ---------------- */
export async function requireAdmin(headers: Headers): Promise<{ user: SessionUser } | { error: Response }> {
  const u = await getSessionUser(headers);
  if (!u) return { error: fail(401, "Cần đăng nhập bằng tài khoản quản trị") };
  if (u.mustChangePassword) return { error: fail(403, "Cần đổi mật khẩu tạm trước khi tiếp tục") };
  if (!u.isAdmin) return { error: fail(403, "Tài khoản này chưa được cấp quyền quản trị") };
  return { user: u };
}

export const PARTICIPATION_KINDS = ["arena", "practice", "daily", "assignment", "live", "game"] as const;
export type ParticipationKind = (typeof PARTICIPATION_KINDS)[number];
export const ROLES = ["student", "teacher", "admin"] as const;
export type Role = (typeof ROLES)[number];

const TZ = 7 * 3600;
const DAY = 86400;

/** Mọi lượt tham gia, cùng một dạng cột */
const PARTICIPATIONS = sql.raw(`
  SELECT CASE WHEN a.mode = 'arena' THEN 'arena' ELSE 'practice' END AS kind, a.id AS ref_id, a.user_id,
         a.player_name AS name, a.class_name, a.grade,
         a.level || CASE WHEN a.is_retry = 1 THEN ':retry' ELSE '' END AS detail,
         a.score, a.correct_count AS correct, a.total_questions AS total, a.duration_sec, a.created_at AS at
  FROM attempts a
  UNION ALL
  SELECT 'daily', d.id, d.user_id, COALESCE(u.nickname, u.name, 'Khách'), u.class_name, d.grade,
         CASE WHEN d.finished_at IS NULL THEN 'unfinished' WHEN d.ranked = 1 THEN 'ranked' ELSE '' END,
         d.score, d.correct_count, COALESCE(json_array_length(ds.question_ids), 5),
         CASE WHEN d.finished_at IS NULL THEN NULL ELSE MAX(0, d.finished_at / 1000 - d.created_at) END, d.created_at
  FROM daily_runs d
  LEFT JOIN "user" u ON u.id = d.user_id
  LEFT JOIN daily_sets ds ON ds.date = d.date AND ds.grade = d.grade
  UNION ALL
  SELECT 'assignment', s.id, s.user_id, s.player_name, s.class_name, asg.grade, asg.title,
         s.score10_x100, s.correct_count, s.total_questions, s.duration_sec, s.created_at
  FROM assignment_submissions s JOIN assignments asg ON asg.id = s.assignment_id
  UNION ALL
  SELECT 'live', ls.id, NULL, json_extract(j.value, '$.name'), json_extract(j.value, '$.className'), ls.grade, ls.code,
         json_extract(j.value, '$.score'), json_extract(j.value, '$.correct'), ls.question_count,
         MAX(0, ls.ended_at - ls.started_at), ls.ended_at
  FROM live_sessions ls, json_each(ls.results) j
  UNION ALL
  SELECT 'game', g.id, g.user_id, COALESCE(u.nickname, u.name), u.class_name, NULL, g.game,
         g.score, g.correct, g.total, g.duration_sec, g.created_at
  FROM game_plays g LEFT JOIN "user" u ON u.id = g.user_id
`);

/** 0 giờ (giờ Việt Nam) của ngày cách hôm nay `daysAgo` ngày, tính bằng giây */
export function vnMidnight(daysAgo: number, nowSec = Math.floor(Date.now() / 1000)) {
  return Math.floor((nowSec + TZ) / DAY) * DAY - TZ - daysAgo * DAY;
}
const vnDate = (sec: number) => new Date((sec + TZ) * 1000).toISOString().slice(0, 10);

/* ---------------- thống kê ---------------- */
export function stats(days: number) {
  const db = getDb();
  const nowSec = Math.floor(Date.now() / 1000);
  const since = vnMidnight(days - 1, nowSec);
  const today = vnMidnight(0, nowSec);
  const P = sql`(${PARTICIPATIONS}) p`;
  const inRange = sql`p.at >= ${since}`;
  const dayExpr = sql`date(p.at + ${TZ}, 'unixepoch')`;

  const one = <T,>(q: SQL) => db.get<T>(q);

  const accounts = one<{ total: number; teachers: number; admins: number; created: number; createdToday: number }>(sql`
    SELECT COUNT(*) AS total,
           SUM(role = 'teacher') AS teachers, SUM(role = 'admin') AS admins,
           SUM(created_at >= ${since * 1000}) AS created, SUM(created_at >= ${today * 1000}) AS createdToday
    FROM "user"`);

  const totals = one<{ plays: number; accounts: number; guestPlays: number; playsToday: number; accountsToday: number }>(sql`
    SELECT COUNT(*) AS plays, COUNT(DISTINCT p.user_id) AS accounts, SUM(p.user_id IS NULL) AS guestPlays,
           SUM(p.at >= ${today}) AS playsToday,
           COUNT(DISTINCT CASE WHEN p.at >= ${today} THEN p.user_id END) AS accountsToday
    FROM ${P} WHERE ${inRange}`);

  const allTime = one<{ plays: number; accounts: number }>(sql`
    SELECT COUNT(*) AS plays, COUNT(DISTINCT p.user_id) AS accounts FROM ${P}`);

  const byKind = db.all<{ kind: ParticipationKind; plays: number; accounts: number; guestPlays: number }>(sql`
    SELECT p.kind, COUNT(*) AS plays, COUNT(DISTINCT p.user_id) AS accounts, SUM(p.user_id IS NULL) AS guestPlays
    FROM ${P} WHERE ${inRange} GROUP BY p.kind`);

  const dailyRows = db.all<{ day: string; kind: ParticipationKind; plays: number }>(sql`
    SELECT ${dayExpr} AS day, p.kind, COUNT(*) AS plays FROM ${P} WHERE ${inRange} GROUP BY day, p.kind`);
  const dailyAccounts = db.all<{ day: string; accounts: number }>(sql`
    SELECT ${dayExpr} AS day, COUNT(DISTINCT p.user_id) AS accounts FROM ${P} WHERE ${inRange} GROUP BY day`);
  const dailyNew = db.all<{ day: string; n: number }>(sql`
    SELECT date(created_at / 1000 + ${TZ}, 'unixepoch') AS day, COUNT(*) AS n FROM "user"
    WHERE created_at >= ${since * 1000} GROUP BY day`);

  // đủ mọi ngày trong kỳ, kể cả ngày không có ai
  const series = Array.from({ length: days }, (_, i) => {
    const day = vnDate(since + i * DAY);
    return { day, plays: 0, accounts: 0, newAccounts: 0, byKind: {} as Partial<Record<ParticipationKind, number>> };
  });
  const at = new Map(series.map((s) => [s.day, s]));
  for (const r of dailyRows) { const s = at.get(r.day); if (s) { s.plays += r.plays; s.byKind[r.kind] = r.plays; } }
  for (const r of dailyAccounts) { const s = at.get(r.day); if (s) s.accounts = r.accounts; }
  for (const r of dailyNew) { const s = at.get(r.day); if (s) s.newAccounts = r.n; }

  const byGrade = db.all<{ grade: number; plays: number; accounts: number }>(sql`
    SELECT p.grade, COUNT(*) AS plays, COUNT(DISTINCT p.user_id) AS accounts
    FROM ${P} WHERE ${inRange} AND p.grade IS NOT NULL GROUP BY p.grade ORDER BY p.grade`);

  const byHour = Array.from({ length: 24 }, (_, hour) => ({ hour, plays: 0 }));
  for (const r of db.all<{ hour: number; plays: number }>(sql`
    SELECT CAST(strftime('%H', p.at + ${TZ}, 'unixepoch') AS INTEGER) AS hour, COUNT(*) AS plays
    FROM ${P} WHERE ${inRange} GROUP BY hour`)) byHour[r.hour].plays = r.plays;

  const topClasses = db.all<{ className: string; plays: number; accounts: number }>(sql`
    SELECT UPPER(TRIM(p.class_name)) AS className, COUNT(*) AS plays, COUNT(DISTINCT p.user_id) AS accounts
    FROM ${P} WHERE ${inRange} AND TRIM(COALESCE(p.class_name, '')) <> ''
    GROUP BY className ORDER BY plays DESC LIMIT 10`);

  const topUsers = db.all<{ id: string; name: string; email: string; className: string | null; plays: number; lastAt: number }>(sql`
    SELECT u.id, COALESCE(u.nickname, u.name) AS name, u.email, u.class_name AS className,
           COUNT(*) AS plays, MAX(p.at) AS lastAt
    FROM ${P} JOIN "user" u ON u.id = p.user_id WHERE ${inRange}
    GROUP BY u.id ORDER BY plays DESC, lastAt DESC LIMIT 10`);

  return {
    days, since, generatedAt: nowSec,
    accounts: { total: accounts?.total ?? 0, teachers: accounts?.teachers ?? 0, admins: accounts?.admins ?? 0,
      created: accounts?.created ?? 0, createdToday: accounts?.createdToday ?? 0 },
    totals: { plays: totals?.plays ?? 0, accounts: totals?.accounts ?? 0, guestPlays: totals?.guestPlays ?? 0,
      playsToday: totals?.playsToday ?? 0, accountsToday: totals?.accountsToday ?? 0 },
    allTime: { plays: allTime?.plays ?? 0, accounts: allTime?.accounts ?? 0 },
    byKind: PARTICIPATION_KINDS.map((kind) => byKind.find((k) => k.kind === kind) ?? { kind, plays: 0, accounts: 0, guestPlays: 0 }),
    series, byGrade, byHour, topClasses, topUsers,
  };
}

/* ---------------- lịch sử tham gia ---------------- */
export interface HistoryFilter {
  kind?: ParticipationKind; grade?: number; userId?: string; who?: "account" | "guest";
  q?: string; from?: string; to?: string; page: number; pageSize: number;
}

/** "YYYY-MM-DD" (giờ Việt Nam) → giây */
const vnDayStart = (d: string) => Math.floor(Date.parse(`${d}T00:00:00+07:00`) / 1000);

function historyWhere(f: Omit<HistoryFilter, "page" | "pageSize">) {
  const c: SQL[] = [];
  if (f.kind) c.push(sql`p.kind = ${f.kind}`);
  if (f.grade) c.push(sql`p.grade = ${f.grade}`);
  if (f.userId) c.push(sql`p.user_id = ${f.userId}`);
  if (f.who === "account") c.push(sql`p.user_id IS NOT NULL`);
  if (f.who === "guest") c.push(sql`p.user_id IS NULL`);
  if (f.from) c.push(sql`p.at >= ${vnDayStart(f.from)}`);
  if (f.to) c.push(sql`p.at < ${vnDayStart(f.to) + DAY}`);
  if (f.q?.trim()) {
    const k = `%${f.q.trim()}%`;
    c.push(sql`(p.name LIKE ${k} OR p.class_name LIKE ${k} OR u.email LIKE ${k} OR u.name LIKE ${k})`);
  }
  return c.length ? sql`WHERE ${sql.join(c, sql` AND `)}` : sql``;
}

export interface HistoryRow {
  kind: ParticipationKind; refId: number; userId: string | null; email: string | null;
  name: string; className: string | null; grade: number | null; detail: string | null;
  score: number | null; correct: number | null; total: number | null; durationSec: number | null; at: number;
}

export function history(f: HistoryFilter) {
  const db = getDb();
  const from = sql`FROM (${PARTICIPATIONS}) p LEFT JOIN "user" u ON u.id = p.user_id ${historyWhere(f)}`;
  const total = db.get<{ n: number }>(sql`SELECT COUNT(*) AS n ${from}`)?.n ?? 0;
  const items = db.all<HistoryRow>(sql`
    SELECT p.kind, p.ref_id AS refId, p.user_id AS userId, u.email, COALESCE(p.name, 'Không tên') AS name,
           p.class_name AS className, p.grade, p.detail, p.score, p.correct, p.total,
           p.duration_sec AS durationSec, p.at
    ${from} ORDER BY p.at DESC, p.ref_id DESC LIMIT ${f.pageSize} OFFSET ${(f.page - 1) * f.pageSize}`);
  return { total, items, page: f.page, pageSize: f.pageSize };
}

/** Tóm tắt một tài khoản (đầu trang lịch sử khi lọc theo người) */
export function userSummary(id: string) {
  const db = getDb();
  const u = db.get<{ id: string; name: string; nickname: string | null; email: string; className: string | null; role: string; image: string | null; createdAt: number }>(sql`
    SELECT id, name, nickname, email, class_name AS className, role, image, created_at AS createdAt FROM "user" WHERE id = ${id}`);
  if (!u) return null;
  const byKind = db.all<{ kind: ParticipationKind; plays: number }>(sql`
    SELECT p.kind, COUNT(*) AS plays FROM (${PARTICIPATIONS}) p WHERE p.user_id = ${id} GROUP BY p.kind`);
  const span = db.get<{ first: number | null; last: number | null; activeDays: number }>(sql`
    SELECT MIN(p.at) AS first, MAX(p.at) AS last, COUNT(DISTINCT date(p.at + ${TZ}, 'unixepoch')) AS activeDays
    FROM (${PARTICIPATIONS}) p WHERE p.user_id = ${id}`);
  const lastSeen = db.get<{ t: number | null }>(sql`SELECT MAX(updated_at) AS t FROM session WHERE user_id = ${id}`)?.t ?? null;
  return {
    ...u, effectiveRole: effectiveRole(u.role, u.email),
    plays: byKind.reduce((a, k) => a + k.plays, 0), byKind,
    firstAt: span?.first ?? null, lastAt: span?.last ?? null, activeDays: span?.activeDays ?? 0,
    lastSeenMs: lastSeen,
  };
}

/* ---------------- tài khoản ---------------- */
/** Quyền thực tế: role trong DB cộng với quyền cấp qua biến môi trường */
export function effectiveRole(role: string, email: string): Role {
  if (role === "admin" || isAdminEmail(email)) return "admin";
  if (role === "teacher" || isTeacherEmail(email)) return "teacher";
  return "student";
}

export interface UserFilter {
  q?: string; role?: Role; sort: "recent" | "created" | "plays" | "name"; page: number; pageSize: number;
}

export function listUsers(f: UserFilter) {
  const db = getDb();
  const c: SQL[] = [];
  if (f.q?.trim()) {
    const k = `%${f.q.trim()}%`;
    c.push(sql`(u.name LIKE ${k} OR u.nickname LIKE ${k} OR u.email LIKE ${k} OR u.class_name LIKE ${k})`);
  }
  // lọc role theo DB; quyền cấp qua biến môi trường được đánh dấu riêng ở giao diện
  if (f.role) c.push(sql`u.role = ${f.role}`);
  const where = c.length ? sql`WHERE ${sql.join(c, sql` AND `)}` : sql``;
  const order = {
    recent: sql`COALESCE(MAX(st.lastAt * 1000, COALESCE(ss.lastSeen, 0)), ss.lastSeen, u.created_at) DESC`,
    created: sql`u.created_at DESC`,
    plays: sql`COALESCE(st.plays, 0) DESC, u.created_at DESC`,
    name: sql`COALESCE(u.nickname, u.name) COLLATE NOCASE ASC`,
  }[f.sort];

  const total = db.get<{ n: number }>(sql`SELECT COUNT(*) AS n FROM "user" u ${where}`)?.n ?? 0;
  const rows = db.all<{
    id: string; name: string; nickname: string | null; email: string; className: string | null; role: string;
    image: string | null; createdAt: number; plays: number; lastAt: number | null; lastSeenMs: number | null;
    mustChangePassword: number; hasPassword: number;
  }>(sql`
    SELECT u.id, u.name, u.nickname, u.email, u.class_name AS className, u.role, u.image, u.created_at AS createdAt,
           COALESCE(st.plays, 0) AS plays, st.lastAt, ss.lastSeen AS lastSeenMs,
           u.must_change_password AS mustChangePassword,
           EXISTS (SELECT 1 FROM account a WHERE a.user_id = u.id AND a.provider_id = 'credential' AND a.password IS NOT NULL) AS hasPassword
    FROM "user" u
    LEFT JOIN (SELECT p.user_id, COUNT(*) AS plays, MAX(p.at) AS lastAt FROM (${PARTICIPATIONS}) p
               WHERE p.user_id IS NOT NULL GROUP BY p.user_id) st ON st.user_id = u.id
    LEFT JOIN (SELECT user_id, MAX(updated_at) AS lastSeen FROM session GROUP BY user_id) ss ON ss.user_id = u.id
    ${where} ORDER BY ${order} LIMIT ${f.pageSize} OFFSET ${(f.page - 1) * f.pageSize}`);
  return {
    total, page: f.page, pageSize: f.pageSize,
    items: rows.map((r) => ({
      ...r,
      mustChangePassword: !!r.mustChangePassword,
      hasPassword: !!r.hasPassword,
      effectiveRole: effectiveRole(r.role, r.email),
      /** quyền đến từ ADMIN_EMAILS / TEACHER_EMAILS — đổi role trong DB không gỡ được */
      envRole: isAdminEmail(r.email) ? "admin" : isTeacherEmail(r.email) ? "teacher" : null,
    })),
  };
}

export class AdminError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function setUserRole(actor: SessionUser, id: string, role: Role) {
  if (actor.id === id) throw new AdminError(409, "Không thể tự đổi quyền của chính mình");
  // quyền được đọc lại từ DB ở mỗi request (getSessionInfo) → có hiệu lực ngay
  const r = getDb().update(user).set({ role }).where(eq(user.id, id)).run();
  if (!r.changes) throw new AdminError(404, "Không tìm thấy tài khoản");
}
