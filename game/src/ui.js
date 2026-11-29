// ui.js — DOM HUD: toolbar, presets, controls, challenges, toasts, banners.
import { setMuted, isMuted } from './audio.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(cb) {
    this.cb = cb;
    this.selectedPart = 'box';
    this.score = 0;
    // toolbar
    for (const b of document.querySelectorAll('#partsbar .tool')) {
      b.addEventListener('click', () => { this.selectPart(b.dataset.part); this.cb.onSelectPart(b.dataset.part); });
    }
    // presets
    for (const b of document.querySelectorAll('.preset')) {
      b.addEventListener('click', () => this.cb.onPreset(b.dataset.preset));
    }
    $('btn-collapse').addEventListener('click', () => this.cb.onCollapse());
    $('btn-pause').addEventListener('click', () => this.cb.onPause());
    $('btn-gravity').addEventListener('click', () => this.cb.onGravity());
    $('btn-testball').addEventListener('click', () => this.cb.onTestBall());
    $('btn-slowmo').addEventListener('click', () => this.cb.onSlowmo());
    $('btn-cinema').addEventListener('click', () => this.cb.onCinema());
    $('btn-clear').addEventListener('click', () => this.cb.onClear());
    $('btn-quality').addEventListener('click', () => this.cb.onQuality());
    $('btn-campaign').addEventListener('click', () => this.cb.onCampaign());
    $('btn-sound').addEventListener('click', () => {
      setMuted(!isMuted());
      $('btn-sound').textContent = isMuted() ? '🔇 SOUND OFF' : '🔊 SOUND ON';
    });
    $('btn-help').addEventListener('click', () => $('help').classList.add('open'));
    $('btn-start').addEventListener('click', () => $('help').classList.remove('open'));
    $('wind').addEventListener('input', (e) => {
      $('wind-v').textContent = e.target.value;
      this.cb.onWind(Number(e.target.value));
    });
    $('timescale').addEventListener('input', (e) => {
      $('ts-v').textContent = (Number(e.target.value) / 100).toFixed(2).replace(/0$/, '') + '×';
      this.cb.onTimescale(Number(e.target.value) / 100);
    });
  }

  selectPart(name) {
    this.selectedPart = name;
    for (const b of document.querySelectorAll('#partsbar .tool')) {
      const sel = b.dataset.part === name;
      b.classList.toggle('sel', sel && name !== 'explode');
      b.classList.toggle('sel-danger', sel && name === 'explode');
    }
  }
  addScore(n) {
    this.score += n;
    $('score').textContent = this.score.toLocaleString('en-US');
  }
  setParts(n) { $('parts').textContent = n; }
  setTop(h) { $('top').textContent = h.toFixed(1) + 'm'; }
  setQuality(label) {
    this.qualityLabel = label;
    $('btn-quality').textContent = '✨ QUALITY: ' + label.split(' · ')[0];
    this.setFps(this._fps || 60);
  }
  setFps(f) {
    this._fps = f;
    $('fps').textContent = `${f} FPS · ${this.qualityLabel || 'HIGH · bloom ON · DoF OFF · shadows 1024'}`;
  }
  setChallenge(id, frac, text) {
    const bar = $('b-' + id), val = $('v-' + id);
    if (bar) bar.style.width = Math.min(100, Math.max(0, frac * 100)) + '%';
    if (val && text !== undefined) val.textContent = text;
  }
  markDone(id) {
    $('chip-' + id)?.classList.add('done');
    $('ch-' + id)?.classList.add('done');
  }
  setPaused(p) { $('btn-pause').textContent = p ? '▶ RESUME PHYSICS' : '⏸ PAUSE PHYSICS'; $('btn-pause').classList.toggle('on', p); }
  setGravity(on) { $('btn-gravity').textContent = on ? '🌍 GRAVITY: ON' : '🌍 GRAVITY: OFF — FLOAT!'; $('btn-gravity').classList.toggle('on', !on); }
  setSlowmo(on) { $('btn-slowmo').textContent = on ? '🐌 SLOW-MO: ON' : '🐌 SLOW-MO: OFF'; $('btn-slowmo').classList.toggle('on', on); $('slowmo').style.display = on ? 'block' : 'none'; }
  setCinema(on) { $('btn-cinema').textContent = on ? '🎥 CINEMA CAM: ON' : '🎥 CINEMA CAM: OFF'; $('btn-cinema').classList.toggle('on', on); }
  toast(msg, kind = '') {
    const t = document.createElement('div');
    t.className = 'toast ' + kind; t.textContent = msg;
    $('toasts').appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; }, 2600);
    setTimeout(() => t.remove(), 3100);
    while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  }
  banner(big, sub = '', ms = 1600) {
    const b = $('banner');
    b.querySelector('.big').textContent = big;
    b.querySelector('.sub').textContent = sub;
    b.classList.add('show');
    clearTimeout(this._bt);
    this._bt = setTimeout(() => b.classList.remove('show'), ms);
  }
  status(msg) { $('status').textContent = msg; }
}
