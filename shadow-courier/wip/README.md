# Shadow Courier: work in progress (not playable yet)

- head.html: the page head, styles, HUD and screens (copied from Ion Tunnel's layout, data-game="courier").
- game.js: the whole game script (map generator, lights, detection meter, route planner, input, drawing, sound), not yet run.

To finish: assemble shadow-courier/index.html = head.html + the music block from shared/arcade-music.html (add the page to
PAGES in tools/sync-music.py and add a "noir" deep-house style to STYLES) + game.js + ArcadePad config
(`window.ArcadePad = { a: "Space", x: "ShiftLeft", menu: ".cta, .dst, [data-gfx]" }`) + the 3D import script with
NAGFX.mountRow("#menu") and ("#pauseMenu"). Then run it, test with the route planner, build js/hd.js (3D), a Blender
courier and drone, the cover, hub card, README and DESIGN rows, and publish the artifact.
