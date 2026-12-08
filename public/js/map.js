// Carte : grille de cases, reliefs infranchissables au sol, gisements, recherche de chemin.
// Aucune dependance au rendu : ce fichier tourne aussi sous Node pour les tests.
import { CELL, GRID, ECO } from './data.js';

const N = GRID;
export function alea(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const BASE_J = { cx: 14, cz: 80 };   // la Citadelle, au sud-ouest
export const BASE_N = { cx: 80, cz: 14 };   // le Nid-mere, au nord-est
// Gisements [colonne, ligne]. Les deux derniers du tableau NIDS_DEPART portent un nid des le debut.
const GIS = [[26, 87], [8, 67], [37, 71], [25, 55], [48, 48], [70, 40], [58, 24], [87, 28], [69, 8], [15, 17], [80, 78]];
export const NIDS_DEPART = [7, 8];
const ROUTES = [
  [[14, 80], [37, 71], [48, 48], [58, 24], [80, 14]],
  [[14, 80], [8, 67], [25, 55], [48, 48], [70, 40], [87, 28], [80, 14]],
  [[14, 80], [26, 87]], [[80, 14], [69, 8]],
  [[25, 55], [15, 17], [58, 24]], [[70, 40], [80, 78], [37, 71]],
];

export const idx = (cx, cz) => cz * N + cx;
export const dansCarte = (cx, cz) => cx >= 0 && cz >= 0 && cx < N && cz < N;
export const caseDe = (v) => Math.max(0, Math.min(N - 1, Math.floor(v / CELL)));
export const centreCase = (c) => (c + 0.5) * CELL;

// bloc : 0 libre, 1 relief, 2 batiment, 3 coeur de gisement.
export function creerCarte(graine) {
  const rnd = alea(graine);
  const bloc = new Uint8Array(N * N), gis = new Uint8Array(N * N);
  // Bruit de valeur a deux octaves.
  const G = 14, grille = new Float32Array((G + 2) * (G + 2)).map(() => rnd());
  const G2 = 30, grille2 = new Float32Array((G2 + 2) * (G2 + 2)).map(() => rnd());
  const lis = (t) => t * t * (3 - 2 * t);
  const bruit = (g, n, u, v) => {
    const x = u * n, y = v * n, x0 = Math.floor(x), y0 = Math.floor(y), fx = lis(x - x0), fy = lis(y - y0), w = n + 2;
    const a = g[y0 * w + x0], b = g[y0 * w + x0 + 1], c = g[(y0 + 1) * w + x0], d = g[(y0 + 1) * w + x0 + 1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  const relief = new Float32Array(N * N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const v = 0.7 * bruit(grille, G, x / N, z / N) + 0.3 * bruit(grille2, G2, x / N, z / N);
    relief[idx(x, z)] = v;
    if (v > 0.585 || x === 0 || z === 0 || x === N - 1 || z === N - 1) bloc[idx(x, z)] = 1;
  }
  const degager = (cx, cz, r) => {
    for (let z = Math.floor(cz - r); z <= cz + r; z++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if (x < 1 || z < 1 || x > N - 2 || z > N - 2) continue;
      if ((x - cx) ** 2 + (z - cz) ** 2 <= r * r) bloc[idx(x, z)] = 0;
    }
  };
  degager(BASE_J.cx, BASE_J.cz, 11); degager(BASE_N.cx, BASE_N.cz, 11);
  for (const [gx, gz] of GIS) degager(gx, gz, 4.5);
  for (const route of ROUTES) for (let i = 0; i + 1 < route.length; i++) {
    const [ax, az] = route[i], [bx, bz] = route[i + 1], n = Math.max(Math.abs(bx - ax), Math.abs(bz - az)) * 2;
    for (let k = 0; k <= n; k++) degager(ax + (bx - ax) * k / n, az + (bz - az) * k / n, 1.6);
  }
  // Les poches inaccessibles depuis la base deviennent du relief.
  const vu = new Uint8Array(N * N), pile = [idx(BASE_J.cx, BASE_J.cz)];
  vu[pile[0]] = 1;
  while (pile.length) {
    const c = pile.pop(), x = c % N, z = (c / N) | 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (!dansCarte(nx, nz)) continue;
      const k = idx(nx, nz);
      if (!vu[k] && !bloc[k]) { vu[k] = 1; pile.push(k); }
    }
  }
  for (let i = 0; i < N * N; i++) if (!bloc[i] && !vu[i]) bloc[i] = 1;
  const hauteur = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) hauteur[i] = bloc[i] === 1 ? 1 : 0;

  const gisements = GIS.map(([cx, cz], i) => {
    for (let z = cz - 1; z <= cz + 1; z++) for (let x = cx - 1; x <= cx + 1; x++) gis[idx(x, z)] = i + 1;
    bloc[idx(cx, cz)] = 3;
    return { id: i, cx, cz, x: centreCase(cx), z: centreCase(cz), reste: ECO.gisement, occupant: 0 };
  });
  // Monolithes : decor, une case bloquee chacun, loin des bases et des gisements.
  const monolithes = [];
  for (let essai = 0; essai < 400 && monolithes.length < 34; essai++) {
    const x = 3 + Math.floor(rnd() * (N - 6)), z = 3 + Math.floor(rnd() * (N - 6)), k = idx(x, z);
    if (bloc[k] || gis[k]) continue;
    if (Math.hypot(x - BASE_J.cx, z - BASE_J.cz) < 15 || Math.hypot(x - BASE_N.cx, z - BASE_N.cz) < 15) continue;
    let pres = 0;   // seulement au pied d'un relief, pour ne jamais fermer un passage
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (bloc[idx(x + dx, z + dz)] === 1) pres++;
    if (pres !== 1) continue;
    let serre = false;
    for (let dz = -2; dz <= 2 && !serre; dz++) for (let dx = -2; dx <= 2; dx++) if (gis[idx(x + dx, z + dz)]) serre = true;
    if (serre) continue;
    bloc[k] = 1;
    monolithes.push({ x: centreCase(x), z: centreCase(z), cap: rnd() * 6.28, ech: 0.8 + rnd() * 0.7 });
  }
  return { n: N, bloc, gis, relief, hauteur, gisements, monolithes };
}

export function libreProche(carte, cx, cz, rmax = 14) {
  if (dansCarte(cx, cz) && !carte.bloc[idx(cx, cz)]) return [cx, cz];
  for (let r = 1; r <= rmax; r++) {
    let best = null, bd = 1e9;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const x = cx + dx, z = cz + dz;
      if (!dansCarte(x, z) || carte.bloc[idx(x, z)]) continue;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = [x, z]; }
    }
    if (best) return best;
  }
  return null;
}

export const bloqueA = (carte, x, z) => {
  if (x < 0 || z < 0 || x >= N * CELL || z >= N * CELL) return true;
  return carte.bloc[idx(Math.floor(x / CELL), Math.floor(z / CELL))] !== 0;
};

// Vrai si un engin au sol peut aller tout droit de A a B.
export function ligneLibre(carte, x0, z0, x1, z1, marge = 1.3) {
  const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz);
  if (d < 1e-6) return !bloqueA(carte, x0, z0);
  const n = Math.ceil(d / 1.5), px = -dz / d * marge, pz = dx / d * marge;
  for (let i = 0; i <= n; i++) {
    const x = x0 + dx * i / n, z = z0 + dz * i / n;
    if (bloqueA(carte, x, z) || bloqueA(carte, x + px, z + pz) || bloqueA(carte, x - px, z - pz)) return false;
  }
  return true;
}

// A* sur la grille, 8 directions, sans couper les coins. Renvoie une liste de points du monde, ou null.
const gCout = new Float32Array(N * N), parent = new Int32Array(N * N), marque = new Uint32Array(N * N), ferme = new Uint32Array(N * N);
let tampon = 0;
const tas = [];
function pousser(k, f) {
  tas.push([f, k]); let i = tas.length - 1;
  while (i > 0) { const p = (i - 1) >> 1; if (tas[p][0] <= tas[i][0]) break; [tas[p], tas[i]] = [tas[i], tas[p]]; i = p; }
}
function tirer() {
  const top = tas[0], last = tas.pop();
  if (tas.length) {
    tas[0] = last; let i = 0;
    for (;;) {
      const l = 2 * i + 1, r = l + 1; let m = i;
      if (l < tas.length && tas[l][0] < tas[m][0]) m = l;
      if (r < tas.length && tas[r][0] < tas[m][0]) m = r;
      if (m === i) break; [tas[m], tas[i]] = [tas[i], tas[m]]; i = m;
    }
  }
  return top;
}
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];

export function trouverChemin(carte, x0, z0, x1, z1) {
  const b = carte.bloc;
  let s = libreProche(carte, caseDe(x0), caseDe(z0), 6), e = libreProche(carte, caseDe(x1), caseDe(z1));
  if (!s || !e) return null;
  const butExact = e[0] === caseDe(x1) && e[1] === caseDe(z1);
  const fin = butExact ? { x: x1, z: z1 } : { x: centreCase(e[0]), z: centreCase(e[1]) };
  if (ligneLibre(carte, x0, z0, fin.x, fin.z)) return [fin];
  const ks = idx(s[0], s[1]), ke = idx(e[0], e[1]);
  tampon++; tas.length = 0;
  gCout[ks] = 0; parent[ks] = -1; marque[ks] = tampon; pousser(ks, 0);
  let trouve = false;
  while (tas.length) {
    const [, k] = tirer();
    if (ferme[k] === tampon) continue;
    ferme[k] = tampon;
    if (k === ke) { trouve = true; break; }
    const x = k % N, z = (k / N) | 0;
    for (const [dx, dz, c] of DIRS) {
      const nx = x + dx, nz = z + dz;
      if (!dansCarte(nx, nz)) continue;
      const nk = idx(nx, nz);
      if (b[nk] || ferme[nk] === tampon) continue;
      if (dx && dz && (b[idx(x + dx, z)] || b[idx(x, z + dz)])) continue;
      const g = gCout[k] + c;
      if (marque[nk] !== tampon || g < gCout[nk]) {
        gCout[nk] = g; parent[nk] = k; marque[nk] = tampon;
        const ax = Math.abs(nx - e[0]), az = Math.abs(nz - e[1]);
        pousser(nk, g + Math.max(ax, az) + 0.4142 * Math.min(ax, az));
      }
    }
  }
  if (!trouve) return null;
  const pts = [];
  for (let k = ke; k !== -1; k = parent[k]) pts.push({ x: centreCase(k % N), z: centreCase((k / N) | 0) });
  pts.reverse(); pts[pts.length - 1] = fin;
  // Lissage : on saute les points intermediaires tant que la ligne droite est libre.
  const out = []; let ax = x0, az = z0, i = 0;
  while (i < pts.length) {
    let j = Math.min(pts.length - 1, i + 24);
    while (j > i && !ligneLibre(carte, ax, az, pts[j].x, pts[j].z)) j--;
    out.push(pts[j]); ax = pts[j].x; az = pts[j].z; i = j + 1;
  }
  return out;
}
