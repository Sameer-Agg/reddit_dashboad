import { getAuthConfig } from "@/lib/auth";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const cfg = getAuthConfig();
  return <LoginForm staticUsername={cfg?.username || "admin"} />;
}
