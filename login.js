// Login / Register page
const $ = id => document.getElementById(id);
let mode = "login";

function setMode(m) {
    mode = m;
    $("tabLogin").classList.toggle("active", m === "login");
    $("tabReg").classList.toggle("active", m === "register");
    $("nameBox").style.display = m === "register" ? "block" : "none";
    $("goBtn").textContent = m === "register" ? "Register" : "Login";
    $("msg").textContent = "";
}
$("tabLogin").addEventListener("click", () => setMode("login"));
$("tabReg").addEventListener("click", () => setMode("register"));
["name", "enr", "pw"].forEach(id => $(id).addEventListener("keydown", e => { if (e.key === "Enter") go(); }));
$("goBtn").addEventListener("click", go);

function errText(e) {
    const t = {
        "auth/email-already-in-use": "This enrollment number is already registered. Please log in.",
        "auth/invalid-credential": "Incorrect enrollment number or password.",
        "auth/user-not-found": "Incorrect enrollment number or password.",
        "auth/wrong-password": "Incorrect enrollment number or password.",
        "auth/weak-password": "Password must be at least 6 characters.",
        "auth/network-request-failed": "Please check your internet connection.",
        "auth/operation-not-allowed": "Email/Password sign-in is not enabled in Firebase."
    };
    return t[e.code] || e.message;
}

// After login, send the user to the right page based on role
async function goNext(user) {
    const prof = (await db.ref("users/" + user.uid).once("value")).val();
    if (!prof) { $("msg").textContent = "No profile found for this account."; await auth.signOut(); return; }
    location.href = prof.role === "driver" ? "driver.html" : "buses.html";
}

async function go() {
    const enr = $("enr").value, pw = $("pw").value, name = $("name").value.trim();
    $("msg").textContent = "";
    if (enr.trim().length < 3) { $("msg").textContent = "Please enter your enrollment number."; return; }
    if (pw.length < 6) { $("msg").textContent = "Password must be at least 6 characters."; return; }
    if (mode === "register" && !name) { $("msg").textContent = "Please enter your name."; return; }
    $("goBtn").disabled = true;
    try {
        if (mode === "register") {
            const cred = await auth.createUserWithEmailAndPassword(toEmail(enr), pw);
            await db.ref("users/" + cred.user.uid).set({ role: "student", name, enrollment: enr.trim() });
            location.href = "buses.html";
        } else {
            const cred = await auth.signInWithEmailAndPassword(toEmail(enr), pw);
            await goNext(cred.user);
        }
    } catch (e) {
        $("msg").textContent = errText(e);
    }
    $("goBtn").disabled = false;
}

// If already logged in, go straight ahead
const unsub = auth.onAuthStateChanged(u => { unsub(); if (u) goNext(u); });

// Show / hide password
$("showPw").addEventListener("change", () => { $("pw").type = $("showPw").checked ? "text" : "password"; });
