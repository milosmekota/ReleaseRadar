export default function HomePage() {
  return (
    <main className="page-shell">
      <div className="page-content">
        <section className="app-header home-header">
          <div>
            <span className="hero-badge">ReleaseRadar</span>
            <h1>Steam wishlist scanner</h1>
            <p>
              Pripoj Steam ucet, nech appku nacist wishlist a pak jednim klikem posli releasy do
              samostatneho Google kalendare.
            </p>
          </div>

          <form action="/api/auth/steam/start" method="GET" className="header-actions">
            <button className="cta steam-cta" type="submit">
              Pripojit Steam a nacist wishlist
            </button>
          </form>
        </section>

        <section className="workflow-grid" aria-label="ReleaseRadar workflow">
          <article className="panel workflow-card">
            <span>1</span>
            <h2>Steam login</h2>
            <p>Steam potvrdi tvoje Steam ID pres OpenID. Heslo ani Steam tokeny appka neuklada.</p>
          </article>

          <article className="panel workflow-card">
            <span>2</span>
            <h2>Wishlist preview</h2>
            <p>Uvidis vsechny hry z verejneho wishlistu vcetne tech, ktere jeste nemaji presny release date.</p>
          </article>

          <article className="panel workflow-card">
            <span>3</span>
            <h2>Google calendar</h2>
            <p>Po potvrzeni se vytvori samostatny kalendar a releasy se do nej zapisi bez duplicit.</p>
          </article>
        </section>

        <section className="panel info-card setup-panel">
          <h2>Pred prvnim kliknutim</h2>
          <ul className="check-list">
            <li>Steam profil a wishlist musi byt verejny.</li>
            <li>
              V <code>.env.local</code> musi byt <code>APP_URL</code> a <code>APP_SECRET</code>.
            </li>
            <li>Google OAuth secrety jsou potreba az pro druhy krok, kdy se synchronizuje kalendar.</li>
          </ul>
        </section>
      </div>
    </main>
  );
}
