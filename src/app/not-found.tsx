import Link from "next/link";

export default function NotFound() {
  return (
    <main className="page-shell">
      <div className="page-content result-layout">
        <article className="panel result-card">
          <span className="status-chip warning">Tady nic neni</span>
          <div className="section">
            <h1>Stranka se nenasla</h1>
            <p>Pokud ses sem dostal po syncu, nejspis chybi nebo expirly query parametry s vysledkem.</p>
          </div>
          <div className="section toolbar">
            <Link className="cta" href="/">
              Zpatky na uvod
            </Link>
          </div>
        </article>
      </div>
    </main>
  );
}
