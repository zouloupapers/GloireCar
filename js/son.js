/* GloireCar — sons : musique du salon et bruits de course.
   Tout est synthétisé par le navigateur (Web Audio) : aucun fichier audio, aucun droit d'auteur. */
window.GC = window.GC || {};

GC.Son = (function () {
  'use strict';

  var ctx = null, sortie = null, finale = null, busMusique = null, busEffets = null, busMoteur = null, bruit = null;
  var actif = true;
  try { var sv = localStorage.getItem('gloirecar:son'); if (sv != null) actif = JSON.parse(sv) !== false; } catch (e) {}
  var ecouteurs = [];
  var veutMusique = false;

  function pret() { return !!ctx && ctx.state === 'running'; }

  function init() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC(); } catch (e) { ctx = null; return false; }
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.knee.value = 12; comp.ratio.value = 5;
    comp.attack.value = 0.004; comp.release.value = 0.25;
    sortie = ctx.createGain();
    sortie.gain.value = actif ? 1 : 0;
    sortie.connect(comp);
    comp.connect(ctx.destination);
    finale = comp;
    busMusique = ctx.createGain(); busMusique.gain.value = 0; busMusique.connect(sortie);
    busEffets = ctx.createGain(); busEffets.gain.value = 0.8; busEffets.connect(sortie);
    busMoteur = ctx.createGain(); busMoteur.gain.value = 0.9; busMoteur.connect(sortie);
    bruit = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    var data = bruit.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return true;
  }

  /* Les navigateurs n'autorisent le son qu'après un clic ou une touche */
  function debloquer() {
    if (!init()) return;
    var suite = function () {
      if (veutMusique && !musique.timer) lancerMusique();
      if (course && !course.moi && pret()) creerVoixCourse();
    };
    if (ctx.state === 'suspended') ctx.resume().then(suite, function () {});
    else suite();
  }

  /* ---------- Petits outils ---------- */
  function env(gain, t, pic, attaque, duree) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(pic, t + attaque);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + attaque + duree);
  }
  function osc(type, f, t, duree) {
    var o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.start(t); o.stop(t + duree + 0.05);
    return o;
  }
  function souffle(t, duree) {
    var s = ctx.createBufferSource();
    s.buffer = bruit;
    s.start(t, Math.random() * 1.5);
    s.stop(t + duree + 0.05);
    return s;
  }
  function filtre(type, f, q) {
    var b = ctx.createBiquadFilter();
    b.type = type; b.frequency.value = f; b.Q.value = q || 1;
    return b;
  }
  function gain() { return ctx.createGain(); }

  /* ---------- Musique du salon (boucle de 4 mesures, ambiance afro-house) ---------- */
  var BPM = 104, PAS = 60 / BPM / 2; // un pas = une croche
  var GRILLE = [
    { b: 110.00, n: [220.00, 261.63, 329.63] }, // la mineur
    { b: 87.31, n: [174.61, 220.00, 261.63] },  // fa majeur
    { b: 130.81, n: [261.63, 329.63, 392.00] }, // do majeur
    { b: 98.00, n: [196.00, 246.94, 293.66] }   // sol majeur
  ];

  function grosseCaisse(t) {
    var o = osc('sine', 150, t, 0.35);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    var g = gain(); env(g, t, 0.8, 0.003, 0.3);
    o.connect(g); g.connect(busMusique);
  }
  function clap(t) {
    var s = souffle(t, 0.2), f = filtre('bandpass', 1400, 0.9), g = gain();
    env(g, t, 0.3, 0.002, 0.14);
    s.connect(f); f.connect(g); g.connect(busMusique);
  }
  function charleston(t, fort) {
    var s = souffle(t, 0.08), f = filtre('highpass', 7500), g = gain();
    env(g, t, fort ? 0.12 : 0.07, 0.001, fort ? 0.07 : 0.045);
    s.connect(f); f.connect(g); g.connect(busMusique);
  }
  function tambourBasse(t, f) { // « log drum » : basse percussive qui glisse
    var o = osc('sine', f * 1.7, t, 0.5);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
    var o2 = osc('triangle', f * 2, t, 0.3);
    var g = gain(), g2 = gain();
    env(g, t, 0.42, 0.004, 0.38);
    env(g2, t, 0.1, 0.004, 0.18);
    o.connect(g); o2.connect(g2); g.connect(busMusique); g2.connect(busMusique);
  }
  function nappe(t, notes, duree) {
    // la nappe déborde un peu sur la mesure suivante pour un son continu
    var f = filtre('lowpass', 1100, 0.5), g = gain(), queue = 0.35;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.045, t + 0.12);
    g.gain.setValueAtTime(0.045, t + duree);
    g.gain.linearRampToValueAtTime(0, t + duree + queue);
    f.connect(g); g.connect(busMusique);
    notes.forEach(function (n) {
      [-7, 7].forEach(function (c) { var o = osc('sawtooth', n, t, duree + queue); o.detune.value = c; o.connect(f); });
    });
  }
  function pincee(t, f) {
    var o = osc('triangle', f, t, 0.3), g = gain();
    env(g, t, 0.07, 0.003, 0.25);
    o.connect(g); g.connect(busMusique);
  }
  function planifier(k, t) {
    var mesure = Math.floor(k / 8), pos = k % 8, a = GRILLE[mesure];
    if (pos === 0 || pos === 4) grosseCaisse(t);
    if (pos === 2 || pos === 6) clap(t);
    charleston(t, pos % 2 === 1);
    if (pos === 0 || pos === 3 || pos === 6) tambourBasse(t, pos === 6 ? a.b * 1.5 : a.b);
    if (pos === 0) nappe(t, a.n, PAS * 8);
    if (pos % 2 === 1) pincee(t, a.n[(pos >> 1) % 3] * 2);
  }

  var musique = { timer: null, pas: 0, prochain: 0, arret: null };
  function lancerMusique() {
    if (!pret()) return;
    clearTimeout(musique.arret);
    if (!musique.timer) {
      musique.pas = 0;
      musique.prochain = ctx.currentTime + 0.08;
      musique.timer = setInterval(function () {
        if (musique.prochain < ctx.currentTime - 0.05) musique.prochain = ctx.currentTime + 0.05; // onglet en arrière-plan
        while (musique.prochain < ctx.currentTime + 0.15) {
          planifier(musique.pas, musique.prochain);
          musique.prochain += PAS;
          musique.pas = (musique.pas + 1) % 32;
        }
      }, 30);
    }
    var g = busMusique.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0.5, t + 1.2);
  }
  function couperMusique() {
    if (!ctx || !musique.timer) return;
    var g = busMusique.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.6);
    clearTimeout(musique.arret);
    musique.arret = setTimeout(function () { clearInterval(musique.timer); musique.timer = null; }, 700);
  }
  function regler_musique(on) {
    veutMusique = !!on;
    if (!ctx) return;
    if (on) lancerMusique(); else couperMusique();
  }

  /* ---------- Effets ---------- */
  function suiteDeNotes(liste, type, vol) {
    if (!pret()) return;
    var t = ctx.currentTime;
    liste.forEach(function (n) {
      var o = osc(type || 'triangle', n[0], t + n[1], n[2]), g = gain();
      env(g, t + n[1], vol || 0.18, 0.005, n[2]);
      o.connect(g); g.connect(busEffets);
    });
  }
  function bip(txt) {
    if (!pret() || !txt) return;
    var t = ctx.currentTime, go = txt === 'GO !';
    var o = osc('square', go ? 880 : 440, t, go ? 0.6 : 0.25), f = filtre('lowpass', 2500), g = gain();
    env(g, t, 0.22, 0.005, go ? 0.55 : 0.2);
    o.connect(f); f.connect(g); g.connect(busEffets);
  }
  function choc(force) {
    if (!pret()) return;
    force = Math.max(0, Math.min(1, force));
    var t = ctx.currentTime;
    var o = osc('sine', 120, t, 0.3);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.2);
    var g = gain(); env(g, t, 0.15 + 0.6 * force, 0.002, 0.25);
    o.connect(g); g.connect(busEffets);
    var s = souffle(t, 0.2), f = filtre('lowpass', 1800), g2 = gain();
    env(g2, t, 0.06 + 0.4 * force, 0.002, 0.15);
    s.connect(f); f.connect(g2); g2.connect(busEffets);
  }
  function interface_(type) {
    if (type === 'rejoint') suiteDeNotes([[523.25, 0, 0.12], [783.99, 0.1, 0.22]]);
    else if (type === 'parti') suiteDeNotes([[392.00, 0, 0.12], [261.63, 0.1, 0.25]]);
    else if (type === 'clic') suiteDeNotes([[1250, 0, 0.03]], 'sine', 0.06);
    else if (type === 'tour') suiteDeNotes([[659.25, 0, 0.15], [987.77, 0.12, 0.3]], 'triangle', 0.2);
    else if (type === 'arrivee') suiteDeNotes([[523.25, 0, 0.18], [659.25, 0.15, 0.18], [783.99, 0.3, 0.18], [1046.5, 0.45, 0.7]], 'square', 0.1);
  }

  /* ---------- Moteurs et bruits de course ---------- */
  var course = null;
  var RAPPORTS = [0, 220, 420, 620, 830, 1050, 1500];

  function regime(s) {
    s = Math.abs(s);
    var i = 1;
    while (i < RAPPORTS.length - 1 && s >= RAPPORTS[i]) i++;
    var lo = RAPPORTS[i - 1], hi = RAPPORTS[i];
    var r = Math.min(1, (s - lo) / (hi - lo));
    return { r: i === 1 ? 0.12 + 0.88 * r : 0.35 + 0.65 * r, rapport: i };
  }

  function voixMoteur() {
    var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), o3 = ctx.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'square'; o3.type = 'sine';
    var g2 = gain(), g3 = gain(), f = filtre('lowpass', 400, 3), g = gain();
    g2.gain.value = 0.3; g3.gain.value = 0.8; g.gain.value = 0;
    o1.connect(f); o2.connect(g2); g2.connect(f); o3.connect(g3); g3.connect(f);
    f.connect(g);
    var pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) { g.connect(pan); pan.connect(busMoteur); } else g.connect(busMoteur);
    [o1, o2, o3].forEach(function (o) { o.frequency.value = 60; o.start(); });
    return {
      o1: o1, o2: o2, o3: o3, f: f, g: g, pan: pan,
      arreter: function () {
        var t = ctx.currentTime;
        g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.05);
        [o1, o2, o3].forEach(function (o) { try { o.stop(t + 0.3); } catch (e) {} });
      }
    };
  }
  function voixBruit(type, f0, q) {
    var s = ctx.createBufferSource();
    s.buffer = bruit; s.loop = true;
    var f = filtre(type, f0, q), g = gain();
    g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(busMoteur);
    s.start();
    return {
      s: s, f: f, g: g,
      arreter: function () {
        var t = ctx.currentTime;
        g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.05);
        try { s.stop(t + 0.3); } catch (e) {}
      }
    };
  }
  function reglerMoteur(v, s, gaz, vol) {
    var t = ctx.currentTime, reg = regime(s);
    var fr = 46 + reg.r * 100 + reg.rapport * 3 + gaz * 6;
    v.o1.frequency.setTargetAtTime(fr, t, 0.04);
    v.o2.frequency.setTargetAtTime(fr * 1.007, t, 0.04);
    v.o3.frequency.setTargetAtTime(fr * 0.5, t, 0.04);
    v.f.frequency.setTargetAtTime(250 + reg.r * 1100 + gaz * 700, t, 0.05);
    v.g.gain.setTargetAtTime(vol * (0.10 + 0.07 * gaz + 0.05 * reg.r), t, 0.05);
  }
  function creerVoixCourse() {
    course.moi = voixMoteur();
    course.turbo = voixBruit('bandpass', 1200, 1.2);
    course.crisse = voixBruit('bandpass', 2600, 8);
    course.terre = voixBruit('lowpass', 260, 0.7);
  }
  function courseDebut() {
    courseFin();
    course = { moi: null, autres: {}, turbo: null, crisse: null, terre: null };
    if (pret()) creerVoixCourse();
  }
  function courseFin() {
    if (!course) return;
    if (course.moi) ['moi', 'turbo', 'crisse', 'terre'].forEach(function (k) { course[k].arreter(); });
    Object.keys(course.autres).forEach(function (id) { course.autres[id].arreter(); });
    course = null;
  }
  /* e : { s, vmax, gaz, turbo, frein, virage, horsPiste, silence, autres: [{id, s, dx, dy}] } */
  function majCourse(e) {
    if (!course || !pret()) return;
    if (!course.moi) creerVoixCourse();
    var t = ctx.currentTime, muet = !!e.silence, vit = Math.abs(e.s || 0);
    reglerMoteur(course.moi, muet ? 0 : vit, muet ? 0 : (e.gaz ? 1 : 0), muet ? 0 : 1);
    course.turbo.g.gain.setTargetAtTime(!muet && e.turbo ? 0.22 : 0, t, 0.08);
    course.turbo.f.frequency.setTargetAtTime(900 + vit * 1.4, t, 0.1);
    var crisse = 0;
    if (!muet && e.frein && vit > 300) crisse = Math.min(1, (vit - 300) / 600);
    if (!muet && e.virage) crisse = Math.max(crisse, e.virage);
    course.crisse.g.gain.setTargetAtTime(crisse * 0.08, t, 0.05);
    var terre = !muet && e.horsPiste ? Math.min(1, vit / 600) : 0;
    course.terre.g.gain.setTargetAtTime(terre * 0.35, t, 0.08);

    var vus = {};
    (e.autres || []).forEach(function (a) {
      vus[a.id] = true;
      var v = course.autres[a.id] || (course.autres[a.id] = voixMoteur());
      var d = Math.hypot(a.dx, a.dy);
      var vol = muet ? 0 : Math.max(0, 1 - d / 1600) * 0.55;
      reglerMoteur(v, Math.abs(a.s), Math.abs(a.s) > 50 ? 0.7 : 0, vol);
      if (v.pan) v.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, a.dx / 900)), t, 0.1);
    });
    Object.keys(course.autres).forEach(function (id) {
      if (!vus[id]) { course.autres[id].arreter(); delete course.autres[id]; }
    });
  }

  /* ---------- Son activé / coupé ---------- */
  function activer(on) {
    actif = !!on;
    try { localStorage.setItem('gloirecar:son', JSON.stringify(actif)); } catch (e) {}
    if (ctx) sortie.gain.setTargetAtTime(actif ? 1 : 0, ctx.currentTime, 0.05);
    ecouteurs.forEach(function (f) { f(actif); });
  }

  return {
    debloquer: debloquer,
    musique: regler_musique,
    bip: bip,
    choc: choc,
    ui: interface_,
    courseDebut: courseDebut,
    courseFin: courseFin,
    majCourse: majCourse,
    activer: activer,
    basculer: function () { activer(!actif); return actif; },
    estActif: function () { return actif; },
    surChangement: function (f) { ecouteurs.push(f); },
    // pour les tests automatiques
    _ctx: function () { return ctx; },
    _sortie: function () { return finale; }
  };
})();
