// =====================================
// SMART COLLEGE BUS TRACKING - STUDENT VIEW
// =====================================

const BUS_ID = new URLSearchParams(location.search).get("bus");
if (!BUS_ID) location.href = "buses.html";
const busRef = db.ref("buses/" + BUS_ID);

let stops = [];   // stops now come from the database (routes/<bus>)

const OFFLINE_AFTER_MS = 30000;   // no update for 30 sec = "Offline"
const OSRM_REFRESH_MS = 20000;    // request the road ETA once every 20 sec
const OFF_ROUTE_KM = 1.5;         // more than 1.5 km from the actual road = "off route"
const OFF_ROUTE_STRAIGHT_KM = 5;  // if the road fails to load, use 5 km straight-line distance
const ARRIVE_KM = 0.05;           // within 50 m = "Arriving now"

// ---- Map ----
let map, routeLine;
function initMap() {
    map = L.map("map").setView(hasCoords ? [stops[0].lat, stops[0].lng] : [22.598080, 75.787638], hasCoords ? 14 : 11);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors", maxZoom: 19
    }).addTo(map);
    if (hasCoords) {
        routeLine = L.polyline(stops.map(s => [s.lat, s.lng]), { color: "blue", weight: 5 }).addTo(map);
        stops.forEach(s => L.marker([s.lat, s.lng]).addTo(map).bindPopup(s.name));
    }
    map.on("dragstart", () => { follow = false; followBtn.textContent = "Follow Bus: OFF"; });
}

// Stops are far apart, so fetch the real road line from OSRM and draw it on the map
let roadPts = null;
async function loadRoadRoute() {
    try {
        const url = "https://router.project-osrm.org/route/v1/driving/" +
                    stops.map(s => s.lng + "," + s.lat).join(";") + "?overview=full&geometries=geojson";
        const data = await (await fetch(url)).json();
        if (data.code === "Ok" && data.routes[0]) {
            roadPts = data.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);
            routeLine.setLatLngs(roadPts);
            if (!busMarker) map.fitBounds(routeLine.getBounds());
        }
    } catch (e) { /* internet/OSRM down: only the straight line will show */ }
}

function distToRoadKm(lat, lng) {
    let m = Infinity;
    for (const p of roadPts) { const d = distanceKm(lat, lng, p[0], p[1]); if (d < m) m = d; }
    return m;
}

const busIcon = L.divIcon({ className: "", html: '<div class="bus-icon">🚌</div>', iconSize: [28, 28], iconAnchor: [14, 14] });

// ---- State ----
let busMarker = null;
let hasCoords = true;       // false = stop coordinates not available yet (only the schedule is shown)
let paused = false;         // true after pressing Stop Tracking
let follow = true;
let latest = null;          // latest data received from Firebase
let nextIdx = 0;            // next stop (index into the stops array)
let offRoute = false;
let osrmEta = null;         // { nextMin, collegeMin, at, idx }
let osrmBusy = false;
let lastOsrmAt = 0;
let animId = null;
let serverOffset = 0;       // Firebase server time - phone time

// ---- HTML elements ----
const $ = id => document.getElementById(id);
const statusText = $("status"), nextStopText = $("nextStop"), etaText = $("eta"),
      etaCollegeText = $("etaCollege"), speedText = $("speed"), updatedText = $("updated"),
      followBtn = $("followBtn");

$("busNumber").textContent = BUS_ID;
$("logoutBtn").addEventListener("click", e => { e.preventDefault(); auth.signOut().then(() => location.href = "login.html"); });

followBtn.addEventListener("click", () => {
    follow = !follow;
    followBtn.textContent = "Follow Bus: " + (follow ? "ON" : "OFF");
});

db.ref(".info/serverTimeOffset").on("value", s => { serverOffset = s.val() || 0; });
const nowMs = () => Date.now() + serverOffset;

// ---- GEO HELPERS START ----
function distanceKm(lat1, lng1, lat2, lng2) {
    const R = 6371, rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
    const a = Math.sin(dLat / 2) ** 2 +
              Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
}

// Which part (segment) of the route the bus is on: nearest point between A -> B
function nearestSegment(lat, lng) {
    const kx = 111.32 * Math.cos(lat * Math.PI / 180), ky = 110.574;   // degree -> km
    let best = { index: 0, t: 0, dist: Infinity };
    for (let i = 0; i < stops.length - 1; i++) {
        const ax = (stops[i].lng - lng) * kx,     ay = (stops[i].lat - lat) * ky;
        const bx = (stops[i + 1].lng - lng) * kx, by = (stops[i + 1].lat - lat) * ky;
        const dx = bx - ax, dy = by - ay;
        const len2 = dx * dx + dy * dy;
        let t = len2 === 0 ? 0 : (-(ax * dx + ay * dy)) / len2;
        t = Math.max(0, Math.min(1, t));
        const px = ax + t * dx, py = ay + t * dy;
        const dist = Math.hypot(px, py);
        if (dist < best.dist) best = { index: i, t, dist };
    }
    return best;
}

// Which stop is next
function findNextStop(seg) {
    const last = stops.length - 1;
    if (seg.index === 0 && seg.t === 0) return 0;               // has not reached the first stop yet
    if (seg.index === last - 1 && seg.t === 1) return last;     // at the College
    return seg.index + 1;
}

// Remaining route in straight-line km: bus -> next stop -> remaining stops
function remainingKm(lat, lng, idx) {
    let km = distanceKm(lat, lng, stops[idx].lat, stops[idx].lng);
    for (let i = idx; i < stops.length - 1; i++) {
        km += distanceKm(stops[i].lat, stops[i].lng, stops[i + 1].lat, stops[i + 1].lng);
    }
    return km;
}
// ---- GEO HELPERS END ----

// ---- Move the marker smoothly ----
function moveBusMarker(newPos) {
    if (!busMarker) {
        busMarker = L.marker(newPos, { icon: busIcon }).addTo(map).bindPopup("College Bus " + BUS_ID);
        map.setView(newPos, 16);
        return;
    }
    const from = busMarker.getLatLng(), to = L.latLng(newPos), t0 = performance.now(), dur = 1000;
    if (animId) cancelAnimationFrame(animId);
    (function step(t) {
        const k = Math.min(1, (t - t0) / dur);
        busMarker.setLatLng([from.lat + (to.lat - from.lat) * k, from.lng + (to.lng - from.lng) * k]);
        if (k < 1) animId = requestAnimationFrame(step);
    })(t0);
    if (follow) map.panTo(newPos, { animate: true, duration: 1 });
}

// ---- Road ETA (OSRM free server) - if it fails, the straight-line ETA is used ----
async function fetchRoadEta() {
    if (osrmBusy || !latest || offRoute || !hasCoords) return;
    if (Date.now() - lastOsrmAt < OSRM_REFRESH_MS) return;
    osrmBusy = true; lastOsrmAt = Date.now();
    const idx = nextIdx;
    try {
        const pts = [[latest.lng, latest.lat], ...stops.slice(idx).map(s => [s.lng, s.lat])];
        const url = "https://router.project-osrm.org/route/v1/driving/" +
                    pts.map(p => p.join(",")).join(";") + "?overview=false";
        const res = await fetch(url);
        const data = await res.json();
        if (data.code === "Ok" && data.routes[0]) {
            const legs = data.routes[0].legs;
            osrmEta = {
                nextMin: Math.max(1, Math.ceil(legs[0].duration / 60)),
                collegeMin: Math.max(1, Math.ceil(data.routes[0].duration / 60)),
                at: Date.now(), idx
            };
            render();
        }
    } catch (e) { /* internet/OSRM down: the fallback is used */ }
    osrmBusy = false;
}

// ---- Show on screen ----
function isLive() {
    return !!latest && latest.online !== false && (nowMs() - (latest.time || 0)) < OFFLINE_AFTER_MS;
}

const fmt = m => "Approximately " + m + " minute" + (m > 1 ? "s" : "");

function render() {
    if (!latest) return;
    if (paused) { statusText.textContent = "Tracking paused"; statusText.className = ""; return; }
    const live = isLive();

    statusText.textContent = live ? "Live 🟢" : "Offline (driver not sharing)";
    statusText.className = live ? "live" : "";
    updatedText.textContent = new Date(latest.time || 0).toLocaleTimeString();
    speedText.textContent = Math.round(latest.speed || 0) + " km/h";
    if (busMarker) busMarker.setOpacity(live ? 1 : 0.5);

    if (!hasCoords) {
        nextStopText.textContent = "Stop locations not added yet";
        etaText.textContent = etaCollegeText.textContent = "--";
        return;
    }

    if (offRoute) {
        nextStopText.textContent = "Bus is away from its route";
        etaText.textContent = etaCollegeText.textContent = "--";
        return;
    }

    nextStopText.textContent = stops[nextIdx].name;

    if (!live) {                       // do not show a stale ETA while offline
        etaText.textContent = etaCollegeText.textContent = "--";
        return;
    }

    const toNextKm = distanceKm(latest.lat, latest.lng, stops[nextIdx].lat, stops[nextIdx].lng);
    const effSpeed = Math.max(latest.speed || 0, 15);    // if stopped, assume 15 km/h

    let nextMin, collegeMin;
    if (osrmEta && osrmEta.idx === nextIdx && Date.now() - osrmEta.at < 60000) {
        nextMin = osrmEta.nextMin; collegeMin = osrmEta.collegeMin;
    } else {
        nextMin = Math.max(1, Math.ceil(toNextKm / effSpeed * 60));
        collegeMin = Math.max(1, Math.ceil(remainingKm(latest.lat, latest.lng, nextIdx) / effSpeed * 60));
    }

    etaText.textContent = toNextKm < ARRIVE_KM ? "Arriving now" : fmt(nextMin);
    const toCollegeKm = distanceKm(latest.lat, latest.lng, stops[stops.length - 1].lat, stops[stops.length - 1].lng);
    etaCollegeText.textContent = toCollegeKm < ARRIVE_KM ? "Arrived" : fmt(collegeMin);
}

// ---- Live data from Firebase (the listener is a named function so Start/Stop can use it) ----
function onBusData(snap) {
    const d = snap.val();
    if (!d || typeof d.lat !== "number" || typeof d.lng !== "number") return;

    latest = d;
    moveBusMarker([d.lat, d.lng]);

    if (!hasCoords) { render(); return; }   // schedule mode: only the bus marker
    const seg = nearestSegment(d.lat, d.lng);
    offRoute = roadPts ? distToRoadKm(d.lat, d.lng) > OFF_ROUTE_KM : seg.dist > OFF_ROUTE_STRAIGHT_KM;
    nextIdx = findNextStop(seg);

    render();
    if (isLive()) fetchRoadEta();
}

function boot() {
    initMap();
    // ---- Live data from Firebase ----
    busRef.on("value", onBusData);

    setInterval(() => { render(); if (isLive()) fetchRoadEta(); }, 5000);
    setTimeout(() => map.invalidateSize(), 500);
    if (hasCoords) loadRoadRoute();
}

let booted = false;
auth.onAuthStateChanged(async user => {
    if (!user) { location.href = "login.html"; return; }
    if (booted || !BUS_ID) return;
    const r = (await db.ref("routes/" + BUS_ID).once("value")).val();
    if (!r || !r.stops) { statusText.textContent = "Bus not found"; nextStopText.textContent = "--"; return; }
    booted = true;
    stops = Object.values(r.stops);
    hasCoords = stops.every(s => typeof s.lat === "number" && typeof s.lng === "number");
    $("busNumber").textContent = BUS_ID + (r.reg ? " (" + r.reg + ")" : "");
    $("routeName").textContent = r.name || "--";
    boot();
});
