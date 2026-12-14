import type { Metadata } from "next";
import { ArenaShell } from "@/features/arena/ArenaShell";
import { ChangePasswordPage } from "@/features/auth/ChangePasswordPage";

export const metadata: Metadata = { title: "Đổi mật khẩu", robots: { index: false } };

export default function DoiMatKhauPage() {
  return <ArenaShell><ChangePasswordPage /></ArenaShell>;
}
