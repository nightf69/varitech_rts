// Souris et clavier : camera, selection, ordres, pose des batiments.
import { CELL, TAILLE, BATS, UNITS, CHASSEUR, STRIDER, TITAN } from './data.js';

export class Entree {
  constructor(jeu) {
    this.jeu = jeu;
    this.touches = new Set(); this.souris = { x: 0, y: 0, dedans: false };
    this.cadre = null;        // rectangle de selection en cours { x0, y0, x1, y1 }
    this.glisse = null;       // deplacement de la camera au bouton du milieu
    this.dernierClic = { t: 0, id: 0 };
    const c = jeu.rendu.canvas;
    c.addEventListener('mousedown', (e) => this.appui(e));
    addEventListener('mousemove', (e) => this.bouge(e));
    addEventListener('mouseup', (e) => this.relache(e));
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('wheel', (e) => { e.preventDefault(); jeu.rendu.vue.d *= e.deltaY > 0 ? 1.12 : 0.89; }, { passive: false });
    document.addEventListener('mouseleave', () => { this.souris.dedans = false; });
    addEventListener('keydown', (e) => this.touche(e));
    addEventListener('keyup', (e) => this.touches.delete(e.code));
    addEventListener('blur', () => this.touches.clear());
  }

  get sim() { return this.jeu.sim; }
  get etat() { return this.jeu.etat; }
  pos(e) { const r = this.jeu.rendu.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  mesUnites() { return [...this.etat.selection].map((i) => this.sim.parId.get(i)).filter((e) => e && e.cat === 'unite'); }

  // Entite sous le curseur : la plus proche a l'ecran, les appareils avant les batiments.
  sous(px, py, filtre) {
    const r = this.jeu.rendu; let best = null, bs = 1e9;
    for (const e of this.sim.ents) {
      if (filtre && !filtre(e)) continue;
      const h = e.cat === 'bat' ? 2 : 1, p = r.ecran(e.x, e.alt + h, e.z);
      if (!p.devant) continue;
      const rayon = Math.max(12, r.pixels(e.x, e.alt + h, e.z, e.rayon * (e.cat === 'bat' ? 0.9 : 1.2)));
      const d = Math.hypot(p.x - px, p.y - py);
      if (d > rayon) continue;
      const s = d / rayon + (e.cat === 'bat' ? 1 : 0);
      if (s < bs) { bs = s; best = e; }
    }
    return best;
  }

  appui(e) {
    const p = this.pos(e), et = this.etat, sim = this.sim, r = this.jeu.rendu;
    if (this.jeu.fini) return;
    this.jeu.audio.reveil();
    if (e.button === 1) { this.glisse = { x: e.clientX, y: e.clientY }; e.preventDefault(); return; }
    const sol = r.pointSol(p.x, p.y);
    if (e.button === 0) {
      if (et.mode === 'placement') {
        const f = et.fantome;
        if (f) {
          const res = sim.cmd({ t: 'construire', type: f.type, cx: f.cx, cz: f.cz });
          if (res.ok) { this.jeu.audio.jouer('pose'); if (!e.shiftKey) this.annuler(); } else this.jeu.hud.dire(res.raison || 'Impossible ici', 'alerte');
        }
        return;
      }
      if (et.mode === 'amove' && sol) {
        const ids = this.mesUnites().map((u) => u.id), cible = this.sous(p.x, p.y, (o) => o.camp === 1);
        if (cible) { sim.cmd({ t: 'attaquer', ids, cible: cible.id }); r.ping(cible.x, cible.z, 'rouge'); } else { sim.cmd({ t: 'amove', ids, x: sol.x, z: sol.z }); r.ping(sol.x, sol.z, 'rouge'); }
        this.annuler(); return;
      }
      if (et.mode === 'canon' && sol) {
        const res = sim.cmd({ t: 'canon', x: sol.x, z: sol.z });
        if (!res.ok && res.raison) this.jeu.hud.dire(res.raison, 'alerte');
        this.annuler(); return;
      }
      this.cadre = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, maj: e.shiftKey };
    } else if (e.button === 2) {
      if (et.mode) { this.annuler(); return; }
      if (!sol) return;
      const unites = this.mesUnites();
      if (unites.length) {
        const ids = unites.map((u) => u.id), cible = this.sous(p.x, p.y, (o) => o.camp === 1);
        if (cible) { sim.cmd({ t: 'attaquer', ids, cible: cible.id }); r.ping(cible.x, cible.z, 'rouge'); }
        else { sim.cmd({ t: 'aller', ids, x: sol.x, z: sol.z }); r.ping(sol.x, sol.z, 'vert'); }
        this.jeu.audio.jouer('ordre');
      } else {
        const b = [...et.selection].map((i) => sim.parId.get(i)).find((o) => o && o.cat === 'bat' && o.camp === 0 && BATS[o.type].produit);
        if (b) { sim.cmd({ t: 'ralliement', x: sol.x, z: sol.z }); r.ping(sol.x, sol.z, 'bleu'); this.jeu.hud.dire('Point de ralliement déplacé'); }
      }
    }
  }

  bouge(e) {
    const p = this.pos(e); this.souris.x = p.x; this.souris.y = p.y; this.souris.dedans = true;
    if (this.glisse) {
      const v = this.jeu.rendu.vue, k = v.d / 520;
      v.x -= (e.clientX - this.glisse.x) * k; v.z -= (e.clientY - this.glisse.y) * k * 1.3;
      this.glisse = { x: e.clientX, y: e.clientY };
    }
    if (this.cadre) { this.cadre.x1 = p.x; this.cadre.y1 = p.y; }
  }

  relache(e) {
    if (e.button === 1) { this.glisse = null; return; }
    if (e.button !== 0 || !this.cadre) return;
    const c = this.cadre, et = this.etat, sim = this.sim, r = this.jeu.rendu; this.cadre = null;
    const x0 = Math.min(c.x0, c.x1), x1 = Math.max(c.x0, c.x1), y0 = Math.min(c.y0, c.y1), y1 = Math.max(c.y0, c.y1);
    if (!c.maj) et.selection.clear();
    if (x1 - x0 < 6 && y1 - y0 < 6) {
      const o = this.sous(c.x1, c.y1);
      if (!o) return;
      const now = performance.now();
      if (o.cat === 'unite' && this.dernierClic.id === o.id && now - this.dernierClic.t < 350) {
        // double clic : tous les appareils du meme type visibles a l'ecran
        for (const u of sim.ents) if (u.cat === 'unite' && u.type === o.type) { const p = r.ecran(u.x, u.alt, u.z); if (p.x > 0 && p.y > 0 && p.x < r.w && p.y < r.h) et.selection.add(u.id); }
      } else if (c.maj && et.selection.has(o.id)) et.selection.delete(o.id);
      else { if (o.cat !== 'unite') et.selection.clear(); et.selection.add(o.id); }
      this.dernierClic = { t: now, id: o.id };
    } else {
      for (const u of sim.ents) {
        if (u.cat !== 'unite') continue;
        const p = r.ecran(u.x, u.alt + 1, u.z);
        if (p.devant && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) et.selection.add(u.id);
      }
    }
    if (et.selection.size) this.jeu.audio.jouer('clic');
  }

  annuler() { this.etat.mode = null; this.etat.fantome = null; this.etat.aPlacer = null; }

  placer(type) { this.etat.mode = 'placement'; this.etat.aPlacer = type; }

  ordre(nom) {
    const sim = this.sim, ids = this.mesUnites().map((u) => u.id);
    if (nom === 'canon') { this.etat.mode = this.etat.mode === 'canon' ? null : 'canon'; return; }
    if (!ids.length) return;
    if (nom === 'amove') this.etat.mode = 'amove';
    else if (nom === 'stop') sim.cmd({ t: 'stop', ids });
    else if (nom === 'tenir') sim.cmd({ t: 'tenir', ids });
    else if (nom === 'chasseur') sim.cmd({ t: 'mode', ids, mode: CHASSEUR });
    else if (nom === 'strider') sim.cmd({ t: 'mode', ids, mode: STRIDER });
    else if (nom === 'titan') sim.cmd({ t: 'mode', ids, mode: TITAN });
    if (nom !== 'amove') this.jeu.audio.jouer('ordre');
  }

  touche(e) {
    if ((e.ctrlKey || e.metaKey || e.altKey) && !e.code.startsWith('Digit')) return;
    const et = this.etat, k = e.key.toLowerCase();
    this.touches.add(e.code);
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (e.repeat || this.jeu.fini || !this.jeu.lance) return;
    if (e.code.startsWith('Digit')) {
      const n = e.code.slice(5);
      if (e.ctrlKey || e.shiftKey) { et.groupes[n] = [...et.selection]; this.jeu.hud.dire(`Groupe ${n} : ${et.groupes[n].length} appareils`); e.preventDefault(); }
      else if (et.groupes[n]) {
        const ids = et.groupes[n].filter((i) => this.sim.parId.has(i));
        if (this.dernierGroupe === n && performance.now() - this.tGroupe < 400 && ids.length) {
          const us = ids.map((i) => this.sim.parId.get(i)); this.jeu.rendu.vue.x = us.reduce((a, u) => a + u.x, 0) / us.length; this.jeu.rendu.vue.z = us.reduce((a, u) => a + u.z, 0) / us.length;
        }
        et.selection = new Set(ids); this.dernierGroupe = n; this.tGroupe = performance.now();
      }
      return;
    }
    if (k === 'escape') { if (et.mode) this.annuler(); else et.selection.clear(); }
    else if (k === 'a') this.ordre('amove');
    else if (k === 's') this.ordre('stop');
    else if (k === 'h') this.ordre('tenir');
    else if (k === 'c') this.ordre('chasseur');
    else if (k === 'x') this.ordre('strider');
    else if (k === 't') this.ordre('titan');
    else if (k === 'b') this.ordre('canon');
    else if (k === 'p') { et.pause = !et.pause; this.jeu.hud.dire(et.pause ? 'Pause' : 'Reprise'); }
    else if (k === 'm') { this.jeu.audio.muet = !this.jeu.audio.muet; this.jeu.hud.dire(this.jeu.audio.muet ? 'Son coupé' : 'Son rétabli'); }
    else if (e.code === 'Space') { const c = this.sim.citadelle; this.jeu.rendu.vue.x = c.x; this.jeu.rendu.vue.z = c.z; }
    else if (k === '+' || k === '=') { et.vitesse = Math.min(4, et.vitesse * 2); this.jeu.hud.dire(`Vitesse ×${et.vitesse}`); }
    else if (k === '-') { et.vitesse = Math.max(0.5, et.vitesse / 2); this.jeu.hud.dire(`Vitesse ×${et.vitesse}`); }
  }

  // A chaque image : defilement de la camera, fantome de construction.
  maj(dt) {
    const v = this.jeu.rendu.vue, r = this.jeu.rendu, t = this.touches, pas = v.d * 0.95 * dt;
    let dx = 0, dz = 0;
    if (t.has('ArrowLeft')) dx -= 1; if (t.has('ArrowRight')) dx += 1; if (t.has('ArrowUp')) dz -= 1; if (t.has('ArrowDown')) dz += 1;
    if (this.souris.dedans && this.jeu.lance && !this.glisse && document.hasFocus()) {
      const m = 8, s = this.souris;
      if (s.x <= m) dx -= 1; else if (s.x >= r.w - m) dx += 1;
      if (s.y <= m) dz -= 1; else if (s.y >= r.h - m) dz += 1;
    }
    v.x += dx * pas; v.z += dz * pas;
    const et = this.etat;
    if (et.mode === 'placement' && et.aPlacer) {
      const sol = r.pointSol(this.souris.x, this.souris.y);
      if (sol) {
        const [w, h] = BATS[et.aPlacer].taille;
        const cx = Math.round(sol.x / CELL - w / 2), cz = Math.round(sol.z / CELL - h / 2);
        const res = this.sim.peutConstruire(et.aPlacer, cx, cz);
        et.fantome = { type: et.aPlacer, cx: res.cx ?? cx, cz: res.cz ?? cz, ok: res.ok, raison: res.raison };
      }
    }
  }
}
