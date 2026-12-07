# Saltwater Circuit

An original arcade driving game in Miravel, a fictional Konkan port town.

## Play

[Play Saltwater Circuit online](https://chetanpujari5105.github.io/saltwater-circuit/) in a desktop browser with a keyboard.

Open [Saltwater Circuit.html](Saltwater%20Circuit.html) in a desktop browser with WebGL 2. The file contains the game and its assets. No server, install, or internet connection is needed to play.

| Input | Action |
| --- | --- |
| W / S or up / down | Accelerate, brake, and reverse in a vehicle |
| A or right arrow | Steer left |
| D or left arrow | Steer right |
| WASD or arrow keys | Walk when on foot |
| Shift | Sprint on foot |
| E | Talk, continue dialogue, or enter and exit a vehicle |
| Space | Handbrake |
| R | Recover the car to nearby clear pavement |
| Esc | Pause or resume |

**Play story** starts *Last Signal* on foot at Mira’s garage. Follow the relay van from the market to the seawall, pick up the relay, then escape the night patrol and bring it back to Mira.

**Driving jobs** opens Harbor Sprint, Seawall Showdown, and Blackout Run. Follow the green road markings and turn cues to reach each gate. **Free roam** lets you explore the town and ferry jetty, talk to residents, and switch between parked cars. Speeding through the north port scanner draws a patrol.

Hold the brake through a brief stop to reverse. Switching away pauses the run until you resume. Story completion, driving job progress, the best race time, and the sound setting are stored in the browser when local storage is available.

## Rebuild from source

From this directory, run `npm ci` and `npm run build`. The build recreates `Saltwater Circuit.html` and the GitHub Pages entry at `docs/index.html`. Run `npm test` for steering, braking, wall sliding, and route guidance checks.
