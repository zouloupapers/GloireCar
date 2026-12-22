/* GloireCar — construction de la piste (lissage, échantillons, décor) */
window.GC = window.GC || {};

GC.DEMI_LARGEUR = 120;   // demi-largeur de la chaussée, en px
GC.ETAPE = 20;           // distance entre deux échantillons de la piste, en px

/* Générateur pseudo-aléatoire reproductible (même décor chez tous les joueurs) */
GC.aleatoire = function (graine) {
  var s = graine >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    var t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

GC.construirePiste = function (circuit) {
  var L = GC.DEMI_LARGEUR, ETAPE = GC.ETAPE;
  var pts = circuit.points;
  var n = pts.length;

  /* 1. Courbe de Catmull-Rom centripète fermée, passant par tous les points */
  function dist(a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1]); }
  var dense = [];
  for (var i = 0; i < n; i++) {
    var P0 = pts[(i - 1 + n) % n], P1 = pts[i], P2 = pts[(i + 1) % n], P3 = pts[(i + 2) % n];
    var t0 = 0;
    var t1 = t0 + Math.sqrt(dist(P0, P1));
    var t2 = t1 + Math.sqrt(dist(P1, P2));
    var t3 = t2 + Math.sqrt(dist(P2, P3));
    var PAS = 48;
    for (var k = 0; k < PAS; k++) {
      var t = t1 + (t2 - t1) * k / PAS;
      var c = [0, 0];
      for (var d = 0; d < 2; d++) {
        var A1 = (t1 - t) / (t1 - t0) * P0[d] + (t - t0) / (t1 - t0) * P1[d];
        var A2 = (t2 - t) / (t2 - t1) * P1[d] + (t - t1) / (t2 - t1) * P2[d];
        var A3 = (t3 - t) / (t3 - t2) * P2[d] + (t - t2) / (t3 - t2) * P3[d];
        var B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2;
        var B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3;
        c[d] = (t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2;
      }
      dense.push(c);
    }
  }

  /* 2. Mise à l'échelle pour obtenir la longueur réelle du circuit */
  var longueur = 0;
  for (i = 0; i < dense.length; i++) longueur += dist(dense[i], dense[(i + 1) % dense.length]);
  var cible = circuit.km * 1000 / GC.M_PAR_PX;
  var echelle = cible / longueur;
  for (i = 0; i < dense.length; i++) { dense[i][0] *= echelle; dense[i][1] *= echelle; }

  /* 3. Rééchantillonnage régulier tous les ETAPE px */
  var xs = [], ys = [];
  var reste = 0;
  xs.push(dense[0][0]); ys.push(dense[0][1]);
  for (i = 0; i < dense.length; i++) {
    var a = dense[i], b = dense[(i + 1) % dense.length];
    var seg = dist(a, b);
    var pos = ETAPE - reste;
    while (pos <= seg) {
      var r = pos / seg;
      xs.push(a[0] + (b[0] - a[0]) * r); ys.push(a[1] + (b[1] - a[1]) * r);
      pos += ETAPE;
    }
    reste = seg - (pos - ETAPE);
  }
  // le dernier échantillon peut tomber presque sur le premier : on le retire
  if (Math.hypot(xs[xs.length - 1] - xs[0], ys[ys.length - 1] - ys[0]) < ETAPE * 0.5) { xs.pop(); ys.pop(); }

  var N = xs.length;
  var X = new Float32Array(xs), Y = new Float32Array(ys);
  var TX = new Float32Array(N), TY = new Float32Array(N);
  for (i = 0; i < N; i++) {
    var ip = (i + 1) % N, im = (i - 1 + N) % N;
    var dx = X[ip] - X[im], dy = Y[ip] - Y[im];
    var l = Math.hypot(dx, dy) || 1;
    TX[i] = dx / l; TY[i] = dy / l;
  }

  /* 4. Grille spatiale pour trouver vite l'échantillon le plus proche */
  var CELLULE = 300;
  var grille = new Map();
  function cle(cx, cy) { return cx * 100003 + cy; }
  for (i = 0; i < N; i++) {
    var kk = cle(Math.floor(X[i] / CELLULE), Math.floor(Y[i] / CELLULE));
    var liste = grille.get(kk);
    if (!liste) { liste = []; grille.set(kk, liste); }
    liste.push(i);
  }

  var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (i = 0; i < N; i++) {
    if (X[i] < minX) minX = X[i]; if (X[i] > maxX) maxX = X[i];
    if (Y[i] < minY) minY = Y[i]; if (Y[i] > maxY) maxY = Y[i];
  }

  var piste = {
    circuit: circuit, theme: GC.THEMES[circuit.theme],
    n: N, x: X, y: Y, tx: TX, ty: TY,
    longueurPx: N * ETAPE,
    boite: { minX: minX, minY: minY, maxX: maxX, maxY: maxY }
  };

  /* Distance minimale d'un point à la piste (approximation par les échantillons) */
  piste.distanceMin = function (px, py, rayonRecherche) {
    var rc = Math.ceil((rayonRecherche || 400) / CELLULE);
    var cx = Math.floor(px / CELLULE), cy = Math.floor(py / CELLULE);
    var best = Infinity, bestI = -1;
    for (var gx = cx - rc; gx <= cx + rc; gx++) {
      for (var gy = cy - rc; gy <= cy + rc; gy++) {
        var lst = grille.get(cle(gx, gy));
        if (!lst) continue;
        for (var j = 0; j < lst.length; j++) {
          var id = lst[j];
          var dd = (X[id] - px) * (X[id] - px) + (Y[id] - py) * (Y[id] - py);
          if (dd < best) { best = dd; bestI = id; }
        }
      }
    }
    return { d: Math.sqrt(best), i: bestI };
  };

  /* Échantillon le plus proche autour d'un indice connu (suivi de progression).
     Renvoie l'indice et l'écart latéral signé (positif = à droite de la piste). */
  piste.suivre = function (px, py, indice, arriere, avant) {
    var best = Infinity, bestI = indice;
    for (var o = -arriere; o <= avant; o++) {
      var id = ((indice + o) % N + N) % N;
      var dd = (X[id] - px) * (X[id] - px) + (Y[id] - py) * (Y[id] - py);
      if (dd < best) { best = dd; bestI = id; }
    }
    // normale à droite du sens de course : (-ty, tx)
    var lat = (px - X[bestI]) * (-TY[bestI]) + (py - Y[bestI]) * TX[bestI];
    return { i: bestI, lat: lat };
  };

  piste.decor = GC.genererDecor(piste);
  return piste;
};

/* Décor généré le long de la piste, sans jamais empiéter sur la route */
GC.genererDecor = function (piste) {
  var L = GC.DEMI_LARGEUR, th = piste.theme, N = piste.n;
  var rnd = GC.aleatoire(piste.circuit.id.length * 9973 + N);
  var deco = [];
  var occupes = []; // cercles déjà occupés par les gros objets

  function libre(x, y, marge) {
    return piste.distanceMin(x, y, marge + 300).d > marge;
  }
  function chevauche(x, y, r) {
    for (var j = occupes.length - 1; j >= 0 && j > occupes.length - 400; j--) {
      var o = occupes[j];
      if (Math.hypot(o.x - x, o.y - y) < o.r + r) return true;
    }
    return false;
  }
  function coinsLibres(x, y, w, h, ang, marge) {
    var c = Math.cos(ang), s = Math.sin(ang);
    var pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2], [0, 0]];
    for (var k = 0; k < pts.length; k++) {
      var qx = x + pts[k][0] * c - pts[k][1] * s, qy = y + pts[k][0] * s + pts[k][1] * c;
      if (!libre(qx, qy, marge)) return false;
    }
    return true;
  }
  function ajouterBoite(type, i, cote, w, h, extra, marge, props) {
    var off = extra + h / 2;
    var nx = -piste.ty[i] * cote, ny = piste.tx[i] * cote;
    var x = piste.x[i] + nx * off, y = piste.y[i] + ny * off;
    var ang = Math.atan2(piste.ty[i], piste.tx[i]);
    var r = Math.hypot(w, h) / 2;
    if (chevauche(x, y, r * 0.9)) return;
    if (!coinsLibres(x, y, w, h, ang, marge)) return;
    var o = { type: type, x: x, y: y, w: w, h: h, ang: ang, r: r };
    for (var k in props) o[k] = props[k];
    deco.push(o); occupes.push({ x: x, y: y, r: r });
  }
  function ajouterRond(type, x, y, r, marge, props) {
    if (chevauche(x, y, r)) return;
    if (!libre(x, y, marge + r)) return;
    var o = { type: type, x: x, y: y, r: r };
    for (var k in props) o[k] = props[k];
    deco.push(o); occupes.push({ x: x, y: y, r: r });
  }

  var theme = piste.circuit.theme;
  for (var i = 0; i < N; i += 7) {
    for (var c = -1; c <= 1; c += 2) {
      var nx = -piste.ty[i] * c, ny = piste.tx[i] * c;
      var u = rnd();
      if (theme === 'corniche') {
        if (u < 0.30) {
          var w = 110 + rnd() * 120, h = 80 + rnd() * 80;
          var fen = [];
          for (var fx = -w / 2 + 14; fx < w / 2 - 20; fx += 24) {
            for (var fy = -h / 2 + 14; fy < h / 2 - 16; fy += 24) { if (rnd() < 0.4) fen.push([fx, fy]); }
          }
          ajouterBoite('immeuble', i, c, w, h, L + 70, L + 52, { fenetres: fen });
        } else if (u < 0.50) {
          var off = L + 64 + rnd() * 40;
          ajouterRond('palmier', piste.x[i] + nx * off, piste.y[i] + ny * off, 18, L + 46);
        }
      } else if (theme === 'savane') {
        if (u < 0.10) {
          var off2 = L + 230 + rnd() * 260;
          ajouterRond('acacia', piste.x[i] + nx * off2, piste.y[i] + ny * off2, 34 + rnd() * 22, L + 180);
        } else if (u < 0.22) {
          var off3 = L + 200 + rnd() * 300;
          ajouterRond('rocher', piste.x[i] + nx * off3, piste.y[i] + ny * off3, 14 + rnd() * 16, L + 180, { rot: rnd() * 6.28 });
        } else if (u < 0.62) {
          var off4 = L + 30 + rnd() * 420;
          deco.push({ type: 'herbe', x: piste.x[i] + nx * off4, y: piste.y[i] + ny * off4, r: 10, rot: rnd() * 6.28 });
        }
      } else if (theme === 'port') {
        if (u < 0.34) {
          var coul = ['#9A3412', '#1E40AF', '#166534', '#991B1B', '#854D0E', '#155E75'][Math.floor(rnd() * 6)];
          var long = rnd() < 0.5 ? 120 : 60;
          ajouterBoite('conteneur', i, c, long, 26, L + 64 + rnd() * 30, L + 52, { couleur: coul });
        } else if (u < 0.37) {
          ajouterBoite('grue', i, c, 220 + rnd() * 100, 60, L + 110, L + 52, {});
        }
      }
    }
    // éclairage et bornes, réguliers
    if (theme === 'corniche' && i % 28 === 0) {
      var cc = (i % 56 === 0) ? 1 : -1;
      var lx = piste.x[i] - piste.ty[i] * cc * (L + 28), ly = piste.y[i] + piste.tx[i] * cc * (L + 28);
      if (libre(lx, ly, L + 16)) deco.push({ type: 'lampadaire', x: lx, y: ly, r: 22 });
    }
    if (theme === 'port' && i % 21 === 0) {
      for (var cb = -1; cb <= 1; cb += 2) {
        var bx = piste.x[i] - piste.ty[i] * cb * (L + 30), by = piste.y[i] + piste.tx[i] * cb * (L + 30);
        if (libre(bx, by, L + 18)) deco.push({ type: 'borne', x: bx, y: by, r: 6 });
      }
    }
  }
  // l'herbe se dessine en premier (sous le reste)
  deco.sort(function (a, b) { return (a.type === 'herbe' ? 0 : 1) - (b.type === 'herbe' ? 0 : 1); });
  return deco;
};
