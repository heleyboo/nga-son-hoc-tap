import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { account, session, user, verification } from "@/db/schema";
import { MAX_PASSWORD, MIN_PASSWORD } from "./accounts";

/**
 * Đăng nhập bằng better-auth, lưu user/session trong SQLite:
 *   - Google (học sinh, giáo viên).
 *   - Email + mật khẩu (quản trị viên, giáo viên do quản trị viên tạo). Không cho tự đăng ký;
 *     tài khoản tạo ở src/lib/accounts.ts, mật khẩu đầu tiên là mật khẩu tạm phải đổi.
 *
 * Biến môi trường:
 *   BETTER_AUTH_SECRET     chuỗi ngẫu nhiên ≥ 32 ký tự (bắt buộc ở production)
 *   BETTER_AUTH_URL        URL gốc, vd https://hoctap.ngason.edu.vn
 *   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
 *   GOOGLE_ALLOWED_DOMAIN  (tùy chọn) chỉ cho phép email thuộc tên miền này, vd "ngason.edu.vn"
 *   TEACHER_EMAILS         email giáo viên, cách nhau bởi dấu phẩy (được vào trang /giao-vien)
 *   ADMIN_EMAILS           email quản trị viên, cách nhau bởi dấu phẩy (được vào /quan-tri và /giao-vien)
 *   ADMIN_DEFAULT_EMAIL / ADMIN_DEFAULT_PASSWORD  tài khoản quản trị mặc định (xem accounts.ts)
 */
export const googleEnabled = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
const allowedDomain = () => process.env.GOOGLE_ALLOWED_DOMAIN?.trim().toLowerCase() || "";

function createAuth() {
  const domain = allowedDomain();
  return betterAuth({
    appName: "Đấu Trường Tri Thức",
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(getDb(), { provider: "sqlite", schema: { user, session, account, verification } }),
    socialProviders: googleEnabled()
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            prompt: "select_account",
            ...(domain ? { hd: domain } : {}),
            // Mặc định hiển thị tên gọi (given_name) thay vì họ tên đầy đủ — bớt lộ thông tin học sinh
            mapProfileToUser: (p) => ({ nickname: (p.given_name || p.name || "").slice(0, 24) }),
          },
        }
      : {},
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: MIN_PASSWORD,
      maxPasswordLength: MAX_PASSWORD,
    },
    user: {
      additionalFields: {
        nickname: { type: "string", required: false, input: false },
        className: { type: "string", required: false, input: false },
        role: { type: "string", required: false, input: false, defaultValue: "student" },
        mustChangePassword: { type: "boolean", required: false, input: false, defaultValue: false },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 ngày
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    databaseHooks: {
      user: {
        create: {
          // hd chỉ là gợi ý cho màn chọn tài khoản Google → kiểm tra lại ở server
          before: async (u) => {
            if (domain && !u.email.toLowerCase().endsWith(`@${domain}`)) return false;
            return { data: u };
          },
        },
      },
    },
    plugins: [nextCookies()],
  });
}

type Auth = ReturnType<typeof createAuth>;
const g = globalThis as unknown as { __auth?: Auth };

/** Khởi tạo lười để không mở DB lúc build */
export function getAuth(): Auth {
  g.__auth ??= createAuth();
  return g.__auth;
}

export type SessionUser = {
  id: string; name: string; nickname: string; className: string | null; image: string | null;
  /** giáo viên: role = "teacher" | "admin" trong DB, hoặc email nằm trong TEACHER_EMAILS / ADMIN_EMAILS */
  isTeacher: boolean;
  /** quản trị viên: role = "admin" trong DB hoặc email nằm trong ADMIN_EMAILS */
  isAdmin: boolean;
  /** đang dùng mật khẩu tạm → phải đổi trước khi dùng quyền giáo viên/quản trị */
  mustChangePassword: boolean;
  /** tài khoản có mật khẩu (hiện mục "Đổi mật khẩu") */
  hasPassword: boolean;
};

const emailList = (v: string | undefined) => (v ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

/** Danh sách email giáo viên (TEACHER_EMAILS, cách nhau bởi dấu phẩy) */
export function isTeacherEmail(email: string) {
  return emailList(process.env.TEACHER_EMAILS).includes(email.trim().toLowerCase());
}

/** Danh sách email quản trị viên (ADMIN_EMAILS, cách nhau bởi dấu phẩy) */
export function isAdminEmail(email: string) {
  return emailList(process.env.ADMIN_EMAILS).includes(email.trim().toLowerCase());
}

/**
 * Phiên hiện tại + người dùng. Quyền, cờ đổi mật khẩu và việc phiên còn tồn tại được đọc thẳng từ DB
 * (không lấy từ cookie cache 5 phút) → đổi quyền, đặt lại mật khẩu, đăng xuất phiên khác có hiệu lực ngay.
 */
export async function getSessionInfo(headers: Headers): Promise<{ user: SessionUser; sessionId: string } | null> {
  const s = await getAuth().api.getSession({ headers });
  if (!s) return null;
  const row = getDb().get<{ name: string; email: string; nickname: string | null; className: string | null; image: string | null;
    role: string; mustChange: number; hasPassword: number }>(sql`
    SELECT u.name, u.email, u.nickname, u.class_name AS className, u.image, u.role, u.must_change_password AS mustChange,
           EXISTS (SELECT 1 FROM account a WHERE a.user_id = u.id AND a.provider_id = 'credential' AND a.password IS NOT NULL) AS hasPassword
    FROM session s JOIN "user" u ON u.id = s.user_id
    WHERE s.id = ${s.session.id} AND s.expires_at > ${Date.now()}`);
  if (!row) return null;
  const isAdmin = row.role === "admin" || isAdminEmail(row.email);
  return {
    sessionId: s.session.id,
    user: {
      id: s.user.id,
      name: row.name,
      nickname: row.nickname || row.name.split(" ").slice(-1)[0] || "Bạn",
      className: row.className ?? null,
      image: row.image ?? null,
      isTeacher: isAdmin || row.role === "teacher" || isTeacherEmail(row.email),
      isAdmin,
      mustChangePassword: !!row.mustChange,
      hasPassword: !!row.hasPassword,
    },
  };
}

/** Đọc người dùng hiện tại từ header của request (Route Handler) */
export async function getSessionUser(headers: Headers): Promise<SessionUser | null> {
  return (await getSessionInfo(headers))?.user ?? null;
}
