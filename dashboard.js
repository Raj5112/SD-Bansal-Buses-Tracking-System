// Dashboard UI: sidebar profile, bus select, start/stop buttons, stops list.
// GPS / Firebase tracking logic lives in script.js (untouched here).
(function () {
    const $ = id => document.getElementById(id);

    // ---- Mobile sidebar ----
    $("menuBtn").addEventListener("click", () => document.body.classList.toggle("nav-open"));
    $("overlay").addEventListener("click", () => document.body.classList.remove("nav-open"));

    // ---- Student profile + photo (the photo is saved only in this phone/browser) ----
    function showPhoto(src) {
        if (!src) return;
        $("photo").src = src;
        $("avatar").classList.add("has-photo");
    }
    function resizeToDataUrl(file, cb) {
        const img = new Image();
        img.onload = () => {
            const s = 160, c = document.createElement("canvas");
            c.width = c.height = s;
            const m = Math.min(img.width, img.height);
            c.getContext("2d").drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, s, s);
            cb(c.toDataURL("image/jpeg", 0.8));
            URL.revokeObjectURL(img.src);
        };
        img.src = URL.createObjectURL(file);
    }

    auth.onAuthStateChanged(async user => {
        if (!user) return;
        const key = "photo_" + user.uid;
        try { showPhoto(localStorage.getItem(key)); } catch (e) {}
        $("photoInput").addEventListener("change", e => {
            const f = e.target.files[0];
            if (!f) return;
            resizeToDataUrl(f, url => {
                showPhoto(url);
                try { localStorage.setItem(key, url); } catch (err) {}
            });
        });

        const prof = (await db.ref("users/" + user.uid).once("value")).val() || {};
        const name = prof.name || "Student";
        $("pName").textContent = name;
        $("pEnr").textContent = prof.enrollment ? "Enrollment: " + prof.enrollment : "";
        $("initials").textContent = name.trim().charAt(0).toUpperCase() || "S";

        // ---- Select bus dropdown ----
        const routes = (await db.ref("routes").once("value")).val() || {};
        const sel = $("busSelect");
        sel.textContent = "";
        Object.keys(routes).filter(id => routes[id]).sort((a, b) => parseInt(a) - parseInt(b)).forEach(id => {
            const o = document.createElement("option");
            o.value = id;
            o.textContent = "Bus " + id + (routes[id].name ? " - " + routes[id].name : "");
            if (id === BUS_ID) o.selected = true;
            sel.appendChild(o);
        });
        sel.addEventListener("change", () => { location.href = "index.html?bus=" + encodeURIComponent(sel.value); });
    });

    // ---- Start / Stop Tracking (start / stop listening to live updates on the student's screen) ----
    let listening = true;
    function setButtons() {
        $("startBtn").disabled = listening;
        $("stopBtn").disabled = !listening;
    }
    // pause = stop the listener and close the connection (saves Firebase simultaneous connections)
    let autoPaused = false;
    function pauseTracking(auto) {
        if (!listening) return;
        listening = false; paused = true; autoPaused = !!auto;
        busRef.off("value", onBusData);
        db.goOffline();
        render();
        setButtons();
    }
    function resumeTracking() {
        if (listening) return;
        db.goOnline();
        listening = true; paused = false; autoPaused = false;
        busRef.on("value", onBusData);
        setButtons();
    }
    $("startBtn").addEventListener("click", resumeTracking);
    $("stopBtn").addEventListener("click", () => pauseTracking(false));

    // If the tab/app goes to the background, release the connection; resume automatically on return
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") pauseTracking(true);
        else if (autoPaused) resumeTracking();
    });
    // Also pause after 15 minutes of inactivity (press Start Tracking to resume)
    let idleTimer = null;
    function resetIdle() {
        clearTimeout(idleTimer);
        idleTimer = setTimeout(() => pauseTracking(true), 15 * 60 * 1000);
    }
    ["click", "touchstart", "keydown", "mousemove"].forEach(e => document.addEventListener(e, resetIdle, { passive: true }));
    resetIdle();
    setButtons();

    // ---- Route stops list (next stop highlight) ----
    let lastSig = "";
    setInterval(() => {
        if (!stops.length) return;
        const next = (hasCoords && latest && !offRoute) ? nextIdx : -1;
        const sig = stops.map(s => s.name + (s.time || "")).join("|") + "#" + next;
        if (sig === lastSig) return;
        lastSig = sig;
        const ol = $("stopList");
        ol.textContent = "";
        stops.forEach((s, i) => {
            const li = document.createElement("li");
            const nm = document.createElement("span");
            nm.textContent = s.name;
            li.appendChild(nm);
            if (s.time) {
                const t = document.createElement("span");
                t.className = "t";
                t.textContent = s.time;
                li.appendChild(t);
            }
            if (next >= 0) li.className = i < next ? "done" : (i === next ? "next" : "");
            ol.appendChild(li);
        });
    }, 1000);
})();
