import { NextResponse } from "next/server";
import { createSessionToken, getAuthConfig, SESSION_COOKIE } from "@/lib/auth";

export async function POST(req: Request) {
  const cfg = getAuthConfig();
  if (!cfg) {
    return NextResponse.json({ ok: true });
  }

  const body = (await req.json().catch(() => ({}))) as {
    username?: string;
    password?: string;
  };

  const user = (body.username ?? "").trim();
  const pass = body.password ?? "";

  if (user !== cfg.username || pass !== cfg.password) {
    return NextResponse.json({ detail: "Invalid username or password." }, { status: 401 });
  }

  const token = await createSessionToken(cfg.username);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}
