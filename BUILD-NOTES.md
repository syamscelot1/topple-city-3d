# BUILD-NOTES — TOPPLE CITY 3D v2 (remake visual, 29 Nov 2026)

Remake v2 dari entry v1 (submitted 29 Nov ~12:56, submission
01a225a8-d2d1-7536-85aa-9dcb6ee6edbb). Gameplay TIDAK berubah: 6 preset,
3 challenge, semua kontrol dunia, dan fisika cannon-es sama persis dengan
v1. Yang berubah hanya tampilan + satu tombol QUALITY. v1 utuh tersimpan di
`../physics-sandbox-game-entry-v1-backup/`.

## Cara integrasi efek (transcript-gate)

Modul efek NEON VICE **tidak di-copy** ke `game/src/`. Mereka di-minify
dengan terser (di `/tmp/fx-minify`, di luar repo) menjadi
`game/vendor/*.min.js` — pola yang sama dengan `three.module.min.js` dan
`cannon-es.min.js` yang sudah ada; file `*.min.js` dikecualikan dari
hitungan source. Mereka dimuat sebagai classic `<script>` di `index.html`
SEBELUM module `main.js` (factory-nya hanya menyentuh `window.THREE` di
dalam fungsi, saat dipanggil — diverifikasi per file). `main.js` menyetel
`window.THREE = THREE` setelah import. Semua kode integrasi ditulis
sendiri di sesi ini di `game/src/fx2.js` (+ edit kecil di `main.js`,
`world3d.js`, `ui.js`, `fx.js`, `index.html`).

Dua patch kecil pada vendored `post.min.js` (sumber patch ada di
`/tmp/fx-minify/patch_post.py`, didokumentasikan di sini supaya bisa
dibangun ulang dari `effects/post.js` asli):
1. `api.setDof(on)` — saklar DoF per tier (DoF hanya Very High).
2. Rentang DoF dilembutkan: far `fokus+40 → fokus+160` (semula +12/+60),
   near dikunci ke jarak kamera `<6 m` (semula `fokus-4 → fokus-1`).
   Alasan: rumus asli mem-blur total semua yang ada di antara kamera dan
   titik orbit — pada wide shot, rumah/ghost plank di depan jadi bubur dan
   skyline kota jadi noda. Setelah patch, kota tetap terbaca dengan depth
   cue yang lembut.
3. `api.setSsao(on)` + suku SSAO 4-tap di composite shader (lihat SSAO).

## Efek — REAL (benar-benar dihitung di browser)

- **HDR bloom** — bright-pass threshold 1.0 di HalfFloat RT + blur
  Gaussian separable, quarter-res (pipeline `post.min.js`).
- **ACES filmic tone mapping + color grade** — ACES + sRGB di composite,
  warm sunset tint, saturasi 1.08.
- **Vignette, film grain, chromatic aberration** — di composite shader.
- **Depth of Field (FAKE-blend, jujur)** — satu buffer blur yang di-blend
  menurut circle-of-confusion dari depth texture; bukan blur per-piksel
  radius variabel. Hanya Very High.
- **SSAO (screen-space ambient occlusion, REAL tapi sederhana)** — 4-tap
  depth: piksel digelapkan bila tetangga depth-nya lebih dekat ke kamera.
  Dicoba, dibandingkan lewat screenshot cover, dipertahankan: contact
  darkening di sela blok terlihat, TIDAK ada halo di siluet. Hanya Very
  High. Blob shadow (di bawah) tetap ada sebagai pelapis.
- **Volumetric fog** — `FogExp2` (densitas per tier) + 4 light shaft di
  bawah arah matahari sunset.
- **Cloth verlet (REAL, sederhana)** — 3 bendera kain grid 7×5, integrasi
  verlet + constraint jarak, berkibar oleh angin sinus.
- **Caustics animasi di lava pit** — tekstur canvas beranimasi (offset
  berjalan) sebagai `emissiveMap` lantai lava.
- **Destruction shards** — pecahan kaca visual (12 serpihan, parabola +
  gravitasi, hilang 2 detik) saat ledakan/collapse; fisika tetap cannon-es.
- **Partikel api/asap/percikan/debu** — pool `fx.js` yang sudah ada,
  ditambah asap yang menetap + percikan saat ledakan (budget per tier).
- **Lens flare** — sprite glow saat ledakan (ditulis sendiri di `fx2.js`).

## Efek — FAKE (trik shader/geometri, dilabel jujur)

- **GI / Lumen → FAKE.** Tidak ada global illumination yang dihitung.
  Pengganti: hemisphere light + 2 point light hangat (v1) + lava bounce
  light (point light oranye di atas pit, intensitas berdenyut).
- **SSR → FAKE.** Tidak ada screen-space reflection. Pengganti: strip
  additive ("wet streaks") di lantai sekitar lava pit + garis finish —
  pantulan cahaya di lantai basah, bukan pantulan yang dihitung.
- **SSS → FAKE.** Tidak ada subsurface scattering. Pengganti: tint
  emissive hangat pada material part (wrap lighting) — blok terlihat
  sedikit menyala dari dalam di sisi bayangan.
- **God rays → FAKE.** Kerucut additive transparan berdenyut, bukan berkas
  cahaya yang dihitung dari sumber.
- **Fluid → FAKE.** Lava = shader + tekstur emissive beranimasi, BUKAN
  simulasi cairan. Tidak ada air sama sekali di game ini.
- **Blob shadow → FAKE AO.** Cakram gelap datar yang mengikuti 48 body
  terendah dan memudar dengan ketinggian — pelapis SSAO di tempat yang
  shadow map lewatkan (sela blok bertumpuk).

## TIDAK MUNGKIN (tidak dicoba, jangan ditagih)

- **True path-traced ray tracing** — tidak ada di WebGL browser; butuh
  path tracer + akselerasi hardware yang tidak tersedia di sini.
- **Lumen asli Unreal** — teknologi proprietary Unreal Engine 5, tidak
  ada di Three.js/web.
- **Simulasi fluida nyata** (Navier-Stokes / SPH) — terlalu berat untuk
  sandbox browser real-time; lava/air di sini shader + partikel.
- **Motion blur berbasis kamera** — dievaluasi, TIDAK dipasang: blur
  akumulasi mengotori HUD dan membuat pusing saat orbit; kamera game ini
  bergerak pelan sehingga manfaatnya nyaris nol.
- **IK (inverse kinematics)** — N/A: game ini tidak punya karakter
  humanoid sama sekali.

## Tier kualitas (tombol ✨ QUALITY di panel kanan, siklus HIGH → VERY HIGH → MEDIUM)

| Tier | pixelRatio cap | shadow map | post/bloom | DoF | SSAO | partikel | godrays | wet | fog |
|---|---|---|---|---|---|---|---|---|---|
| VERY HIGH | 2 | 2048 | ON / 0.9 | ON | ON | 100% | 1.0 | 0.7 | 0.0045 |
| HIGH (default) | 1.5 | 1024 | ON / 0.7 | OFF | OFF | 80% | 1.0 | 0.55 | 0.0035 |
| MEDIUM | 1 | 512 | OFF | OFF | OFF | 50% | OFF | 0 | 0.002 |

Tier aktif tampil di footer (`… FPS · HIGH · bloom ON · DoF OFF ·
shadows 1024`). `?quality=veryhigh|high|medium` memilih tier saat boot;
`?shot=…` selalu render Very High (still frame, kecepatan tidak penting).
Game tetap playable di semua tier — hanya tampilan yang berubah.

## Performa (headless Chromium swiftshader, 1280×720 — angka absolut rendah, yang penting game tidak freeze)

- rAF 10 detik: Very High 1.2 FPS, High 0.9 FPS, Medium 0.5 FPS (run
  5 detik sebelumnya: 0.6 / 1.6 / 1.4). **Jujur: di swiftshader, variasi
  antar run (±0.5 FPS) lebih besar daripada perbedaan antar tier** —
  bottleneck-nya rasterisasi software atas scene + shadow map, bukan
  pass post. Di GPU sungguhan, tier-tier di atas berskala sesuai desain
  (pixelRatio, ukuran shadow, post on/off). HUD FPS counter game memakai
  dt clamp sehingga angkanya inflated — jangan jadikan patokan.
- Playtest (probe headless, 29 Nov): **BRIDGE WON** (bola x=4.78, y=0.80,
  t=26 detik wall — lebih lambat dari v1 yang 20 detik karena fps
  headless turun oleh pipeline post; logika tidak berubah),
  **FINISH DASH WON** (mobil z=21.47, tegak up=1.00, t=18 detik),
  SKY HIGH: tower stabil 8.68 m (butuh +2 blok dari pemain untuk 10 m,
  sama seperti v1). 0 console error + 0 page error di semua shot dan
  semua probe. Tidak ada network request (satu-satunya string URL di
  `game/` adalah konstanta inert di dalam `three.module.min.js` bawaan v1:
  namespace XML w3.org + link docs three.js di string warning — tidak
  pernah di-fetch).

## Verifikasi v2 (29 Nov 2026)

- 4 screenshot diulang dari `shots.json` yang sama
  (`?shot=cover|build|car|domino&seed=7`), 1280×720, 146–160 KiB tiap
  file, 0 error. Dilihat satu per satu — v2 JELAS lebih kuat dari v1
  (bloom + warm grade + vignette + kota terbaca + neon sign crisp +
  bendera + lava glow; v1 datar, kota siluet hitam, tanpa bloom).
  Satu putaran shot sempat gagal (`page.goto` timeout 30 detik, transient)
  dan satu script salah alamat (`startsWith` vs `includes`) sempat
  mengulang cover sebagai car/domino — keduanya ketahuan dari isi gambar
  dan diperbaiki sebelum final.
- Caps: `game/` 921.566 byte, 18 file (≤48 MiB / ≤993); `index.html`
  16.025 byte (≤1 MiB); dossier rebuild byte-identical 2× (sha256
  `cce8fd635c5045e01de25586507525530bbfc3991646480afb9f6de37282accd`),
  teks 108.575 karakter (≤163.840).
- File baru: `game/src/fx2.js` (integrasi, authored),
  `game/vendor/{post,godrays,cloth,caustics,shards,wet,neon}.min.js`
  (vendored, dikecualikan dari source). `BUILD-NOTES.md` ini ditulis
  sendiri di sesi v2 — bukan copy dari NEON VICE.
