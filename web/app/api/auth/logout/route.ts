import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import {
  COOKIE_ACCESS_TOKEN,
  COOKIE_ID_TOKEN,
  COOKIE_REFRESH_TOKEN,
} from "@/lib/auth";

export async function GET() {
  const store = await cookies();
  for (const name of [COOKIE_ID_TOKEN, COOKIE_ACCESS_TOKEN, COOKIE_REFRESH_TOKEN]) {
    store.delete(name);
  }
  return NextResponse.redirect(new URL("/", "http://localhost:3000"));
}
