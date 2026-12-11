# DUO: private couples gaming playground

Pair once, play anytime. Spell Duel, Mini Kart Race, Yeet the Spider and Z-Type, each with a robot opponent.

## Stack
React, Vite, TypeScript and Tailwind in the browser. One Node server (Express and WebSockets) that
decides every game outcome. PostgreSQL for storage. This replaces Supabase from the original brief:
the authoritative game loops need a long-running server, and Render provides one.

## Characters
The two players are a boy and a girl in red hoodies (see `client/src/three/hero.ts` and the `Avatar` component in `ui.tsx`). Their only face mark is a mole on the upper left lip.

## 3D and full screen
Spell Duel and Yeet the Spider use three.js with characters and arenas built in code (no model files).
The 3D code loads only when one of those games starts. Android goes full screen when a game starts;
on iPhone, use Share > Add to Home Screen.

## Run locally
    npm install
    export DATABASE_URL=postgres://...
    npm run build && npm start        # http://localhost:3000

Tables are created automatically at startup, inside a `duo` schema.

## Deploy on Render
New > Blueprint, pick this repo, and enter `DATABASE_URL` when asked.

## Tests
    npm test                                          # game rules
    python3 tests/e2e.py http://localhost:3000 shots  # two browsers (needs Playwright)

## Tuning
Brand name, balance values and timers are in `shared/config.ts`.

## Known limits
- Yeet the Spider: traffic crosses the road between players; a throw into it bounces back and holds you (0.8s easy, 1.3s medium, 2.5s hard).
- Password reset uses a one-time recovery code shown at signup; no emails are sent.
- Run a single server instance: presence and live matches are held in memory.
- After a server restart, Spell Duel resumes; the three real-time games do not.
- Access control is enforced by the server, not by database row-level security.

## Look and feel

The whole site uses a soft pastel "sweet and elegant" style: cream, blush and lavender colours, Fraunces (headings) and Nunito (text) fonts that are bundled with the app, chunky candy buttons, and small illustrated scenes for each game (`client/src/art.tsx`). The colour tokens live at the top of `client/src/styles.css`.

## Backgrounds

- Spell Duel and Yeet the Spider: six 3D themes, each with hills or mountains, a sun, moon or planet, drifting clouds, stars at night, around thirty props and instanced ground details. Spell Duel adds a rune circle, banners and lanterns.
- Mini Kart Race: a pre-painted scenery layer per track (`client/src/games/kartScenery.ts`) with trees, ponds, flowers, rocks, a grandstand at the start line and drifting cloud shadows.
- Z-Type: a dreamy night sky with nebulae, a ringed planet, a moon and shooting stars (`client/src/games/space.ts`).

## Yeet the Spider road

The road has four lanes and a zebra crossing where the spider flies. Obstacles: 2 on easy, 3 on medium, 4 on hard (hard ones stop you for 2.5 seconds). The rules are in `shared/spider.ts` and the server judges every throw.
