import type { Metadata } from "next";
import { ArenaShell } from "@/features/arena/ArenaShell";
import { LoginPage } from "@/features/auth/LoginPage";

export const metadata: Metadata = { title: "Đăng nhập", robots: { index: false } };

export default function DangNhapPage() {
  return <ArenaShell><LoginPage /></ArenaShell>;
}
