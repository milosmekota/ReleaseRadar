import { getAppEnv } from "@/lib/env";
import { createSteamAuthState } from "@/lib/state";

const STEAM_OPENID_URL = "https://steamcommunity.com/openid/login";
const OPENID_NS = "http://specs.openid.net/auth/2.0";
const OPENID_IDENTIFIER_SELECT = "http://specs.openid.net/auth/2.0/identifier_select";

export function buildSteamLoginUrl(appUrl: string) {
  const env = getAppEnv({ appUrl });
  const returnTo = new URL("/api/auth/steam/callback", env.APP_URL);
  returnTo.searchParams.set("state", createSteamAuthState());

  const authUrl = new URL(STEAM_OPENID_URL);
  authUrl.searchParams.set("openid.ns", OPENID_NS);
  authUrl.searchParams.set("openid.mode", "checkid_setup");
  authUrl.searchParams.set("openid.return_to", returnTo.toString());
  authUrl.searchParams.set("openid.realm", env.APP_URL);
  authUrl.searchParams.set("openid.identity", OPENID_IDENTIFIER_SELECT);
  authUrl.searchParams.set("openid.claimed_id", OPENID_IDENTIFIER_SELECT);

  return authUrl;
}

function extractSteamId(claimedId: string | null) {
  const match = claimedId?.match(/^https?:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/);

  if (!match?.[1]) {
    throw new Error("Steam callback neobsahuje platne Steam ID.");
  }

  return match[1];
}

function getOpenIdParams(searchParams: URLSearchParams) {
  const params = new URLSearchParams();

  for (const [key, value] of searchParams.entries()) {
    if (key.startsWith("openid.")) {
      params.append(key, value);
    }
  }

  return params;
}

export async function verifySteamOpenId(searchParams: URLSearchParams) {
  const claimedSteamId = extractSteamId(searchParams.get("openid.claimed_id"));
  const params = getOpenIdParams(searchParams);
  params.set("openid.mode", "check_authentication");

  const response = await fetch(STEAM_OPENID_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: params,
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error(`Steam OpenID overeni selhalo (${response.status}).`);
  }

  const body = await response.text();

  if (!body.includes("is_valid:true")) {
    throw new Error("Steam OpenID overeni nebylo validni.");
  }

  return claimedSteamId;
}
