/* EMF 2026 Schedule calendar */
(function () {
  "use strict";

  var JSON_URL = "https://www.emfcamp.org/schedule/2026.json";
  var FAV_API = "https://www.emfcamp.org/api/schedule-item/"; // + id + "/favourite"
  var FAV_KEY = "emf2026_favs";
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

  // ---- Favourites (localStorage) ----
  function loadFavs() {
    try { return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]")); }
    catch (e) { return new Set(); }
  }
  function saveFavs(set) {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(set))); } catch (e) {}
  }
  var favs = loadFavs();
  function isFav(id) { return favs.has(id); }
  function setFav(id, on) {
    if (on) favs.add(id); else favs.delete(id);
    saveFavs(favs);
  }

  // ---- State ----
  var rawItems = [];        // schedule items from JSON
  var allEvents = [];       // flattened calendar events
  var venues = [];          // unique venue names
  var ec = null;            // calendar instance
  var syncWarned = false;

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
    overlay: document.getElementById("detail-overlay")
  };

  var selectedTypes = new Set();  // empty = all
  var selectedVenues = new Set(); // empty = all

  function setStatus(msg) { els.status.textContent = msg || ""; }

  function showBanner(msg) {
    els.bannerText.textContent = msg;
    els.banner.hidden = false;
  }

  // ---- Data loading ----
  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  // "2026-07-16 11:00:00" -> "2026-07-16T11:00:00" (naive local time)
  function toLocalIso(s) { return String(s).replace(" ", "T"); }

  function buildEvents() {
    allEvents = [];
    var venueSet = new Set();
    rawItems.forEach(function (item) {
      // Seed local favourites from the server-provided flag the first time.
      if (item.is_fave && !favs.has(item.id)) { favs.add(item.id); }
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
            pronouns: item.pronouns || "",
            description: item.description || item.short_description || "",
            link: item.link,
            mapLink: occ.map_link
          }
        });
      });
    });
    saveFavs(favs);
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

  function refresh() {
    if (!ec) return;
    ec.setOption("events", visibleEvents());
  }

  // ---- Favourite toggling ----
  function updateStarsFor(itemId) {
    // Re-render so event stars reflect new state, and update open dialog.
    refresh();
    var favBtn = document.getElementById("detail-fav");
    if (favBtn && favBtn.dataset.itemId == String(itemId)) {
      applyFavBtn(favBtn, isFav(itemId));
    }
  }

  function applyFavBtn(btn, on) {
    btn.classList.toggle("is-fav", on);
    btn.textContent = on ? "★ Favourited" : "☆ Add favourite";
  }

  async function toggleFav(itemId) {
    var want = !isFav(itemId);
    setFav(itemId, want);          // optimistic local update
    updateStarsFor(itemId);
    try {
      var res = await fetch(FAV_API + itemId + "/favourite", {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json; charset=utf-8" },
        body: "{}"
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      var data = await res.json();
      setFav(itemId, !!data.is_favourite); // adopt server truth
      updateStarsFor(itemId);
      setStatus("Favourites synced with emfcamp.org");
    } catch (e) {
      // Cross-origin PUT is blocked unless you are logged in on emfcamp.org
      // and this page is served from that origin. Keep the local favourite.
      if (!syncWarned) {
        syncWarned = true;
        showBanner("Heads up: favourites are saved in this browser. Live sync to " +
          "emfcamp.org only works when you're signed in there and this page is " +
          "served from emfcamp.org (the favourite API blocks cross-site requests).");
      }
      setStatus("Saved locally (emfcamp.org sync unavailable)");
    }
  }

  // ---- Detail dialog ----
  function openDetail(ev) {
    var p = ev.extendedProps;
    document.getElementById("detail-type").textContent = typeLabel(p.type);
    document.getElementById("detail-type").style.background = typeColor(p.type);
    document.getElementById("detail-title").textContent = ev.title;

    var start = ev.start, end = ev.end;
    var dayFmt = { weekday: "long", day: "numeric", month: "long" };
    var timeFmt = { hour: "2-digit", minute: "2-digit" };
    var when = start.toLocaleDateString(undefined, dayFmt) + ", " +
      start.toLocaleTimeString(undefined, timeFmt) + " – " +
      end.toLocaleTimeString(undefined, timeFmt);
    document.getElementById("detail-when").textContent = when;

    var where = document.getElementById("detail-where");
    where.textContent = "📍 " + p.venue;
    var names = document.getElementById("detail-names");
    names.textContent = p.names ? ("👤 " + p.names + (p.pronouns ? " (" + p.pronouns + ")" : "")) : "";
    names.style.display = p.names ? "" : "none";

    document.getElementById("detail-desc").textContent = p.description || "";

    var link = document.getElementById("detail-link");
    link.href = p.link;

    var favBtn = document.getElementById("detail-fav");
    favBtn.dataset.itemId = p.itemId;
    applyFavBtn(favBtn, isFav(p.itemId));
    favBtn.onclick = function () { toggleFav(p.itemId); };

    els.overlay.hidden = false;
  }
  function closeDetail() { els.overlay.hidden = true; }

  // ---- Filters UI ----
  function buildFilterUI() {
    // Types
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

    // Venues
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
    els.daySelect.addEventListener("change", function () {
      if (ec) ec.setOption("date", els.daySelect.value);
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
    return {
      html: timeTxt +
        '<div class="ec-event-title">' + escapeHtml(ev.title) + star + "</div>" +
        '<div class="ec-event-tag-venue">' + escapeHtml(venue) + "</div>"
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
      slotHeight: 22,
      allDaySlot: false,
      dayMaxEvents: true,
      height: "100%",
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
      views: {
        resourceTimeGridDay: { pointer: true }
      },
      resources: venues.map(function (v) { return { id: v, title: v }; }),
      events: visibleEvents(),
      eventContent: eventContent,
      eventClick: function (info) {
        info.jsEvent && info.jsEvent.preventDefault();
        openDetail(info.event);
      },
      datesSet: function (info) {
        // keep the day selector roughly in sync
        var d = info.start ? isoDate(info.start) : null;
        if (d && els.daySelect.value !== d) {
          // only set if it's an available option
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
      else { ec.setOption("resources", venues.map(function (v) { return { id: v, title: v }; })); refresh(); }
      setStatus(rawItems.length + " sessions · " + allEvents.length + " occurrences");
    } catch (e) {
      setStatus("Failed to load schedule");
      showBanner("Could not load the schedule from emfcamp.org (" + e.message +
        "). Check your connection and press Reload.");
    } finally {
      els.reload.disabled = false;
    }
  }

  // ---- Wire up ----
  els.reload.addEventListener("click", load);
  els.search.addEventListener("input", debounce(refresh, 150));
  els.favOnly.addEventListener("change", refresh);
  els.bannerClose.addEventListener("click", function () {
    els.banner.hidden = true;
    try { localStorage.setItem(BANNER_KEY, "1"); } catch (e) {}
  });
  document.getElementById("detail-close").addEventListener("click", closeDetail);
  els.overlay.addEventListener("click", function (e) {
    if (e.target === els.overlay) closeDetail();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeDetail();
  });

  function debounce(fn, ms) {
    var t;
    return function () { clearTimeout(t); t = setTimeout(fn, ms); };
  }

  load();
})();
