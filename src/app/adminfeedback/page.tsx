import AdminLogin from "@/components/AdminLogin";
import AdminPage from "@/app/admin/page";
import { readSession } from "@/lib/auth";

export default function AdminFeedbackEntry() {
  const session = readSession();
  return session?.role === "admin" ? <AdminPage /> : <AdminLogin />;
}
