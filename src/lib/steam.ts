import { parse, isValid } from "date-fns";

const WISHLIST_DATA_PATH = "wishlistdata";
const STEAM_WEB_API_WISHLIST_URL = "https://api.steampowered.com/IWishlistService/GetWishlist/v1/";
const STEAM_STORE_BROWSE_ITEMS_URL = "https://api.steampowered.com/IStoreBrowseService/GetItems/v1/";
const STEAM_STORE_ASSET_BASE_URL = "https://shared.akamai.steamstatic.com/store_item_assets/";

export type SteamAccessDiagnostic = {
  key: "profile" | "wishlist" | "details";
  label: string;
  status: "ok" | "warning" | "error";
  message: string;
  href?: string;
};

export type SteamWishlistGame = {
  appId: number;
  name: string;
  storeUrl: string;
  capsuleUrl?: string;
  releaseText?: string;
  releaseDate?: string;
};

type RawWishlistGame = {
  name?: unknown;
  capsule?: unknown;
  release_string?: unknown;
  release_date?: unknown;
};

type RawWishlistResponse = Record<string, RawWishlistGame>;

type RawSteamWebApiWishlistResponse = {
  response?: {
    items?: Array<{
      appid?: unknown;
      priority?: unknown;
      date_added?: unknown;
    }>;
  };
  items?: Array<{
    appid?: unknown;
    priority?: unknown;
    date_added?: unknown;
  }>;
};

type RawStoreBrowseItem = {
  appid?: unknown;
  id?: unknown;
  success?: unknown;
  visible?: unknown;
  name?: unknown;
  assets?: {
    asset_url_format?: unknown;
    main_capsule?: unknown;
    small_capsule?: unknown;
    header?: unknown;
  };
  release?: {
    steam_release_date?: unknown;
    original_release_date?: unknown;
    coming_soon_display?: unknown;
  };
};

type RawStoreBrowseItemsResponse = {
  response?: {
    store_items?: RawStoreBrowseItem[];
  };
};

export class SteamWishlistFetchError extends Error {
  constructor(message: string, readonly diagnostics: SteamAccessDiagnostic[]) {
    super(message);
    this.name = "SteamWishlistFetchError";
  }
}

const RELEASE_PATTERNS = ["MMM d, yyyy", "d MMM, yyyy", "MMMM d, yyyy", "d MMMM, yyyy"] as const;
const IGNORE_RELEASE_TOKENS = [
  "coming soon",
  "to be announced",
  "announced",
  "tba",
  "q1",
  "q2",
  "q3",
  "q4"
] as const;

function extractSteamIdFromWishlistInput(rawInput: string) {
  const trimmed = rawInput.trim();

  if (/^\d{17}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed);
    const parts = url.pathname.split("/").filter(Boolean);

    if (parts[0] === "profiles" && /^\d{17}$/.test(parts[1] ?? "")) {
      return parts[1];
    }

    if (parts[0] === "wishlist" && parts[1] === "profiles" && /^\d{17}$/.test(parts[2] ?? "")) {
      return parts[2];
    }
  } catch {
    return undefined;
  }

  return undefined;
}

export function normalizeWishlistInput(rawInput: string) {
  const trimmed = rawInput.trim();

  if (!trimmed) {
    throw new Error("Zadej Steam wishlist URL, Steam ID64 nebo vanity name.");
  }

  if (/^\d{17}$/.test(trimmed)) {
    return `https://store.steampowered.com/wishlist/profiles/${trimmed}/`;
  }

  if (/^[a-zA-Z0-9_-]{2,64}$/.test(trimmed) && !trimmed.includes("://")) {
    return `https://store.steampowered.com/wishlist/id/${trimmed}/`;
  }

  let url: URL;

  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("Neplatna wishlist URL.");
  }

  if (!["store.steampowered.com", "steamcommunity.com"].includes(url.hostname)) {
    throw new Error("Pouzij Steam wishlist URL ze store.steampowered.com nebo steamcommunity.com.");
  }

  const parts = url.pathname.split("/").filter(Boolean);

  if (parts[0] === "wishlist" && (parts[1] === "profiles" || parts[1] === "id") && parts[2]) {
    return `https://store.steampowered.com/wishlist/${parts[1]}/${parts[2]}/`;
  }

  if ((parts[0] === "profiles" || parts[0] === "id") && parts[1]) {
    return `https://store.steampowered.com/wishlist/${parts[0]}/${parts[1]}/`;
  }

  throw new Error("URL nevypada jako Steam wishlist.");
}

export function normalizeWishlistReference(rawInput: string) {
  const steamId = extractSteamIdFromWishlistInput(rawInput);
  return steamId ?? normalizeWishlistInput(rawInput);
}

function buildSteamProfileUrl(steamId: string) {
  return `https://steamcommunity.com/profiles/${steamId}/`;
}

function buildSteamWishlistUrl(steamId: string) {
  return `https://store.steampowered.com/wishlist/profiles/${steamId}/`;
}

function buildWishlistDataUrl(baseWishlistUrl: string, page: number) {
  const url = new URL(WISHLIST_DATA_PATH, baseWishlistUrl.endsWith("/") ? baseWishlistUrl : `${baseWishlistUrl}/`);
  url.searchParams.set("p", String(page));
  url.searchParams.set("l", "english");
  url.searchParams.set("cc", "us");
  return url;
}

function parseXmlTag(xml: string, tag: string) {
  const match = xml.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([^\\]<]+)`, "i"));
  return match?.[1]?.trim();
}

function formatUnknownError(error: unknown) {
  return error instanceof Error ? error.message : "Neznama chyba.";
}

async function readJsonResponse<T>(response: Response, friendlyName: string) {
  const contentType = response.headers.get("content-type") ?? "";
  const rawBody = await response.text();

  if (!response.ok) {
    throw new Error(`${friendlyName} se nepodarilo nacist (${response.status}).`);
  }

  if (!contentType.includes("application/json") && rawBody.trim().startsWith("<")) {
    throw new Error(
      `${friendlyName} vratil HTML misto dat. Steam profil a wishlist musi byt verejny.`
    );
  }

  try {
    return JSON.parse(rawBody) as T;
  } catch {
    throw new Error(`${friendlyName} vratil necekany format dat.`);
  }
}

export async function checkSteamProfileVisibility(steamId: string): Promise<SteamAccessDiagnostic> {
  const profileUrl = buildSteamProfileUrl(steamId);
  const xmlUrl = new URL(profileUrl);
  xmlUrl.searchParams.set("xml", "1");

  try {
    const response = await fetch(xmlUrl, {
      headers: {
        Accept: "application/xml,text/xml,text/html"
      },
      cache: "no-store"
    });

    if (!response.ok) {
      return {
        key: "profile",
        label: "Steam profil",
        status: "warning",
        message: `Profil se nepodarilo overit (${response.status}).`,
        href: profileUrl
      };
    }

    const body = await response.text();
    const privacyState = parseXmlTag(body, "privacyState")?.toLowerCase();

    if (privacyState === "public") {
      return {
        key: "profile",
        label: "Steam profil",
        status: "ok",
        message: "Profil je verejny.",
        href: profileUrl
      };
    }

    if (privacyState) {
      return {
        key: "profile",
        label: "Steam profil",
        status: "error",
        message: `Profil neni verejny. Steam vraci privacy state "${privacyState}".`,
        href: profileUrl
      };
    }

    return {
      key: "profile",
      label: "Steam profil",
      status: "warning",
      message: "Profil se povedlo nacist, ale nepodarilo se urcit jeho privacy stav.",
      href: profileUrl
    };
  } catch (error) {
    return {
      key: "profile",
      label: "Steam profil",
      status: "warning",
      message: `Profil se nepodarilo overit: ${formatUnknownError(error)}`,
      href: profileUrl
    };
  }
}

function readReleaseText(game: RawWishlistGame) {
  if (typeof game.release_string === "string" && game.release_string.trim()) {
    return game.release_string.trim();
  }

  if (typeof game.release_date === "string" && game.release_date.trim()) {
    return game.release_date.trim();
  }

  if (
    game.release_date &&
    typeof game.release_date === "object" &&
    "date" in game.release_date &&
    typeof game.release_date.date === "string" &&
    game.release_date.date.trim()
  ) {
    return game.release_date.date.trim();
  }

  return undefined;
}

function formatUnixReleaseDate(rawTimestamp: unknown) {
  const timestamp =
    typeof rawTimestamp === "number"
      ? rawTimestamp
      : typeof rawTimestamp === "string"
        ? Number.parseInt(rawTimestamp, 10)
        : 0;

  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return undefined;
  }

  return new Date(timestamp * 1000).toISOString().slice(0, 10);
}

function parseExactReleaseDate(releaseText: string | undefined) {
  if (!releaseText) {
    return undefined;
  }

  const normalized = releaseText.trim();
  const lower = normalized.toLowerCase();

  if (
    IGNORE_RELEASE_TOKENS.some((token) => lower.includes(token)) ||
    !/\d{4}/.test(normalized) ||
    !/\d/.test(normalized)
  ) {
    return undefined;
  }

  for (const pattern of RELEASE_PATTERNS) {
    const parsed = parse(normalized, pattern, new Date());

    if (isValid(parsed)) {
      const iso = parsed.toISOString().slice(0, 10);
      return iso;
    }
  }

  return undefined;
}

function getSteamWebApiWishlistItems(json: RawSteamWebApiWishlistResponse) {
  const items = json.response?.items ?? json.items ?? [];

  return items
    .map((item) => Number.parseInt(String(item.appid), 10))
    .filter((appId) => Number.isFinite(appId));
}

function chunkAppIds(appIds: number[], chunkSize: number) {
  const chunks: number[][] = [];

  for (let index = 0; index < appIds.length; index += chunkSize) {
    chunks.push(appIds.slice(index, index + chunkSize));
  }

  return chunks;
}

function buildStoreAssetUrl(item: RawStoreBrowseItem) {
  const assetFormat = item.assets?.asset_url_format;
  const fileName =
    typeof item.assets?.main_capsule === "string"
      ? item.assets.main_capsule
      : typeof item.assets?.header === "string"
        ? item.assets.header
        : typeof item.assets?.small_capsule === "string"
          ? item.assets.small_capsule
          : undefined;

  if (typeof assetFormat !== "string" || !fileName) {
    return undefined;
  }

  return `${STEAM_STORE_ASSET_BASE_URL}${assetFormat.replace("${FILENAME}", fileName)}`;
}

function readStoreBrowseGame(item: RawStoreBrowseItem) {
  const appId =
    typeof item.appid === "number"
      ? item.appid
      : typeof item.id === "number"
        ? item.id
        : Number.parseInt(String(item.appid ?? item.id), 10);

  if (!Number.isFinite(appId) || typeof item.name !== "string") {
    return undefined;
  }

  const releaseDate =
    formatUnixReleaseDate(item.release?.steam_release_date) ??
    formatUnixReleaseDate(item.release?.original_release_date);
  const releaseText =
    releaseDate ??
    (typeof item.release?.coming_soon_display === "string" && item.release.coming_soon_display.trim()
      ? item.release.coming_soon_display.trim()
      : undefined);

  return {
    appId,
    name: item.name,
    storeUrl: `https://store.steampowered.com/app/${appId}/`,
    capsuleUrl: buildStoreAssetUrl(item),
    releaseText,
    releaseDate
  } satisfies SteamWishlistGame;
}

async function fetchStoreBrowseChunk(appIds: number[]) {
  const inputJson = {
    ids: appIds.map((appid) => ({ appid })),
    context: {
      country_code: "US",
      language: "english"
    },
    data_request: {
      include_assets: true,
      include_release: true,
      include_basic_info: true
    }
  };
  const url = new URL(STEAM_STORE_BROWSE_ITEMS_URL);
  url.searchParams.set("input_json", JSON.stringify(inputJson));

  const response = await fetch(url, {
    headers: {
      Accept: "application/json"
    },
    cache: "no-store"
  });

  return readJsonResponse<RawStoreBrowseItemsResponse>(response, "Steam StoreBrowse details");
}

async function fetchAppDetails(appIds: number[]) {
  const games = new Map<number, SteamWishlistGame>();
  const chunks = chunkAppIds(appIds, 50);
  const settledChunks = await Promise.allSettled(chunks.map((chunk) => fetchStoreBrowseChunk(chunk)));

  for (const settledChunk of settledChunks) {
    if (settledChunk.status === "rejected") {
      continue;
    }

    for (const item of settledChunk.value.response?.store_items ?? []) {
      const game = readStoreBrowseGame(item);

      if (game) {
        games.set(game.appId, game);
      }
    }
  }

  const failedDetails = appIds.length - games.size;

  const diagnostic: SteamAccessDiagnostic = {
    key: "details",
    label: "Detaily her",
    status: failedDetails === 0 ? "ok" : games.size > 0 ? "warning" : "error",
    message:
      failedDetails === 0
        ? `Detaily se nacetly pro vsech ${games.size} her.`
        : games.size > 0
          ? `Detaily se nacetly pro ${games.size} her, ${failedDetails} polozek Steam nevratil.`
          : "Steam vratil appidy wishlistu, ale nepodarilo se nacist detaily zadne hry."
  };

  return {
    games,
    diagnostic
  };
}

async function fetchSteamWishlistAppIds(steamId: string) {
  const url = new URL(STEAM_WEB_API_WISHLIST_URL);
  url.searchParams.set("steamid", steamId);

  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json"
      },
      cache: "no-store"
    });
    const json = await readJsonResponse<RawSteamWebApiWishlistResponse>(response, "Steam Wishlist API");
    const appIds = Array.from(new Set(getSteamWebApiWishlistItems(json)));

    if (appIds.length === 0) {
      const diagnostic: SteamAccessDiagnostic = {
        key: "wishlist",
        label: "Steam wishlist",
        status: "error",
        message: "Wishlist API nevratilo zadne appidy. Wishlist je prazdny nebo privatni.",
        href: buildSteamWishlistUrl(steamId)
      };
      throw new SteamWishlistFetchError(diagnostic.message, [diagnostic]);
    }

    return {
      appIds,
      diagnostic: {
        key: "wishlist",
        label: "Steam wishlist",
        status: "ok",
        message: `Wishlist je citelny. Steam vratil ${appIds.length} appidu.`,
        href: buildSteamWishlistUrl(steamId)
      } satisfies SteamAccessDiagnostic
    };
  } catch (error) {
    if (error instanceof SteamWishlistFetchError) {
      throw error;
    }

    const diagnostic: SteamAccessDiagnostic = {
      key: "wishlist",
      label: "Steam wishlist",
      status: "error",
      message: `Wishlist nejde nacist: ${formatUnknownError(error)}`,
      href: buildSteamWishlistUrl(steamId)
    };
    throw new SteamWishlistFetchError(diagnostic.message, [diagnostic]);
  }
}

async function fetchSteamWishlistGamesFromWebApi(steamId: string) {
  const profileDiagnostic = await checkSteamProfileVisibility(steamId);
  const diagnostics: SteamAccessDiagnostic[] = [profileDiagnostic];
  let appIds: number[];

  try {
    const wishlistResult = await fetchSteamWishlistAppIds(steamId);
    appIds = wishlistResult.appIds;
    diagnostics.push(wishlistResult.diagnostic);
  } catch (error) {
    if (error instanceof SteamWishlistFetchError) {
      throw new SteamWishlistFetchError(error.message, [...diagnostics, ...error.diagnostics]);
    }

    throw new SteamWishlistFetchError(formatUnknownError(error), diagnostics);
  }

  const detailsResult = await fetchAppDetails(appIds);
  diagnostics.push(detailsResult.diagnostic);

  if (detailsResult.games.size === 0) {
    throw new SteamWishlistFetchError(detailsResult.diagnostic.message, diagnostics);
  }

  return {
    normalizedWishlistUrl: buildSteamWishlistUrl(steamId),
    diagnostics,
    games: Array.from(detailsResult.games.values()).sort((a, b) => a.name.localeCompare(b.name, "cs"))
  };
}

async function fetchSteamWishlistGamesFromLegacyStore(rawInput: string) {
  const normalizedWishlistUrl = normalizeWishlistInput(rawInput);
  const games = new Map<number, SteamWishlistGame>();
  let page = 0;

  while (true) {
    const wishlistDataUrl = buildWishlistDataUrl(normalizedWishlistUrl, page);
    const response = await fetch(wishlistDataUrl, {
      headers: {
        Accept: "application/json"
      },
      cache: "no-store"
    });
    const json = await readJsonResponse<RawWishlistResponse | null>(response, "Steam wishlistdata");

    if (!json || Object.keys(json).length === 0) {
      break;
    }

    for (const [rawAppId, rawGame] of Object.entries(json)) {
      const appId = Number.parseInt(rawAppId, 10);

      if (!Number.isFinite(appId) || typeof rawGame?.name !== "string") {
        continue;
      }

      const releaseText = readReleaseText(rawGame);
      const releaseDate = parseExactReleaseDate(releaseText);
      const capsuleUrl = typeof rawGame.capsule === "string" ? rawGame.capsule : undefined;

      games.set(appId, {
        appId,
        name: rawGame.name,
        storeUrl: `https://store.steampowered.com/app/${appId}/`,
        capsuleUrl,
        releaseText,
        releaseDate
      });
    }

    page += 1;
  }

  if (games.size === 0) {
    throw new Error("Na wishlistu jsem nic nenasel. Over URL a verejnost wishlistu.");
  }

  return {
    normalizedWishlistUrl,
    games: Array.from(games.values()).sort((a, b) => a.name.localeCompare(b.name, "cs"))
  };
}

export async function fetchSteamWishlistGames(rawInput: string) {
  const steamId = extractSteamIdFromWishlistInput(rawInput);

  if (steamId) {
    return fetchSteamWishlistGamesFromWebApi(steamId);
  }

  return fetchSteamWishlistGamesFromLegacyStore(rawInput);
}
