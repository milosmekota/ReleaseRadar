import { NextRequest, NextResponse } from "next/server";

import { createSteamSessionToken, verifySteamAuthState } from "@/lib/state";
import { verifySteamOpenId } from "@/lib/steam-auth";

function buildErrorUrl(request: NextRequest, message: string) {
  const url = new URL("/result", request.url);
  url.searchParams.set("status", "error");
  url.searchParams.set("message", message);
  url.searchParams.set("totalGames", "0");
  url.searchParams.set("eligibleGames", "0");
  url.searchParams.set("created", "0");
  url.searchParams.set("updated", "0");
  url.searchParams.set("deleted", "0");
  url.searchParams.set("skipped", "0");
  return url;
}

export async function GET(request: NextRequest) {
  const state = request.nextUrl.searchParams.get("state");
  const mode = request.nextUrl.searchParams.get("openid.mode");

  if (!state) {
    return NextResponse.redirect(buildErrorUrl(request, "Steam callback neprisel se state parametrem."));
  }

  if (mode === "cancel") {
    return NextResponse.redirect(buildErrorUrl(request, "Steam prihlaseni bylo zrusene."));
  }

  try {
    verifySteamAuthState(state);
    const steamId = await verifySteamOpenId(request.nextUrl.searchParams);
    const wishlistUrl = new URL("/wishlist", request.url);
    wishlistUrl.searchParams.set("token", createSteamSessionToken(steamId));

    return NextResponse.redirect(wishlistUrl);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Steam prihlaseni selhalo.";
    return NextResponse.redirect(buildErrorUrl(request, message));
  }
}
