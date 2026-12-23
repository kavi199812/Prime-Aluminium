"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/dashboard");
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8F9FB]">
      <Loader2 className="h-6 w-6 animate-spin text-[#7C5CFA]" aria-hidden />
    </div>
  );
}
