import Link from "next/link";

import { getGoogleConfigStatus } from "@/lib/env";
import { verifySteamSessionToken } from "@/lib/state";
import {
  fetchSteamWishlistGames,
  SteamWishlistFetchError,
  type SteamAccessDiagnostic,
  type SteamWishlistGame
} from "@/lib/steam";

function readParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function sortWishlist(games: SteamWishlistGame[]) {
  return [...games].sort((first, second) => {
    const firstDate = first.releaseDate ?? "9999-12-31";
    const secondDate = second.releaseDate ?? "9999-12-31";

    if (firstDate !== secondDate) {
      return firstDate.localeCompare(secondDate);
    }

    return first.name.localeCompare(second.name, "cs");
  });
}

function DiagnosticList({ diagnostics }: { diagnostics: SteamAccessDiagnostic[] }) {
  if (diagnostics.length === 0) {
    return null;
  }

  return (
    <div className="diagnostic-list" aria-label="Steam access diagnostics">
      {diagnostics.map((diagnostic) => (
        <div className={`diagnostic-item ${diagnostic.status}`} key={diagnostic.key}>
          <span>{diagnostic.status === "ok" ? "OK" : diagnostic.status === "warning" ? "?" : "!"}</span>
          <div>
            <strong>{diagnostic.label}</strong>
            <p>{diagnostic.message}</p>
            {diagnostic.href ? (
              <a href={diagnostic.href} target="_blank" rel="noreferrer">
                Otevrit na Steamu
              </a>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyState({
  message,
  diagnostics = []
}: {
  message: string;
  diagnostics?: SteamAccessDiagnostic[];
}) {
  return (
    <main className="page-shell">
      <div className="page-content result-layout">
        <article className="panel result-card">
          <span className="status-chip warning">Wishlist nejde nacist</span>
          <div className="section">
            <h1>Steam wishlist</h1>
            <p>{message}</p>
          </div>
          <DiagnosticList diagnostics={diagnostics} />
          <div className="section toolbar">
            <Link className="cta" href="/">
              Zpatky na Steam login
            </Link>
          </div>
        </article>
      </div>
    </main>
  );
}

function GoogleSyncPanel({
  steamId,
  token,
  googleConfig
}: {
  steamId: string;
  token: string;
  googleConfig: ReturnType<typeof getGoogleConfigStatus>;
}) {
  if (googleConfig.configured) {
    return (
      <form action="/api/auth/google/start" method="GET" className="header-actions">
        <input type="hidden" name="wishlist" value={steamId} />
        <button className="cta" type="submit">
          Synchronizovat do Google kalendare
        </button>
        <Link className="ghost-link" href="/">
          Jiny Steam ucet
        </Link>
      </form>
    );
  }

  return (
    <div className="google-setup">
      <div>
        <strong>Automaticky Google sync jeste neni nastaveny</strong>
        <p>
          Chybi {googleConfig.missing.join(" a ")}. Wishlist je nacteny, ale zapis do Google
          Kalendare jednim potvrzenim potrebuje OAuth client z Google Cloud.
        </p>
      </div>

      <div className="setup-code">
        <span>Redirect URI</span>
        <code>{googleConfig.redirectUri}</code>
      </div>

      <div className="toolbar">
        <form action="/api/wishlist/ics" method="GET">
          <input type="hidden" name="token" value={token} />
          <button className="cta" type="submit">
            Stahnout kalendar .ics
          </button>
        </form>
        <a className="ghost-link" href="https://calendar.google.com/calendar/u/0/r/settings/export" target="_blank" rel="noreferrer">
          Otevrit import v Google Calendaru
        </a>
        <Link className="ghost-link" href="/">
          Jiny Steam ucet
        </Link>
      </div>
    </div>
  );
}

export default async function WishlistPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const token = readParam(params.token);

  if (!token) {
    return <EmptyState message="Chybi Steam session token. Zkus se prihlasit pres Steam znovu." />;
  }

  let steamId: string;

  try {
    steamId = verifySteamSessionToken(token).steamId;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Steam session token je neplatny.";
    return <EmptyState message={message} />;
  }

  try {
    const { games, normalizedWishlistUrl } = await fetchSteamWishlistGames(steamId);
    const sortedGames = sortWishlist(games);
    const releasableGames = games.filter((game) => game.releaseDate);
    const undatedGames = games.length - releasableGames.length;
    const googleConfig = getGoogleConfigStatus();

    return (
      <main className="page-shell">
        <div className="page-content">
          <section className="app-header">
            <div>
              <span className="hero-badge">Steam ID {steamId}</span>
              <h1>Wishlist</h1>
              <p>
                Nasel jsem {games.length} polozek. Do Google kalendare pujdou hry, u kterych Steam
                vraci presny den releasu.
              </p>
            </div>

            <GoogleSyncPanel steamId={steamId} token={token} googleConfig={googleConfig} />
          </section>

          <section className="stat-grid compact-stats" aria-label="Steam wishlist summary">
            <div className="panel stat-card">
              <strong>{games.length}</strong>
              <span>Her na wishlistu</span>
            </div>
            <div className="panel stat-card">
              <strong>{releasableGames.length}</strong>
              <span>S presnym datem</span>
            </div>
            <div className="panel stat-card">
              <strong>{undatedGames}</strong>
              <span>Bez presneho data</span>
            </div>
          </section>

          <section className="wishlist-toolbar">
            <a href={normalizedWishlistUrl} target="_blank" rel="noreferrer">
              Otevrit wishlist na Steamu
            </a>
          </section>

          <section className="wishlist-grid" aria-label="Steam wishlist games">
            {sortedGames.map((game) => (
              <article className="wishlist-game" key={game.appId}>
                {game.capsuleUrl ? (
                  <img src={game.capsuleUrl} alt="" loading="lazy" />
                ) : (
                  <div className="wishlist-game-placeholder" aria-hidden="true" />
                )}

                <div className="wishlist-game-body">
                  <div>
                    <h2>{game.name}</h2>
                    <p>{game.releaseText ?? "Release date unknown"}</p>
                  </div>

                  <div className="wishlist-game-footer">
                    <span className={game.releaseDate ? "date-pill ready" : "date-pill muted"}>
                      {game.releaseDate ?? "bez presneho data"}
                    </span>
                    <a href={game.storeUrl} target="_blank" rel="noreferrer">
                      Steam
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </section>
        </div>
      </main>
    );
  } catch (error) {
    if (error instanceof SteamWishlistFetchError) {
      return <EmptyState message={error.message} diagnostics={error.diagnostics} />;
    }

    const message =
      error instanceof Error
        ? `${error.message} Steam profil a wishlist musi byt verejny.`
        : "Wishlist se nepodarilo nacist.";

    return <EmptyState message={message} />;
  }
}
