import Link from "next/link";
import { notFound } from "next/navigation";

const statusCopy = {
  success: {
    className: "success",
    label: "Synchronizace hotova"
  },
  warning: {
    className: "warning",
    label: "Hotovo s upozornenim"
  },
  error: {
    className: "danger",
    label: "Synchronizace selhala"
  }
} as const;

function parseIntParam(value: string | undefined) {
  if (!value) {
    return 0;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export default async function ResultPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawStatus = params.status;
  const status = Array.isArray(rawStatus) ? rawStatus[0] : rawStatus;

  if (!status || !(status in statusCopy)) {
    notFound();
  }

  const message = Array.isArray(params.message) ? params.message[0] : params.message;
  const calendarUrl = Array.isArray(params.calendarUrl) ? params.calendarUrl[0] : params.calendarUrl;
  const totalGames = parseIntParam(Array.isArray(params.totalGames) ? params.totalGames[0] : params.totalGames);
  const eligibleGames = parseIntParam(
    Array.isArray(params.eligibleGames) ? params.eligibleGames[0] : params.eligibleGames
  );
  const created = parseIntParam(Array.isArray(params.created) ? params.created[0] : params.created);
  const updated = parseIntParam(Array.isArray(params.updated) ? params.updated[0] : params.updated);
  const deleted = parseIntParam(Array.isArray(params.deleted) ? params.deleted[0] : params.deleted);
  const skipped = parseIntParam(Array.isArray(params.skipped) ? params.skipped[0] : params.skipped);
  const statusMeta = statusCopy[status as keyof typeof statusCopy];

  return (
    <main className="page-shell">
      <div className="page-content result-layout">
        <article className="panel result-card">
          <span className={`status-chip ${statusMeta.className}`}>{statusMeta.label}</span>

          <div className="section">
            <h1>Steam wishlist sync</h1>
            <p>{message ?? "Vysledek synchronizace se povedlo nacist, ale bez detailni zpravy."}</p>
          </div>

          <div className="stat-grid">
            <div className="panel stat-card">
              <strong>{totalGames}</strong>
              <span>Polozek na wishlistu</span>
            </div>

            <div className="panel stat-card">
              <strong>{eligibleGames}</strong>
              <span>Her s presnym datem releasu</span>
            </div>

            <div className="panel stat-card">
              <strong>{skipped}</strong>
              <span>Preskoceno kvuli neurcitemu datu</span>
            </div>
          </div>

          <div className="section">
            <ul className="result-list">
              <li>
                <strong>Vytvoreno:</strong> {created}
              </li>
              <li>
                <strong>Aktualizovano:</strong> {updated}
              </li>
              <li>
                <strong>Smazano:</strong> {deleted}
              </li>
            </ul>
          </div>

          <div className="section toolbar">
            {calendarUrl ? (
              <a className="cta" href={calendarUrl} target="_blank" rel="noreferrer">
                Otevrit Google kalendar
              </a>
            ) : null}

            <Link className="ghost-link" href="/">
              Zpatky na uvod
            </Link>
          </div>
        </article>
      </div>
    </main>
  );
}
