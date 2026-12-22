/* GloireCar — données du jeu : pilotes, circuits, thèmes */
window.GC = window.GC || {};

/* Échelle du monde : 1 pixel = 5,56 cm. 1000 px/s ≈ 200 km/h. */
GC.M_PAR_PX = 0.0556;
GC.MAX_JOUEURS = 3;

GC.PILOTES = [
  { id: 'kalia', nom: 'Kalia', role: 'La fusée', couleur: '#FF7A1A', voiture: 'Bolide V8',
    desc: 'Imbattable en ligne droite, mais plus délicate dans les virages serrés.', v: 5, a: 3, m: 2 },
  { id: 'nkosi', nom: 'Nkosi', role: "L'équilibré", couleur: '#33C7F0', voiture: 'GT Azur',
    desc: 'Aucun point faible : le meilleur choix pour débuter.', v: 4, a: 4, m: 3 },
  { id: 'bijou', nom: 'Bijou', role: 'La virtuose', couleur: '#FF5FA2', voiture: 'Mini Flèche',
    desc: 'Enchaîne les virages sans presque jamais freiner.', v: 3, a: 3, m: 5 },
  { id: 'malonga', nom: 'Malonga', role: 'Le sprinteur', couleur: '#45D483', voiture: 'Pick-up Brousse',
    desc: 'Démarrages foudroyants, idéal pour repartir après une sortie de piste.', v: 3, a: 5, m: 3 },
  { id: 'dina', nom: 'Dina', role: 'La stratège', couleur: '#9B7BFF', voiture: 'Coupé Nuit',
    desc: 'Son turbo se recharge deux fois plus vite que les autres.', v: 4, a: 3, m: 4, turboRapide: true },
  { id: 'zola', nom: 'Zola', role: 'Le téméraire', couleur: '#F5D33D', voiture: 'Kart Soleil',
    desc: 'Tout pour la vitesse, presque rien pour les freins.', v: 5, a: 4, m: 1, freinsFaibles: true }
];

GC.pilote = function (id) {
  return GC.PILOTES.find(function (p) { return p.id === id; }) || GC.PILOTES[1];
};

/* Les circuits sont décrits par des points de contrôle (unités libres).
   La piste est lissée puis mise à l'échelle pour atteindre la longueur indiquée. */
GC.CIRCUITS = [
  {
    id: 'corniche', nom: 'Corniche', desc: 'Urbain, de nuit · 5,8 km · 14 virages', km: 5.8, theme: 'corniche',
    icone: 'M6 22 C2 22 2 6 8 6 H28 C34 6 34 14 28 14 H18 C14 14 14 22 18 22 Z',
    points: [
      [10, 34], [16, 34], [28, 34], [34, 33], [38, 30], [39, 25], [38, 20], [39, 14], [40, 9],
      [39.4, 5.6], [37.2, 3.8], [34.8, 4], [33.4, 5.8], [33, 8.5], [33, 11], [32, 16], [29, 19],
      [25, 19], [22.5, 17.2], [20, 18.6], [17, 18.8], [14.6, 17.4], [13.6, 15.2], [14.4, 13],
      [16.4, 11.8], [16.8, 9.6], [15.6, 7.8], [16.6, 6.2], [19, 5.6], [22, 6], [24, 4.4],
      [23, 1.6], [19, 1], [12, 1], [6, 1.5], [3, 4], [3, 8], [6, 11], [9, 14], [9, 18],
      [6, 21], [3, 24], [2, 28], [2.5, 32], [4, 34]
    ]
  },
  {
    id: 'savane', nom: 'Savane', desc: 'Terre · 7,2 km · grandes lignes droites', km: 7.2, theme: 'savane',
    icone: 'M4 14 C4 4 32 4 32 14 C32 24 4 24 4 14 Z',
    points: [
      [12, 30], [20, 30], [36, 30], [44, 27], [47, 20], [46, 12], [42, 6], [34, 3], [24, 4],
      [18, 9], [14, 14], [8, 13], [4, 9], [2, 14], [1, 21], [2, 27], [4, 30]
    ]
  },
  {
    id: 'port', nom: 'Port', desc: 'Docks · 6,4 km · chicanes serrées', km: 6.4, theme: 'port',
    icone: 'M5 6 H31 V14 H20 V22 H5 Z',
    points: [
      [9, 32], [14, 32], [21, 32], [23.2, 31.8], [24.6, 30.6], [25.4, 29], [27, 28.4], [28.6, 29],
      [29.4, 30.6], [30.8, 31.8], [33, 32], [40, 32], [43.5, 30], [44, 25], [43.6, 22.4], [42, 21.6],
      [40.4, 20.6], [40.2, 17.6], [41.8, 16.4], [43.6, 15.6], [44, 12], [43.5, 7], [41, 4], [34, 3],
      [30.6, 3.2], [29.2, 4.4], [28.4, 6.2], [25.6, 6.2], [24.8, 4.4], [23.4, 3.2], [16, 3], [9, 3],
      [4.6, 5.4], [3.4, 10], [4, 13.2], [5.8, 14.6], [6.8, 16.4], [5.6, 18.2], [3.8, 19.8], [3, 23],
      [3, 27], [4.4, 31]
    ]
  }
];

GC.circuit = function (id) {
  return GC.CIRCUITS.find(function (c) { return c.id === id; }) || GC.CIRCUITS[0];
};

/* Couleurs et décor de chaque circuit.
   mur : distance entre le bord de la route et les barrières qu'on ne peut pas franchir.
   degagementLarg : largeur du trottoir (ou de la zone de sable) au-delà du bord de la route. */
GC.THEMES = {
  corniche: {
    sol: '#10151C', murCouleur: '#3A4456', mur: 48, degagement: '#1A2029', degagementLarg: 40,
    bordA: '#E9ECF2', bordB: '#E5484D', route: '#232A36', ligne: 'rgba(242,244,248,0.4)', nuit: true
  },
  savane: {
    sol: '#7D6238', murCouleur: '#3B3128', mur: 176, degagement: '#8F7346', degagementLarg: 170,
    bordA: '#C7A46B', bordB: '#A07E4C', route: '#5A4329', ligne: 'rgba(255,240,210,0.16)', nuit: false
  },
  port: {
    sol: '#151A21', murCouleur: '#3A4456', mur: 48, degagement: '#262C35', degagementLarg: 40,
    bordA: '#F5D33D', bordB: '#0D1017', route: '#2B313B', ligne: 'rgba(242,244,248,0.45)', nuit: true
  }
};
