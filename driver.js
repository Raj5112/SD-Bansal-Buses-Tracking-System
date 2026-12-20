// =====================================
// DRIVER PAGE - sends the phone's GPS location to Firebase
// =====================================

const SEND_EVERY_MS = 5000;   // Write to Firebase once every 5 sec (saves quota + battery)

const startShare = document.getElementById("startShare");
const stopShare = document.getElementById("stopShare");
const sendStatus = document.getElementById("sendStatus");
const msg = document.getElementById("msg");
let BUS_ID = null, busRef = null;   // set after login, from the driver's profile

let watchId = null;
let wakeLock = null;
let lastSent = 0;
let lastCoords = null;   // last GPS reading
let heartbeat = null;    // sends a "still alive" update even when the GPS reading does not change

async function keepScreenOn() {
    try {
        if ("wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen");
    } catch (e) { /* ignore */ }
}
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && watchId !== null) keepScreenOn();
});

startShare.addEventListener("click", () => {
    if (watchId !== null) return;
    if (!busRef) { msg.textContent = "Please log in with a driver account first."; return; }

    if (!navigator.geolocation) {
        msg.textContent = "GPS is not supported on this phone/browser.";
        return;
    }

    // Mark the bus offline automatically if the driver's internet/app disconnects
    busRef.onDisconnect().update({ online: false });

    lastSent = 0;
    heartbeat = setInterval(() => {
        if (lastCoords && Date.now() - lastSent >= 10000) send(lastCoords);
    }, 5000);
    watchId = navigator.geolocation.watchPosition(onPosition, onError, {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 15000
    });

    keepScreenOn();
    sendStatus.textContent = "Getting GPS...";
    sendStatus.className = "off";
    msg.textContent = "";
});

stopShare.addEventListener("click", () => {
    if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
    }
    if (wakeLock) { wakeLock.release(); wakeLock = null; }
    clearInterval(heartbeat); heartbeat = null; lastCoords = null;
    busRef.update({ online: false });
    sendStatus.textContent = "Stopped";
    sendStatus.className = "off";
});

function onPosition(pos) {
    const c = pos.coords;
    const speedKmh = c.speed != null ? c.speed * 3.6 : 0; // m/s -> km/h

    // Show every reading on screen
    document.getElementById("lat").textContent = c.latitude.toFixed(6);
    document.getElementById("lng").textContent = c.longitude.toFixed(6);
    document.getElementById("spd").textContent = Math.round(speedKmh) + " km/h";
    document.getElementById("acc").textContent = "±" + Math.round(c.accuracy) + " m";
    sendStatus.textContent = "Sharing 🟢";
    sendStatus.className = "on";

    lastCoords = c;

    // Send to Firebase only every SEND_EVERY_MS
    if (Date.now() - lastSent < SEND_EVERY_MS) return;
    send(c);
}

function send(c) {
    lastSent = Date.now();
    busRef.set({
        lat: c.latitude,
        lng: c.longitude,
        speed: c.speed != null ? c.speed * 3.6 : 0,
        heading: c.heading,
        accuracy: c.accuracy,
        time: firebase.database.ServerValue.TIMESTAMP,   // server time
        online: true
    });
}

function onError(err) {
    const texts = {
        1: "Location permission denied. Please allow it in your browser settings.",
        2: "No GPS signal. Please turn on Location (GPS).",
        3: "GPS timed out. Please try again."
    };
    msg.textContent = texts[err.code] || err.message;
    sendStatus.textContent = "Error";
    sendStatus.className = "off";
}

// ---- Saving stop locations (drive the route once, press the button at each stop) ----
let routeStops = [];
const recMsg = document.getElementById("recMsg");

async function loadStops() {
    const r = (await db.ref("routes/" + BUS_ID).once("value")).val();
    routeStops = r && r.stops ? Object.values(r.stops) : [];
    renderRec();
}
const isSaved = s => typeof s.lat === "number" && typeof s.lng === "number";
function renderRec() {
    const i = routeStops.findIndex(s => !isSaved(s));
    document.getElementById("recNext").textContent = !routeStops.length ? "Route not found" : (i < 0 ? "All stops saved ✅" : routeStops[i].name + (routeStops[i].time ? " (" + routeStops[i].time + ")" : ""));
    document.getElementById("recCount").textContent = routeStops.filter(isSaved).length + " / " + routeStops.length;
    document.getElementById("saveStop").disabled = i < 0;
}
document.getElementById("saveStop").addEventListener("click", () => {
    const i = routeStops.findIndex(s => !isSaved(s));
    if (i < 0 || !busRef) return;
    recMsg.textContent = "Getting GPS...";
    navigator.geolocation.getCurrentPosition(pos => {
        const c = pos.coords;
        db.ref("routes/" + BUS_ID + "/stops/" + i).update({ lat: c.latitude, lng: c.longitude }).then(() => {
            routeStops[i].lat = c.latitude; routeStops[i].lng = c.longitude;
            recMsg.textContent = "Saved: " + routeStops[i].name + (c.accuracy > 50 ? " (GPS accuracy low: ±" + Math.round(c.accuracy) + " m, try again in a moment)" : "");
            renderRec();
        }).catch(e => { recMsg.textContent = "Could not save: " + e.message; });
    }, () => { recMsg.textContent = "Could not get GPS. Turn on Location and allow access."; },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
});
document.getElementById("undoStop").addEventListener("click", () => {
    let i = -1;
    routeStops.forEach((s, k) => { if (isSaved(s) && s.name !== "College") i = k; });   // the College coordinate stays fixed
    if (i < 0 || !busRef) return;
    db.ref("routes/" + BUS_ID + "/stops/" + i).update({ lat: null, lng: null }).then(() => {
        recMsg.textContent = "Removed: " + routeStops[i].name;
        delete routeStops[i].lat; delete routeStops[i].lng;
        renderRec();
    });
});

// ---- Login check: the driver's bus is assigned automatically ----
document.getElementById("logoutBtn").addEventListener("click", e => {
    e.preventDefault();
    auth.signOut().then(() => location.href = "login.html");
});
auth.onAuthStateChanged(async user => {
    if (!user) { location.href = "login.html"; return; }
    const prof = (await db.ref("users/" + user.uid).once("value")).val();
    if (!prof || prof.role !== "driver" || !prof.bus) {
        msg.textContent = "This is not a driver account.";
        startShare.disabled = true;
        return;
    }
    BUS_ID = String(prof.bus);
    busRef = db.ref("buses/" + BUS_ID);
    document.getElementById("busNumber").textContent = BUS_ID;
    loadStops();
});
