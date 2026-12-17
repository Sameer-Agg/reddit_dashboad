import DashboardClient from "@/components/DashboardClient";
import { hasSupabaseConfig, loadAccounts } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const accounts = await loadAccounts();
  return (
    <DashboardClient
      initialAccounts={accounts}
      initialSupabaseConfigured={hasSupabaseConfig()}
    />
  );
}
