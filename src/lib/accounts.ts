/**
 * Tài khoản đăng nhập bằng email + mật khẩu (quản trị viên, giáo viên).
 * Không cho tự đăng ký: tài khoản chỉ được tạo ở đây (tài khoản quản trị mặc định lúc khởi động,
 * hoặc quản trị viên tạo giáo viên). Mật khẩu do hệ thống cấp luôn là mật khẩu tạm
 * (must_change_password = 1) → người dùng phải đổi ở /doi-mat-khau trước khi làm việc khác.
 *
 * Băm mật khẩu bằng hàm của better-auth để đăng nhập (POST /api/auth/sign-in/email) kiểm tra được.
 */
import { randomInt } from "node:crypto";
import { generateId } from "better-auth";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, eq, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { account, session, user } from "@/db/schema";

export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 128;
const CREDENTIAL = "credential";

export class AccountError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Mật khẩu tạm dễ đọc, dễ gõ: bỏ các ký tự dễ nhầm (0/O, 1/l/I) */
export function generatePassword(length = 12) {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let p = "";
  for (let i = 0; i < length; i++) p += chars[randomInt(chars.length)];
  return p;
}

const normEmail = (e: string) => e.trim().toLowerCase();

function credentialOf(userId: string) {
  return getDb().select().from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, CREDENTIAL))).get();
}

/** Thêm (hoặc thay) mật khẩu của một tài khoản */
async function setCredential(userId: string, password: string) {
  const db = getDb();
  const hash = await hashPassword(password);
  const now = new Date();
  const existing = credentialOf(userId);
  if (existing) db.update(account).set({ password: hash, updatedAt: now }).where(eq(account.id, existing.id)).run();
  else db.insert(account).values({ id: generateId(), accountId: userId, providerId: CREDENTIAL, userId, password: hash, createdAt: now, updatedAt: now }).run();
}

/** Tạo tài khoản đăng nhập bằng mật khẩu tạm. Trả mật khẩu tạm (chỉ hiện một lần). */
export async function createPasswordUser(input: { email: string; name: string; role: "teacher" | "admin"; className?: string | null }) {
  const db = getDb();
  const email = normEmail(input.email);
  if (db.select({ id: user.id }).from(user).where(eq(user.email, email)).get()) {
    throw new AccountError(409, "Email này đã có tài khoản. Đổi quyền tài khoản đó ở danh sách bên dưới.");
  }
  const password = generatePassword();
  const id = generateId();
  const now = new Date();
  const name = input.name.trim();
  db.insert(user).values({
    id, email, name, nickname: name.split(/\s+/).slice(-1)[0]?.slice(0, 24) || name, emailVerified: true,
    className: input.className?.trim() || null, role: input.role, mustChangePassword: true, createdAt: now, updatedAt: now,
  }).run();
  await setCredential(id, password);
  return { id, email, password };
}

/** Quản trị viên đặt lại mật khẩu: cấp mật khẩu tạm mới, đăng xuất mọi phiên của người đó */
export async function resetPassword(userId: string) {
  const db = getDb();
  const u = db.select({ id: user.id, email: user.email }).from(user).where(eq(user.id, userId)).get();
  if (!u) throw new AccountError(404, "Không tìm thấy tài khoản");
  const password = generatePassword();
  await setCredential(userId, password);
  db.update(user).set({ mustChangePassword: true }).where(eq(user.id, userId)).run();
  db.delete(session).where(eq(session.userId, userId)).run();
  return { email: u.email, password };
}

/** Người dùng tự đổi mật khẩu; giữ phiên hiện tại, đăng xuất các phiên khác */
export async function changeOwnPassword(userId: string, sessionId: string, currentPassword: string, newPassword: string) {
  const cred = credentialOf(userId);
  if (!cred?.password) throw new AccountError(400, "Tài khoản này đăng nhập bằng Google, không có mật khẩu để đổi");
  if (!(await verifyPassword({ hash: cred.password, password: currentPassword }))) {
    throw new AccountError(400, "Mật khẩu hiện tại không đúng");
  }
  if (newPassword === currentPassword) throw new AccountError(400, "Mật khẩu mới phải khác mật khẩu hiện tại");
  await setCredential(userId, newPassword);
  const db = getDb();
  db.update(user).set({ mustChangePassword: false }).where(eq(user.id, userId)).run();
  db.delete(session).where(and(eq(session.userId, userId), ne(session.id, sessionId))).run();
}

/** Tài khoản nào có mật khẩu (để hiện "Đổi mật khẩu" / "Đặt lại mật khẩu") */
export function hasPassword(userId: string) {
  return !!getDb().get<{ n: number }>(sql`SELECT 1 AS n FROM account WHERE user_id = ${userId} AND provider_id = ${CREDENTIAL} AND password IS NOT NULL`);
}

/**
 * Tài khoản quản trị mặc định, tạo lúc khởi động nếu chưa có.
 *   ADMIN_DEFAULT_EMAIL     mặc định admin@thcsngason.online
 *   ADMIN_DEFAULT_PASSWORD  mật khẩu tạm lần đầu; bỏ trống thì tự sinh và in ra log máy chủ một lần
 * Đã có mật khẩu thì không đụng tới (đổi biến môi trường sau đó không có tác dụng).
 */
export async function ensureDefaultAdmin() {
  const email = normEmail(process.env.ADMIN_DEFAULT_EMAIL || "admin@thcsngason.online");
  const fromEnv = process.env.ADMIN_DEFAULT_PASSWORD?.trim();
  if (fromEnv && (fromEnv.length < MIN_PASSWORD || fromEnv.length > MAX_PASSWORD)) {
    console.error(`[auth] ADMIN_DEFAULT_PASSWORD phải dài ${MIN_PASSWORD}–${MAX_PASSWORD} ký tự — bỏ qua, tự sinh mật khẩu`);
  }
  const password = fromEnv && fromEnv.length >= MIN_PASSWORD && fromEnv.length <= MAX_PASSWORD ? fromEnv : generatePassword();
  const db = getDb();
  const existing = db.select({ id: user.id }).from(user).where(eq(user.email, email)).get();
  if (existing && hasPassword(existing.id)) return;

  if (existing) {
    // tài khoản đã có (vd từng đăng nhập Google) nhưng chưa có mật khẩu → thêm mật khẩu tạm, cấp quyền quản trị
    await setCredential(existing.id, password);
    db.update(user).set({ role: "admin", mustChangePassword: true }).where(eq(user.id, existing.id)).run();
  } else {
    const now = new Date();
    const id = generateId();
    db.insert(user).values({
      id, email, name: "Quản trị viên", nickname: "Quản trị", emailVerified: true, role: "admin", mustChangePassword: true, createdAt: now, updatedAt: now,
    }).run();
    await setCredential(id, password);
  }
  console.log(fromEnv && password === fromEnv
    ? `[auth] Đã tạo tài khoản quản trị ${email} với mật khẩu tạm trong ADMIN_DEFAULT_PASSWORD — đổi mật khẩu ở lần đăng nhập đầu.`
    : `[auth] Đã tạo tài khoản quản trị ${email} — mật khẩu tạm: ${password} (chỉ in một lần; phải đổi ở lần đăng nhập đầu).`);
}
