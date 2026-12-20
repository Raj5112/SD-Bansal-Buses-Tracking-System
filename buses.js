// Student: list of all buses
const $ = id => document.getElementById(id);
let all = [];

$("logoutBtn").addEventListener("click", e => { e.preventDefault(); auth.signOut().then(() => location.href = "login.html"); });
$("search").addEventListener("input", () => render($("search").value.trim().toLowerCase()));

function render(q) {
    const grid = $("grid");
    grid.textContent = "";
    const list = all.filter(b => !q || b.id.toLowerCase().includes(q) || (b.reg || "").toLowerCase().includes(q));
    $("empty").textContent = list.length ? "" : "No buses found.";
    list.forEach(b => {
        const card = document.createElement("div");
        card.className = "bus-card";
        [["num", "Bus " + b.id], ["reg", b.reg || ""], ["rname", (b.name || "") + (b.start ? " · Starts " + b.start : "")]].forEach(([cls, text]) => {
            const d = document.createElement("div");
            d.className = cls; d.textContent = text; card.appendChild(d);
        });
        card.addEventListener("click", () => { location.href = "index.html?bus=" + encodeURIComponent(b.id); });
        grid.appendChild(card);
    });
}

auth.onAuthStateChanged(async user => {
    if (!user) { location.href = "login.html"; return; }
    const prof = (await db.ref("users/" + user.uid).once("value")).val();
    if (prof && prof.role === "driver") { location.href = "driver.html"; return; }
    $("hello").textContent = prof && prof.name ? "Hi, " + prof.name : "";
    const routes = (await db.ref("routes").once("value")).val() || {};
    all = Object.keys(routes).filter(id => routes[id]).sort((a, b) => parseInt(a) - parseInt(b)).map(id => ({ id, ...routes[id] }));
    render("");
});
