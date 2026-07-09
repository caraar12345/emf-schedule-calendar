/* EMF 2026 Schedule calendar */
(function () {
  "use strict";

  var JSON_URL = "https://www.emfcamp.org/schedule/2026.json";
  var FAV_IDS_KEY = "emf2026_fav_ids";
  var FAV_TEXT_KEY = "emf2026_fav_text";
  var FAV_URL_KEY = "emf2026_fav_url";
  var BANNER_KEY = "emf2026_banner_dismissed";

  // Colour per session type. Dark text is used on all of these.
  var TYPE_COLORS = {
    talk: "#6ea8fe",
    workshop: "#63d2b0",
    familyworkshop: "#a6e05f",
    djset: "#ff8fb1",
    music: "#c792ea",
    performance: "#ffb86b",
    meetup: "#ffd166",
    film: "#8be9fd"
  };
  var DEFAULT_COLOR = "#9aa4b2";

  function typeColor(t) { return TYPE_COLORS[t] || DEFAULT_COLOR; }
  function typeLabel(t) {
    return ({
      talk: "Talk", workshop: "Workshop", familyworkshop: "Family workshop",
      djset: "DJ set", music: "Music", performance: "Performance",
      meetup: "Meetup", film: "Film"
    })[t] || t;
  }

  // ---- Favourites (read-only, sourced from the user's favourites.json) ----
  function loadFavIds() {
    try { return new Set(JSON.parse(localStorage.getItem(FAV_IDS_KEY) || "[]")); }
    catch (e) { return new Set(); }
  }
  var favs = loadFavIds();
  function isFav(id) { return favs.has(id); }

  // ---- State ----
  var rawItems = [];
  var allEvents = [];
  var venues = [];
  var ec = null;

  var els = {
    status: document.getElementById("status"),
    reload: document.getElementById("reload"),
    search: document.getElementById("search"),
    favOnly: document.getElementById("fav-only"),
    typeFilters: document.getElementById("type-filters"),
    venueFilters: document.getElementById("venue-filters"),
    daySelect: document.getElementById("day-select"),
    banner: document.getElementById("banner"),
    bannerText: document.getElementById("banner-text"),
    bannerClose: document.getElementById("banner-close"),
    favInput: document.getElementById("fav-input"),
    favLoad: document.getElementById("fav-load"),
    favClear: document.getElementById("fav-clear"),
    favStatus: document.getElementById("fav-status"),
    favOpenLink: document.getElementById("fav-open-link")
  };

  var selectedTypes = new Set();
  var selectedVenues = new Set();

  function setStatus(msg) { els.status.textContent = msg || ""; }
  function showBanner(msg) { els.bannerText.textContent = msg; els.banner.hidden = false; }

  // ---- Data loading ----
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function toLocalIso(s) { return String(s).replace(" ", "T"); }

  function buildEvents() {
    allEvents = [];
    var venueSet = new Set();
    rawItems.forEach(function (item) {
      (item.occurrences || []).forEach(function (occ) {
        venueSet.add(occ.venue);
        allEvents.push({
          id: item.id + ":" + occ.occurrence_num,
          resourceId: occ.venue,
          start: toLocalIso(occ.start_date),
          end: toLocalIso(occ.end_date),
          title: item.title,
          backgroundColor: typeColor(item.type),
          textColor: "#0e1116",
          extendedProps: {
            itemId: item.id,
            type: item.type,
            venue: occ.venue,
            names: item.names || "",
            description: item.description || item.short_description || "",
            link: item.link
          }
        });
      });
    });
    venues = Array.from(venueSet).sort();
  }

  function eventMatchesFilters(ev) {
    var p = ev.extendedProps;
    if (els.favOnly.checked && !isFav(p.itemId)) return false;
    if (selectedTypes.size && !selectedTypes.has(p.type)) return false;
    if (selectedVenues.size && !selectedVenues.has(p.venue)) return false;
    var q = els.search.value.trim().toLowerCase();
    if (q) {
      var hay = (ev.title + " " + p.names + " " + p.venue + " " + p.description).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  }

  function visibleEvents() { return allEvents.filter(eventMatchesFilters); }

  function refresh() { if (ec) ec.setOption("events", visibleEvents()); }

  // ---- Favourites input handling ----
  function extractIds(data) {
    // Accept an array of item objects (favourites.json), or an array of ids.
    if (!Array.isArray(data)) throw new Error("Expected a JSON array");
    return data.map(function (x) {
      if (x && typeof x === "object") return x.id;
      return x;
    }).filter(function (n) { return typeof n === "number"; });
  }

  function applyFavIds(ids, sourceLabel) {
    favs = new Set(ids);
    try { localStorage.setItem(FAV_IDS_KEY, JSON.stringify(Array.from(favs))); } catch (e) {}
    var known = ids.filter(function (id) {
      return rawItems.some(function (it) { return it.id === id; });
    }).length;
    els.favStatus.textContent = "★ " + favs.size + " favourite" + (favs.size === 1 ? "" : "s") +
      " loaded" + (rawItems.length ? " (" + known + " matched in schedule)" : "") +
      (sourceLabel ? " · " + sourceLabel : "");
    refresh();
  }

  async function loadFavouritesFromInput() {
    var text = els.favInput.value.trim();
    if (!text) { els.favStatus.textContent = "Paste your favourites.json contents or link first."; return; }
    try { localStorage.setItem(FAV_TEXT_KEY, text); } catch (e) {}

    if (/^https?:\/\//i.test(text)) {
      // A URL was pasted. Keep it for the "open" link, then try a direct fetch.
      els.favOpenLink.href = text;
      try { localStorage.setItem(FAV_URL_KEY, text); } catch (e) {}
      els.favStatus.textContent = "Fetching…";
      try {
        var res = await fetch(text, { cache: "no-cache" });
        if (!res.ok) throw new Error("HTTP " + res.status);
        applyFavIds(extractIds(await res.json()), "fetched");
      } catch (e) {
        els.favStatus.textContent = "";
        showBanner("Couldn't fetch that URL from the browser (emfcamp.org's " +
          "favourites.json sends no CORS headers, so cross-site fetches are " +
          "blocked). Open your favourites.json (link above), copy everything, " +
          "and paste the JSON here instead.");
      }
      return;
    }

    // Otherwise treat the pasted text as raw JSON.
    try {
      applyFavIds(extractIds(JSON.parse(text)), "pasted");
    } catch (e) {
      els.favStatus.textContent = "That doesn't look like valid favourites JSON (" + e.message + ").";
    }
  }

  function clearFavourites() {
    favs = new Set();
    els.favInput.value = "";
    try {
      localStorage.removeItem(FAV_IDS_KEY);
      localStorage.removeItem(FAV_TEXT_KEY);
      localStorage.removeItem(FAV_URL_KEY);
    } catch (e) {}
    els.favStatus.textContent = "Favourites cleared.";
    refresh();
  }

  // ---- Filters UI ----
  function buildFilterUI() {
    // Rebuilt on every load(); reset selections so the checkboxes (recreated
    // unchecked) match the filter state actually applied.
    selectedTypes.clear();
    selectedVenues.clear();
    els.typeFilters.innerHTML = "";
    Object.keys(TYPE_COLORS).forEach(function (t) {
      if (!rawItems.some(function (i) { return i.type === t; })) return;
      var label = document.createElement("label");
      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.addEventListener("change", function () {
        if (cb.checked) selectedTypes.add(t); else selectedTypes.delete(t);
        refresh();
      });
      var sw = document.createElement("span");
      sw.className = "swatch";
      sw.style.background = typeColor(t);
      var txt = document.createElement("span");
      txt.textContent = typeLabel(t);
      label.appendChild(cb); label.appendChild(sw); label.appendChild(txt);
      els.typeFilters.appendChild(label);
    });

    els.venueFilters.innerHTML = "";
    venues.forEach(function (v) {
      var label = document.createElement("label");
      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.addEventListener("change", function () {
        if (cb.checked) selectedVenues.add(v); else selectedVenues.delete(v);
        refresh();
      });
      var txt = document.createElement("span");
      txt.textContent = v;
      label.appendChild(cb); label.appendChild(txt);
      els.venueFilters.appendChild(label);
    });
  }

  function buildDaySelect() {
    var days = {};
    allEvents.forEach(function (e) { days[e.start.slice(0, 10)] = true; });
    var keys = Object.keys(days).sort();
    els.daySelect.innerHTML = "";
    keys.forEach(function (d) {
      var opt = document.createElement("option");
      opt.value = d;
      var dt = new Date(d + "T12:00:00");
      opt.textContent = dt.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
      els.daySelect.appendChild(opt);
    });
    return keys;
  }

  // ---- Calendar ----
  function eventContent(info) {
    var ev = info.event;
    var fav = isFav(ev.extendedProps.itemId);
    var star = fav ? '<span class="fav-star">★</span>' : "";
    var venue = ev.extendedProps.venue;
    var timeTxt = info.timeText ? '<div class="ec-event-time">' + info.timeText + "</div>" : "";
    var durationMin = ev.end ? (ev.end - ev.start) / 60000 : Infinity;
    var classNames = durationMin <= 30 ? ["ec-event-compact"] : [];
    return {
      html: timeTxt +
        '<div class="ec-event-title">' + escapeHtml(ev.title) + star + "</div>" +
        '<div class="ec-event-tag-venue">' + escapeHtml(venue) + "</div>",
      classNames: classNames
    };
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }

  function initCalendar(firstDay) {
    ec = new EventCalendar(document.getElementById("ec"), {
      view: "timeGridDay",
      date: firstDay,
      firstDay: 1,
      nowIndicator: true,
      slotMinTime: "00:00:00",
      slotMaxTime: "24:00:00",
      scrollTime: "08:00:00",
      slotDuration: "00:30:00",
      allDaySlot: false,
      dayMaxEvents: true,
      height: "100%",
      editable: false,
      eventStartEditable: false,
      eventDurationEditable: false,
      headerToolbar: {
        start: "prev,next today",
        center: "title",
        end: "listDay,timeGridDay,resourceTimeGridDay,timeGridWeek,dayGridMonth"
      },
      buttonText: {
        today: "Today",
        listDay: "Agenda",
        timeGridDay: "Day",
        resourceTimeGridDay: "By venue",
        timeGridWeek: "Week",
        dayGridMonth: "Month"
      },
      resources: venues.map(function (v) { return { id: v, title: v }; }),
      events: visibleEvents(),
      eventContent: eventContent,
      eventClick: function (info) {
        // Open the session's page on emfcamp.org in a new tab.
        if (info.jsEvent) info.jsEvent.preventDefault();
        var link = info.event.extendedProps.link;
        if (link) window.open(link, "_blank", "noopener");
      },
      datesSet: function (info) {
        var d = info.start ? isoDate(info.start) : null;
        if (d && els.daySelect.value !== d) {
          for (var i = 0; i < els.daySelect.options.length; i++) {
            if (els.daySelect.options[i].value === d) { els.daySelect.value = d; break; }
          }
        }
      }
    });
  }

  function isoDate(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  // ---- Load ----
  async function load() {
    setStatus("Loading schedule…");
    els.reload.disabled = true;
    try {
      var res = await fetch(JSON_URL, { cache: "no-cache" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      rawItems = await res.json();
      buildEvents();
      buildFilterUI();
      var days = buildDaySelect();
      var firstDay = days[0] || "2026-07-16";
      if (!ec) { initCalendar(firstDay); }
      else {
        ec.setOption("resources", venues.map(function (v) { return { id: v, title: v }; }));
        refresh();
      }
      setStatus(rawItems.length + " sessions · " + allEvents.length + " occurrences");
      if (favs.size) applyFavIds(Array.from(favs), "saved");
    } catch (e) {
      setStatus("Failed to load schedule");
      showBanner("Could not load the schedule from emfcamp.org (" + e.message +
        "). Check your connection and press Reload.");
    } finally {
      els.reload.disabled = false;
    }
  }

  // ---- Restore saved favourites input ----
  function restoreFavUI() {
    try {
      var savedText = localStorage.getItem(FAV_TEXT_KEY);
      var savedUrl = localStorage.getItem(FAV_URL_KEY);
      if (savedText) els.favInput.value = savedText;
      if (savedUrl) els.favOpenLink.href = savedUrl;
      if (favs.size) {
        els.favStatus.textContent = "★ " + favs.size + " favourite" +
          (favs.size === 1 ? "" : "s") + " loaded (saved)";
      }
    } catch (e) {}
  }

  // ---- Wire up ----
  els.reload.addEventListener("click", load);
  els.daySelect.addEventListener("change", function () {
    if (ec) ec.setOption("date", els.daySelect.value);
  });
  els.search.addEventListener("input", debounce(refresh, 150));
  els.favOnly.addEventListener("change", refresh);
  els.favLoad.addEventListener("click", loadFavouritesFromInput);
  els.favClear.addEventListener("click", clearFavourites);
  els.bannerClose.addEventListener("click", function () {
    els.banner.hidden = true;
    try { localStorage.setItem(BANNER_KEY, "1"); } catch (e) {}
  });

  function debounce(fn, ms) {
    var t;
    return function () { clearTimeout(t); t = setTimeout(fn, ms); };
  }

  restoreFavUI();
  load();
})();
