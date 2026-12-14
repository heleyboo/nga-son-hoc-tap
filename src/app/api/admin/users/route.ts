import { AccountError, createPasswordUser } from "@/lib/accounts";
import { listUsers, requireAdmin } from "@/lib/admin";
import { newTeacher, userQuery } from "@/lib/admin-validation";
import { fail, ok, parseBody, parseQuery } from "@/lib/http";

/** GET /api/admin/users — danh sách tài khoản kèm số lượt tham gia, lần hoạt động gần nhất */
export async function GET(req: Request) {
  const a = await requireAdmin(req.headers);
  if ("error" in a) return a.error;
  const q = parseQuery(req, userQuery);
  if ("error" in q) return q.error;
  return ok(listUsers(q.data), { headers: { "Cache-Control": "no-store" } });
}

/** POST /api/admin/users { name, email, className? } — tạo tài khoản giáo viên, trả mật khẩu tạm (chỉ một lần) */
export async function POST(req: Request) {
  const a = await requireAdmin(req.headers);
  if ("error" in a) return a.error;
  const b = await parseBody(req, newTeacher);
  if ("error" in b) return b.error;
  try {
    const r = await createPasswordUser({ ...b.data, role: "teacher" });
    return ok(r, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof AccountError) return fail(e.status, e.message);
    throw e;
  }
}
