import { NextRequest, NextResponse } from "next/server";

import { buildWishlistIcs } from "@/lib/ics";
import { verifySteamSessionToken } from "@/lib/state";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");

  if (!token) {
    return new NextResponse("Missing Steam session token.", {
      status: 400
    });
  }

  try {
    const { steamId } = verifySteamSessionToken(token);
    const ics = await buildWishlistIcs(steamId);

    return new NextResponse(ics.content, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${ics.filename}"`,
        "Cache-Control": "no-store",
        "X-ReleaseRadar-Total-Games": String(ics.totalGames),
        "X-ReleaseRadar-Event-Count": String(ics.eventCount)
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "ICS export failed.";

    return new NextResponse(message, {
      status: 500
    });
  }
}
