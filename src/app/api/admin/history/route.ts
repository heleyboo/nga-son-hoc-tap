import { history, requireAdmin, userSummary } from "@/lib/admin";
import { historyQuery } from "@/lib/admin-validation";
import { ok, parseQuery } from "@/lib/http";

/** GET /api/admin/history — lịch sử tham gia gộp mọi hoạt động; lọc theo loại, khối, tài khoản, ngày, tên/lớp/email */
export async function GET(req: Request) {
  const a = await requireAdmin(req.headers);
  if ("error" in a) return a.error;
  const q = parseQuery(req, historyQuery);
  if ("error" in q) return q.error;
  return ok(
    { ...history(q.data), user: q.data.userId ? userSummary(q.data.userId) : null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
