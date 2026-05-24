import { NextRequest, NextResponse } from "next/server";

import { formatEnvError } from "@/lib/env";
import { getGoogleOAuthClient, GOOGLE_CALENDAR_SCOPE } from "@/lib/google";
import { createSignedState } from "@/lib/state";
import { normalizeWishlistReference } from "@/lib/steam";

function buildErrorRedirect(request: NextRequest, message: string) {
  return NextResponse.redirect(
    new URL(
      "/result?status=error&message=" +
        encodeURIComponent(message) +
        "&totalGames=0&eligibleGames=0&created=0&updated=0&deleted=0&skipped=0",
      request.url
    )
  );
}

export async function GET(request: NextRequest) {
  const wishlist = request.nextUrl.searchParams.get("wishlist");

  if (!wishlist) {
    return buildErrorRedirect(request, "Chybi Steam wishlist URL nebo Steam ID.");
  }

  let normalizedWishlist: string;

  try {
    normalizedWishlist = normalizeWishlistReference(wishlist);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Wishlist URL neni validni.";
    return buildErrorRedirect(request, message);
  }

  let authUrl: string;

  try {
    const oauth = getGoogleOAuthClient();
    authUrl = oauth.generateAuthUrl({
      access_type: "offline",
      prompt: "consent",
      scope: [GOOGLE_CALENDAR_SCOPE],
      state: createSignedState(normalizedWishlist)
    });
  } catch (error) {
    const message = formatEnvError(error);
    return buildErrorRedirect(request, message);
  }

  return NextResponse.redirect(authUrl);
}
