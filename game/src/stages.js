// stages.js — 5-stage named campaign + loadout draft + live HUD + end screens.
// Reuses the existing mechanics (tower / bridge / race / castle / domino); no new physics.
import { meta } from './meta.js';

export const STAGES = [
  { id: 1, name: 'MENARA SENJA', icon: '🌇', obj: 'Bangun menara hingga 10 m', s3: 'Menang ≤ 60 dtk', s2: 'Menang ≤ 120 dtk', rec: 'h', recLabel: 'Tinggi terbaik' },
  { id: 2, name: 'JEMBATAN LAVA', icon: '🌉', obj: 'Bola baja harus melintasi jembatan di atas lava', s3: 'Menang ≤ 25 dtk, dek utuh', s2: 'Menang ≤ 45 dtk', rec: 't', recLabel: 'Waktu terbaik' },
  { id: 3, name: 'BALAPAN FAJAR', icon: '🏁', obj: 'Mobil melewati garis finish', s3: 'Finish ≤ 20 dtk', s2: 'Finish ≤ 35 dtk', rec: 't', recLabel: 'Waktu terbaik' },
  { id: 4, name: 'PENGEPUNGAN', icon: '🏰', obj: 'Hancurkan ≥ 70% benteng — TNT & blok TERBATAS', s3: 'Hancur ≥ 90%', s2: 'Hancur ≥ 80%', rec: 'p', recLabel: 'Kehancuran terbaik' },
  { id: 5, name: 'BADAI DOMINO', icon: '🎲', obj: 'Robohkan ≥ 80% dari 40 domino', s3: 'Roboh ≥ 95%', s2: 'Roboh ≥ 90%', rec: 'p', recLabel: 'Roboh terbaik' },
];
export const LOADOUTS = [
  { id: 'tnt', icon: '🧨', name: 'TNT EKSTRA', desc: 'Ledakan +30%. Di Pengepungan: +2 TNT.' },
  { id: 'glue', icon: '🧲', name: 'LEM SUPER', desc: 'Semua sambungan 2× lebih kuat — struktur jauh lebih stabil.' },
  { id: 'time', icon: '⏳', name: 'WAKTU EKSTRA', desc: 'Ambang bintang +30 detik di semua stage berwaktu.' },
];
const $ = (id) => document.getElementById(id);
const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const starsTxt = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

export class Campaign {
  constructor(hooks) {
    this.h = hooks; // {setup(id,mods), onWin(result), onFail(stage)}
    this.shot = !!hooks.shot;
    this.stage = null; this.loadout = null;
    this.mods = { tntMul: 1, glueMul: 1, timeBonus: 0, tntBudget: 4 };
    this.elapsed = 0; this.won = false; this.failed = false;
    this.stabHist = []; this.stabAvg = 100; this.stabNow = 100;
    this.stabT = 0; this.settleT = 0; this.placed0 = 0; this.collapses = 0;
    this.overlay = $('overlay');
    this.overlay.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act, id = Number(b.dataset.id || 0);
      if (a === 'stage') this.pickLoadout(id);
      else if (a === 'loadout') this.begin(id, b.dataset.lo);
      else if (a === 'sandbox') this.toSandbox();
      else if (a === 'next') this.pickLoadout(Math.min(5, this.stage + 1));
      else if (a === 'retry') this.pickLoadout(this.stage);
      else if (a === 'menu') this.showTitle();
    });
  }
  // ---- flow ----
  showTitle() {
    this.stage = null; this.won = false;
    const tot = meta.total();
    const cards = STAGES.map((s) => {
      const un = meta.unlocked(s.id), st = meta.stars(s.id), rec = meta.record(s.id, s.rec);
      const recTxt = rec === null ? '—' : (s.rec === 't' ? fmtT(rec) : s.rec === 'p' ? rec + '%' : rec.toFixed(1) + 'm');
      return `<button class="stg ${un ? '' : 'locked'}" data-act="stage" data-id="${s.id}" ${un ? '' : 'disabled'}>
        <span class="stg-ic">${un ? s.icon : '🔒'}</span><span class="stg-nm">${s.id}. ${s.name}</span>
        <span class="stg-ob">${s.obj}</span><span class="stg-st">${starsTxt(st)} · ${s.recLabel}: <b>${recTxt}</b></span>
        <span class="stg-thr">★★★ ${s.s3} · ★★ ${s.s2}</span></button>`;
    }).join('');
    this.overlay.innerHTML = `<div class="ov-card"><h2>🏆 KAMPANYE TOPPLE CITY</h2>
      <p class="ov-sub">5 stage bernama · buka stage berikut dengan ≥1 ★ di stage sebelumnya · pilih 1 loadout sebelum main</p>
      <div class="ov-prog"><span>★ ${tot} / 15</span><div class="ov-bar"><i style="width:${tot / 15 * 100}%"></i></div><span>${Math.round(tot / 15 * 100)}%</span></div>
      <div class="stg-grid">${cards}</div>
      <button class="ov-go" data-act="sandbox">🎮 SANDBOX BEBAS — free play, 3 challenge asli</button></div>`;
    this.overlay.classList.add('open');
    this.setHud(null);
  }
  pickLoadout(id) {
    if (!meta.unlocked(id)) return;
    const s = STAGES[id - 1];
    this.overlay.innerHTML = `<div class="ov-card"><h2>${s.icon} STAGE ${id} — ${s.name}</h2>
      <p class="ov-sub">${s.obj}</p><p class="ov-sub">★★★ ${s.s3} &nbsp;·&nbsp; ★★ ${s.s2} &nbsp;·&nbsp; ★ 1: selesaikan stage</p>
      <h3>PILIH 1 LOADOUT — efek nyata di gameplay:</h3>
      <div class="stg-grid">${LOADOUTS.map((l) => `<button class="stg" data-act="loadout" data-id="${id}" data-lo="${l.id}">
        <span class="stg-ic">${l.icon}</span><span class="stg-nm">${l.name}</span><span class="stg-ob">${l.desc}</span></button>`).join('')}</div>
      <button class="ov-go" data-act="menu">← Kembali ke kampanye</button></div>`;
    this.overlay.classList.add('open');
  }
  begin(id, loId) {
    this.loadout = LOADOUTS.find((l) => l.id === loId) || LOADOUTS[0];
    this.mods = { tntMul: this.loadout.id === 'tnt' ? 1.3 : 1, glueMul: this.loadout.id === 'glue' ? 2 : 1,
      timeBonus: this.loadout.id === 'time' ? 30 : 0, tntBudget: 4 + (this.loadout.id === 'tnt' ? 2 : 0) };
    this.stage = id; this.elapsed = 0; this.won = false; this.failed = false;
    this.stabHist = []; this.stabAvg = 100; this.stabNow = 100; this.collapses = 0; this.settleT = 0; this.failT = 0; this.thrT = 0;
    this.overlay.classList.remove('open'); this.overlay.innerHTML = '';
    this.h.setup(id, this.mods);
    this.placed0 = this.h.countParts(); // preset parts don't count as player-built
    this.setHud(STAGES[id - 1]);
  }
  toSandbox() {
    this.stage = null; this.overlay.classList.remove('open'); this.overlay.innerHTML = '';
    this.h.setup(0, { tntMul: 1, glueMul: 1, timeBonus: 0, tntBudget: 99 });
    this.setHud(null);
  }
  // ---- per-frame ----
  tick(dt, snap, paused) {
    // stability from fastest moving part (+ collapse events): visible in every shot.
    const raw = Math.max(0, Math.min(100, 100 - snap.maxSpeed * 6 - this.collapses * 4));
    this.stabNow = this.stabNow * 0.7 + raw * 0.3;
    if (this.stage && !paused) {
      this.elapsed += dt;
      this.stabT += dt;
      if (this.stabT > 0.5) { this.stabT = 0; this.stabHist.push({ t: this.elapsed, s: Math.round(this.stabNow) }); if (this.stabHist.length > 120) this.stabHist.shift(); }
      this.stabAvg = this.stabHist.length ? this.stabHist.reduce((a, p) => a + p.s, 0) / this.stabHist.length : 100;
    }
    this.updateHud(snap);
    if (!this.stage || this.won || this.failed || paused) return;
    const s = STAGES[this.stage - 1], tb = this.mods.timeBonus;
    let prog = 0, win = false, pct = 0;
    if (this.stage === 1) { prog = snap.top / 10; win = snap.top >= 10; }
    if (this.stage === 2) { prog = snap.ball ? Math.max(0, Math.min(1, (snap.ball.x + 7.6) / 12.2)) : 0; win = snap.bridgeState === 'won'; }
    if (this.stage === 3) { prog = snap.carZ === null ? 0 : Math.max(0, Math.min(1, (snap.carZ + 14) / 34)); win = !!snap.raceDone; }
    if (this.stage === 4 || this.stage === 5) {
      pct = this.stage === 4 ? snap.siegePct : snap.dominoPct;
      prog = pct / 100;
      const thr = this.stage === 4 ? 70 : 80, top = this.stage === 4 ? 95 : 98;
      // Finish only once the battlefield has SETTLED above the threshold — so
      // stars are earned on the final destruction, not the first moment past 70%.
      // Fallback: never make the player wait more than 20 s past the threshold.
      if (pct >= top) win = true;
      else if (pct >= thr) {
        this.thrT = (this.thrT || 0) + dt;
        if (snap.maxSpeed < 0.5) { this.settleT += dt; if (this.settleT > 2) win = true; }
        else this.settleT = 0;
        if (this.thrT > 20) win = true;
        this.failT = 0;
      } else {
        this.thrT = 0; this.settleT = 0;
        // Stage 5 fail: chain fully settled below target.
        if (this.stage === 5 && this.elapsed > 6) {
          if (snap.maxSpeed < 0.3) { this.failT = (this.failT || 0) + dt; if (this.failT > 2) this.finish(false, pct); }
          else this.failT = 0;
        }
      }
    }
    this.progress = prog; this.pct = pct;
    if (win) this.finish(true, pct);
  }
  starsFor(pct) {
    const t = this.elapsed, tb = this.mods.timeBonus;
    if (this.stage === 1) return t <= 60 + tb ? 3 : t <= 120 + tb ? 2 : 1;
    if (this.stage === 2) return t <= 25 + tb ? 3 : t <= 45 + tb ? 2 : 1;
    if (this.stage === 3) return t <= 20 + tb ? 3 : t <= 35 + tb ? 2 : 1;
    if (this.stage === 4) return pct >= 90 ? 3 : pct >= 80 ? 2 : 1;
    return pct >= 95 ? 3 : pct >= 90 ? 2 : 1;
  }
  finish(won, pct) {
    this.won = won; this.failed = !won;
    if (!won) {
      if (!this.shot) {
        this.overlay.innerHTML = `<div class="ov-card"><h2>💥 GAGAL — ${STAGES[this.stage - 1].name}</h2>
          <p class="ov-sub">Domino roboh ${pct}% — butuh ≥80%. Coba loadout lain atau dorong lebih keras.</p>
          <button class="ov-go" data-act="retry">↻ COBA LAGI</button>
          <button class="ov-go dim" data-act="menu">← Kampanye</button></div>`;
        this.overlay.classList.add('open');
      }
      this.h.onFail && this.h.onFail(this.stage, pct);
      return;
    }
    const stars = this.starsFor(pct);
    const placed = Math.max(0, this.h.countParts() - this.placed0);
    const build = Math.min(40, placed * 2 + (this.stage === 1 ? 20 : 10));
    const stab = Math.round(this.stabAvg * 0.4);
    const speed = this.stage <= 3 ? Math.max(0, 30 - Math.floor(this.elapsed / 2)) : Math.round(pct * 0.3);
    const bonus = stars * 10, total = build + stab + speed + bonus;
    const grade = total >= 110 ? 'S' : total >= 85 ? 'A' : total >= 60 ? 'B' : 'C';
    const s = STAGES[this.stage - 1];
    const rec = s.rec === 'h' ? { k: 'h', v: +this.h.topHeight().toFixed(1), better: 'max' }
      : s.rec === 't' ? { k: 't', v: Math.round(this.elapsed), better: 'min' }
      : { k: 'p', v: Math.round(pct), better: 'max' };
    const improved = meta.award(this.stage, stars, rec);
    const res = { stage: this.stage, name: s.name, stars, grade, total, build, stab, speed, bonus, time: this.elapsed, pct, improved };
    this.h.onWin && this.h.onWin(res);
    if (this.shot) return; // staged screenshots stay mid-action; result still recorded
    const rows = [['🔨 Bangun', build], ['🛡 Stabilitas', stab], ['⏱ Kecepatan', speed], ['⭐ Bonus bintang', bonus]];
    this.overlay.innerHTML = `<div class="ov-card"><h2>${s.icon} ${s.name} — SELESAI!</h2>
      <div class="end-stars">${starsTxt(stars)} <span class="grade">GRADE ${grade}</span></div>
      <p class="ov-sub">Waktu ${fmtT(this.elapsed)} · ${this.stage >= 4 ? pct + '% hancur/roboh' : ''} ${improved ? '· ★ rekor baru!' : ''}</p>
      <table class="score-t">${rows.map(([k, v]) => `<tr><td>${k}</td><td><b>${v}</b></td></tr>`).join('')}
      <tr class="tot"><td>TOTAL SKOR</td><td><b>${total}</b></td></tr></table>
      <canvas id="endchart" width="520" height="110"></canvas>
      <p class="ov-sub">Grafik: stabilitas struktur selama run (hijau = stabil, merah = goyang/runtuh)</p>
      <button class="ov-go" data-act="next">${this.stage < 5 ? '▶ STAGE BERIKUTNYA' : '🏆 LIHAT KAMPANYE'}</button>
      <button class="ov-go dim" data-act="retry">↻ ULANGI STAGE</button>
      <button class="ov-go dim" data-act="menu">← Kampanye</button></div>`;
    this.overlay.classList.add('open');
    this.drawChart();
  }
  drawChart() {
    const cv = $('endchart'); if (!cv) return;
    const c = cv.getContext('2d'), H = this.stabHist;
    c.fillStyle = '#120a24'; c.fillRect(0, 0, 520, 110);
    c.strokeStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.moveTo(0, 55); c.lineTo(520, 55); c.stroke();
    if (H.length < 2) { c.fillStyle = '#b9b2d8'; c.font = '14px sans-serif'; c.fillText('Stabilitas 100% sepanjang run — struktur tidak pernah goyang.', 14, 58); return; }
    const maxT = Math.max(1, H[H.length - 1].t);
    c.beginPath(); H.forEach((p, i) => { const x = p.t / maxT * 510 + 5, y = 105 - p.s * 0.95; i ? c.lineTo(x, y) : c.moveTo(x, y); });
    c.strokeStyle = '#37f2a0'; c.lineWidth = 2.5; c.stroke();
    c.lineTo(515, 105); c.lineTo(5, 105); c.closePath(); c.fillStyle = 'rgba(55,242,160,.18)'; c.fill();
  }
  // ---- HUD (always visible: stage, objective, progress, live stars, timer, wind, stability) ----
  setHud(s) {
    const el = $('stagehud'); if (!el) return;
    $('sh-name').textContent = s ? `STAGE ${s.id} · ${s.name}` : 'SANDBOX BEBAS';
    $('sh-obj').textContent = s ? `${s.obj} · Loadout: ${this.loadout ? this.loadout.name : '—'}` : 'Free play — 3 challenge asli: Sky High · Bridge Gap · Finish Dash';
    $('sh-stars').textContent = s ? '☆☆☆' : `★ ${meta.total()}/15`;
  }
  updateHud(snap) {
    const el = $('stagehud'); if (!el) return;
    $('sh-timer').textContent = this.stage ? fmtT(this.elapsed) : '—';
    $('sh-wind').textContent = `💨 ${snap.wind >= 0 ? '+' : ''}${snap.wind}`;
    const st = Math.round(this.stabNow);
    $('sh-stabv').textContent = st + '% ' + (st >= 80 ? 'STABIL' : st >= 50 ? 'GOYANG' : 'RUNTUH');
    $('sh-stabbar').style.width = st + '%';
    $('sh-stabbar').style.background = st >= 80 ? '#37f2a0' : st >= 50 ? '#ffc93d' : '#ff4d5e';
    const p = this.stage ? (this.progress || 0) : Math.min(1, (snap.top || 0) / 10);
    $('sh-bar').style.width = Math.round(p * 100) + '%';
    $('sh-prog-t').textContent = this.stage ? Math.round(p * 100) + '%' : (snap.top || 0).toFixed(1) + 'm';
    if (this.stage && !this.won) {
      // live star preview: what the run would earn if it finished now
      $('sh-stars').textContent = starsTxt(this.stage >= 4 ? (this.pct >= 90 ? 3 : this.pct >= 80 ? 2 : this.pct >= 70 ? 1 : 0) : 0) + '→' + starsTxt(this.starsFor(this.pct || 0));
    }
  }
  state() {
    return { stage: this.stage, loadout: this.loadout && this.loadout.id, elapsed: +this.elapsed.toFixed(1),
      progress: +(this.progress || 0).toFixed(2), pct: this.pct || 0, stability: Math.round(this.stabNow),
      stars: this.stage ? meta.stars(this.stage) : 0, totalStars: meta.total(), won: this.won, failed: this.failed };
  }
}
