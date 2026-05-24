import { google } from "googleapis";

import { getGoogleEnv } from "@/lib/env";

export const GOOGLE_CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar";
export const TARGET_CALENDAR_SUMMARY = "Steam Wishlist Releases";
export const TARGET_CALENDAR_DESCRIPTION =
  "release-radar-managed: Secondary calendar created by ReleaseRadar for Steam wishlist releases.";

export function getGoogleOAuthClient() {
  const env = getGoogleEnv();

  return new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    `${env.APP_URL}/api/auth/google/callback`
  );
}

export function getGoogleCalendar(auth: ReturnType<typeof getGoogleOAuthClient>) {
  return google.calendar({
    version: "v3",
    auth
  });
}
