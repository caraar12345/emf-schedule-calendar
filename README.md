# EMF 2026 Schedule Calendar

A single-page app for browsing the [Electromagnetic Field 2026](https://www.emfcamp.org/)
schedule as a calendar, with the ability to mark sessions as favourites.

Built with [vkurko/calendar](https://github.com/vkurko/calendar)
(`@event-calendar/build`), vendored into `vendor/` so the app is fully
self-contained — **no build step required**. Serve the folder over HTTP (or
host it as static files, e.g. on GitHub Pages) so that `fetch` works — see
*Running it* below.

## Features

- **Calendar views** — Agenda (list), Day, By venue (resource columns),
  Week and Month.
- **Live schedule data** fetched from `https://www.emfcamp.org/schedule/2026.json`
  (this endpoint is CORS-enabled, so the fetch works from any origin).
- **Colour-coded by session type** (talk, workshop, DJ set, performance, …)
  with a legend in the *Types* filter.
- **Filtering** by type, by venue, by free-text search (title, people,
  venue, description), and a *Favourites only* toggle.
- **Click a session to open its page on emfcamp.org** in a new tab (for the
  full details, and to add/remove it from your favourites there).
- **Favourites highlighting** — paste your personal `favourites.json` to mark
  the sessions you've starred with a ★ and filter to just those.

## Running it

Because browsers restrict `fetch` over `file://`, serve the folder over HTTP:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

Any static host works too — see *Deploying to GitHub Pages* below.

## Favourites

emfcamp.org exposes your starred sessions at a personal, tokenised URL:

```
https://www.emfcamp.org/favourites.json?token=<your-token>
```

Ideally the app would just fetch that, but the endpoint **sends no CORS
headers**, so a browser blocks a hosted page from reading it cross-origin.
Rather than route your token through a third-party CORS proxy (which would
expose it), favourites are loaded by **pasting the data in**:

1. Open the **★ My favourites** panel in the toolbar.
2. Click the **favourites.json** link (or paste your tokenised URL into the
   box and press *Load* — a direct fetch is attempted first).
3. If the fetch is CORS-blocked, open the link, copy the JSON, and paste the
   contents into the box, then press *Load favourites*.

The favourited session IDs (and the text you pasted) are cached in
`localStorage`, so they persist across reloads. This is **read-only** — to
change your favourites, click a session to open it on emfcamp.org and star it
there. It also accepts a plain array of IDs, e.g. `[206, 76, 18]`.

Nothing about your token ever leaves your browser: there's no server and no
third-party proxy involved.

## Deploying to GitHub Pages

`.github/workflows/deploy.yml` publishes the site on every push to `main`
using the official GitHub Pages actions (no build step — the folder is
uploaded as-is).

One-time setup: in the repository, go to **Settings → Pages → Build and
deployment → Source** and select **GitHub Actions**. After the next push to
`main`, the site is served at `https://<user>.github.io/<repo>/`.

## Files

| File | Purpose |
|------|---------|
| `index.html` | Page shell, toolbar and favourites panel markup |
| `app.js` | Data loading, filtering, calendar setup, favourites |
| `styles.css` | Dark theme and layout |
| `vendor/event-calendar.min.js` / `.css` | vkurko/calendar, vendored (MIT) |
| `.github/workflows/deploy.yml` | GitHub Pages deployment |
