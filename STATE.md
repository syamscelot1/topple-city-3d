# STATE — TOPPLE CITY 3D (make.fun physics sandbox bounty)

- Bounty: "Make the best physics sandbox game", slug `best-physics-sandbox-game-20261129-0300`, $100, 50 places, 1st $20.
- Opened 29 Nov 2026 11:00 WITA, closes 30 Nov 11:00 WITA. Blind Round 1 cutoff 29 Nov 17:00 WITA.
- Entry dir: `~/workspace/makefun/physics-sandbox-game-entry/`
- Status (29 Nov 2026 ~12:35 WITA): **BUILT, VERIFIED, READY TO SUBMIT.** Main agent still has to: create the public GitHub repo, bundle, submit, record usage rows.

## What was built
**TOPPLE CITY 3D** — 3D physics sandbox at sunset ("Sunset District"). Three.js r160 + cannon-es 0.20.0, both vendored as `*.min.js` under `game/vendor/` (not counted as source). All sounds synthesized with WebAudio; zero network references in `game/` (grep `http` = 0 hits).

Gameplay:
- Parts: Box / Plank / Ball / Wheel / Cylinder / Ramp / TNT + Delete / Grab / BOOM tools. Ghost preview, R rotate, right-drag orbit, wheel zoom, Space pause, C cinema cam, W A S D drive.
- Presets (one click): Tower of Doom, Bridge Kit, Turbo Racer, Domino Storm (40), Pyramid Siege, Castle Walls.
- Challenges (+100 each): SKY HIGH (build to 10 m), BRIDGE THE GAP (span the lava pit, steel test ball must roll across), FINISH DASH (drive over the checkered line). Score also: placement +1, explosion +10, collapse event +25.
- World controls: COLLAPSE IT ALL, gravity on/off, wind, time scale, slow-mo, cinema cam, clear.
- Drama: explosion fireball + particles + shockwave + shake + slow-mo, collapse slow-mo, lightning + thunder, sunset sky shader, fog, 2048px PCFSoft shadows, ACES tone mapping, glow sprites. Graphics/shader/shadow VERY HIGH, glow ON, 3D only, banyak drama — per Syams's rules.

## Key files
- `game/index.html` (15,459 B) — HUD, toolbar, challenge panels.
- `game/src/main.js` — loop, input, camera, challenges, `?shot=` staging, `window.TOPPLE` debug API.
- `game/src/physics.js` — cannon-es world, parts, glue/lock joints, explosion, hinge-motor vehicle.
- `game/src/presets.js` — part defs, mesh factory, 6 presets.
- `game/src/world3d.js` — sunset sky, sun/glow, clouds, lights, ground tiles + lava pit, finish line, city silhouette.
- `game/src/fx.js` — particle pool, shockwaves, lightning, camera shake, slow-mo.
- `game/src/ui.js` — HUD wiring. `game/src/audio.js` — synthesized SFX.
- `main.ts`, `serve.ts`, `LICENSE` (MIT + SPDX line), `README.md` (3 live make.fun badges), `shots.json`, `vendor/makefun-game.ts` (kit copy, unchanged, sha256 dc671875…).
- `screenshots/`: 4 real renders from the game itself (headless Chromium, 1280×720, JPEG q82).

## Verification (all passed)
- **BRIDGE WON in the real game** (probe4, 29 Nov): ball rolled the full deck at y≈0.80, `done.bridge=true` at t=20 s. Root cause of the earlier sinking bug: cannon-es 0.20 SAPBroadphase drops the ball/deck contact once the ramp-base static body is present. Fix: `world.broadphase = new CANNON.NaiveBroadphase()` in `physics.js` (trivial cost at ≤160 bodies).
- **RACE WON in the real game** (probe4, twice): car crossed z=21.05–21.33, upright (up=1.00), `done.race=true` at ~t=14 s.
- **SKY HIGH**: tower stands stable at top 8.7–9.0 m (8 levels, TNT base, does NOT auto-complete); challenge logic (`top >= 10`) verified by code inspection + tower height measurement. Player adds ~2 blocks on top to win.
- **Screenshots** (re-taken 29 Nov ~12:30 WITA after all fixes, 0 console/page errors):
  - `1-cover.jpg` (134 KiB) — tower mid-collapse, TNT flying, fire + particles, COLLAPSE! banner, score 35.
  - `2-build.jpg` (127 KiB) — intact red bridge + rails over the glowing pit, player house + ramp + ghost plank, toolbar visible.
  - `3-car.jpg` (116 KiB) — car mid-wheelie driving, dust, FINISH DASH 60%.
  - `4-domino.jpg` (127 KiB) — 40-piece chain mid-topple, long shadows.
  - All ≤256 KiB, 1280×720.
- **Dossier**: `MAKEFUN_OUTPUT_DIR=out node main.ts` builds; `out/dossier.json` byte-identical across two rebuilds (sha256 a4f4364191587b1c4e443b21755ba28dab7c3672bcc4d82c0ebbd9e9f50f13c8). Schema `makefun/dossier/v1`, cover=0 (1-cover.jpg), 4 images in order, text 93,562 chars (cap 163,840 B). Source files 8 (93,058 B); vendored 2 min.js (795,672 B, excluded from source). `out/game` and `out/screenshots` identical to sources.
- **Caps**: game/ 888 KiB, 10 files (≤48 MiB / ≤993); index.html 15,459 B (≤1 MiB); screenshots ≤134 KiB each.
- **Offline**: `grep http` over all of `game/` = 0 hits. No audio files, no CDN.

## v2 remake (29 Nov 2026, builder subagent — NOT submitted, NOT pushed)

- Backup v1: `../physics-sandbox-game-entry-v1-backup/` (v1 screenshots + code utuh).
- Visual upgrade: post pipeline HDR bloom + ACES + vignette/grain/CA, DoF (VH saja, rentang dilembutkan), SSAO 4-tap depth (VH saja, lolos uji banding cover), FogExp2, god-ray shafts, 3 bendera verlet, caustics lava, wet streaks (FAKE SSR), 2 neon billboard finish, lava bounce light (FAKE GI), wrap emissive (FAKE SSS), lens flare ledakan, shards debris, blob shadow (FAKE AO), asap + percikan. Tier Very High / High / Medium + tombol QUALITY di HUD; default High; `?shot=` selalu Very High.
- Detail jujur REAL/FAKE/TIDAK MUNGKIN di `BUILD-NOTES.md` (baru, ditulis sendiri). Tidak ada ray tracing asli / Lumen / fluida nyata; motion blur dievaluasi lalu tidak dipasang.
- Verifikasi: 4 screenshot baru (1280×720, 146–160 KiB, 0 error, dilihat satu per satu — JELAS lebih kuat dari v1); BRIDGE WON (t=26 s wall), RACE WON (t=18 s), tower 8.68 m; FPS headless swiftshader ~0.5–1.2 (noise antar run > beda tier); caps lolos; dossier byte-identical 2× (sha256 cce8fd63…), teks 108.575 karakter.
- Keputusan resubmit ada di tangan koordinator + Syams — v2 siap submit apa adanya, tidak ada yang belum selesai.

## v3 remake — campaign/systems (29 Nov 2026, builder subagent — NOT submitted, NOT pushed)

- Backup v2: `../physics-sandbox-game-entry-v2-backup/` (utuh, jangan sentuh; v1 di `...-v1-backup/`).
- Baru: `game/src/stages.js` (kampanye 5 stage + loadout + HUD + end screen) + `game/src/meta.js` (localStorage: bintang/records). `index.html` + stage-HUD strip + overlay kampanye; `main.js` integrasi + `TOPPLE.startStage/stageState/place/setWind/fastBodies/peekBodies`; `physics.js` glueMul + domino material + cap kecepatan ledakan; `presets.js` domino diperbaiki (lihat bawah); `ui.js` tombol KAMPANYE.
- Kampanye 5 stage bernama + unlock berantai (≥1★ buka stage berikut): 1 MENARA SENJA (10 m), 2 JEMBATAN LAVA (bola baja), 3 BALAPAN FAJAR (finish), 4 PENGEPUNGAN (hancurkan ≥70% benteng, TNT/blok/ledakan TERBATAS), 5 BADAI DOMINO (roboh ≥80% dari 40). Ambang ★ live, timer stage, indikator angin, meter STABILITAS (dari kecepatan part tercepat + event runtuh) — semua terlihat di SEMUA screenshot. Loadout draft 3-pilih-1 sebelum tiap stage (TNT EKSTRA +30% ledakan & +2 TNT, LEM SUPER sambungan 2× kuat, WAKTU EKSTRA ambang bintang +30 dtk) — efek nyata, bukan kosmetik. Sandbox Bebas (3 challenge asli) tetap ada. End screen per stage: rincian skor (Bangun + Stabilitas + Kecepatan + Bonus), GRADE S/A/B/C, grafik stabilitas (canvas). Layar judul: total ★/15 + bar progres kampanye + records per stage.
- Playtest berulang (headless Chromium, file://, swiftshader ~1 FPS → sim ~20× lebih lambat dari wall):
  - S1 Menara Senja: WON 2× (★★★, top 10,69 m) + 2× regresi kode final.
  - S2 Jembatan Lava: WON 2× (★★★, bola x≈4,9–5,0, y 0,80, dek utuh 1.00) + regresi.
  - S3 Balapan Fajar: WON 2× (★★★, finish z≈21,2–21,7, tegak) + regresi.
  - S4 Pengepungan: WON 2× (★★★, siege 100%) + budget test: TNT 6/7 diblokir, blok 10/11 diblokir, ledakan ke-7 = 0 hit.
  - S5 Badai Domino: WON 2× (★★★, 98–100% roboh, 12 dtk sim).
  - 0 console error di semua probe & shot (setelah perbaikan di bawah).
- Bug nyata yang ketemu & diperbaiki selama playtest v3 (bukan kosmetik):
  - TNT meledak 270 m/dtk sampai y=730 (ledakan bertumpuk) → cap kecepatan lontaran 26 m/dtk di `physics.explosion` (masih terasa besar, puing mendarat).
  - `removeBody` di tengah collision step cannon-es → `TypeError wakeUpAfterNarrowphase` → penghapusan TNT ditunda sampai setelah `phys.step`.
  - Stage 4/5 menang instan di ambang (★2–3 mustahil) → finish hanya setelah medan TENANG 2 dtk (atau ≥95%/98% instan), + fallback 20 dtk.
  - Domino Storm TIDAK PERNAH berjalan di v1/v2 (diukur 3% setelah 8 dtk sim): domino pertama bersandar statis di #2 — 5 iterasi tuning (kemiringan, jarak, massa, material gesekan) lalu chain assist (lihat BUILD-NOTES).
  - Stage 4: tool BOOM gratis membuat budget TNT tidak berarti → budget = jumlah ledakan maks (satu choke point di `detonateAt`).
- Screenshot baru (4 file 1280×720, 152–164 KiB, 0 error, dilihat satu per satu): cover = stage 1 mid-collapse (COLLAPSE! + HUD lengkap + stabilitas 23% RUNTUH); build = stage 2 bola 74% di tengah jembatan lava + rumah pemain; car = stage 3 mobil 49% + debu; domino = stage 5 gelombang roboh 15% berjalan. Cover + car JELAS lebih kuat dari v2 (HUD sistem penuh); build lebih kuat (bola terlihat di dek); domino lebih kuat dari v2 (v2 sebenarnya rantai macet — baru ketahuan di v3).
- Keputusan resubmit ada di tangan koordinator + Syams — v3 siap ditunjukkan malam ini, belum di-submit/push.

## Known cosmetic notes (accepted, v1 + v2)
- Headless swiftshader renders at ~1–7 FPS (real browsers are faster); HUD FPS counter is inflated by the physics dt clamp; car pitches ~23° nose-up under full throttle (reads as a wheelie); ghost plank shows in wood colour (green tint only after pointer move).
- v2: HUD FPS counter tetap inflated; di swiftshader, perbedaan FPS antar tier tertutup noise run-to-run (±0.5 FPS).
- v3: timer stage di screenshot headless menunjukkan 0:00–0:02 karena sim-time headless ~20× lebih lambat dari wall-time (di browser nyata timer = waktu nyata); bintang live "☆☆☆→★★★" adalah preview "kalau menang sekarang"; stabilitas 0% saat ledakan besar adalah jujur (semua part beterbangan) lalu pulih saat tenang.
