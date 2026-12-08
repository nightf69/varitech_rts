// Demarrage et boucle du jeu.
// Parametres d'adresse : ?graine=7 (carte), ?bot=1 ou #bot (le joueur automatique joue), ?test=1 (demarre sans ecran d'accueil), ?vitesse=4.
import { TICK } from './data.js';
import { Sim } from './sim.js';
import { Bot } from './bot.js';
import { Rendu } from './render.js';
import { Entree } from './input.js';
import { Hud } from './hud.js';
import { Audio } from './audio.js';

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const ancre = location.hash.slice(1);   // #bot fait la meme chose que ?bot=1, la ou l'adresse ne garde pas les parametres
const jeu = window.jeu = {
  sim: null, bot: null, lance: false, fini: false, images: 0,
  etat: { selection: new Set(), fantome: null, mode: null, aPlacer: null, groupes: {}, pause: false, vitesse: +q.get('vitesse') || 1 },
  audio: new Audio(),
};

function nouvellePartie() {
  jeu.sim = new Sim(+q.get('graine') || 7);
  jeu.bot = q.get('bot') || ancre === 'bot' ? new Bot(jeu.sim) : null;
  jeu.fini = false; jeu.etat.selection.clear(); jeu.etat.mode = null; jeu.etat.fantome = null; jeu.etat.pause = false;
  jeu.hud.fondMini(jeu.sim.carte);
  const c = jeu.sim.citadelle; jeu.rendu.vue.x = c.x + 12; jeu.rendu.vue.z = c.z - 4; jeu.rendu.vue.d = 130;
  $('fin').hidden = true;
}

function fin(etat) {
  jeu.fini = true; jeu.etat.mode = null;
  const s = jeu.sim.stats, t = jeu.sim.t;
  $('fin-titre').textContent = etat === 'victoire' ? 'Victoire' : 'Défaite';
  $('fin-texte').textContent = etat === 'victoire' ? 'Le Nid-mère est détruit. L’astéroïde est à l’escadrille Alpha.' : 'La Citadelle est tombée.';
  $('fin-stats').textContent = `Durée ${Math.floor(t / 60)} min ${Math.floor(t % 60)} s. Créatures abattues : ${s.tues}. Nids détruits : ${s.nidsDetruits}. Appareils perdus : ${s.pertes} sur ${s.produits + 4}.`;
  $('fin').hidden = false; $('fin').className = etat;
  jeu.audio.jouer(etat);
}

let dernier = 0, acc = 0;
function boucle(now) {
  requestAnimationFrame(boucle);
  const dt = Math.min(0.1, (now - dernier) / 1000 || 0); dernier = now;
  const sim = jeu.sim, et = jeu.etat;
  if (jeu.lance && !et.pause && sim.etat === 'jeu') {
    acc += dt * et.vitesse; let n = 0;
    while (acc >= TICK && n < 10) { if (jeu.bot) jeu.bot.agir(); sim.step(); acc -= TICK; n++; }
    if (n === 10) acc = 0;
  }
  for (const ev of sim.evts) {
    jeu.rendu.evenement(ev); jeu.hud.evenement(ev);
    if (ev.t === 'explosion') jeu.audio.jouer('explosion'); else if (ev.t === 'rayon') jeu.audio.jouer('rayon'); else if (ev.t === 'fin') fin(ev.etat);
  }
  sim.evts.length = 0;
  for (const id of et.selection) if (!sim.parId.has(id)) et.selection.delete(id);
  jeu.entree.maj(dt);
  jeu.rendu.image(sim, sim.etat === 'jeu' && !et.pause ? acc / TICK : 1, dt, et);
  jeu.hud.maj(dt);
  jeu.images++;
}

async function demarrer() {
  const barre = $('charge-barre'), bouton = $('lancer');
  try {
    jeu.rendu = new Rendu($('vue'));
    addEventListener('resize', () => jeu.rendu.taille());
    await jeu.rendu.charger((p) => { barre.style.width = `${Math.round(p * 100)}%`; });
    jeu.hud = new Hud(jeu);
    nouvellePartie();
    jeu.rendu.construireMonde(jeu.sim);
    jeu.entree = new Entree(jeu);
    requestAnimationFrame(boucle);
    $('charge').hidden = true; bouton.hidden = false;
    const lancer = () => { jeu.audio.reveil(); $('accueil').hidden = true; jeu.lance = true; };
    bouton.addEventListener('click', lancer);
    $('rejouer').addEventListener('click', () => { nouvellePartie(); });
    if (q.get('test') || q.get('bot') || ancre === 'bot') lancer();
    jeu.pret = true;
  } catch (err) {
    $('charge').textContent = `Le chargement a échoué : ${err.message}`; console.error(err);
    jeu.erreur = err.message;
  }
}
demarrer();
