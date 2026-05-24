import { NextRequest, NextResponse } from "next/server";

import { verifySignedState } from "@/lib/state";
import { syncWishlistToGoogleCalendar } from "@/lib/sync";

function buildResultUrl(request: NextRequest, params: Record<string, string | number | undefined>) {
  const url = new URL("/result", request.url);

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }

  return url;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const error = request.nextUrl.searchParams.get("error");

  if (error) {
    return NextResponse.redirect(
      buildResultUrl(request, {
        status: "error",
        message: `Google OAuth skoncil chybou: ${error}`,
        totalGames: 0,
        eligibleGames: 0,
        created: 0,
        updated: 0,
        deleted: 0,
        skipped: 0
      })
    );
  }

  if (!code || !state) {
    return NextResponse.redirect(
      buildResultUrl(request, {
        status: "error",
        message: "Google callback neprisel s code nebo state parametrem.",
        totalGames: 0,
        eligibleGames: 0,
        created: 0,
        updated: 0,
        deleted: 0,
        skipped: 0
      })
    );
  }

  try {
    const { wishlist } = verifySignedState(state);
    const result = await syncWishlistToGoogleCalendar({
      code,
      wishlist
    });

    return NextResponse.redirect(
      buildResultUrl(request, {
        status: result.skipped > 0 ? "warning" : "success",
        message:
          result.skipped > 0
            ? "Sync probehl, ale cast wishlistu nemela presne datum releasu, takze jsem ji preskocil."
            : "Sync probehl bez problemu.",
        totalGames: result.totalGames,
        eligibleGames: result.eligibleGames,
        created: result.created,
        updated: result.updated,
        deleted: result.deleted,
        skipped: result.skipped,
        calendarUrl: result.calendarUrl
      })
    );
  } catch (caughtError) {
    const message =
      caughtError instanceof Error
        ? caughtError.message
        : "Synchronizace selhala kvuli nezname chybe.";

    return NextResponse.redirect(
      buildResultUrl(request, {
        status: "error",
        message,
        totalGames: 0,
        eligibleGames: 0,
        created: 0,
        updated: 0,
        deleted: 0,
        skipped: 0
      })
    );
  }
}
