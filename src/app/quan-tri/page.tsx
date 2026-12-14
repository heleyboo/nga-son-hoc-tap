import type { Metadata } from "next";
import { ArenaShell } from "@/features/arena/ArenaShell";
import { AdminApp } from "@/features/admin/AdminApp";

export const metadata: Metadata = { title: "Quản trị", robots: { index: false } };

export default function QuanTriPage() {
  return <ArenaShell><AdminApp /></ArenaShell>;
}
