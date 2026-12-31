"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import StudentLogin from "@/components/StudentLogin";

export default function HomePage() {
  const router = useRouter();
  useEffect(() => {
    fetch("/api/auth/me").then((response) => response.json()).then(({ session }) => {
      if (session?.role === "admin") router.replace("/adminfeedback");
      else if (session?.role === "student") router.replace("/student");
      else router.replace("/login");
    }).catch(() => undefined);
  }, [router]);
  return <StudentLogin />;
}
