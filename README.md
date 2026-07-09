# EMF 2026 Schedule Calendar

A single-page app for browsing the [Electromagnetic Field 2026](https://www.emfcamp.org/)
schedule as a calendar, with the ability to mark sessions as favourites.

Built with [vkurko/calendar](https://github.com/vkurko/calendar)
(`@event-calendar/build`), vendored into `vendor/` so the app is fully
self-contained — **no build step and no server required**. Just open
`index.html` or host the folder as static files.

## Features

- **Calendar views** — Agenda (list), Day, By venue (resource columns),
  Week and Month.
- **Live schedule data** fetched from `https://www.emfcamp.org/schedule/2026.json`
  (this endpoint is CORS-enabled, so the fetch works from any origin).
- **Colour-coded by session type** (talk, workshop, DJ set, performance, …)
  with a legend in the *Types* filter.
- **Filtering** by type, by venue, by free-text search (title, people,
  venue, description), and a *Favourites only* toggle.
- **Session detail dialog** with description, time, venue, presenters, a
  favourite button, and a link to the session on emfcamp.org.
- **Favourites** persisted in the browser (`localStorage`).

## Running it

Because browsers restrict `fetch` over `file://`, serve the folder over HTTP:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

Any static host (GitHub Pages, Netlify, S3, …) works too.

## About favourites & the emfcamp.org API

Marking a favourite on emfcamp.org is a same-origin, cookie-authenticated
`PUT` to `https://www.emfcamp.org/api/schedule-item/<id>/favourite`.

That endpoint **does not send CORS headers**, so a browser will block the
request from any origin other than `www.emfcamp.org` itself. There is no
pure client-side way around this (and the site sets `frame-ancestors 'none'`,
so it can't be iframed either).

This app therefore handles favourites as follows:

1. **Local first** — toggling a favourite is stored immediately in
   `localStorage`, so the *Favourites only* filter and the stars always work,
   regardless of where the app is hosted.
2. **Best-effort live sync** — it also attempts the real `PUT` with
   `credentials: "include"`. This succeeds **only** if the page is served from
   `www.emfcamp.org` and you're signed in there; otherwise the cross-site
   request is blocked and the app falls back to the local favourite (a
   one-time notice explains this).

If you want true server-side sync, the app would need to be served from the
emfcamp.org origin, or emfcamp would need to add CORS headers (with a specific
`Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials: true`) to
the favourite endpoint.

## Files

| File | Purpose |
|------|---------|
| `index.html` | Page shell, toolbar and detail dialog markup |
| `app.js` | Data loading, filtering, calendar setup, favourites |
| `styles.css` | Dark theme and layout |
| `vendor/event-calendar.min.js` / `.css` | vkurko/calendar, vendored (MIT) |
