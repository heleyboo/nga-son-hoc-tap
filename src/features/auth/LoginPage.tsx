"use client";
import { Loader2 } from "lucide-react";
import { useEffect } from "react";
import { TopBar } from "@/features/arena/components/TopBar";
import { useSession } from "@/features/arena/lib/session";
import { useUrlParam } from "@/features/live/shared";
import { LoginPanel, afterLogin } from "./LoginPanel";

/** /dang-nhap?next=… — đã đăng nhập thì chuyển tiếp luôn (kể cả khi quay về từ Google) */
export function LoginPage() {
  const { me, ready } = useSession();
  const next = useUrlParam("next");
  useEffect(() => { if (me) location.replace(afterLogin(me, next)); }, [me, next]);

  return (
    <>
      <TopBar brand={{ title: "ĐĂNG NHẬP", subtitle: "Web Học Tập THCS Nga Sơn", href: "/" }} />
      <main className="container-arena pb-10">
        {!ready || me
          ? <div className="py-24 grid place-items-center"><Loader2 className="size-8 animate-spin text-sky-brand" aria-hidden /></div>
          : <LoginPanel next={next} className="max-w-md mx-auto mt-6" />}
      </main>
    </>
  );
}
