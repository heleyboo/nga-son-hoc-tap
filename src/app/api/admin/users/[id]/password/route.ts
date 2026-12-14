import { AccountError, resetPassword } from "@/lib/accounts";
import { requireAdmin } from "@/lib/admin";
import { fail, ok } from "@/lib/http";

type Ctx = RouteContext<"/api/admin/users/[id]/password">;

/** POST /api/admin/users/:id/password — cấp mật khẩu tạm mới (phải đổi khi đăng nhập), đăng xuất mọi phiên của người đó */
export async function POST(req: Request, ctx: Ctx) {
  const a = await requireAdmin(req.headers);
  if ("error" in a) return a.error;
  const id = (await ctx.params).id;
  if (id === a.user.id) return fail(409, "Tự đổi mật khẩu của mình ở mục Đổi mật khẩu");
  try {
    return ok(await resetPassword(id), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof AccountError) return fail(e.status, e.message);
    throw e;
  }
}
