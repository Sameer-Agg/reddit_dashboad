import { NextResponse } from "next/server";
import { checkRedditUser } from "@/lib/reddit";
import { findAccountIndex, loadAccounts, saveAccounts } from "@/lib/store";

export async function POST(
  _req: Request,
  context: { params: Promise<{ username: string }> }
) {
  const { username } = await context.params;
  const accounts = await loadAccounts();
  const idx = findAccountIndex(accounts, username);
  if (idx === -1) {
    return NextResponse.json({ detail: `Account "${username}" not found.` }, { status: 404 });
  }

  const res = await checkRedditUser(accounts[idx].username);
  accounts[idx] = { ...accounts[idx], ...res };
  await saveAccounts(accounts);
  return NextResponse.json(accounts[idx]);
}
