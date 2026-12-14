export async function register() {
  // Chỉ chạy trên Node runtime (không chạy ở Edge)
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { migrateAndSeed } = await import("./db/migrate");
    migrateAndSeed();
    // tài khoản quản trị mặc định (email + mật khẩu tạm), chỉ tạo khi chưa có
    const { ensureDefaultAdmin } = await import("./lib/accounts");
    await ensureDefaultAdmin().catch((e) => console.error("[auth] Không tạo được tài khoản quản trị mặc định:", e));
  }
}
