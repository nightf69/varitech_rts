// Joueur automatique. Il sert aux tests (une partie complete sous Node) et a la demonstration (?bot=1).
// Il ne lit que l'etat public de la simulation et ne joue que par sim.cmd, comme un joueur.
import { CELL, BATS, UNITS, TITAN, CHASSEUR, STRIDER, ECO } from './data.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Bot {
  constructor(sim, opts = {}) {
    this.sim = sim; this.prochain = 0; this.ouvrier = 0; this.cibleGis = null; this.assaut = false;
    this.seuil = opts.seuil || 12;      // taille de l'armee avant l'assaut
    this.passif = !!opts.passif;        // ne fait rien : sert a verifier qu'on perd sans jouer
    this.journal = [];
  }

  mes(cat, type) { return this.sim.ents.filter((e) => e.camp === 0 && !e.mort && e.cat === cat && (!type || e.type === type)); }
  note(txt) { this.journal.push(`${Math.round(this.sim.t)} s : ${txt}`); }

  placer(type) {
    const s = this.sim, [w, h] = BATS[type].taille, c = s.citadelle;
    const ox = Math.round(c.x / CELL), oz = Math.round(c.z / CELL);
    for (let r = 4; r < 26; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const cx = ox + dx, cz = oz + dz;
      // une case de marge autour de l'emprise, pour laisser passer les Titans
      let ok = true;
      for (let z = cz - 1; z <= cz + h && ok; z++) for (let x = cx - 1; x <= cx + w; x++) {
        if (x < 0 || z < 0 || x >= s.carte.n || z >= s.carte.n || s.carte.bloc[z * s.carte.n + x] || s.carte.gis[z * s.carte.n + x]) { ok = false; break; }
      }
      if (ok && s.peutConstruire(type, cx, cz).ok) { const r2 = s.cmd({ t: 'construire', type, cx, cz }); if (r2.ok) this.note(`construit ${type}`); return r2.ok; }
    }
    return false;
  }

  agir() {
    const s = this.sim;
    if (this.passif || s.etat !== 'jeu' || s.t < this.prochain) return;
    this.prochain = s.t + 1;
    const unites = this.mes('unite'), bats = this.mes('bat');
    const nb = (t) => bats.filter((b) => b.type === t).length;
    const marge = s.eProd - s.eConso;

    // 1. Economie : un ouvrier en Titan tient un gisement libre, on y pose une foreuse.
    let ouvrier = s.parId.get(this.ouvrier);
    if (!ouvrier || ouvrier.mort) { ouvrier = unites.find((u) => u.type === 'faucon') || unites[0]; this.ouvrier = ouvrier ? ouvrier.id : 0; this.cibleGis = null; }
    if (ouvrier && nb('foreuse') < 3) {
      if (!this.cibleGis || this.cibleGis.occupant || this.cibleGis.reste <= 0) {
        this.cibleGis = s.carte.gisements.filter((g) => !g.occupant && g.reste > 0).sort((a, b) => dist(a, s.citadelle) - dist(b, s.citadelle))[0] || null;
        if (this.cibleGis && dist(this.cibleGis, s.citadelle) > 115) this.cibleGis = null;
        if (this.cibleGis) s.cmd({ t: 'aller', ids: [ouvrier.id], x: this.cibleGis.x + 8, z: this.cibleGis.z + 8 });
      }
      const g = this.cibleGis;
      if (g) {
        if (dist(ouvrier, g) < ECO.porteeTitan - 4) {
          if (ouvrier.mode !== TITAN) s.cmd({ t: 'mode', ids: [ouvrier.id], mode: TITAN });
          else if (s.minerai >= BATS.foreuse.cout && marge >= 2) { if (s.cmd({ t: 'construire', type: 'foreuse', cx: g.cx - 1, cz: g.cz - 1 }).ok) { this.note('pose une foreuse'); s.cmd({ t: 'mode', ids: [ouvrier.id], mode: STRIDER }); } }
        } else if (!ouvrier.ordre && ouvrier.transfo <= 0) {
          if (ouvrier.mode === TITAN) s.cmd({ t: 'mode', ids: [ouvrier.id], mode: STRIDER });
          s.cmd({ t: 'aller', ids: [ouvrier.id], x: g.x + 8, z: g.z + 8 });
        }
      }
    }

    // 2. Batiments, dans l'ordre. « veut » est le prochain achat : on garde le minerai pour lui.
    const chantier = bats.some((b) => b.chantier < 1 && b.type !== 'foreuse');
    let veut = null;
    if (marge < 4) veut = 'reacteur';
    else if (nb('foreuse') < 1) veut = 'foreuse';
    else if (nb('hangar') < 1) veut = 'hangar';
    else if (nb('tourelle') < 2) veut = 'tourelle';
    else if (nb('foreuse') < 2) veut = 'foreuse';
    else if (nb('atelier') < 1) veut = 'atelier';
    else if (nb('foreuse') < 3) veut = 'foreuse';
    else if (nb('radar') < 1) veut = 'radar';
    else if (nb('tourelle') < 4) veut = 'tourelle';
    else if (nb('hangar') < 2) veut = 'hangar';
    if (veut && veut !== 'foreuse' && !chantier && s.minerai >= BATS[veut].cout) this.placer(veut);

    // 3. Production : un melange des quatre appareils, avec ce qui reste une fois le prochain batiment paye.
    const enFile = bats.reduce((n, b) => n + b.file.length, 0);
    if (enFile < 1 + nb('hangar') && unites.length + enFile < 34) {
      const compte = (t) => unites.filter((u) => u.type === t).length + bats.reduce((n, b) => n + b.file.filter((f) => f.type === t).length, 0);
      const ordre = s.possede.has('atelier') ? ['bastion', 'faucon', 'spectre', 'rapiere'] : ['faucon', 'rapiere'];
      const poids = { faucon: 1, rapiere: 1.4, bastion: 0.8, spectre: 1.3 };
      ordre.sort((a, b) => compte(a) * poids[a] - compte(b) * poids[b]);
      const reserve = veut && unites.length + enFile >= 6 ? BATS[veut].cout : 0;
      if (s.minerai >= UNITS[ordre[0]].cout + reserve) s.cmd({ t: 'produire', type: ordre[0] });
    }

    // 4. Armee : defense autour de la Citadelle, puis assaut des nids, du plus proche au Nid-mere.
    const armee = unites.filter((u) => u.id !== this.ouvrier);
    const ennemisPres = s.ents.filter((e) => e.camp === 1 && !e.mort && dist(e, s.citadelle) < 70);
    if (s.canon <= 0 && ennemisPres.length >= 4) {
      const c = ennemisPres.reduce((a, e) => ({ x: a.x + e.x / ennemisPres.length, z: a.z + e.z / ennemisPres.length }), { x: 0, z: 0 });
      s.cmd({ t: 'canon', x: c.x, z: c.z });
    }
    if (!this.assaut && armee.length >= this.seuil) { this.assaut = true; this.note(`assaut avec ${armee.length} appareils`); }
    if (this.assaut && armee.length < this.seuil * 0.45) { this.assaut = false; this.note('repli'); }
    const ids = armee.map((u) => u.id);
    if (this.assaut) {
      const cibles = s.ents.filter((e) => e.camp === 1 && !e.mort && e.cat === 'bat');
      const centre = armee.reduce((a, u) => ({ x: a.x + u.x / armee.length, z: a.z + u.z / armee.length }), { x: 0, z: 0 });
      cibles.sort((a, b) => (dist(a, s.citadelle) + (a.type === 'nid_mere' ? 60 : 0) + (a.type === 'spire' ? 30 : 0)) - (dist(b, s.citadelle) + (b.type === 'nid_mere' ? 60 : 0) + (b.type === 'spire' ? 30 : 0)));
      const cible = cibles[0];
      if (cible) {
        // Les Bastions en Titan pres de la cible, les autres en Strider ; tout le monde vole pour s'approcher.
        const loin = dist(centre, cible) > 70;
        for (const u of armee) {
          const voulu = loin ? CHASSEUR : (u.type === 'bastion' || u.type === 'faucon' ? TITAN : STRIDER);
          const proche = dist(u, cible) < 60;
          const m = proche ? (u.type === 'bastion' || u.type === 'faucon' ? TITAN : STRIDER) : voulu;
          if (u.mode !== m && u.modeVoulu !== m && u.transfo <= 0) s.cmd({ t: 'mode', ids: [u.id], mode: m });
        }
        if (Math.round(s.t) % 4 === 0) s.cmd({ t: 'amove', ids, x: cible.x, z: cible.z });
        if (s.canon <= 0 && dist(cible, s.citadelle) < ECO.canonLongueur) s.cmd({ t: 'canon', x: cible.x, z: cible.z });
      }
    } else if (Math.round(s.t) % 10 === 0 && ids.length) {
      const oisifs = armee.filter((u) => !u.ordre && !u.cible && dist(u, s.ralliement) > 40).map((u) => u.id);
      if (oisifs.length) s.cmd({ t: 'amove', ids: oisifs, x: s.ralliement.x, z: s.ralliement.z });
    }
  }
}
