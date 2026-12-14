import { requireAdmin, stats } from "@/lib/admin";
import { statsQuery } from "@/lib/admin-validation";
import { ok, parseQuery } from "@/lib/http";

/** GET /api/admin/stats?days=30 — số lượng người tham gia, lượt tham gia theo ngày/hoạt động/khối/lớp/giờ */
export async function GET(req: Request) {
  const a = await requireAdmin(req.headers);
  if ("error" in a) return a.error;
  const q = parseQuery(req, statsQuery);
  if ("error" in q) return q.error;
  return ok(stats(q.data.days), { headers: { "Cache-Control": "no-store" } });
}
