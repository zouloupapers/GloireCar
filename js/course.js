/* GloireCar — moteur de course : physique, caméra, rendu, tours, classement */
window.GC = window.GC || {};

GC._pistes = {};
GC.obtenirPiste = function (idCircuit) {
  if (!GC._pistes[idCircuit]) GC._pistes[idCircuit] = GC.construirePiste(GC.circuit(idCircuit));
  return GC._pistes[idCircuit];
};

GC.formatTemps = function (sec, court) {
  if (sec == null || !isFinite(sec)) return '--:--.--';
  var cs = Math.round(sec * 100);
  var m = Math.floor(cs / 6000), s = (cs - m * 6000) / 100;
  var ss = s.toFixed(2).padStart(5, '0');
  return (court ? m : String(m).padStart(2, '0')) + ':' + ss;
};

/* Caractéristiques de conduite d'un pilote */
GC.statsConduite = function (p) {
  return {
    vmax: 900 + (p.v - 3) * 60,
    acc: 380 + (p.a - 3) * 70,
    tourne: 2.4 + (p.m - 3) * 0.25,
    frein: p.freinsFaibles ? 700 : 1100,
    recharge: p.turboRapide ? 0.16 : 0.08
  };
};

function roundRect(ctx, x, y, w, h, r) {
  if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); return; }
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

GC.dessinerVoiture = function (ctx, x, y, a, couleur, o) {
  o = o || {};
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a + Math.PI / 2);
  ctx.scale(1.5, 1.5);
  if (o.nuit) {
    ctx.fillStyle = 'rgba(245,211,61,0.09)';
    ctx.beginPath(); ctx.moveTo(-12, -24); ctx.lineTo(-26, -78); ctx.lineTo(26, -78); ctx.lineTo(12, -24); ctx.closePath(); ctx.fill();
  }
  if (o.turbo) {
    ctx.fillStyle = '#FFB347';
    ctx.beginPath(); ctx.moveTo(-8, 25); ctx.lineTo(0, 46 + Math.random() * 6); ctx.lineTo(8, 25); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#FFF1C9';
    ctx.beginPath(); ctx.moveTo(-4, 25); ctx.lineTo(0, 36); ctx.lineTo(4, 25); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, -13, -21, 30, 49, 10); ctx.fill();
  ctx.fillStyle = '#000';
  roundRect(ctx, -17, -17, 5, 10, 2); ctx.fill();
  roundRect(ctx, 12, -17, 5, 10, 2); ctx.fill();
  roundRect(ctx, -17, 8, 5, 11, 2); ctx.fill();
  roundRect(ctx, 12, 8, 5, 11, 2); ctx.fill();
  ctx.fillStyle = couleur;
  roundRect(ctx, -14, -24, 28, 48, 10); ctx.fill();
  ctx.fillStyle = 'rgba(13,16,23,0.85)';
  roundRect(ctx, -10, -11, 20, 11, 3); ctx.fill();
  ctx.fillStyle = 'rgba(13,16,23,0.6)';
  roundRect(ctx, -9, 9, 18, 7, 2); ctx.fill();
  ctx.fillStyle = 'rgba(13,16,23,0.3)';
  ctx.fillRect(-2, -24, 4, 13);
  if (o.frein) {
    ctx.fillStyle = '#FF3B3B';
    ctx.fillRect(-12, 21, 6, 3); ctx.fillRect(6, 21, 6, 3);
  }
  ctx.restore();
};

GC.Course = function (opts) {
  var self = this;
  this.opts = opts;
  this.canvas = opts.canvas;
  this.ctx = this.canvas.getContext('2d');
  this.hud = opts.hud;
  this.tours = opts.tours;
  this.solo = !!opts.solo;
  this.piste = GC.obtenirPiste(opts.circuit);
  this.theme = this.piste.theme;
  this.monId = opts.monId;
  this.voitures = new Map();
  this.touches = {};
  this.phase = 'decompte';
  this.t = 0;
  this.debutDecompte = performance.now();
  this.dernier = performance.now();
  this.menuOuvert = false;
  this.detruit = false;
  this.camX = 0; this.camY = 0; this.zoom = 1;
  this.dans = new Uint8Array(this.piste.n);
  this.dernierHud = 0;
  this.mauvaisSens = 0;
  this.messageFin = 0;
  this.dernierChoc = 0;
  this.horsPiste = false;
  this.virageSon = 0;

  var N = this.piste.n, P = this.piste;
  opts.joueurs.forEach(function (j, k) {
    var recul = 8 + k * 7;
    var i = (N - recul) % N;
    var lat = (k % 2 === 0) ? -55 : 55;
    var nx = -P.ty[i], ny = P.tx[i];
    var x = P.x[i] + nx * lat, y = P.y[i] + ny * lat;
    var a = Math.atan2(P.ty[i], P.tx[i]);
    var pil = GC.pilote(j.pilote);
    self.voitures.set(j.id, {
      id: j.id, pseudo: j.pseudo, pilote: pil, stats: GC.statsConduite(pil),
      x: x, y: y, a: a, s: 0, idx: i, total: -recul,
      toursFaits: 0, debutTour: 0, best: null, fini: false, tf: null,
      jauge: 1, turbo: false, frein: false, parti: false,
      dispX: x, dispY: y, dispA: a, cibleX: x, cibleY: y, cibleA: a, recu: performance.now()
    });
  });
  this.moi = this.voitures.get(this.monId);
  this.camX = this.moi.x; this.camY = this.moi.y;

  this._clavier = function (e) { self.clavier(e, e.type === 'keydown'); };
  this._flou = function () { self.touches = {}; };
  this._taille = function () { self.redimensionner(); };
  window.addEventListener('keydown', this._clavier);
  window.addEventListener('keyup', this._clavier);
  window.addEventListener('blur', this._flou);
  window.addEventListener('resize', this._taille);
  this.redimensionner();
  this.preparerMinicarte();
  if (GC.Son) GC.Son.courseDebut();

  this._boucle = function (ts) { self.boucle(ts); };
  requestAnimationFrame(this._boucle);
  this._reseau = setInterval(function () {
    if (!self.detruit && self.opts.tic) self.opts.tic(self.etatCompact());
  }, 66);
};

GC.Course.prototype.detruire = function () {
  this.detruit = true;
  clearInterval(this._reseau);
  if (GC.Son) GC.Son.courseFin();
  window.removeEventListener('keydown', this._clavier);
  window.removeEventListener('keyup', this._clavier);
  window.removeEventListener('blur', this._flou);
  window.removeEventListener('resize', this._taille);
};

GC.Course.prototype.visible = function () {
  return this.canvas.isConnected && this.canvas.offsetWidth > 0;
};

GC.Course.prototype.clavier = function (e, bas) {
  if (!this.visible()) { this.touches = {}; return; }
  var c = e.code;
  var map = {
    ArrowUp: 'haut', KeyW: 'haut', ArrowDown: 'bas', KeyS: 'bas',
    ArrowLeft: 'gauche', KeyA: 'gauche', ArrowRight: 'droite', KeyD: 'droite',
    Space: 'turbo', ShiftLeft: 'turbo', ShiftRight: 'turbo'
  };
  if (c === 'Escape' && bas) { this.basculerMenu(); e.preventDefault(); return; }
  if (c === 'KeyM' && bas && !e.repeat && GC.Son) {
    this.message(GC.Son.basculer() ? 'SON ACTIVÉ' : 'SON COUPÉ', 1000);
    return;
  }
  if (map[c]) {
    if (this.menuOuvert) return;
    this.touches[map[c]] = bas;
    e.preventDefault();
    var actif = document.activeElement;
    if (actif && actif.tagName === 'BUTTON') actif.blur();
  }
};

GC.Course.prototype.basculerMenu = function (forcer) {
  this.menuOuvert = typeof forcer === 'boolean' ? forcer : !this.menuOuvert;
  this.touches = {};
  if (!this.menuOuvert && document.activeElement && document.activeElement.blur) document.activeElement.blur();
  if (this.opts.surMenu) this.opts.surMenu(this.menuOuvert);
  this.dernier = performance.now();
};

GC.Course.prototype.redimensionner = function () {
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  this.dpr = dpr;
  this.W = this.canvas.clientWidth || window.innerWidth;
  this.H = this.canvas.clientHeight || window.innerHeight;
  this.canvas.width = Math.round(this.W * dpr);
  this.canvas.height = Math.round(this.H * dpr);
};

/* ---------- Boucle principale ---------- */
GC.Course.prototype.boucle = function (ts) {
  if (this.detruit) return;
  var maintenant = performance.now();
  var dt = Math.min(0.05, (maintenant - this.dernier) / 1000);
  this.dernier = maintenant;
  var enPause = this.menuOuvert && this.solo;

  if (this.phase === 'decompte') {
    var ecoule = (maintenant - this.debutDecompte) / 1000;
    var reste = 3 - ecoule;
    this.afficherDecompte(reste > 0 ? String(Math.ceil(reste)) : 'GO !');
    if (reste <= 0) { this.phase = 'course'; this.t = 0; this.finDecompte = maintenant; }
  } else if (!enPause) {
    if (this.finDecompte && maintenant - this.finDecompte > 700) { this.afficherDecompte(''); this.finDecompte = 0; }
    // pas de simulation fixes pour une conduite régulière
    var pas = 1 / 120, n = Math.max(1, Math.round(dt / pas));
    for (var k = 0; k < n; k++) this.physique(dt / n);
    if (!this.moi.fini) this.t += dt;
  }
  this.lisserDistants(dt);
  this.majSon(enPause);
  if (this.visible()) {
    this.dessiner(dt);
    if (maintenant - this.dernierHud > 90) { this.majHud(); this.dernierHud = maintenant; }
  }
  requestAnimationFrame(this._boucle);
};

GC.Course.prototype.physique = function (dt) {
  var v = this.moi, st = v.stats, P = this.piste, N = P.n, L = GC.DEMI_LARGEUR;
  var commandes = (this.phase === 'course' && !v.fini && !this.menuOuvert) ? this.touches : {};
  var haut = !!commandes.haut, bas = !!commandes.bas;
  var dir = (commandes.droite ? 1 : 0) - (commandes.gauche ? 1 : 0);

  var vmaxEff = st.vmax, accEff = st.acc;
  v.turbo = !!commandes.turbo && haut && v.jauge > 0.02 && v.s > 60;
  if (v.turbo) { v.jauge -= 0.45 * dt; vmaxEff *= 1.22; accEff *= 1.6; }
  else v.jauge += st.recharge * dt;
  v.jauge = Math.max(0, Math.min(1, v.jauge));

  var suivi = P.suivre(v.x, v.y, v.idx, 30, 60);
  var surRoute = Math.abs(suivi.lat) <= L + 12;
  this.horsPiste = !surRoute;
  if (!surRoute) vmaxEff *= 0.5;

  v.frein = false;
  if (haut) {
    if (v.s < 0) { v.s += st.frein * dt; v.frein = true; }
    else if (v.s < vmaxEff) v.s += accEff * (1 - 0.55 * Math.pow(v.s / vmaxEff, 2)) * dt;
  } else if (bas) {
    if (v.s > 0) { v.s = Math.max(0, v.s - st.frein * dt); v.frein = true; }
    else v.s = Math.max(-260, v.s - st.acc * 0.6 * dt);
  } else {
    var frottement = v.fini ? 420 : 220;
    v.s -= Math.sign(v.s) * Math.min(Math.abs(v.s), frottement * dt);
  }
  if (v.s > vmaxEff) v.s = Math.max(vmaxEff, v.s - 900 * dt);
  if (!surRoute) v.s -= Math.sign(v.s) * Math.min(Math.abs(v.s), 160 * dt);

  var vit = Math.abs(v.s);
  this.virageSon = dir ? Math.max(0, Math.min(0.6, (vit / st.vmax - 0.78) * 2.5)) : 0;
  var f = Math.min(1, vit / 160) * (1 - 0.55 * Math.min(1, vit / st.vmax));
  v.a += dir * st.tourne * f * dt * (v.s >= 0 ? 1 : -1);

  v.x += Math.cos(v.a) * v.s * dt;
  v.y += Math.sin(v.a) * v.s * dt;

  // progression sur la piste
  suivi = P.suivre(v.x, v.y, v.idx, 30, 60);
  var delta = suivi.i - v.idx;
  if (delta > N / 2) delta -= N;
  if (delta < -N / 2) delta += N;
  var avant = v.total;
  v.total += delta;
  v.idx = suivi.i;

  // barrières
  var mur = L + this.theme.mur - 20;
  if (Math.abs(suivi.lat) > mur) {
    var sgn = Math.sign(suivi.lat), i = suivi.i;
    var nx = -P.ty[i], ny = P.tx[i];
    v.x = P.x[i] + nx * sgn * mur;
    v.y = P.y[i] + ny * sgn * mur;
    var ta = Math.atan2(P.ty[i], P.tx[i]);
    var ecart = Math.atan2(Math.sin(ta - v.a), Math.cos(ta - v.a));
    var impact = (Math.abs(ecart) < Math.PI / 2 ? Math.abs(Math.sin(ecart)) : 1) * Math.abs(v.s) / st.vmax;
    var ici = performance.now();
    if (impact > 0.06 && ici - this.dernierChoc > 300 && GC.Son) { this.dernierChoc = ici; GC.Son.choc(Math.min(1, impact * 2.5)); }
    // on perd surtout la vitesse qui part dans le mur, puis la voiture glisse le long
    if (Math.abs(ecart) < Math.PI / 2) {
      v.s *= 1 - 0.45 * Math.abs(Math.sin(ecart));
      v.a += ecart * 0.3;
    } else {
      v.s *= 0.6;
    }
    v.s -= Math.sign(v.s) * Math.min(Math.abs(v.s), 260 * dt);
  }

  // contact avec les autres voitures
  var self = this;
  this.voitures.forEach(function (o) {
    if (o === v || o.parti) return;
    var dx = v.x - o.dispX, dy = v.y - o.dispY, d = Math.hypot(dx, dy);
    if (d > 0 && d < 46) {
      var pousse = (46 - d);
      v.x += dx / d * pousse; v.y += dy / d * pousse;
      v.s *= 0.985;
    }
  });

  // mauvais sens
  var dot = Math.cos(v.a) * P.tx[v.idx] + Math.sin(v.a) * P.ty[v.idx];
  if (this.phase === 'course' && !v.fini && v.s > 120 && dot < -0.3) this.mauvaisSens += dt; else this.mauvaisSens = 0;
  if (this.mauvaisSens > 1.2) { this.message('MAUVAIS SENS !', 600); }

  // tours
  if (this.phase === 'course' && !v.fini) {
    var tourApres = Math.floor(v.total / N);
    if (tourApres > v.toursFaits && tourApres >= 1 && Math.floor(avant / N) < tourApres) {
      var tempsTour = this.t - v.debutTour;
      v.debutTour = this.t;
      v.toursFaits = tourApres;
      v.best = v.best == null ? tempsTour : Math.min(v.best, tempsTour);
      if (v.toursFaits >= this.tours) {
        v.fini = true; v.tf = this.t;
        if (GC.Son) GC.Son.ui('arrivee');
        this.message('ARRIVÉE ! ' + GC.formatTemps(v.tf, true), 2600);
        var cb = this.opts.surFin;
        setTimeout(function () { if (!self.detruit && cb) cb(); }, 2600);
      } else {
        var dernierTour = v.toursFaits + 1 === this.tours;
        if (GC.Son) GC.Son.ui('tour');
        this.message((dernierTour ? 'DERNIER TOUR · ' : 'TOUR ' + (v.toursFaits + 1) + ' / ' + this.tours + ' · ') + GC.formatTemps(tempsTour, true), 2200);
      }
    }
  }
};

GC.Course.prototype.message = function (texte, duree) {
  var el = this.hud.message;
  if (!el) return;
  if (el.textContent !== texte) el.textContent = texte;
  el.classList.add('visible');
  clearTimeout(this._msg);
  this._msg = setTimeout(function () { el.classList.remove('visible'); }, duree || 1500);
};

GC.Course.prototype.afficherDecompte = function (txt) {
  var el = this.hud.decompte;
  if (!el || el.textContent === txt) return;
  el.textContent = txt;
  if (txt && GC.Son) GC.Son.bip(txt);
  el.classList.remove('pulse'); void el.offsetWidth; if (txt) el.classList.add('pulse');
  el.classList.toggle('go', txt === 'GO !');
};

/* ---------- Son ---------- */
GC.Course.prototype.majSon = function (enPause) {
  if (!GC.Son) return;
  var v = this.moi, self = this;
  var silence = enPause || !this.visible();
  var autres = [];
  this.voitures.forEach(function (o) {
    if (o === v || o.parti) return;
    autres.push({ id: o.id, s: o.s, dx: o.dispX - v.x, dy: o.dispY - v.y });
  });
  var pilote = this.phase === 'course' && !v.fini && !this.menuOuvert;
  GC.Son.majCourse({
    s: v.s, gaz: pilote && !!this.touches.haut, turbo: v.turbo, frein: v.frein,
    virage: pilote ? self.virageSon : 0, horsPiste: this.horsPiste, silence: silence, autres: autres
  });
};

/* ---------- Réseau ---------- */
GC.Course.prototype.etatCompact = function () {
  var v = this.moi;
  return {
    x: Math.round(v.x), y: Math.round(v.y), a: Math.round(v.a * 1000) / 1000, s: Math.round(v.s),
    tot: v.total, tr: v.toursFaits, fi: v.fini ? 1 : 0,
    tf: v.tf == null ? null : Math.round(v.tf * 1000), be: v.best == null ? null : Math.round(v.best * 1000),
    tb: v.turbo ? 1 : 0, fr: v.frein ? 1 : 0
  };
};

GC.Course.prototype.majEtats = function (etats) {
  var self = this, ici = performance.now();
  Object.keys(etats).forEach(function (id) {
    if (id === self.monId) return;
    var v = self.voitures.get(id), e = etats[id];
    if (!v || !e) return;
    v.cibleX = e.x; v.cibleY = e.y; v.cibleA = e.a; v.s = e.s;
    v.total = e.tot; v.toursFaits = e.tr; v.fini = !!e.fi;
    v.tf = e.tf == null ? null : e.tf / 1000; v.best = e.be == null ? null : e.be / 1000;
    v.turbo = !!e.tb; v.frein = !!e.fr; v.recu = ici; v.parti = false;
  });
};

GC.Course.prototype.retirer = function (id) {
  var v = this.voitures.get(id);
  if (v && v !== this.moi) v.parti = true;
};

GC.Course.prototype.lisserDistants = function (dt) {
  var ici = performance.now(), self = this;
  var k = 1 - Math.exp(-dt * 14);
  this.voitures.forEach(function (v) {
    if (v === self.moi) { v.dispX = v.x; v.dispY = v.y; v.dispA = v.a; return; }
    var age = Math.min(0.15, (ici - v.recu) / 1000);
    var tx = v.cibleX + Math.cos(v.cibleA) * v.s * age, ty = v.cibleY + Math.sin(v.cibleA) * v.s * age;
    if (Math.hypot(tx - v.dispX, ty - v.dispY) > 600) { v.dispX = tx; v.dispY = ty; v.dispA = v.cibleA; return; }
    v.dispX += (tx - v.dispX) * k; v.dispY += (ty - v.dispY) * k;
    var da = Math.atan2(Math.sin(v.cibleA - v.dispA), Math.cos(v.cibleA - v.dispA));
    v.dispA += da * k;
  });
};

/* ---------- Classement ---------- */
GC.Course.prototype.classement = function () {
  var liste = Array.from(this.voitures.values());
  liste.sort(function (a, b) {
    if (a.parti !== b.parti) return a.parti ? 1 : -1;
    if (a.fini && b.fini) return a.tf - b.tf;
    if (a.fini !== b.fini) return a.fini ? -1 : 1;
    return b.total - a.total;
  });
  return liste;
};

GC.Course.prototype.resultats = function () {
  var self = this;
  return this.classement().map(function (v) {
    return {
      id: v.id, pseudo: v.pseudo, pilote: v.pilote, fini: v.fini, tf: v.tf, best: v.best,
      parti: v.parti, toursFaits: v.toursFaits, moi: v.id === self.monId
    };
  });
};

/* ---------- Affichage ---------- */
GC.Course.prototype.majHud = function () {
  var h = this.hud, v = this.moi, N = this.piste.n;
  var cl = this.classement();
  var rang = cl.indexOf(v) + 1;
  h.position.textContent = String(rang);
  h.positionSur.textContent = ' / ' + cl.length;
  h.tour.textContent = Math.min(this.tours, v.toursFaits + 1) + ' / ' + this.tours;
  h.temps.textContent = GC.formatTemps(v.fini ? v.tf : this.t);
  h.meilleur.textContent = 'Meilleur tour ' + (v.best == null ? '--:--' : GC.formatTemps(v.best, true));
  h.vitesse.textContent = String(Math.round(Math.abs(v.s) * 0.2));
  h.turboBarre.style.width = Math.round(v.jauge * 100) + '%';
  h.turboLabel.textContent = v.turbo ? 'TURBO ACTIF' : (v.jauge > 0.98 ? 'TURBO PRÊT' : 'TURBO EN RECHARGE');

  var km = this.piste.circuit.km;
  var dansTour = ((v.total % N) + N) % N;
  if (v.fini) dansTour = N;
  h.miniParcouru.textContent = (dansTour / N * km).toFixed(1).replace('.', ',') + ' / ' + String(km).replace('.', ',') + ' km';
  h.miniBarre.style.width = Math.round(dansTour / N * 100) + '%';

  var tete = cl[0], self = this;
  var html = '';
  cl.forEach(function (o, k) {
    var ecart;
    if (o.parti) ecart = 'Abandon';
    else if (k === 0) ecart = o.fini ? 'Arrivé' : 'Tête';
    else if (o.fini && tete.fini) ecart = '+' + (o.tf - tete.tf).toFixed(1).replace('.', ',') + ' s';
    else ecart = '+' + Math.max(0.1, (tete.total - o.total) * GC.ETAPE / 900).toFixed(1).replace('.', ',') + ' s';
    var moi = o === self.moi;
    html += '<li class="' + (moi ? 'moi' : '') + '"><span class="rang">' + (k + 1) + '</span>' +
      '<span class="pastille" style="background:' + o.pilote.couleur + '"></span>' +
      '<span class="nom">' + GC.echapper(o.pseudo) + '</span><span class="ecart">' + ecart + '</span></li>';
  });
  if (h.classement._html !== html) { h.classement.innerHTML = html; h.classement._html = html; }
  this.dessinerMinicarte();
};

GC.Course.prototype.preparerMinicarte = function () {
  var c = this.hud.minicarte, P = this.piste;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var w = c.clientWidth || 230, h = c.clientHeight || 168;
  c.width = w * dpr; c.height = h * dpr;
  var b = P.boite, marge = 10;
  var e = Math.min((w - 2 * marge) / (b.maxX - b.minX), (h - 2 * marge) / (b.maxY - b.minY));
  var ox = (w - (b.maxX - b.minX) * e) / 2, oy = (h - (b.maxY - b.minY) * e) / 2;
  this.mini = { w: w, h: h, dpr: dpr, e: e, ox: ox, oy: oy };
  var fond = document.createElement('canvas');
  fond.width = c.width; fond.height = c.height;
  var g = fond.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.lineJoin = 'round';
  g.beginPath();
  for (var i = 0; i < P.n; i += 4) {
    var x = ox + (P.x[i] - b.minX) * e, y = oy + (P.y[i] - b.minY) * e;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
  g.strokeStyle = '#2E3746'; g.lineWidth = 9; g.stroke();
  g.strokeStyle = '#9AA4B5'; g.lineWidth = 2; g.stroke();
  var sx = ox + (P.x[0] - b.minX) * e, sy = oy + (P.y[0] - b.minY) * e;
  g.save(); g.translate(sx, sy); g.rotate(Math.atan2(P.ty[0], P.tx[0]));
  for (var r = 0; r < 4; r++) for (var q = 0; q < 2; q++) {
    g.fillStyle = (r + q) % 2 ? '#0D1017' : '#F2F4F8'; g.fillRect(-3 + q * 3, -7 + r * 3.5, 3, 3.5);
  }
  g.restore();
  this.miniFond = fond;
};

GC.Course.prototype.dessinerMinicarte = function () {
  var c = this.hud.minicarte, m = this.mini, b = this.piste.boite, self = this;
  var g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, c.width, c.height);
  g.drawImage(this.miniFond, 0, 0);
  g.setTransform(m.dpr, 0, 0, m.dpr, 0, 0);
  var liste = Array.from(this.voitures.values()).filter(function (v) { return !v.parti; });
  liste.sort(function (a) { return a === self.moi ? 1 : -1; });
  liste.forEach(function (v) {
    var x = m.ox + (v.dispX - b.minX) * m.e, y = m.oy + (v.dispY - b.minY) * m.e;
    var moi = v === self.moi;
    g.beginPath(); g.arc(x, y, moi ? 5.5 : 4.5, 0, Math.PI * 2);
    g.fillStyle = v.pilote.couleur; g.fill();
    g.lineWidth = moi ? 2 : 1.5; g.strokeStyle = moi ? '#F2F4F8' : '#0D1017'; g.stroke();
  });
};

GC.Course.prototype.dessiner = function (dt) {
  var ctx = this.ctx, P = this.piste, th = this.theme, L = GC.DEMI_LARGEUR, N = P.n;
  var W = this.W, H = this.H, dpr = this.dpr, v = this.moi;
  if (!W || !H) return;

  // caméra : suit la voiture, regarde un peu devant, recule avec la vitesse
  var base = Math.max(0.55, Math.min(1.25, Math.min(W / 1400, H / 820)));
  var cibleZoom = base * (1 - 0.14 * Math.min(1, Math.abs(v.s) / v.stats.vmax));
  var k = 1 - Math.exp(-dt * 4);
  this.zoom += (cibleZoom - this.zoom) * k;
  var cx = v.x + Math.cos(v.a) * v.s * 0.32, cy = v.y + Math.sin(v.a) * v.s * 0.32;
  var kc = 1 - Math.exp(-dt * 6);
  this.camX += (cx - this.camX) * kc; this.camY += (cy - this.camY) * kc;
  var z = this.zoom;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = th.sol;
  ctx.fillRect(0, 0, W, H);
  ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (W / 2 - this.camX * z), dpr * (H / 2 - this.camY * z));

  var mx = W / 2 / z, my = H / 2 / z;
  var x0 = this.camX - mx, x1 = this.camX + mx, y0 = this.camY - my, y1 = this.camY + my;
  var marge = L + th.mur + 80;

  // décor posé au sol (herbe)
  var deco = P.decor, i, d, iDecor = 0;
  for (iDecor = 0; iDecor < deco.length; iDecor++) {
    d = deco[iDecor];
    if (d.type !== 'herbe') break;
    if (d.x < x0 - 30 || d.x > x1 + 30 || d.y < y0 - 30 || d.y > y1 + 30) continue;
    ctx.strokeStyle = '#9C8048'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath();
    for (var b = -1; b <= 1; b++) {
      var an = d.rot + b * 0.5;
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + Math.cos(an) * 10, d.y + Math.sin(an) * 10 - 4);
    }
    ctx.stroke();
  }
  ctx.lineCap = 'butt';

  // morceaux de piste visibles
  var dans = this.dans;
  for (i = 0; i < N; i++) {
    var px = P.x[i], py = P.y[i];
    dans[i] = (px > x0 - marge && px < x1 + marge && py > y0 - marge && py < y1 + marge) ? 1 : 0;
  }
  var morceaux = [];
  var debut = -1;
  for (i = 0; i < N; i++) {
    if (dans[i] && debut < 0) debut = i;
    if (!dans[i] && debut >= 0) { morceaux.push([debut, i - 1]); debut = -1; }
  }
  if (debut >= 0) morceaux.push([debut, N - 1]);
  // recoller le morceau qui passe par la ligne de départ
  if (morceaux.length > 1 && morceaux[0][0] === 0 && morceaux[morceaux.length - 1][1] === N - 1) {
    var dernierM = morceaux.pop();
    morceaux[0] = [dernierM[0], morceaux[0][1] + N];
  }
  var chemins = morceaux.map(function (m) {
    var chemin = new Path2D();
    for (var j = m[0] - 2; j <= m[1] + 2; j++) {
      var q = ((j % N) + N) % N;
      if (j === m[0] - 2) chemin.moveTo(P.x[q], P.y[q]); else chemin.lineTo(P.x[q], P.y[q]);
    }
    return { p: chemin, debut: m[0] - 2 };
  });
  if (morceaux.length === 1 && morceaux[0][0] === 0 && morceaux[0][1] === N - 1) {
    var tout = new Path2D();
    for (var j2 = 0; j2 < N; j2++) { if (j2 === 0) tout.moveTo(P.x[0], P.y[0]); else tout.lineTo(P.x[j2], P.y[j2]); }
    tout.closePath();
    chemins = [{ p: tout, debut: 0 }];
  }

  ctx.lineJoin = 'round';
  function couche(couleur, largeur, tirets, pasTirets) {
    ctx.strokeStyle = couleur; ctx.lineWidth = largeur;
    ctx.setLineDash(tirets || []);
    for (var c = 0; c < chemins.length; c++) {
      if (tirets) ctx.lineDashOffset = ((chemins[c].debut * GC.ETAPE) % pasTirets + pasTirets) % pasTirets;
      ctx.stroke(chemins[c].p);
    }
  }
  couche(th.murCouleur, 2 * (L + th.mur));
  couche(th.degagement, 2 * (L + th.degagementLarg));
  couche(th.bordA, 2 * (L + 12));
  couche(th.bordB, 2 * (L + 12), [26, 26], 52);
  couche(th.route, 2 * L);
  if (this.piste.circuit.theme === 'savane') couche(th.ligne, 4, [20, 40], 60);
  else couche(th.ligne, 5, [34, 30], 64);
  ctx.setLineDash([]);

  // ligne de départ / arrivée (damier)
  if (dans[0] || dans[1] || dans[N - 1]) {
    ctx.save();
    ctx.translate(P.x[0], P.y[0]);
    ctx.rotate(Math.atan2(P.ty[0], P.tx[0]));
    for (var r = 0; r < 20; r++) for (var col = 0; col < 2; col++) {
      ctx.fillStyle = (r + col) % 2 ? '#0D1017' : '#F2F4F8';
      ctx.fillRect(-12 + col * 12, -L + r * 12, 12, 12);
    }
    ctx.restore();
  }

  // décor
  for (i = iDecor; i < deco.length; i++) {
    d = deco[i];
    var rr = d.r || 40;
    if (d.x < x0 - rr || d.x > x1 + rr || d.y < y0 - rr || d.y > y1 + rr) continue;
    this.dessinerDecor(ctx, d);
  }

  // voitures (la tienne par-dessus)
  var self = this;
  var liste = Array.from(this.voitures.values()).filter(function (o) { return !o.parti; });
  liste.sort(function (a) { return a === self.moi ? 1 : -1; });
  liste.forEach(function (o) {
    GC.dessinerVoiture(ctx, o.dispX, o.dispY, o.dispA, o.pilote.couleur, { nuit: th.nuit, turbo: o.turbo, frein: o.frein });
  });

  // étiquettes des pseudos (en coordonnées écran)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = '700 12px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  liste.forEach(function (o) {
    var sx = (o.dispX - self.camX) * z + W / 2, sy = (o.dispY - self.camY) * z + H / 2 - 62 * z;
    if (sx < -100 || sx > W + 100 || sy < -40 || sy > H + 40) return;
    var moi = o === self.moi;
    var txt = moi ? o.pseudo + ' (toi)' : o.pseudo;
    var w = ctx.measureText(txt).width + 24;
    roundRect(ctx, sx - w / 2, sy - 12, w, 24, 12);
    ctx.fillStyle = moi ? o.pilote.couleur : '#0D1017'; ctx.fill();
    if (!moi) { ctx.lineWidth = 2; ctx.strokeStyle = o.pilote.couleur; ctx.stroke(); }
    ctx.fillStyle = moi ? '#0D1017' : '#F2F4F8';
    ctx.fillText(txt, sx, sy + 0.5);
  });
};

GC.Course.prototype.dessinerDecor = function (ctx, d) {
  switch (d.type) {
    case 'immeuble':
      ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.ang);
      roundRect(ctx, -d.w / 2, -d.h / 2, d.w, d.h, 8);
      ctx.fillStyle = '#171D27'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#222A36'; ctx.stroke();
      ctx.fillStyle = 'rgba(245,211,61,0.3)';
      for (var f = 0; f < d.fenetres.length; f++) ctx.fillRect(d.fenetres[f][0], d.fenetres[f][1], 14, 10);
      ctx.restore();
      break;
    case 'palmier':
      ctx.save(); ctx.translate(d.x, d.y);
      ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fillStyle = '#1E4632'; ctx.fill();
      ctx.strokeStyle = '#2C5E43'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -15); ctx.lineTo(0, 15); ctx.moveTo(-15, 0); ctx.lineTo(15, 0);
      ctx.moveTo(-11, -11); ctx.lineTo(11, 11); ctx.moveTo(-11, 11); ctx.lineTo(11, -11);
      ctx.stroke(); ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fillStyle = '#3B2A1C'; ctx.fill();
      ctx.restore();
      break;
    case 'lampadaire':
      ctx.fillStyle = 'rgba(245,211,61,0.12)';
      ctx.beginPath(); ctx.arc(d.x, d.y, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#F5D33D';
      ctx.beginPath(); ctx.arc(d.x, d.y, 4.5, 0, Math.PI * 2); ctx.fill();
      break;
    case 'acacia':
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath(); ctx.ellipse(d.x + 10, d.y + 12, d.r, d.r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3E5A2A';
      ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r, d.r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4C6B33';
      ctx.beginPath(); ctx.ellipse(d.x - d.r * 0.25, d.y - d.r * 0.2, d.r * 0.55, d.r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
      break;
    case 'rocher':
      ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot);
      ctx.fillStyle = '#6B5B4A';
      ctx.beginPath();
      ctx.moveTo(-d.r, 0); ctx.lineTo(-d.r * 0.4, -d.r * 0.8); ctx.lineTo(d.r * 0.6, -d.r * 0.6);
      ctx.lineTo(d.r, d.r * 0.2); ctx.lineTo(d.r * 0.2, d.r * 0.8); ctx.lineTo(-d.r * 0.7, d.r * 0.6);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      break;
    case 'conteneur':
      ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.ang);
      ctx.fillStyle = d.couleur; ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2;
      ctx.beginPath();
      for (var cx = -d.w / 2 + 8; cx < d.w / 2; cx += 8) { ctx.moveTo(cx, -d.h / 2 + 2); ctx.lineTo(cx, d.h / 2 - 2); }
      ctx.stroke();
      ctx.restore();
      break;
    case 'grue':
      ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.ang);
      ctx.fillStyle = '#E5A50A'; ctx.fillRect(-d.w / 2, -6, d.w, 12);
      ctx.fillStyle = '#3A3320'; ctx.fillRect(-d.w / 2 + 10, -30, 60, 60);
      ctx.fillStyle = '#E5A50A'; ctx.fillRect(-d.w / 2 + 32, -8, 16, 16);
      ctx.restore();
      break;
    case 'borne':
      ctx.fillStyle = '#F5D33D';
      ctx.beginPath(); ctx.arc(d.x, d.y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#0D1017'; ctx.stroke();
      break;
  }
};

GC.echapper = function (t) {
  return String(t).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
};
