// Donnees du jeu : tout ce qui se regle (couts, points de vie, armes, modeles) est ici.
export const CELL = 4;          // taille d'une case, en unites du monde
export const GRID = 96;         // la carte fait GRID x GRID cases
export const TICK = 0.05;       // pas fixe de la simulation (20 Hz)
export const TAILLE = CELL * GRID;
export const FORMAT_MODELES = 'glb';   // tools/artifact.mjs met 'json' dans la variante publiee en artifact

export const ECO = {
  depart: 600,            // minerai au debut
  revenuCitadelle: 2.5,     // minerai par seconde
  revenuForeuse: 5,       // minerai par seconde et par foreuse
  gisement: 3000,         // minerai dans un gisement
  porteeTitan: 30,        // un Titan doit se tenir a cette distance du gisement pour poser une foreuse
  porteeBase: 46,         // distance maximale entre un nouveau batiment et un batiment existant
  canonRecharge: 90, canonDegats: 900, canonLongueur: 260, canonLargeur: 6,
  dureeTransfo: 1.5,
};

// Les trois modes d'un appareil TriWing. « armure » divise les degats recus.
export const MODES = [
  { cle: 'chasseur', nom: 'Chasseur', vitesse: 2.4, degats: 0.9, armure: 0.8, air: true, alt: 13 },
  { cle: 'strider', nom: 'Strider', vitesse: 1, degats: 1, armure: 1, air: false, alt: 1.0 },
  { cle: 'titan', nom: 'Titan', vitesse: 0.6, degats: 1.6, armure: 2, air: false, alt: 0 },
];
export const CHASSEUR = 0, STRIDER = 1, TITAN = 2;

// arme : dmg par tir, cd en secondes, portee, vproj vitesse du projectile, zone rayon d'eclat,
// air / sol : cibles autorisees, vsAir / vsBat : multiplicateurs.
export const UNITS = {
  faucon: {
    nom: 'TW-1 Faucon', court: 'Faucon', role: 'Polyvalent', cout: 120, energie: 1, temps: 14, pv: 250, vitesse: 9, rayon: 1.7,
    arme: { dmg: 10, cd: 0.5, portee: 26, vproj: 80, zone: 0, air: 1, sol: 1, vsAir: 1, vsBat: 1, tir: 'laser' },
    modeles: ['jet', 'strider', 'titan'],
  },
  rapiere: {
    nom: 'TW-4 Rapière', court: 'Rapière', role: 'Intercepteur', cout: 100, energie: 1, temps: 12, pv: 190, vitesse: 11, rayon: 1.6,
    arme: { dmg: 6, cd: 0.22, portee: 24, vproj: 95, zone: 0, air: 1, sol: 1, vsAir: 1.6, vsBat: 0.7, tir: 'laser' },
    modeles: ['rapiere_jet', 'rapiere_strider', 'rapiere_titan'],
  },
  bastion: {
    nom: 'TW-7 Bastion', court: 'Bastion', role: 'Assaut lourd', cout: 200, energie: 2, temps: 24, pv: 440, vitesse: 7.4, rayon: 1.9, requiert: 'atelier',
    arme: { dmg: 42, cd: 1.6, portee: 28, vproj: 45, zone: 5, air: 1, sol: 1, vsAir: 0.6, vsBat: 1.6, tir: 'missile' },
    modeles: ['bastion_jet', 'bastion_strider', 'bastion_titan'],
  },
  spectre: {
    nom: 'TW-9 Spectre', court: 'Spectre', role: 'Appui longue portée', cout: 180, energie: 2, temps: 22, pv: 210, vitesse: 9.5, rayon: 1.7, requiert: 'atelier',
    arme: { dmg: 36, cd: 1.8, portee: 46, vproj: 130, zone: 0, air: 1, sol: 1, vsAir: 1, vsBat: 1, tir: 'rail' },
    modeles: ['spectre_jet', 'spectre_strider', 'spectre_titan'],
  },
};

// taille : emprise en cases [largeur, profondeur]. energie > 0 : production, < 0 : consommation.
export const BATS = {
  citadelle: {
    nom: 'Citadelle', camp: 0, pv: 5000, taille: [12, 7], energie: 12, modele: 'carrier', produit: true,
    arme: { dmg: 18, cd: 0.3, portee: 40, vproj: 90, zone: 0, air: 1, sol: 1, vsAir: 1, vsBat: 1, tir: 'laser' },
  },
  reacteur: { nom: 'Réacteur', camp: 0, cout: 120, temps: 14, pv: 600, taille: [3, 3], energie: 12, modele: 'reacteur', info: '+12 énergie' },
  foreuse: { nom: 'Foreuse', camp: 0, cout: 150, temps: 16, pv: 500, taille: [3, 3], energie: -2, modele: 'foreuse', info: '+5 minerai/s. Sur un gisement, un Titan à proximité' },
  hangar: { nom: 'Hangar', camp: 0, cout: 200, temps: 20, pv: 900, taille: [4, 4], energie: -3, modele: 'hangar', produit: true, info: 'Une file de production en plus' },
  tourelle: {
    nom: 'Tourelle', camp: 0, cout: 140, temps: 12, pv: 550, taille: [2, 2], energie: -2, modele: 'tourelle', tourne: true, info: 'Défense air et sol',
    arme: { dmg: 14, cd: 0.35, portee: 32, vproj: 90, zone: 0, air: 1, sol: 1, vsAir: 1, vsBat: 1, tir: 'laser' },
  },
  atelier: { nom: 'Atelier', camp: 0, cout: 220, temps: 22, pv: 800, taille: [4, 4], energie: -3, modele: 'atelier', requiert: 'hangar', info: 'Débloque Bastion et Spectre' },
  radar: { nom: 'Radar', camp: 0, cout: 160, temps: 14, pv: 450, taille: [3, 3], energie: -3, modele: 'radar', info: 'Annonce les vagues, portée des tourelles +25 %' },
  // La Nuee
  nid: { nom: 'Nid', camp: 1, pv: 2600, taille: [3, 3], temps: 25, modele: 'nid', tFrelon: 20, maxFrelons: 5, tBourdon: 70, maxBourdons: 1, gardes: 3 },
  nid_mere: {
    nom: 'Nid-mère', camp: 1, pv: 15000, taille: [6, 6], modele: 'nid_mere', tFrelon: 14, maxFrelons: 8, tBourdon: 50, maxBourdons: 2, gardes: 6,
    arme: { dmg: 30, cd: 0.6, portee: 32, vproj: 70, zone: 3, air: 1, sol: 1, vsAir: 1, vsBat: 1, tir: 'acide' },
  },
  spire: {
    nom: 'Spire', camp: 1, pv: 1500, taille: [2, 2], modele: 'spire',
    arme: { dmg: 24, cd: 0.7, portee: 34, vproj: 75, zone: 0, air: 1, sol: 1, vsAir: 2, vsBat: 1, tir: 'acide' },
  },
};
export const CONSTRUCTIBLES = ['reacteur', 'foreuse', 'hangar', 'tourelle', 'atelier', 'radar'];

export const NUEE = {
  frelon: {
    nom: 'Frelon', pv: 50, vitesse: 19, rayon: 1.2, alt: 11, virage: 3.4, modele: 'drone',
    arme: { dmg: 4, cd: 0.5, portee: 16, vproj: 60, zone: 0, air: 1, sol: 1, vsAir: 1, vsBat: 0.6, tir: 'acide' },
  },
  bourdon: {
    nom: 'Bourdon', pv: 180, vitesse: 10, rayon: 2.2, alt: 14, virage: 1.7, modele: 'bomber',
    arme: { dmg: 34, cd: 2.6, portee: 22, vproj: 36, zone: 3, air: 0, sol: 1, vsAir: 0, vsBat: 1.5, tir: 'torpille' },
  },
  devoreur: { nom: 'Dévoreur', pv: 1500, vitesse: 5.5, rayon: 9, alt: 17, virage: 0.6, modele: 'cruiser' },
};

export const IA = {
  premiereVague: 120, intervalleVague: 90, intervalleMin: 55,
  premierDevoreur: 200, intervalleDevoreur: 170,
  depart: 1.3, acceleration: 0.95, plancher: 0.6,
  croissance: 0.1, croissanceMax: 2.4,   // les nids abritent plus de creatures a chaque vague
  bouclier: 0.2,                        // part des degats que recoit le Nid-mere tant qu'une Spire est debout   // les nids pondent plus vite a chaque vague
  maxNids: 7,
};

// Modeles 3D. dim : plus grande dimension voulue, en unites du monde. ry : rotation pour que l'avant regarde +Z.
// ancre : 'sol' (pose sur le sol) ou 'centre'. plat : la dimension de reference est horizontale.
const H = Math.PI / 2;
export const MODELES = {
  jet: { dim: 5.2, ry: H, n: 48 }, strider: { dim: 4.8, ry: 0, n: 48 }, titan: { dim: 4.0, ry: 0, n: 48, ancre: 'sol' },
  rapiere_jet: { dim: 4.9, ry: H, n: 48 }, rapiere_strider: { dim: 4.5, ry: H, n: 48 }, rapiere_titan: { dim: 4.0, ry: 0, n: 48, ancre: 'sol' },
  bastion_jet: { dim: 5.7, ry: H, n: 48 }, bastion_strider: { dim: 5.2, ry: 0.2, n: 48 }, bastion_titan: { dim: 4.5, ry: 0, n: 48, ancre: 'sol' },
  spectre_jet: { dim: 5.4, ry: H, n: 48 }, spectre_strider: { dim: 5.0, ry: 0, n: 48 }, spectre_titan: { dim: 4.2, ry: 0, n: 48, ancre: 'sol' },
  drone: { dim: 3.6, ry: H, n: 260 }, bomber: { dim: 6.4, ry: 0, n: 90 }, cruiser: { dim: 34, ry: H, n: 8 },
  carrier: { dim: 50, ry: 0, n: 1, ancre: 'sol', plat: true, leve: 1.5 },
  reacteur: { dim: 11.5, ry: 0, n: 16, ancre: 'sol', plat: true }, foreuse: { dim: 11.5, ry: 0, n: 16, ancre: 'sol', plat: true },
  hangar: { dim: 15.5, ry: 0, n: 10, ancre: 'sol', plat: true }, tourelle: { dim: 7.6, ry: 0, n: 24, ancre: 'sol', plat: true },
  atelier: { dim: 15.5, ry: 0, n: 6, ancre: 'sol', plat: true }, radar: { dim: 11.5, ry: 0, n: 6, ancre: 'sol', plat: true },
  nid: { dim: 13, ry: 0, n: 12, ancre: 'sol', plat: true }, nid_mere: { dim: 27, ry: 0, n: 1, ancre: 'sol', plat: true },
  spire: { dim: 8, ry: 0, n: 10, ancre: 'sol', plat: true },
  gisement: { dim: 10, ry: 0, n: 16, ancre: 'sol', plat: true }, monolithe: { dim: 5, ry: 0, n: 80, ancre: 'sol', plat: true, option: true },
  asteroid: { dim: 1, ry: 0, n: 60 },
};
