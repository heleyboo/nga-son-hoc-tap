import { AdminError, requireAdmin, setUserRole } from "@/lib/admin";
import { rolePatch } from "@/lib/admin-validation";
import { fail, ok, parseBody } from "@/lib/http";

type Ctx = RouteContext<"/api/admin/users/[id]">;

/** PATCH /api/admin/users/:id { role } — đổi quyền: student | teacher | admin */
export async function PATCH(req: Request, ctx: Ctx) {
  const a = await requireAdmin(req.headers);
  if ("error" in a) return a.error;
  const b = await parseBody(req, rolePatch);
  if ("error" in b) return b.error;
  try {
    setUserRole(a.user, (await ctx.params).id, b.data.role);
    return ok({ ok: true });
  } catch (e) {
    if (e instanceof AdminError) return fail(e.status, e.message);
    throw e;
  }
}
