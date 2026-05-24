import { NextRequest, NextResponse } from "next/server";

import { formatEnvError } from "@/lib/env";
import { buildSteamLoginUrl } from "@/lib/steam-auth";

export async function GET(request: NextRequest) {
  try {
    return NextResponse.redirect(buildSteamLoginUrl(request.nextUrl.origin));
  } catch (error) {
    const message = formatEnvError(error);
    const url = new URL("/result", request.url);
    url.searchParams.set("status", "error");
    url.searchParams.set("message", message);
    url.searchParams.set("totalGames", "0");
    url.searchParams.set("eligibleGames", "0");
    url.searchParams.set("created", "0");
    url.searchParams.set("updated", "0");
    url.searchParams.set("deleted", "0");
    url.searchParams.set("skipped", "0");

    return NextResponse.redirect(url);
  }
}
