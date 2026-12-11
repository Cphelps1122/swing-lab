# Swing Lab

Softball and baseball hitting and pitching metrics from phone video. Coaches see every player; each player signs in and sees only their own swings and pitches.

## One-time setup
1. **Upload** every file in this folder to the `swing-lab` repo (keep the `js/` and `tests/` folders).
2. **GitHub Pages:** repo → Settings → Pages → Source: *Deploy from a branch* → `main` / root → Save. The site appears at `https://cphelps1122.github.io/swing-lab/`.
3. **Firebase sign-in:** Firebase console → Build → Authentication → Get started → turn on **Email/Password**. Then Authentication → Settings → Authorized domains → add `cphelps1122.github.io`.
4. **Database rules:** Firestore Database → Rules → replace everything with `firestore.rules` → Publish.
5. **Video storage:** Build → Storage → Get started (needs the pay-as-you-go plan) → Rules → replace with `storage.rules` → Publish.
6. **Budget alert (recommended):** Google Cloud console → Billing → Budgets & alerts → $5.

## Using it
- Owner (`rice.chris.p4991@gmail.com`) taps **Create account** the first time, then signs in.
- **Team** button → add each player's name (exactly as typed on swings) and email. Add other coaches by email.
- Players open the site, tap **Create account** with that same email, and see only their clips.
- **Team → Bring over old library records** copies the 7 test records from the Claude version (numbers only).

## Best filming setup
Side view (first- or third-base side, square to the plate), camera on a tripod, 4K at 60 fps (the DJI). Copy the original file off the camera, not a shared or exported copy: those come out at 720p and lose the detail the numbers need.

## Replay player
Every swing and pitch opens in the replay player: play/pause, speeds 0.1×–2× of real time, one frame back/forward, rewind (plays backwards), fast forward, ±0.25 s, a scrubber with markers, jump to Pitch / Swing start / Contact (Release / Catch for pitches), and Loop the swing. Keys on a laptop: Space, ← →, Shift + ← →, J K L, [ ], C. Swings saved before this player keep working, with speeds measured against the video instead of real time and no markers.

## Phase timeline and ball gap-fill
- **Hitting:** body tracking marks Load (hands start back), Foot up, Foot down and Swing start before Contact. The replay shows them as colored stretches under the scrubber with how long each took in real time, and each swing saves Stride, Foot down to contact and Load to contact.
- **Pitching:** body tracking on the pitcher marks Stride (stride foot starts) and Foot down before Release; each pitch saves Stride and Foot down to release.
- **Ball gap-fill:** where the ball wasn't found for a few frames, the trail is filled in on the ball's own path and drawn thinner and dimmer, so you can tell filled from seen. One stray point far off the ball's path is left out of the exit velo and launch angle fit.

## Field ruler and body loads
- **Field ruler** (Add swing → Accuracy options → Set the ruler): tap two spots a known distance apart on a frame of the clip (home plate to the rubber, home to first, or any distance you type, like the 7-ft batter's box line). It's remembered on this device for that camera spot and becomes the scale for every speed and distance. If it disagrees with the ball's size by more than a third, the swing says so.
- **Body loads** (estimates from the side view): hip and shoulder turn speed (°/s) and which peaked first, front knee angle at contact and how it changed after foot down, and weight shift (hips from back foot 0% to front foot 100%). True joint forces need a second synced camera.

## Tests (after any change)
- `node tests/filecheck.js`
- `node tests/phases.js` (phase timeline and ball gap-fill math)
- `python3 tests/ui/smoke.py <path to this folder>` (sign-in gate and home screen with Firebase stubbed)
