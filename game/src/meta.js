// meta.js — campaign meta-progression (localStorage): stars per stage, records, totals.
// Tiny on purpose: the dossier text cap leaves ~55 KB, new code must stay lean.
const KEY = 'topple-city-meta-v1';
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
export const meta = {
  d: load(),
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch (e) {} },
  stars(id) { return this.d['s' + id] || 0; },
  total() { let t = 0; for (let i = 1; i <= 5; i++) t += this.stars(i); return t; },
  unlocked(id) { return id === 1 || this.stars(id - 1) > 0; },
  // Award stars (keeps the best) + optional record {k, v, better:'max'|'min'}.
  award(id, n, rec) {
    const prev = this.stars(id);
    if (n > prev) { this.d['s' + id] = n; }
    if (rec) {
      const r = this.d['r' + id + rec.k];
      if (r === undefined || (rec.better === 'max' ? rec.v > r : rec.v < r)) this.d['r' + id + rec.k] = rec.v;
    }
    this.save();
    return n > prev;
  },
  record(id, k) { const v = this.d['r' + id + k]; return v === undefined ? null : v; },
  reset() { this.d = {}; this.save(); },
};
