import crypto from "node:crypto";

import { getAppEnv } from "@/lib/env";

type SignedTokenPayload = {
  purpose: "google_wishlist" | "steam_openid" | "steam_session";
  nonce: string;
  issuedAt: number;
  wishlist?: string;
  steamId?: string;
};

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const STEAM_SESSION_TTL_MS = 2 * 60 * 60 * 1000;

function encodeState(payload: SignedTokenPayload) {
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function decodeState(value: string) {
  const decoded = Buffer.from(value, "base64url").toString("utf8");
  return JSON.parse(decoded) as SignedTokenPayload;
}

function sign(encodedPayload: string) {
  const env = getAppEnv();
  return crypto.createHmac("sha256", env.APP_SECRET).update(encodedPayload).digest("base64url");
}

function createSignedToken(payload: Omit<SignedTokenPayload, "nonce" | "issuedAt">) {
  const fullPayload: SignedTokenPayload = {
    ...payload,
    nonce: crypto.randomBytes(16).toString("hex"),
    issuedAt: Date.now()
  };

  const encodedPayload = encodeState(fullPayload);
  const signature = sign(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

function verifySignedToken(rawState: string, expectedPurpose: SignedTokenPayload["purpose"], ttlMs: number) {
  const [encodedPayload, signature] = rawState.split(".");

  if (!encodedPayload || !signature) {
    throw new Error("Neplatny podepsany token.");
  }

  const expectedSignature = sign(encodedPayload);

  if (
    expectedSignature.length !== signature.length ||
    !crypto.timingSafeEqual(Buffer.from(expectedSignature), Buffer.from(signature))
  ) {
    throw new Error("Podepsany token nesedi.");
  }

  const payload = decodeState(encodedPayload);

  if (payload.purpose !== expectedPurpose) {
    throw new Error("Podepsany token ma spatny ucel.");
  }

  if (Date.now() - payload.issuedAt > ttlMs) {
    throw new Error("Podepsany token expiroval. Zkus akci znovu.");
  }

  return payload;
}

export function createSignedState(wishlist: string) {
  return createSignedToken({
    purpose: "google_wishlist",
    wishlist
  });
}

export function verifySignedState(rawState: string) {
  const payload = verifySignedToken(rawState, "google_wishlist", OAUTH_STATE_TTL_MS);

  if (!payload.wishlist) {
    throw new Error("Google OAuth state neobsahuje wishlist.");
  }

  return {
    wishlist: payload.wishlist
  };
}

export function createSteamAuthState() {
  return createSignedToken({
    purpose: "steam_openid"
  });
}

export function verifySteamAuthState(rawState: string) {
  verifySignedToken(rawState, "steam_openid", OAUTH_STATE_TTL_MS);
}

export function createSteamSessionToken(steamId: string) {
  return createSignedToken({
    purpose: "steam_session",
    steamId
  });
}

export function verifySteamSessionToken(rawToken: string) {
  const payload = verifySignedToken(rawToken, "steam_session", STEAM_SESSION_TTL_MS);

  if (!payload.steamId) {
    throw new Error("Steam token neobsahuje Steam ID.");
  }

  return {
    steamId: payload.steamId
  };
}
