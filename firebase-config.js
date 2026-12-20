// Firebase config (project: bus-track-16x2-8)
const firebaseConfig = {
    apiKey: "AIzaSyDfkjaQnyD8TErhtXaof0QHHuFw68MHZVY",
    authDomain: "bus-track-16x2-8.firebaseapp.com",
    databaseURL: "https://bus-track-16x2-8-default-rtdb.asia-southeast1.firebasedatabase.app/",
    projectId: "bus-track-16x2-8",
    storageBucket: "bus-track-16x2-8.firebasestorage.app",
    messagingSenderId: "486637187204",
    appId: "1:486637187204:web:835889dcd6a33ae0d092d1"
};
firebase.initializeApp(firebaseConfig);
const db = firebase.database();
const auth = firebase.auth();

// Converts an enrollment number / driver ID into an email (Firebase login needs an email)
const toEmail = id => id.trim().toLowerCase().replace(/[^a-z0-9]/g, "") + "@sdbansal-bus.app";
