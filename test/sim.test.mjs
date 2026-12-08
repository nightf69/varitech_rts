// Tests de la simulation, sans navigateur : node test/sim.test.mjs
import assert from 'node:assert/strict';
import { Sim } from '../public/js/sim.js';
import { Bot } from '../public/js/bot.js';
import { trouverChemin, BASE_J, centreCase } from '../public/js/map.js';
import { TICK, TITAN, CHASSEUR, BATS, ECO } from '../public/js/data.js';

const sain = (s) => { for (const e of s.ents) assert.ok(Number.isFinite(e.x + e.z + e.alt + e.pv + e.cap), `valeur non finie sur ${e.type}`); };
const avancer = (s, sec, fn) => { for (let i = 0; i < sec / TICK && s.etat === 'jeu'; i++) { if (fn) fn(); s.step(); } };
let n = 0;
const test = (nom, fn) => { const t0 = Date.now(); fn(); n++; console.log(`ok  ${nom} (${Date.now() - t0} ms)`); };

test('carte : tous les gisements et le Nid-mère sont accessibles au sol', () => {
  const s = new Sim(7), x0 = centreCase(BASE_J.cx), z0 = centreCase(BASE_J.cz + 5);
  for (const g of s.carte.gisements) assert.ok(trouverChemin(s.carte, x0, z0, g.x + 8, g.z), `gisement ${g.id} inaccessible`);
  assert.ok(trouverChemin(s.carte, x0, z0, s.nidMere.x - 20, s.nidMere.z + 20), 'Nid-mère inaccessible');
});

test('déterminisme : deux parties identiques donnent le même état', () => {
  const jouer = () => { const s = new Sim(7), b = new Bot(s); avancer(s, 240, () => b.agir()); return s; };
  const a = jouer(), b = jouer();
  assert.equal(a.ents.length, b.ents.length);
  assert.equal(a.minerai, b.minerai);
  assert.deepEqual(a.ents.map((e) => [e.id, e.x, e.z, e.pv]), b.ents.map((e) => [e.id, e.x, e.z, e.pv]));
});

test('ordres : déplacement, changement de mode, foreuse sous la garde d’un Titan', () => {
  const s = new Sim(7), u = s.ents.find((e) => e.cat === 'unite'), g = s.carte.gisements[0];
  assert.equal(s.peutConstruire('foreuse', g.cx - 1, g.cz - 1).ok, false, 'pas de foreuse sans Titan');
  s.cmd({ t: 'aller', ids: [u.id], x: g.x + 8, z: g.z });
  avancer(s, 40);
  assert.ok(Math.hypot(u.x - g.x, u.z - g.z) < 14, `l’appareil est arrivé (à ${Math.hypot(u.x - g.x, u.z - g.z).toFixed(1)})`);
  s.cmd({ t: 'mode', ids: [u.id], mode: TITAN });
  avancer(s, 2);
  assert.equal(u.mode, TITAN);
  const r = s.cmd({ t: 'construire', type: 'foreuse', cx: g.cx - 1, cz: g.cz - 1 });
  assert.ok(r.ok, r.raison);
  const avant = s.minerai;
  avancer(s, BATS.foreuse.temps + 10);
  assert.ok(s.minerai > avant + 10 * (ECO.revenuCitadelle + ECO.revenuForeuse) - 5, 'la foreuse rapporte');
  s.cmd({ t: 'mode', ids: [u.id], mode: CHASSEUR });
  avancer(s, 3);
  assert.ok(u.air && u.alt > 10, 'le Chasseur vole');
  sain(s);
});

test('sans rien faire, la Citadelle tombe', () => {
  const s = new Sim(7);
  avancer(s, 1500);
  console.log(`    défaite à ${Math.round(s.t)} s, vague ${s.ia.vague}`);
  assert.equal(s.etat, 'defaite');
  sain(s);
});

test('le joueur automatique gagne la partie', () => {
  const s = new Sim(7), b = new Bot(s);
  let maxEnts = 0;
  avancer(s, 2400, () => { b.agir(); if (s.ents.length > maxEnts) maxEnts = s.ents.length; });
  console.log(`    ${s.etat} à ${Math.round(s.t)} s ; ${JSON.stringify(s.stats)} ; ${maxEnts} entités au plus`);
  if (s.etat !== 'victoire') console.log(b.journal.join('\n'));
  assert.equal(s.etat, 'victoire');
  sain(s);
});

console.log(`${n} tests réussis`);
