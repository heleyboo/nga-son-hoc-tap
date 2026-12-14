import { listUsers, requireAdmin } from "@/lib/admin";
import { userQuery } from "@/lib/admin-validation";
import { ok, parseQuery } from "@/lib/http";

/** GET /api/admin/users — danh sách tài khoản kèm số lượt tham gia, lần hoạt động gần nhất */
export async function GET(req: Request) {
  const a = await requireAdmin(req.headers);
  if ("error" in a) return a.error;
  const q = parseQuery(req, userQuery);
  if ("error" in q) return q.error;
  return ok(listUsers(q.data), { headers: { "Cache-Control": "no-store" } });
}
