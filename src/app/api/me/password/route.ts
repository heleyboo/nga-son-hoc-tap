import { AccountError, changeOwnPassword } from "@/lib/accounts";
import { getSessionInfo } from "@/lib/auth";
import { fail, ok, parseBody } from "@/lib/http";
import { passwordChange } from "@/lib/password-validation";

/** POST /api/me/password { currentPassword, newPassword } — đổi mật khẩu (bắt buộc ở lần đăng nhập đầu); đăng xuất các phiên khác */
export async function POST(req: Request) {
  const s = await getSessionInfo(req.headers);
  if (!s) return fail(401, "Cần đăng nhập");
  const b = await parseBody(req, passwordChange);
  if ("error" in b) return b.error;
  try {
    await changeOwnPassword(s.user.id, s.sessionId, b.data.currentPassword, b.data.newPassword);
    return ok({ ok: true });
  } catch (e) {
    if (e instanceof AccountError) return fail(e.status, e.message);
    throw e;
  }
}
