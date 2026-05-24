# ReleaseRadar

Next.js app, ktera prihlasi Steam ucet pres Steam OpenID, zobrazi verejny Steam wishlist a promeni releasy her v eventy v separatnim Google kalendari.

## Co appka umi

- prihlasi Steam ucet pres OpenID a ziska Steam ID64
- zobrazi nalezeny Steam wishlist v appce
- pres Google OAuth ziska opravneni ke Google Calendar API
- vytvori nebo znovupouzije sekundarni kalendar `Steam Wishlist Releases`
- zalozi nebo aktualizuje eventy podle Steam App ID
- smaze stare eventy, ktere uz na wishlistu nejsou nebo nemaji presne datum

## Omezeni

- wishlist musi byt verejny
- Steam OpenID neumi cist privatni wishlist, jen potvrdi identitu uctu
- seznam wishlist appidu bereme pres Steam Web API `IWishlistService/GetWishlist`
- detaily her a release datumy dotahujeme pres `IStoreBrowseService/GetItems`
- event vytvorime jen u her, kde Steam vraci presny den releasu
- texty jako `Coming soon`, `Q4 2026` nebo `To be announced` se do kalendare nezapisi

## Lokalni spusteni

1. Nainstaluj zavislosti:

```bash
npm install
```

2. Vytvor `.env.local`:

```env
APP_URL=http://localhost:3000
APP_SECRET=sem_dej_alespon_32_znaku_nahodneho_tajnestvi
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
```

3. V Google Cloud Console:

- povol `Google Calendar API`
- vytvor OAuth client typu `Web application`
- pridej Authorized redirect URIs:
  - `http://localhost:3000/api/auth/google/callback`
  - `https://tvoje-domena.cz/api/auth/google/callback`

4. Steam login nepotrebuje Steam API key. Jen se ujisti, ze `APP_URL` odpovida domene, na ktere appka bezi.

5. Spust dev server:

```bash
npm run dev
```

## Deploy na Vercel

Ve Vercelu nastav stejne env promenne:

- `APP_URL`
- `APP_SECRET`
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`

`APP_URL` musi byt presne produkcni domena, kterou mas zapsanou i v Google OAuth redirect URI.

## Technicke poznamky

- Google kalendar vytvarime pres `calendars.insert`
- eventy zapisujeme pres `events.insert` / `events.update`
- Steam login probiha pres Steam OpenID callback `/api/auth/steam/callback`
- Steam wishlist se nacita pres `IWishlistService/GetWishlist` a nasledne `IStoreBrowseService/GetItems`
- OAuth bezi server-side pres authorization code flow
- kalendar nehazime do primarniho kalendare, ale do vlastniho sekundarniho
