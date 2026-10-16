import type { calendar_v3 } from "googleapis";

import {
  getGoogleCalendar,
  getGoogleOAuthClient,
  TARGET_CALENDAR_DESCRIPTION,
  TARGET_CALENDAR_SUMMARY
} from "@/lib/google";
import { fetchSteamWishlistGames } from "@/lib/steam";

export type SyncResult = {
  calendarId: string;
  calendarUrl: string;
  totalGames: number;
  eligibleGames: number;
  created: number;
  updated: number;
  deleted: number;
  skipped: number;
};

function buildSteamEventId(appId: number) {
  return `steamapp${appId}`;
}

function buildCalendarUrl(calendarId: string) {
  return `https://calendar.google.com/calendar/u/0/embed?src=${encodeURIComponent(calendarId)}`;
}

function buildEventBody(game: {
  appId: number;
  name: string;
  storeUrl: string;
  releaseDate: string;
  releaseText?: string;
  capsuleUrl?: string;
}): calendar_v3.Schema$Event {
  const releaseLabel = game.releaseText ?? game.releaseDate;
  const descriptionLines = [
    "Steam wishlist release tracked by ReleaseRadar.",
    "",
    `Steam app: ${game.storeUrl}`,
    `Release date on Steam: ${releaseLabel}`
  ];

  if (game.capsuleUrl) {
    descriptionLines.push(`Capsule image: ${game.capsuleUrl}`);
  }

  return {
    id: buildSteamEventId(game.appId),
    status: "confirmed",
    summary: game.name,
    description: descriptionLines.join("\n"),
    location: game.storeUrl,
    start: {
      date: game.releaseDate
    },
    end: {
      date: addOneDay(game.releaseDate)
    },
    transparency: "transparent",
    visibility: "default",
    reminders: {
      useDefault: true
    },
    source: {
      title: "Steam store page",
      url: game.storeUrl
    },
    extendedProperties: {
      private: {
        source: "release-radar",
        steamAppId: String(game.appId)
      }
    }
  };
}

function addOneDay(date: string) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + 1);
  return value.toISOString().slice(0, 10);
}

async function findOrCreateCalendar(calendar: calendar_v3.Calendar) {
  let pageToken: string | undefined;

  do {
    const response = await calendar.calendarList.list({
      pageToken,
      maxResults: 250
    });

    const match = response.data.items?.find(
      (item) =>
        item.summary === TARGET_CALENDAR_SUMMARY ||
        item.description?.includes("release-radar-managed")
    );

    if (match?.id) {
      return {
        id: match.id,
        calendarUrl: buildCalendarUrl(match.id)
      };
    }

    pageToken = response.data.nextPageToken ?? undefined;
  } while (pageToken);

  let timeZone = "UTC";

  try {
    const settings = await calendar.settings.get({
      setting: "timezone"
    });

    if (settings.data.value) {
      timeZone = settings.data.value;
    }
  } catch {
    // Fall back to UTC if the user's timezone cannot be read.
  }

  const createdCalendar = await calendar.calendars.insert({
    requestBody: {
      summary: TARGET_CALENDAR_SUMMARY,
      description: TARGET_CALENDAR_DESCRIPTION,
      timeZone
    }
  });

  if (!createdCalendar.data.id) {
    throw new Error("Google Calendar sice odpovedel, ale neposlal ID noveho kalendare.");
  }

  return {
    id: createdCalendar.data.id,
    calendarUrl: buildCalendarUrl(createdCalendar.data.id)
  };
}

async function listExistingEvents(calendar: calendar_v3.Calendar, calendarId: string) {
  const items: calendar_v3.Schema$Event[] = [];
  let pageToken: string | undefined;

  do {
    const response = await calendar.events.list({
      calendarId,
      pageToken,
      maxResults: 2500,
      showDeleted: true,
      singleEvents: true
    });

    items.push(...(response.data.items ?? []));
    pageToken = response.data.nextPageToken ?? undefined;
  } while (pageToken);

  return items.filter((event) => event.id?.startsWith("steamapp"));
}

function getGoogleErrorStatus(error: unknown) {
  if (!error || typeof error !== "object") {
    return undefined;
  }

  if ("code" in error && typeof error.code === "number") {
    return error.code;
  }

  if (
    "response" in error &&
    error.response &&
    typeof error.response === "object" &&
    "status" in error.response &&
    typeof error.response.status === "number"
  ) {
    return error.response.status;
  }

  return undefined;
}

export async function syncWishlistToGoogleCalendar({
  code,
  wishlist
}: {
  code: string;
  wishlist: string;
}) {
  const { games } = await fetchSteamWishlistGames(wishlist);
  const eligibleGames = games.filter((game) => game.releaseDate);
  const oauth = getGoogleOAuthClient();
  const { tokens } = await oauth.getToken(code);

  if (!tokens.access_token) {
    throw new Error("Google nevratil access token.");
  }

  oauth.setCredentials(tokens);
  const calendar = getGoogleCalendar(oauth);
  const targetCalendar = await findOrCreateCalendar(calendar);
  const existingEvents = await listExistingEvents(calendar, targetCalendar.id);
  const existingEventsById = new Map(
    existingEvents
      .filter((event): event is calendar_v3.Schema$Event & { id: string } => Boolean(event.id))
      .map((event) => [event.id, event])
  );
  const desiredEventIds = new Set<string>();

  let created = 0;
  let updated = 0;

  for (const game of eligibleGames) {
    if (!game.releaseDate) {
      continue;
    }

    const eventId = buildSteamEventId(game.appId);
    desiredEventIds.add(eventId);
    const requestBody = buildEventBody({
      appId: game.appId,
      name: game.name,
      storeUrl: game.storeUrl,
      releaseDate: game.releaseDate,
      releaseText: game.releaseText,
      capsuleUrl: game.capsuleUrl
    });

    if (existingEventsById.has(eventId)) {
      await calendar.events.update({
        calendarId: targetCalendar.id,
        eventId,
        requestBody
      });
      updated += 1;
      continue;
    }

    try {
      await calendar.events.insert({
        calendarId: targetCalendar.id,
        requestBody
      });
      created += 1;
    } catch (error) {
      if (getGoogleErrorStatus(error) !== 409) {
        throw error;
      }

      // Another sync may have inserted the same deterministic ID after our list request.
      // Updating also restores a recently deleted event that Google still keeps as cancelled.
      await calendar.events.update({
        calendarId: targetCalendar.id,
        eventId,
        requestBody
      });
      updated += 1;
    }
  }

  let deleted = 0;

  for (const event of existingEvents) {
    if (!event.id || event.status === "cancelled" || desiredEventIds.has(event.id)) {
      continue;
    }

    await calendar.events.delete({
      calendarId: targetCalendar.id,
      eventId: event.id
    });
    deleted += 1;
  }

  return {
    calendarId: targetCalendar.id,
    calendarUrl: targetCalendar.calendarUrl,
    totalGames: games.length,
    eligibleGames: eligibleGames.length,
    created,
    updated,
    deleted,
    skipped: games.length - eligibleGames.length
  } satisfies SyncResult;
}
