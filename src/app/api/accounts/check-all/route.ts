import { NextResponse } from "next/server";
import { checkRedditUser } from "@/lib/reddit";
import { loadAccounts, saveAccounts } from "@/lib/store";

export async function POST(req: Request) {
  const { searchParams } = new URL(req.url);
  const onlyActive = searchParams.get("only_active") !== "false";

  const accounts = await loadAccounts();
  let checked = 0;

  for (let i = 0; i < accounts.length; i += 1) {
    if (onlyActive && !accounts[i].is_active) continue;
    const res = await checkRedditUser(accounts[i].username);
    accounts[i] = { ...accounts[i], ...res };
    checked += 1;
  }

  await saveAccounts(accounts);
  return NextResponse.json({ checked, accounts });
}
