// Interface : ressources, messages, minicarte, fiche de selection, boutons, barres de vie.
import { GRID, TAILLE, BATS, UNITS, NUEE, MODES, CONSTRUCTIBLES, ECO } from './data.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class Hud {
  constructor(jeu) {
    this.jeu = jeu; this.t = 0; this.alertes = [];
    this.calque = $('calque'); this.g = this.calque.getContext('2d');
    this.mini = $('carte'); this.gm = this.mini.getContext('2d');
    this.boutons = {};
    this.fabriquer();
    this.mini.addEventListener('mousedown', (e) => this.clicMini(e));
    this.mini.addEventListener('mousemove', (e) => { if (e.buttons & 1) this.clicMini(e); });
    this.mini.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  bouton(parent, cle, titre, sous, touche, info, action, clicDroit) {
    const b = el('button', 'bt');
    b.append(el('span', 'bt-nom', titre));
    if (sous) b.append(el('span', 'bt-sous', sous));
    if (touche) b.append(el('span', 'bt-touche', touche));
    b.title = info || '';
    b.addEventListener('click', () => { this.jeu.audio.reveil(); action(); b.blur(); });
    if (clicDroit) b.addEventListener('contextmenu', (e) => { e.preventDefault(); clicDroit(); });
    parent.append(b); this.boutons[cle] = b;
    return b;
  }

  fabriquer() {
    const jeu = this.jeu, cons = $('construire'), prod = $('produire'), ord = $('commandes');
    for (const t of CONSTRUCTIBLES) {
      const d = BATS[t];
      this.bouton(cons, t, d.nom, `${d.cout}`, '', `${d.nom} : ${d.info}. ${d.energie > 0 ? '' : `Consomme ${-d.energie} d’énergie.`}`, () => jeu.entree.placer(t));
    }
    for (const t of Object.keys(UNITS)) {
      const d = UNITS[t];
      const b = this.bouton(prod, t, d.court, `${d.cout}`, '', `${d.nom}, ${d.role.toLowerCase()}. ${d.energie} d’énergie. Clic droit : annuler.`, () => {
        const r = jeu.sim.cmd({ t: 'produire', type: t });
        if (!r.ok) this.dire(r.raison, 'alerte'); else jeu.audio.jouer('clic');
      }, () => jeu.sim.cmd({ t: 'annuler', type: t }));
      b.append(el('span', 'bt-file'));
    }
    const o = (cle, nom, touche, info) => this.bouton(ord, cle, nom, '', touche, info, () => jeu.entree.ordre(cle));
    o('chasseur', 'Chasseur', 'C', 'Vole par-dessus les reliefs, rapide, fragile');
    o('strider', 'Strider', 'X', 'Glisse au sol, équilibré');
    o('titan', 'Titan', 'T', 'Marche au sol, lent, armure ×2, dégâts +60 %. Seul un Titan permet de poser une foreuse');
    o('amove', 'Attaquer', 'A', 'Avancer en attaquant tout ce qui se présente');
    o('stop', 'Stop', 'S', 'Arrêter');
    o('tenir', 'Tenir', 'H', 'Tenir la position sans poursuivre');
    this.bouton($('canon'), 'canon', 'Canon principal', '', 'B', 'Le rayon de la Citadelle traverse tout sur son axe. Cliquer une direction.', () => jeu.entree.ordre('canon'));
  }

  dire(txt, niveau = 'info') {
    if (!txt) return;
    const m = $('messages'), d = el('div', `msg ${niveau}`, txt);
    m.prepend(d);
    while (m.children.length > 5) m.lastChild.remove();
    setTimeout(() => d.classList.add('fondu'), 4200); setTimeout(() => d.remove(), 5200);
  }

  evenement(ev) {
    if (ev.t === 'msg') {
      this.dire(ev.txt, ev.niveau);
      if (ev.x != null && ev.niveau === 'alerte') this.alertes.push({ x: ev.x, z: ev.z, age: 0 });
      if (ev.niveau === 'alerte') this.jeu.audio.jouer('alerte');
    } else if (ev.t === 'pret') this.jeu.audio.jouer('pret');
  }

  clicMini(e) {
    const r = this.mini.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * TAILLE, z = (e.clientY - r.top) / r.height * TAILLE;
    if (e.button === 2) {
      const ids = this.jeu.entree.mesUnites().map((u) => u.id);
      if (ids.length) { this.jeu.sim.cmd({ t: 'aller', ids, x, z }); this.jeu.rendu.ping(x, z, 'vert'); }
    } else { this.jeu.rendu.vue.x = x; this.jeu.rendu.vue.z = z; }
    e.preventDefault();
  }

  fondMini(carte) {
    const c = document.createElement('canvas'); c.width = c.height = GRID; const g = c.getContext('2d'), im = g.createImageData(GRID, GRID);
    for (let i = 0; i < GRID * GRID; i++) {
      const h = carte.hauteur[i], v = h ? 96 + carte.relief[i] * 60 : 38 + carte.relief[i] * 26;
      im.data[i * 4] = v * (h ? 1 : 0.9); im.data[i * 4 + 1] = v * (h ? 0.96 : 0.95); im.data[i * 4 + 2] = v * (h ? 0.94 : 1.15); im.data[i * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0); this.fond = c;
  }

  // ---------- mise a jour ----------
  maj(dt) {
    const jeu = this.jeu, sim = jeu.sim, et = jeu.etat;
    this.t += dt;
    this.barres();
    if ((this.tLent = (this.tLent || 0) - dt) > 0) return;
    this.tLent = 0.12;
    $('minerai').textContent = Math.floor(sim.minerai);
    const en = $('energie'); en.textContent = `${sim.eConso} / ${sim.eProd}`; en.classList.toggle('rouge', sim.eConso > sim.eProd);
    $('horloge').textContent = mmss(sim.t);
    const vg = $('vague');
    if (sim.possede.has('radar')) { vg.hidden = false; vg.textContent = `Vague ${sim.ia.vague + 1} dans ${mmss(Math.max(0, sim.ia.tVague))}`; } else vg.hidden = true;
    // boutons
    for (const t of CONSTRUCTIBLES) {
      const d = BATS[t], b = this.boutons[t];
      const off = sim.minerai < d.cout || (d.requiert && !sim.possede.has(d.requiert)) || (d.energie < 0 && sim.eConso - d.energie > sim.eProd);
      b.classList.toggle('off', !!off); b.classList.toggle('actif', et.mode === 'placement' && et.aPlacer === t);
    }
    const files = {};
    for (const e of sim.ents) if (e.camp === 0 && e.cat === 'bat') for (const f of e.file) files[f.type] = (files[f.type] || 0) + 1;
    for (const t of Object.keys(UNITS)) {
      const d = UNITS[t], b = this.boutons[t];
      b.classList.toggle('off', sim.minerai < d.cout || (d.requiert && !sim.possede.has(d.requiert)) || sim.eConso + d.energie > sim.eProd);
      b.querySelector('.bt-file').textContent = files[t] ? `×${files[t]}` : '';
    }
    const unites = jeu.entree.mesUnites();
    $('commandes').classList.toggle('inactif', !unites.length);
    this.boutons.amove.classList.toggle('actif', et.mode === 'amove');
    for (let m = 0; m < 3; m++) this.boutons[MODES[m].cle].classList.toggle('actif', unites.length > 0 && unites.every((u) => u.mode === m));
    const bc = this.boutons.canon;
    bc.classList.toggle('off', sim.canon > 0); bc.classList.toggle('actif', et.mode === 'canon');
    bc.querySelector('.bt-nom').textContent = sim.canon > 0 ? `Canon : ${Math.ceil(sim.canon)} s` : 'Canon principal';
    this.fiche(unites);
    this.minicarte();
    const aide = $('aide');
    aide.textContent = et.mode === 'placement' ? (et.fantome && !et.fantome.ok ? et.fantome.raison : 'Clic gauche : poser. Clic droit ou Échap : annuler.')
      : et.mode === 'amove' ? 'Attaquer : cliquer la destination ou la cible.' : et.mode === 'canon' ? 'Canon principal : cliquer la direction du tir.' : et.pause ? 'Pause (P pour reprendre)' : '';
    aide.hidden = !aide.textContent;
  }

  fiche(unites) {
    const sim = this.jeu.sim, sel = [...this.jeu.etat.selection].map((i) => sim.parId.get(i)).filter(Boolean), f = $('fiche');
    let h;
    if (!sel.length) h = '<b>Objectif</b><br>Détruire le Nid-mère, au nord-est. Ses Spires le protègent : les abattre d’abord.<br>La Citadelle doit rester debout.';
    else if (unites.length > 1) {
      const n = {}; for (const u of unites) n[u.type] = (n[u.type] || 0) + 1;
      h = `<b>${unites.length} appareils</b><br>` + Object.keys(n).map((t) => `${n[t]} ${UNITS[t].nom}`).join('<br>');
    } else {
      const e = sel[0];
      const d = e.cat === 'unite' ? UNITS[e.type] : e.cat === 'bat' ? BATS[e.type] : NUEE[e.type];
      h = `<b>${d.nom}</b><br>${Math.ceil(e.pv)} / ${e.pvMax} PV`;
      if (e.cat === 'unite') h += `<br>${d.role}, mode ${MODES[e.mode].nom}`;
      if (e.cat === 'bat') {
        if (e.chantier < 1) h += `<br>En construction : ${Math.floor(e.chantier * 100)} %`;
        if (e.type === 'foreuse') h += `<br>Gisement : ${Math.ceil(sim.carte.gisements[e.gis].reste)}`;
        if (e.type === 'nid_mere' && sim.spires > 0) h += `<br>Protégé par ${sim.spires} Spire${sim.spires > 1 ? 's' : ''}`;
        if (e.file && e.file.length) h += '<br>File : ' + e.file.map((q, i) => `${UNITS[q.type].court}${i === 0 ? ` ${Math.floor((1 - q.reste / q.total) * 100)} %` : ''}`).join(', ');
        if (e.camp === 0 && d.produit) h += '<br><i>Clic droit : point de ralliement</i>';
      }
    }
    if (h !== this.ficheHtml) { f.innerHTML = h; this.ficheHtml = h; }
  }

  minicarte() {
    const sim = this.jeu.sim, g = this.gm, S = this.mini.width, k = S / TAILLE, r = this.jeu.rendu;
    g.imageSmoothingEnabled = false; g.drawImage(this.fond, 0, 0, S, S);
    for (const gi of sim.carte.gisements) { if (gi.reste <= 0) continue; g.fillStyle = '#ffb92e'; g.fillRect(gi.x * k - 2, gi.z * k - 2, 4, 4); }
    for (const e of sim.ents) {
      const x = e.x * k, z = e.z * k;
      if (e.cat === 'bat') { const t = Math.max(4, e.rayon * k * 1.4); g.fillStyle = e.camp ? '#ff3b6b' : '#5fd0ff'; g.fillRect(x - t / 2, z - t / 2, t, t); }
      else if (e.camp) { g.fillStyle = e.type === 'devoreur' ? '#ff9de0' : '#ff5a4a'; const t = e.type === 'devoreur' ? 6 : 2; g.fillRect(x - t / 2, z - t / 2, t, t); }
      else { g.fillStyle = '#7dff9a'; g.fillRect(x - 1.5, z - 1.5, 3, 3); }
    }
    for (let i = this.alertes.length - 1; i >= 0; i--) {
      const a = this.alertes[i]; a.age += 0.12;
      if (a.age > 4) { this.alertes.splice(i, 1); continue; }
      g.strokeStyle = `rgba(255,80,60,${1 - (a.age % 1)})`; g.lineWidth = 2; g.beginPath(); g.arc(a.x * k, a.z * k, 4 + (a.age % 1) * 12, 0, 6.3); g.stroke();
    }
    const coins = [[0, 0], [r.w, 0], [r.w, r.h], [0, r.h]].map(([x, y]) => r.pointSol(x, y));
    if (coins.every(Boolean)) {
      g.strokeStyle = '#ffffff'; g.lineWidth = 1; g.beginPath();
      coins.forEach((p, i) => (i ? g.lineTo(p.x * k, p.z * k) : g.moveTo(p.x * k, p.z * k))); g.closePath(); g.stroke();
    }
    const rl = sim.ralliement; g.strokeStyle = '#5fd0ff'; g.strokeRect(rl.x * k - 2, rl.z * k - 2, 4, 4);
  }

  // Barres de vie et cadre de selection, dessines par-dessus la vue 3D.
  barres() {
    const jeu = this.jeu, sim = jeu.sim, r = jeu.rendu, g = this.g, c = this.calque;
    if (c.width !== r.w || c.height !== r.h) { c.width = r.w; c.height = r.h; }
    g.clearRect(0, 0, c.width, c.height);
    const sel = jeu.etat.selection;
    for (const e of sim.ents) {
      const blesse = e.pv < e.pvMax - 0.5, chantier = e.cat === 'bat' && e.chantier < 1, file = e.cat === 'bat' && e.file && e.file.length;
      if (!blesse && !sel.has(e.id) && !chantier && !file) continue;
      const haut = e.cat === 'bat' ? e.rayon * 0.5 + 5 : 3.2, p = r.ecran(e.x, e.alt + haut, e.z);
      if (!p.devant || p.x < -40 || p.y < -40 || p.x > r.w + 40 || p.y > r.h + 40) continue;
      const w = Math.max(22, Math.min(110, r.pixels(e.x, e.alt, e.z, e.rayon * 1.8))), x = p.x - w / 2;
      const t = Math.max(0, e.pv / e.pvMax);
      g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(x - 1, p.y - 1, w + 2, 6);
      g.fillStyle = e.camp ? '#ff4d6d' : t > 0.5 ? '#5dff8a' : t > 0.25 ? '#ffd24d' : '#ff5a3c'; g.fillRect(x, p.y, w * t, 4);
      if (chantier || file) {
        const q = chantier ? e.chantier : 1 - e.file[0].reste / e.file[0].total;
        g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(x - 1, p.y + 6, w + 2, 5); g.fillStyle = '#5fd0ff'; g.fillRect(x, p.y + 7, w * q, 3);
      }
    }
    const cd = jeu.entree.cadre;
    if (cd && (Math.abs(cd.x1 - cd.x0) > 5 || Math.abs(cd.y1 - cd.y0) > 5)) {
      g.strokeStyle = '#7dff9a'; g.lineWidth = 1; g.fillStyle = 'rgba(125,255,154,0.12)';
      g.fillRect(cd.x0, cd.y0, cd.x1 - cd.x0, cd.y1 - cd.y0); g.strokeRect(cd.x0 + 0.5, cd.y0 + 0.5, cd.x1 - cd.x0, cd.y1 - cd.y0);
    }
    if (jeu.etat.mode === 'canon') {   // apercu de l'axe du tir
      const s = sim.citadelle, sol = r.pointSol(jeu.entree.souris.x, jeu.entree.souris.y);
      if (sol) {
        const d = Math.hypot(sol.x - s.x, sol.z - s.z) || 1, a = r.ecran(s.x, 6, s.z), b = r.ecran(s.x + (sol.x - s.x) / d * ECO.canonLongueur, 6, s.z + (sol.z - s.z) / d * ECO.canonLongueur);
        g.strokeStyle = 'rgba(160,220,255,0.7)'; g.lineWidth = 3; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.setLineDash([]);
      }
    }
  }
}
