import { NextResponse } from "next/server";
import { findAccountIndex, loadAccounts, saveAccounts } from "@/lib/store";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ username: string }> }
) {
  const { username } = await context.params;
  const body = (await req.json().catch(() => ({}))) as {
    is_active?: boolean;
    proxy?: string;
    cc?: string;
    batch?: string;
    notes?: string;
    profile_url?: string;
  };

  const accounts = await loadAccounts();
  const idx = findAccountIndex(accounts, username);
  if (idx === -1) {
    return NextResponse.json({ detail: `Account "${username}" not found.` }, { status: 404 });
  }

  const acct = accounts[idx];
  if (typeof body.is_active === "boolean") acct.is_active = body.is_active;
  if (typeof body.proxy === "string") acct.proxy = body.proxy.trim();
  if (typeof body.cc === "string") acct.cc = body.cc.trim().toLowerCase();
  if (typeof body.batch === "string") acct.batch = body.batch.trim();
  if (typeof body.notes === "string") acct.notes = body.notes.trim();
  if (typeof body.profile_url === "string" && body.profile_url.trim()) {
    acct.profile_url = body.profile_url.trim();
  }

  await saveAccounts(accounts);
  return NextResponse.json(acct);
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ username: string }> }
) {
  const { username } = await context.params;
  const accounts = await loadAccounts();
  const idx = findAccountIndex(accounts, username);
  if (idx === -1) {
    return NextResponse.json({ detail: `Account "${username}" not found.` }, { status: 404 });
  }

  const [removed] = accounts.splice(idx, 1);
  await saveAccounts(accounts);
  return NextResponse.json({ deleted: removed.username });
}
