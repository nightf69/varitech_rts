// Simulation du jeu, a pas fixe et deterministe. Aucune dependance au rendu : tourne aussi sous Node.
// Le rendu lit sim.ents, sim.projs et vide sim.evts a chaque image. Le joueur agit par sim.cmd({...}).
import { CELL, GRID, TICK, TAILLE, ECO, MODES, UNITS, BATS, NUEE, IA, CHASSEUR, STRIDER } from './data.js';
import { creerCarte, alea, trouverChemin, libreProche, bloqueA, caseDe, centreCase, idx, dansCarte, BASE_J, BASE_N, NIDS_DEPART } from './map.js';

const HB = 16, HN = Math.ceil(TAILLE / HB);
const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const ecart = (a, b) => { const d = b - a; return Math.atan2(Math.sin(d), Math.cos(d)); };
const tourner = (cap, vers, max) => cap + borne(ecart(cap, vers), -max, max);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Places d'une formation, de la plus proche du centre a la plus lointaine.
const FORMATION = [];
for (let z = -4; z <= 4; z++) for (let x = -4; x <= 4; x++) FORMATION.push([x, z]);
FORMATION.sort((a, b) => (a[0] ** 2 + a[1] ** 2) - (b[0] ** 2 + b[1] ** 2));

export class Sim {
  constructor(graine = 7) {
    this.graine = graine;
    this.rnd = alea(graine * 7919 + 13);
    this.carte = creerCarte(graine);
    this.t = 0; this.tick = 0; this.suivant = 1; this.passe = 0;
    this.ents = []; this.parId = new Map(); this.projs = []; this.evts = [];
    this.hash = Array.from({ length: HN * HN }, () => []);
    this.minerai = ECO.depart; this.eProd = 0; this.eConso = 0; this.possede = new Set();
    this.etat = 'jeu';
    this.canon = 0;                       // secondes avant que le canon principal soit pret
    this.derniereAlerte = -99; this.dernierBouclier = -99; this.spires = 0; this.sortis = 0;
    this.stats = { tues: 0, pertes: 0, nidsDetruits: 0, batsPerdus: 0, produits: 0 };
    this.ia = { tVague: IA.premiereVague, vague: 0, tDev: IA.premierDevoreur, facteur: IA.depart };
    this.init();
  }

  init() {
    const c = this.carte;
    this.citadelle = this.poserBat('citadelle', BASE_J.cx - 6, BASE_J.cz - 3, true);
    this.ralliement = { x: this.citadelle.x + 16, z: this.citadelle.z - 26 };
    [['faucon', -8, 20], ['faucon', 0, 20], ['faucon', 8, 20], ['rapiere', 16, 20]].forEach(([type, dx, dz]) => {
      this.creerUnite(type, this.citadelle.x + dx, this.citadelle.z + dz, STRIDER);
    });
    this.nidMere = this.poserBat('nid_mere', BASE_N.cx - 3, BASE_N.cz - 3, true);
    for (const [dx, dz] of [[-10, 2], [-3, 9], [-9, 8], [-15, 12], [4, 12]]) {
      const p = libreProche(c, BASE_N.cx + dx, BASE_N.cz + dz);
      if (p && this.emprise('spire', p[0], p[1]).libre) this.poserBat('spire', p[0], p[1], true);
    }
    for (const g of NIDS_DEPART) { const gi = c.gisements[g]; this.poserBat('nid', gi.cx - 1, gi.cz - 1, true); }
    this.majEnergie();
  }

  // ---------- creation et suppression ----------
  creer(cat, type, camp, x, z) {
    const e = {
      id: this.suivant++, cat, type, camp, x, z, px: x, pz: z, cap: 0, pcap: 0, alt: 0, palt: 0,
      pv: 1, pvMax: 1, rayon: 2, air: false, mort: false, cd: 0, cible: 0, scan: 0, agresseur: 0, touche: -999,
    };
    e.scan = e.id % 7;
    this.ents.push(e); this.parId.set(e.id, e);
    return e;
  }

  creerUnite(type, x, z, mode) {
    const d = UNITS[type], e = this.creer('unite', type, 0, x, z);
    Object.assign(e, {
      pv: d.pv, pvMax: d.pv, rayon: d.rayon, mode, air: MODES[mode].air, alt: MODES[mode].alt, palt: MODES[mode].alt,
      modeVoulu: -1, modeCible: mode, transfo: 0, bascule: true, ordre: null, chemin: null, ic: 0, butX: 0, butZ: 0,
      ancre: { x, z }, degage: false, bloque: 0, cap: Math.PI, pcap: Math.PI,
    });
    return e;
  }

  emprise(type, cx, cz) {
    const [w, h] = BATS[type].taille, b = this.carte.bloc, g = this.carte.gis;
    let libre = true, surGis = false;
    for (let z = cz; z < cz + h; z++) for (let x = cx; x < cx + w; x++) {
      if (!dansCarte(x, z)) { libre = false; continue; }
      if (b[idx(x, z)] === 1 || b[idx(x, z)] === 2) libre = false;
      if (g[idx(x, z)]) surGis = true;
    }
    return { libre, surGis };
  }

  poserBat(type, cx, cz, fini) {
    const d = BATS[type], [w, h] = d.taille;
    const e = this.creer('bat', type, d.camp, (cx + w / 2) * CELL, (cz + h / 2) * CELL);
    Object.assign(e, { cx, cz, w, h, pvMax: d.pv, pv: fini ? d.pv : d.pv * 0.1, chantier: fini ? 1 : 0, rayon: Math.max(w, h) * CELL * 0.5, file: [], gis: -1 });
    for (let z = cz; z < cz + h; z++) for (let x = cx; x < cx + w; x++) this.carte.bloc[idx(x, z)] = 2;
    const gi = this.carte.gis[idx(cx + (w >> 1), cz + (h >> 1))];
    if (gi && (type === 'foreuse' || type === 'nid')) { e.gis = gi - 1; this.carte.gisements[gi - 1].occupant = e.id; }
    if (d.tFrelon) { e.nF = 0; e.nB = 0; e.tF = d.tFrelon * (0.3 + this.rnd()); e.tB = d.tBourdon * (0.6 + this.rnd() * 0.6); }
    return e;
  }

  naitre(type, nid, role, x, z) {
    const d = NUEE[type], e = this.creer('nuee', type, 1, x, z);
    Object.assign(e, {
      pv: d.pv, pvMax: d.pv, rayon: d.rayon, air: true, alt: 2, palt: 2, role, nid: nid ? nid.id : 0, cap: this.rnd() * 6.28,
      ancre: { x: x + (this.rnd() - 0.5) * 14, z: z + (this.rnd() - 0.5) * 14 }, but: null, degage: false, scanLoin: 0,
    });
    e.pcap = e.cap;
    if (nid) { if (type === 'frelon') nid.nF++; else if (type === 'bourdon') nid.nB++; }
    return e;
  }

  msg(txt, niveau = 'info', x, z) { this.evts.push({ t: 'msg', txt, niveau, x, z }); }

  tuer(e, silencieux) {
    if (e.mort) return;
    e.mort = true; e.pv = 0;
    if (!silencieux) this.evts.push({ t: 'explosion', x: e.x, y: e.alt + 1, z: e.z, taille: e.cat === 'bat' ? e.rayon * 1.3 : e.rayon * 1.6, camp: e.camp });
    if (e.cat === 'bat') {
      for (let z = e.cz; z < e.cz + e.h; z++) for (let x = e.cx; x < e.cx + e.w; x++) this.carte.bloc[idx(x, z)] = 0;
      for (const g of this.carte.gisements) {
        if (g.cx >= e.cx && g.cx < e.cx + e.w && g.cz >= e.cz && g.cz < e.cz + e.h) this.carte.bloc[idx(g.cx, g.cz)] = 3;
        if (g.occupant === e.id) g.occupant = 0;
      }
      if (e.camp === 0) {
        this.stats.batsPerdus++;
        for (const f of e.file) this.minerai += UNITS[f.type].cout;
        if (e.type === 'citadelle') this.finir('defaite'); else this.msg(`${BATS[e.type].nom} détruit`, 'alerte', e.x, e.z);
      } else {
        if (e.type === 'nid') { this.stats.nidsDetruits++; this.msg('Nid détruit', 'bon', e.x, e.z); }
        if (e.type === 'nid_mere') this.finir('victoire');
      }
    } else if (e.cat === 'nuee') {
      if (!silencieux) this.stats.tues++;
      const n = this.parId.get(e.nid);
      if (n) { if (e.type === 'frelon') n.nF--; else if (e.type === 'bourdon') n.nB--; }
      if (e.type === 'devoreur') {
        for (const g of this.carte.gisements) if (g.vise === e.id) g.vise = 0;
        if (!silencieux) this.msg('Dévoreur abattu', 'bon', e.x, e.z);
      }
    } else this.stats.pertes++;
  }

  finir(etat) {
    if (this.etat !== 'jeu') return;
    this.etat = etat; this.evts.push({ t: 'fin', etat });
  }

  // ---------- requetes ----------
  voisins(x, z, r, fn) {
    const x0 = borne(Math.floor((x - r) / HB), 0, HN - 1), x1 = borne(Math.floor((x + r) / HB), 0, HN - 1);
    const z0 = borne(Math.floor((z - r) / HB), 0, HN - 1), z1 = borne(Math.floor((z + r) / HB), 0, HN - 1);
    const passe = ++this.passe;   // un grand batiment figure dans plusieurs cases : on ne le visite qu'une fois
    for (let hz = z0; hz <= z1; hz++) for (let hx = x0; hx <= x1; hx++) {
      const l = this.hash[hz * HN + hx];
      for (let i = 0; i < l.length; i++) { const o = l[i]; if (o.passe !== passe) { o.passe = passe; fn(o); } }
    }
  }
  dEff(e, c) { return Math.hypot(e.x - c.x, e.z - c.z) - (c.cat === 'bat' ? c.rayon * 0.75 : 0); }
  peutViser(a, c) { return c.air ? a.air : a.sol; }

  chercherCible(e, portee, a, prefBat) {
    let best = null, bs = 1e9;
    this.voisins(e.x, e.z, portee + 14, (o) => {
      if (o.camp === e.camp || o.mort || !this.peutViser(a, o)) return;
      const d = this.dEff(e, o);
      if (d > portee) return;
      const s = d - (prefBat && o.cat === 'bat' ? 1000 : 0) + (o.cat === 'bat' && !prefBat && !BATS[o.type].arme ? 12 : 0);
      if (s < bs) { bs = s; best = o; }
    });
    return best;
  }

  plusProcheJoueur(e, prefBat) {
    let best = null, bs = 1e9;
    for (const o of this.ents) {
      if (o.camp !== 0 || o.mort || !this.peutViser(NUEE[e.type].arme, o)) continue;
      const s = dist(e, o) - (prefBat && o.cat === 'bat' ? 2000 : 0);
      if (s < bs) { bs = s; best = o; }
    }
    return best;
  }

  majEnergie() {
    let p = 0, c = 0; this.possede.clear(); this.spires = 0;
    for (const e of this.ents) {
      if (e.type === 'spire' && !e.mort) this.spires++;
      if (e.camp !== 0 || e.mort) continue;
      if (e.cat === 'unite') c += UNITS[e.type].energie;
      else if (e.cat === 'bat') {
        const d = BATS[e.type];
        if (d.energie > 0) { if (e.chantier >= 1) p += d.energie; } else c -= d.energie;
        if (e.chantier >= 1) this.possede.add(e.type);
        for (const f of e.file) c += UNITS[f.type].energie;
      }
    }
    this.eProd = p; this.eConso = c;
  }

  // Renvoie { ok, raison, cx, cz } : cx, cz peuvent etre recales (la foreuse se pose sur le gisement).
  peutConstruire(type, cx, cz) {
    const d = BATS[type];
    if (!d || d.camp !== 0 || !d.cout) return { ok: false, raison: 'Inconnu' };
    if (d.requiert && !this.possede.has(d.requiert)) return { ok: false, raison: `Il faut d'abord : ${BATS[d.requiert].nom}`, cx, cz };
    if (type === 'foreuse') {
      const gi = dansCarte(cx + 1, cz + 1) ? this.carte.gis[idx(cx + 1, cz + 1)] : 0;
      if (!gi) return { ok: false, raison: 'À poser sur un gisement', cx, cz };
      const g = this.carte.gisements[gi - 1];
      cx = g.cx - 1; cz = g.cz - 1;
      if (g.occupant) return { ok: false, raison: 'Gisement occupé', cx, cz };
      if (g.reste <= 0) return { ok: false, raison: 'Gisement épuisé', cx, cz };
      let titan = false;
      this.voisins(g.x, g.z, ECO.porteeTitan, (o) => { if (o.cat === 'unite' && !o.mort && o.mode === 2 && o.transfo <= 0 && dist(o, g) <= ECO.porteeTitan) titan = true; });
      if (!titan) return { ok: false, raison: 'Un Titan doit tenir le gisement', cx, cz };
    } else {
      const em = this.emprise(type, cx, cz);
      if (!em.libre || em.surGis) return { ok: false, raison: 'Terrain occupé', cx, cz };
      const [w, h] = d.taille; let pres = false;
      for (let z = cz; z < cz + h; z++) for (let x = cx; x < cx + w; x++) if (this.carte.bloc[idx(x, z)]) return { ok: false, raison: 'Terrain occupé', cx, cz };
      const x = (cx + w / 2) * CELL, z = (cz + h / 2) * CELL;
      for (const o of this.ents) if (o.camp === 0 && o.cat === 'bat' && !o.mort && Math.hypot(o.x - x, o.z - z) - o.rayon <= ECO.porteeBase) { pres = true; break; }
      if (!pres) return { ok: false, raison: 'Trop loin de la base', cx, cz };
    }
    if (this.minerai < d.cout) return { ok: false, raison: 'Minerai insuffisant', cx, cz };
    if (d.energie < 0 && this.eConso - d.energie > this.eProd) return { ok: false, raison: 'Énergie insuffisante : construire un réacteur', cx, cz };
    return { ok: true, cx, cz };
  }

  peutProduire(type) {
    const d = UNITS[type];
    if (d.requiert && !this.possede.has(d.requiert)) return { ok: false, raison: `Il faut d'abord : ${BATS[d.requiert].nom}` };
    if (this.minerai < d.cout) return { ok: false, raison: 'Minerai insuffisant' };
    if (this.eConso + d.energie > this.eProd) return { ok: false, raison: 'Énergie insuffisante : construire un réacteur' };
    let best = null;
    for (const e of this.ents) if (e.camp === 0 && e.cat === 'bat' && !e.mort && e.chantier >= 1 && BATS[e.type].produit && e.file.length < 5 && (!best || e.file.length < best.file.length)) best = e;
    if (!best) return { ok: false, raison: 'Files de production pleines' };
    return { ok: true, bat: best };
  }

  // ---------- ordres du joueur ----------
  cmd(c) {
    if (this.etat !== 'jeu') return { ok: false };
    let r = { ok: true };
    const unites = (c.ids || []).map((i) => this.parId.get(i)).filter((e) => e && !e.mort && e.cat === 'unite');
    switch (c.t) {
      case 'aller': case 'amove': {
        unites.forEach((e, i) => {
          const f = FORMATION[i % FORMATION.length], pas = e.air ? 5.5 : 3.6;
          let x = borne(c.x + f[0] * pas, 2, TAILLE - 2), z = borne(c.z + f[1] * pas, 2, TAILLE - 2);
          if (!e.air && bloqueA(this.carte, x, z)) { x = c.x; z = c.z; }
          e.ordre = { t: c.t, x, z }; e.cible = 0; e.chemin = null; e.degage = false;
        });
        break;
      }
      case 'attaquer': {
        const cible = this.parId.get(c.cible);
        if (!cible || cible.mort || cible.camp === 0) { r = { ok: false }; break; }
        for (const e of unites) { e.ordre = { t: 'attaquer', cible: cible.id }; e.cible = cible.id; e.chemin = null; e.degage = false; }
        break;
      }
      case 'stop': for (const e of unites) { e.ordre = null; e.cible = 0; e.chemin = null; e.ancre = { x: e.x, z: e.z }; } break;
      case 'tenir': for (const e of unites) { e.ordre = { t: 'tenir' }; e.cible = 0; e.chemin = null; e.ancre = { x: e.x, z: e.z }; } break;
      case 'mode': for (const e of unites) e.modeVoulu = c.mode; break;
      case 'construire': {
        r = this.peutConstruire(c.type, c.cx, c.cz);
        if (r.ok) { this.minerai -= BATS[c.type].cout; r.bat = this.poserBat(c.type, r.cx, r.cz, false); }
        break;
      }
      case 'produire': {
        r = this.peutProduire(c.type);
        if (r.ok) { this.minerai -= UNITS[c.type].cout; r.bat.file.push({ type: c.type, reste: UNITS[c.type].temps, total: UNITS[c.type].temps }); }
        break;
      }
      case 'annuler': {
        let best = null;
        for (const e of this.ents) if (e.camp === 0 && e.cat === 'bat' && !e.mort && e.file.some((f) => f.type === c.type) && (!best || e.file.length > best.file.length)) best = e;
        if (!best) { r = { ok: false }; break; }
        for (let i = best.file.length - 1; i >= 0; i--) if (best.file[i].type === c.type) { best.file.splice(i, 1); break; }
        this.minerai += UNITS[c.type].cout;
        break;
      }
      case 'ralliement': this.ralliement = { x: borne(c.x, 2, TAILLE - 2), z: borne(c.z, 2, TAILLE - 2) }; break;
      case 'canon': r = this.tirerCanon(c.x, c.z); break;
      default: r = { ok: false };
    }
    this.majEnergie();
    return r;
  }

  tirerCanon(x, z) {
    const s = this.citadelle;
    if (s.mort) return { ok: false };
    if (this.canon > 0) return { ok: false, raison: `Canon en recharge : ${Math.ceil(this.canon)} s` };
    let dx = x - s.x, dz = z - s.z; const d = Math.hypot(dx, dz);
    if (d < 1) return { ok: false };
    dx /= d; dz /= d;
    const L = ECO.canonLongueur;
    for (const o of this.ents) {
      if (o.camp === 0 || o.mort) continue;
      const k = (o.x - s.x) * dx + (o.z - s.z) * dz;
      if (k < 0 || k > L) continue;
      const lat = Math.abs((o.x - s.x) * -dz + (o.z - s.z) * dx);
      if (lat <= ECO.canonLargeur + o.rayon * 0.8) this.blesser(o, ECO.canonDegats, 0);
    }
    this.canon = ECO.canonRecharge;
    this.evts.push({ t: 'rayon', x0: s.x, z0: s.z, x1: s.x + dx * L, z1: s.z + dz * L });
    return { ok: true };
  }

  // ---------- combat ----------
  tirer(e, c, a, mult) {
    e.cd = a.cd * (e.camp === 0 && e.cat === 'bat' && this.eConso > this.eProd ? 1.6 : 1);
    const y = e.alt + (e.cat === 'bat' ? 4 : 1.2);
    this.projs.push({
      x: e.x, y, z: e.z, px: e.x, py: y, pz: e.z, cid: c.id, tx: c.x, ty: c.alt + (c.cat === 'bat' ? 3 : 1), tz: c.z,
      v: a.vproj, dmg: a.dmg * mult, zone: a.zone, camp: e.camp, vsAir: a.vsAir, vsBat: a.vsBat, tir: a.tir, src: e.id, cAir: c.air,
    });
  }

  blesser(c, dmg, src) {
    if (c.mort) return;
    if (c.cat === 'unite') dmg /= MODES[c.mode].armure;
    if (c.type === 'nid_mere' && this.spires > 0) {
      dmg *= IA.bouclier;
      if (this.t - this.dernierBouclier > 20) { this.dernierBouclier = this.t; this.msg('Le Nid-mère est protégé tant que ses Spires sont debout', 'info', c.x, c.z); }
    }
    c.pv -= dmg; c.touche = this.tick;
    if (src) c.agresseur = src;
    if (c.pv <= 0) { this.tuer(c); return; }
    if (c.camp === 0 && c.cat === 'bat' && this.t - this.derniereAlerte > 14) {
      this.derniereAlerte = this.t;
      this.evts.push({ t: 'msg', txt: c.type === 'citadelle' ? 'La Citadelle est attaquée' : 'La base est attaquée', niveau: 'alerte', x: c.x, z: c.z });
    }
  }

  majProjs() {
    const ps = this.projs;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i], c = this.parId.get(p.cid);
      p.px = p.x; p.py = p.y; p.pz = p.z;
      if (c && !c.mort) { p.tx = c.x; p.tz = c.z; p.ty = c.alt + (c.cat === 'bat' ? 3 : 1); }
      const dx = p.tx - p.x, dy = p.ty - p.y, dz = p.tz - p.z, d = Math.hypot(dx, dy, dz), pas = p.v * TICK;
      if (d > pas) { p.x += dx / d * pas; p.y += dy / d * pas; p.z += dz / d * pas; continue; }
      const mul = (o) => (o.air ? p.vsAir : 1) * (o.cat === 'bat' ? p.vsBat : 1);
      if (c && !c.mort) this.blesser(c, p.dmg * mul(c), p.src);
      if (p.zone > 0) {
        this.voisins(p.tx, p.tz, p.zone + 8, (o) => {
          if (o.camp === p.camp || o === c || o.mort || o.air !== p.cAir) return;
          if (Math.hypot(o.x - p.tx, o.z - p.tz) <= p.zone + (o.cat === 'bat' ? o.rayon * 0.7 : 0)) this.blesser(o, p.dmg * 0.5 * mul(o), p.src);
        });
      }
      this.evts.push({ t: 'impact', x: p.tx, y: p.ty, z: p.tz, tir: p.tir, zone: p.zone });
      ps[i] = ps[ps.length - 1]; ps.pop();
    }
  }

  // ---------- deplacement ----------
  deplacer(e, dx, dz) {
    const c = this.carte, nx = borne(e.x + dx, 1, TAILLE - 1), nz = borne(e.z + dz, 1, TAILLE - 1);
    if (bloqueA(c, e.x, e.z) || !bloqueA(c, nx, nz)) { e.x = nx; e.z = nz; }
    else if (!bloqueA(c, nx, e.z)) e.x = nx;
    else if (!bloqueA(c, e.x, nz)) e.z = nz;
  }

  // Marche au sol vers (x, z) en suivant un chemin. Renvoie vrai a l'arrivee.
  marcher(e, x, z, v) {
    if (!e.chemin || Math.hypot(e.butX - x, e.butZ - z) > 5) {
      if (this.budget <= 0) { if (!e.chemin) return false; } else {
        this.budget--;
        e.chemin = trouverChemin(this.carte, e.x, e.z, x, z) || [];
        e.ic = 0; e.butX = x; e.butZ = z; e.bloque = 0;
      }
    }
    if (e.ic >= e.chemin.length) return true;
    const w = e.chemin[e.ic], dx = w.x - e.x, dz = w.z - e.z, d = Math.hypot(dx, dz), dernier = e.ic === e.chemin.length - 1;
    if (d < (dernier ? 0.7 : 1.8)) { e.ic++; return e.ic >= e.chemin.length; }
    const pas = Math.min(d, v * TICK), ox = e.x, oz = e.z;
    this.deplacer(e, dx / d * pas, dz / d * pas);
    e.cap = tourner(e.cap, Math.atan2(dx, dz), 9 * TICK);
    if (Math.hypot(e.x - ox, e.z - oz) < pas * 0.3) {
      if (++e.bloque > 14) { e.bloque = 0; if (dernier && d < 5) return true; e.chemin = null; }
    } else e.bloque = 0;
    return false;
  }

  separer(e) {
    if (bloqueA(this.carte, e.x, e.z)) {   // pris dans l'emprise d'un batiment : sortir
      const p = libreProche(this.carte, caseDe(e.x), caseDe(e.z));
      if (p) { const dx = centreCase(p[0]) - e.x, dz = centreCase(p[1]) - e.z, d = Math.hypot(dx, dz) || 1; e.x += dx / d * 0.5; e.z += dz / d * 0.5; }
      return;
    }
    let fx = 0, fz = 0;
    this.voisins(e.x, e.z, 5, (o) => {
      if (o === e || o.cat !== 'unite' || o.air || o.mort) return;
      const dx = e.x - o.x, dz = e.z - o.z, r = e.rayon + o.rayon, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) return;
      const d = Math.sqrt(d2);
      if (d < 1e-3) { fx += ((e.id * 37) % 7 - 3) * 0.05; fz += ((e.id * 53) % 7 - 3) * 0.05; return; }
      const k = (r - d) / r * 0.35; fx += dx / d * k; fz += dz / d * k;
    });
    if (fx || fz) this.deplacer(e, fx, fz);
  }

  // Vol : cap limite par la vitesse de virage, ralentissement dans les virages serres. Renvoie la distance au but.
  voler(e, x, z, v, virage) {
    const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz), vers = Math.atan2(dx, dz);
    const err = Math.abs(ecart(e.cap, vers));
    e.cap = tourner(e.cap, vers, virage * TICK);
    const ve = v * (0.35 + 0.65 * Math.max(0, Math.cos(err)));
    e.x = borne(e.x + Math.sin(e.cap) * ve * TICK, -20, TAILLE + 20); e.z = borne(e.z + Math.cos(e.cap) * ve * TICK, -20, TAILLE + 20);
    return d;
  }

  orbiter(e, ax, az, R, v, virage) {
    const dx = e.x - ax, dz = e.z - az, d = Math.hypot(dx, dz);
    if (d > R * 2.2) { this.voler(e, ax, az, v * 1.6, virage); return; }
    const a = Math.atan2(dx, dz), vers = a + Math.PI / 2 + borne((d - R) / R, -1, 1) * 0.9;
    e.cap = tourner(e.cap, vers, virage * TICK);
    e.x += Math.sin(e.cap) * v * TICK; e.z += Math.cos(e.cap) * v * TICK;
  }

  // Passe d'attaque : on fonce sur la cible, on degage en la depassant, on revient.
  volAttaque(e, c, d, portee, v, virage) {
    if (e.degage) {
      if (d > portee * 0.8) e.degage = false;
      else {
        e.cap = tourner(e.cap, Math.atan2(e.x - c.x, e.z - c.z), virage * TICK);
        e.x += Math.sin(e.cap) * v * TICK; e.z += Math.cos(e.cap) * v * TICK;
        return;
      }
    }
    this.voler(e, c.x, c.z, v, virage);
    if (d < portee * 0.25) e.degage = true;
  }

  enFace(e, c, tol) { return Math.abs(ecart(e.cap, Math.atan2(c.x - e.x, c.z - e.z))) <= tol; }

  // ---------- mise a jour des appareils du joueur ----------
  majUnite(e) {
    const def = UNITS[e.type], carte = this.carte;
    const altCible = MODES[e.mode].alt;
    e.alt += borne(altCible - e.alt, -14 * TICK, 14 * TICK);
    if (e.transfo > 0) {
      e.transfo -= TICK;
      if (!e.bascule && e.transfo <= ECO.dureeTransfo / 2) { e.mode = e.modeCible; e.air = MODES[e.mode].air; e.bascule = true; e.chemin = null; e.degage = false; }
      return;
    }
    const mode = MODES[e.mode], a = def.arme, vit = def.vitesse * mode.vitesse;
    if (e.modeVoulu >= 0) {
      if (e.modeVoulu === e.mode) e.modeVoulu = -1;
      else {
        if (!MODES[e.modeVoulu].air && e.air && bloqueA(carte, e.x, e.z)) {
          const p = libreProche(carte, caseDe(e.x), caseDe(e.z));
          if (p) { this.voler(e, centreCase(p[0]), centreCase(p[1]), vit, 2.8); return; }
        }
        e.transfo = ECO.dureeTransfo; e.modeCible = e.modeVoulu; e.modeVoulu = -1; e.bascule = false;
        return;
      }
    }
    if (e.cd > 0) e.cd -= TICK;
    let o = e.ordre, c = e.cible ? this.parId.get(e.cible) : null;
    if (c && (c.mort || c.camp === e.camp)) { c = null; e.cible = 0; }

    if (o && o.t === 'attaquer') {
      c = this.parId.get(o.cible);
      if (!c || c.mort) { c = null; e.cible = 0; e.ordre = o = null; e.chemin = null; e.ancre = { x: e.x, z: e.z }; }
    } else if (o && o.t === 'aller') { c = null; e.cible = 0; }
    else {
      if (!c && --e.scan <= 0) {
        e.scan = 6;
        c = this.chercherCible(e, a.portee + (o && o.t === 'tenir' ? 0 : 8), a, false);
        if (!c && e.agresseur && (!o || o.t === 'amove')) {
          const g = this.parId.get(e.agresseur);
          if (g && !g.mort && this.peutViser(a, g) && dist(e, g) < a.portee + 30) c = g;
        }
        e.agresseur = 0;
        if (c) e.cible = c.id;
      }
      if (c && !o && dist(e.ancre, c) > a.portee + 28) { c = null; e.cible = 0; }      // laisse : on ne poursuit pas loin
      if (!c && !o && !e.air && dist(e, e.ancre) > 8) e.ordre = o = { t: 'amove', x: e.ancre.x, z: e.ancre.z };
    }

    if (c) {
      const d = this.dEff(e, c);
      if (e.air) this.volAttaque(e, c, d, a.portee, vit * 0.62, 2.7);
      else if (d > a.portee * 0.92 && !(o && o.t === 'tenir')) this.marcher(e, c.x, c.z, vit);
      else { e.chemin = null; e.cap = tourner(e.cap, Math.atan2(c.x - e.x, c.z - e.z), 7 * TICK); }
      if (d <= a.portee && e.cd <= 0 && !e.degage && this.enFace(e, c, e.air ? 1.25 : 0.45)) this.tirer(e, c, a, mode.degats);
    } else if (o && (o.t === 'aller' || o.t === 'amove')) {
      const arrive = e.air ? this.voler(e, o.x, o.z, vit, 2.7) < 5 : this.marcher(e, o.x, o.z, vit);
      if (arrive) { e.ancre = e.air ? { x: o.x, z: o.z } : { x: e.x, z: e.z }; e.ordre = null; e.chemin = null; }
    } else if (e.air) this.orbiter(e, e.ancre.x, e.ancre.z, 7, vit * 0.5, 2.3);
    if (!e.air) this.separer(e);
  }

  // ---------- mise a jour de la Nuee ----------
  majNuee(e) {
    const def = NUEE[e.type];
    e.alt += borne(def.alt - e.alt, -9 * TICK, 9 * TICK);
    if (e.type === 'devoreur') { this.majDevoreur(e, def); return; }
    const a = def.arme;
    if (e.cd > 0) e.cd -= TICK;
    let c = e.cible ? this.parId.get(e.cible) : null;
    if (c && (c.mort || !this.peutViser(a, c))) { c = null; e.cible = 0; }
    if (!c && --e.scan <= 0) {
      e.scan = 8;
      c = this.chercherCible(e, 32, a, e.type === 'bourdon');
      if (!c && e.agresseur) { const g = this.parId.get(e.agresseur); if (g && !g.mort && this.peutViser(a, g)) c = g; }
      if (!c && e.role === 'garde') {
        const n = this.parId.get(e.nid);
        if (n && this.tick - n.touche < 60) { const g = this.parId.get(n.agresseur); if (g && !g.mort && this.peutViser(a, g)) c = g; }
      }
      e.agresseur = 0;
      if (c) e.cible = c.id;
    }
    if (c && e.role === 'garde' && dist(c, e.ancre) > 75) { c = null; e.cible = 0; }
    if (c) {
      const d = this.dEff(e, c);
      this.volAttaque(e, c, d, a.portee, def.vitesse * 0.7, def.virage);
      if (d <= a.portee && e.cd <= 0 && !e.degage && this.enFace(e, c, 1.2)) this.tirer(e, c, a, 1);
    } else if (e.role === 'assaut') {
      if (e.but) { if (this.voler(e, e.but.x, e.but.z, def.vitesse, def.virage) < 10) e.but = null; }
      else {
        if (--e.scanLoin <= 0) { e.scanLoin = 30; const g = this.plusProcheJoueur(e, e.type === 'bourdon'); if (g) e.but = { x: g.x, z: g.z }; }
        if (!e.but) this.orbiter(e, e.ancre.x, e.ancre.z, 8, def.vitesse * 0.5, def.virage);
      }
    } else this.orbiter(e, e.ancre.x, e.ancre.z, 8, def.vitesse * 0.5, def.virage);
  }

  gisementLibre() {
    let best = null, bd = 1e9;
    for (const g of this.carte.gisements) {
      if (g.occupant || g.vise || g.reste <= 0) continue;
      const d = Math.hypot(g.x - this.nidMere.x, g.z - this.nidMere.z);
      if (d < bd) { bd = d; best = g; }
    }
    return best;
  }

  majDevoreur(e, def) {
    if (e.gis >= 0) {
      const g = this.carte.gisements[e.gis];
      if (g.occupant) { g.vise = 0; const n = this.gisementLibre(); if (n) { e.gis = n.id; n.vise = e.id; } else e.gis = -1; return; }
      if (this.voler(e, g.x, g.z, def.vitesse, def.virage) < 3) {
        g.vise = 0;
        this.poserBat('nid', g.cx - 1, g.cz - 1, false);
        this.msg('Un Dévoreur s’est posé : un nid pousse', 'alerte', g.x, g.z);
        this.tuer(e, true);
      }
    } else {   // plus de gisement libre : il assiege la Citadelle et pond en vol
      const s = this.citadelle;
      this.orbiter(e, s.x, s.z, 36, def.vitesse, def.virage);
      if (dist(e, s) < 70 && (e.tP = (e.tP || 6) - TICK) <= 0) { e.tP = 6; this.naitre('frelon', null, 'assaut', e.x, e.z); }
    }
  }

  // ---------- batiments ----------
  majBat(e) {
    const def = BATS[e.type];
    if (e.chantier < 1) {
      e.chantier += TICK / def.temps; e.pv = Math.min(e.pvMax, e.pv + e.pvMax * 0.9 * TICK / def.temps);
      if (e.chantier >= 1) { e.chantier = 1; if (e.camp === 0) this.evts.push({ t: 'msg', txt: `${def.nom} terminé`, niveau: 'info', x: e.x, z: e.z }); }
      return;
    }
    if (def.arme) {
      if (e.cd > 0) e.cd -= TICK;
      const portee = def.arme.portee * (e.type === 'tourelle' && this.possede.has('radar') ? 1.25 : 1);
      let c = e.cible ? this.parId.get(e.cible) : null;
      if (c && (c.mort || this.dEff(e, c) > portee)) { c = null; e.cible = 0; }
      if (!c && --e.scan <= 0) { e.scan = 5; c = this.chercherCible(e, portee, def.arme, false); if (c) e.cible = c.id; }
      if (c) {
        if (def.tourne) e.cap = tourner(e.cap, Math.atan2(c.x - e.x, c.z - e.z), 5 * TICK);
        if (e.cd <= 0 && (!def.tourne || this.enFace(e, c, 0.35))) this.tirer(e, c, def.arme, 1);
      }
    }
    if (e.camp === 0) {
      if (e.type === 'foreuse') {
        const g = this.carte.gisements[e.gis], q = Math.min(ECO.revenuForeuse * TICK, g.reste);
        g.reste -= q; this.minerai += q;
        if (g.reste <= 0 && !e.epuise) { e.epuise = true; this.msg('Gisement épuisé', 'info', e.x, e.z); }
      }
      if (e.file.length) {
        const f = e.file[0];
        f.reste -= TICK * (this.eConso > this.eProd ? 0.5 : 1);
        if (f.reste <= 0) { e.file.shift(); this.sortir(e, f.type); }
      }
    } else if (def.tFrelon) {
      const k = this.ia.facteur, plus = Math.min(IA.croissanceMax, 1 + IA.croissance * this.ia.vague);
      if ((e.tF -= TICK) <= 0) { e.tF = def.tFrelon * k; if (e.nF < Math.round(def.maxFrelons * plus)) this.naitre('frelon', e, 'garde', e.x, e.z); }
      if ((e.tB -= TICK) <= 0) { e.tB = def.tBourdon * k; if (e.nB < Math.round(def.maxBourdons * plus)) this.naitre('bourdon', e, 'garde', e.x, e.z); }
    }
  }

  sortir(bat, type) {
    const u = this.creerUnite(type, bat.x, bat.z, CHASSEUR);
    u.alt = 3; u.palt = 3; u.cap = u.pcap = Math.atan2(this.ralliement.x - bat.x, this.ralliement.z - bat.z);
    const f = FORMATION[this.sortis++ % 25];
    u.ordre = { t: 'amove', x: borne(this.ralliement.x + f[0] * 5.5, 2, TAILLE - 2), z: borne(this.ralliement.z + f[1] * 5.5, 2, TAILLE - 2) };
    this.stats.produits++;
    this.evts.push({ t: 'pret', type, x: bat.x, z: bat.z });
  }

  // ---------- strategie de la Nuee ----------
  majIA() {
    const ia = this.ia, radar = this.possede.has('radar');
    if ((ia.tVague -= TICK) <= 0) {
      ia.vague++;
      const gardes = new Map(); let n = 0;
      for (const e of this.ents) {
        if (e.cat !== 'nuee' || e.mort || e.role !== 'garde' || e.type === 'devoreur') continue;
        const nid = this.parId.get(e.nid);
        if (nid && !nid.mort && e.type === 'frelon') {
          const g = gardes.get(nid.id) || 0;
          if (g < BATS[nid.type].gardes) { gardes.set(nid.id, g + 1); continue; }
        }
        e.role = 'assaut'; e.cible = 0; n++;
        if (e.type === 'bourdon') { const b = this.plusProcheJoueur(e, true); e.but = b ? { x: b.x, z: b.z } : null; }
        else e.but = { x: this.citadelle.x + (this.rnd() - 0.5) * 30, z: this.citadelle.z + (this.rnd() - 0.5) * 30 };
      }
      ia.facteur = Math.max(IA.plancher, ia.facteur * IA.acceleration);
      ia.tVague = Math.max(IA.intervalleMin, IA.intervalleVague - 3 * ia.vague);
      if (n && radar) this.msg(`Radar : vague ${ia.vague} en approche, ${n} créatures`, 'alerte');
    }
    if ((ia.tDev -= TICK) <= 0) {
      ia.tDev = IA.intervalleDevoreur * (0.7 + 0.3 * ia.facteur);
      let nids = 0;
      for (const e of this.ents) if (!e.mort && (e.type === 'nid' || e.type === 'devoreur')) nids++;
      if (nids < IA.maxNids && !this.nidMere.mort) {
        const g = this.gisementLibre(), d = this.naitre('devoreur', null, 'assaut', this.nidMere.x, this.nidMere.z);
        d.gis = g ? g.id : -1; if (g) g.vise = d.id;
        d.alt = 6; d.cap = d.pcap = Math.atan2((g ? g.x : this.citadelle.x) - d.x, (g ? g.z : this.citadelle.z) - d.z);
        if (radar) this.msg('Radar : un Dévoreur a décollé du Nid-mère', 'alerte', d.x, d.z);
      }
    }
  }

  // ---------- un pas de simulation ----------
  step() {
    if (this.etat !== 'jeu') return;
    const ents = this.ents;
    for (const l of this.hash) l.length = 0;
    for (const e of ents) {
      e.px = e.x; e.pz = e.z; e.pcap = e.cap; e.palt = e.alt;
      const hx = borne(Math.floor(e.x / HB), 0, HN - 1), hz = borne(Math.floor(e.z / HB), 0, HN - 1);
      this.hash[hz * HN + hx].push(e);
      if (e.cat === 'bat' && e.rayon > HB) {   // un grand batiment est inscrit dans toutes les cases qu'il couvre
        for (let z = Math.floor((e.z - e.rayon) / HB); z <= Math.floor((e.z + e.rayon) / HB); z++) for (let x = Math.floor((e.x - e.rayon) / HB); x <= Math.floor((e.x + e.rayon) / HB); x++) {
          if (x < 0 || z < 0 || x >= HN || z >= HN || (x === hx && z === hz)) continue;
          this.hash[z * HN + x].push(e);
        }
      }
    }
    this.budget = 10;   // recherches de chemin autorisees par pas
    this.minerai += ECO.revenuCitadelle * TICK;
    if (this.canon > 0) this.canon = Math.max(0, this.canon - TICK);
    if (this.tick % 10 === 0) this.majEnergie();
    this.majIA();
    for (let i = 0, n = ents.length; i < n; i++) {
      const e = ents[i];
      if (e.mort) continue;
      if (e.cat === 'unite') this.majUnite(e); else if (e.cat === 'nuee') this.majNuee(e); else this.majBat(e);
    }
    this.majProjs();
    if (this.evts.length > 4000) this.evts.splice(0, this.evts.length - 2000);   // personne ne les lit (tests sous Node)
    let j = 0;
    for (let i = 0; i < ents.length; i++) { const e = ents[i]; if (e.mort) this.parId.delete(e.id); else ents[j++] = e; }
    ents.length = j;
    this.tick++; this.t += TICK;
  }
}
