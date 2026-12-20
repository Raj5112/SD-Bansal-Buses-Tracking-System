<<<<<<< HEAD
# SD Bansal Buses Tracking System
Live college bus tracking. The driver's phone shares its GPS location, Firebase passes it on in real time, and students see the bus on a map with the next stop and ETA.

## Pages
| File | Purpose |
|---|---|
| `login.html` | Student login / registration (enrollment number + password). Drivers log in with their Driver ID. |
| `buses.html` | List of all buses (search, tap a bus). |
| `index.html` | Student dashboard: live map, status, next stop, ETA, route stops. |
| `driver.html` | Driver panel: share live GPS and save real stop locations. |
| `setup.html` | One-time admin page: creates the demo routes and driver accounts. **Delete after use.** |

## Demo buses
| Bus | Plate | Route | Driver ID | Password |
|---|---|---|---|---|
| 9 | MP-09-BUS-5112 | Vijay Nagar to College | driver9 | Driver@9 |
| 24 | MP-09-BUS-0024 | Rajwada to College | driver24 | Driver@24 |
| 25 | MP-09-BUS-0025 | Mhow to College | driver25 | Driver@25 |
| 26 | MP-09-BUS-0026 | Khajrana to College | driver26 | Driver@26 |
| 27 | MP-09-BUS-0027 | Pithampur to College | driver27 | Driver@27 |

Stops and coordinates are approximate demo values. Change the passwords in Firebase Authentication before real use.

## One-time setup
1. Firebase Console -> Authentication -> Get started -> Sign-in method -> enable **Email/Password**.
2. Realtime Database -> Rules -> paste `rules-setup.json` -> Publish (temporary, fully open).
3. Open `setup.html` (VS Code Live Server) -> **Create demo data**.
4. Realtime Database -> Rules -> paste `rules.json` -> Publish (login required; a driver can write only their own bus).
5. Delete `setup.html`.
6. If you host on GitHub Pages / Netlify, add the domain in Firebase -> Authentication -> Settings -> Authorized domains.

## Run locally
Open `login.html` with VS Code Live Server. Phone GPS needs HTTPS, so for real driver tests use GitHub Pages or Netlify.

## How it works
- `driver.js` reads the phone GPS (`watchPosition`) and writes it to `buses/<bus>` every 5 seconds.
- `script.js` listens to that path, moves the bus marker, finds the next stop, and calculates the ETA (OSRM road time, with a straight-line fallback).
- Offline: no update for 30 seconds. Off route: more than 1.5 km from the road.
- `dashboard.js` stops listening when the tab is hidden or idle for 15 minutes (saves Firebase connections).

## Limits
- Free Firebase allows 100 simultaneous connections; a college-wide launch needs the Blaze plan.
- The browser stops GPS when the phone locks; keep the driver's screen on (a background-GPS mobile app is the next step).
=======
# SD-Bansal-Buses-Tracking-System
This is my first Git Repository and My first project 
<br>
Author - Raaj 
>>>>>>> 1980743c09ab8cd18222ec71de35463c936e8506
