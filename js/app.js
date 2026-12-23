/* GloireCar — enchaînement des écrans, salon et liaison réseau ↔ course */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var etat = {
    profil: { nom: '', pseudo: '' },
    pilote: 'kalia',
    reseau: null,
    joueurs: [],                                 // [{id, pseudo, nom, pilote}] dans l'ordre du salon
    reglages: { circuit: 'corniche', tours: 3 },
    phase: 'salon',
    codeHote: null,                              // code du salon dont on est membre
    codeAJoindre: null,
    course: null,
    derniereCourse: null,
    etatsCourse: {},                             // côté hôte : id -> dernier état reçu
    horsLigne: false,
    ecran: 'accueil',
    minuterieResultats: null
  };

  /* ---------- Outils ---------- */
  function lire(cle, defaut) {
    try { var v = localStorage.getItem('gloirecar:' + cle); return v == null ? defaut : JSON.parse(v); }
    catch (e) { return defaut; }
  }
  function ecrire(cle, valeur) {
    try { localStorage.setItem('gloirecar:' + cle, JSON.stringify(valeur)); } catch (e) {}
  }
  var minuterieToast = null;
  function toast(texte) {
    var el = $('toast');
    el.textContent = texte;
    el.classList.add('visible');
    clearTimeout(minuterieToast);
    minuterieToast = setTimeout(function () { el.classList.remove('visible'); }, 4200);
  }
  function copier(texte, confirmation) {
    function secours() {
      var zone = document.createElement('textarea');
      zone.value = texte; document.body.appendChild(zone); zone.select();
      try { document.execCommand('copy'); toast(confirmation); } catch (e) { toast(texte); }
      zone.remove();
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(texte).then(function () { toast(confirmation); }, secours);
    } else secours();
  }
  function casque(couleur, taille) {
    return '<svg width="' + taille + '" height="' + taille + '" viewBox="0 0 64 64" aria-hidden="true">' +
      '<path d="M10 40 C10 20 22 9 36 9 C50 9 58 21 58 35 V44 C58 48 55 51 51 51 H16 C12.5 51 10 48.5 10 45 Z" fill="' + couleur + '"/>' +
      '<path d="M31 23 H57 V36 H36 C33 36 30 33 30 30 V24 C30 23.4 30.4 23 31 23 Z" fill="#0D1017"/>' +
      '<path d="M37 27 H52" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M14 31 C16 21 24 14 34 13" fill="none" stroke="#0D1017" stroke-opacity="0.25" stroke-width="4" stroke-linecap="round"/>' +
      '<rect x="15" y="53" width="34" height="5" rx="2.5" fill="#2E3746"/></svg>';
  }
  function voitureVueDessus(couleur) {
    return '<svg width="190" height="84" viewBox="-60 -30 120 60" aria-hidden="true">' +
      '<path d="M-56 22 H-20 M-50 -22 H-28" stroke="#2E3746" stroke-width="3" stroke-linecap="round"/>' +
      '<g transform="rotate(90) scale(1.6)">' +
      '<rect x="-17" y="-17" width="5" height="10" rx="2" fill="#000"/><rect x="12" y="-17" width="5" height="10" rx="2" fill="#000"/>' +
      '<rect x="-17" y="8" width="5" height="11" rx="2" fill="#000"/><rect x="12" y="8" width="5" height="11" rx="2" fill="#000"/>' +
      '<rect x="-14" y="-24" width="28" height="48" rx="10" fill="' + couleur + '"/>' +
      '<rect x="-10" y="-11" width="20" height="11" rx="3" fill="#0D1017" fill-opacity="0.85"/>' +
      '<rect x="-9" y="9" width="18" height="7" rx="2" fill="#0D1017" fill-opacity="0.6"/>' +
      '<rect x="-2" y="-24" width="4" height="13" fill="#0D1017" fill-opacity="0.3"/></g></svg>';
  }
  var esc = GC.echapper;
  function virgule(n, dec) { return n.toFixed(dec).replace('.', ','); }

  /* ---------- Écrans ---------- */
  function afficher(nom) {
    ['accueil', 'perso', 'salon', 'course', 'resultats'].forEach(function (n) {
      $('ecran-' + n).hidden = n !== nom;
    });
    etat.ecran = nom;
    GC.Son.musique(nom === 'salon');
    if (nom !== 'resultats') { clearInterval(etat.minuterieResultats); etat.minuterieResultats = null; }
    window.scrollTo(0, 0);
    var titre = $('ecran-' + nom).querySelector('h1');
    if (titre && nom !== 'course') { titre.setAttribute('tabindex', '-1'); titre.focus({ preventScroll: true }); }
  }

  /* ---------- 1 · Accueil ---------- */
  function initAccueil() {
    var profil = lire('profil', null);
    if (profil) { $('nom').value = profil.nom || ''; $('pseudo').value = profil.pseudo || ''; }
    etat.pilote = lire('pilote', 'kalia');
    var code = GC.normaliserCode(new URLSearchParams(location.search).get('salon'));
    if (code.length === 6) {
      etat.codeAJoindre = code;
      $('invitation').hidden = false;
      $('invitation').textContent = 'Tu es invité dans le salon ' + GC.afficherCode(code) + '. Entre ton nom et ton pseudo pour le rejoindre.';
    }
    $('form-profil').addEventListener('submit', function (e) {
      e.preventDefault();
      var nom = $('nom').value.trim(), pseudo = $('pseudo').value.trim();
      var erreur = '';
      $('nom').removeAttribute('aria-invalid'); $('pseudo').removeAttribute('aria-invalid');
      if (nom.length < 2) { erreur = 'Entre ton nom (au moins 2 lettres).'; $('nom').setAttribute('aria-invalid', 'true'); }
      else if (!/^[\p{L}\p{N}_\-.]{3,12}$/u.test(pseudo)) {
        erreur = 'Ton pseudo doit faire 3 à 12 caractères : lettres, chiffres, _ - ou . (sans espace).';
        $('pseudo').setAttribute('aria-invalid', 'true');
      }
      $('erreur-profil').textContent = erreur;
      if (erreur) return;
      etat.profil = { nom: nom, pseudo: pseudo };
      ecrire('profil', etat.profil);
      allerAuPerso();
    });
  }

  /* ---------- 2 · Personnage ---------- */
  function allerAuPerso() {
    Array.prototype.forEach.call(document.querySelectorAll('.pseudo-courant'), function (el) { el.textContent = etat.profil.pseudo; });
    rendrePilotes();
    afficher('perso');
  }

  function rendrePilotes() {
    var grille = $('grille-pilotes');
    grille.innerHTML = GC.PILOTES.map(function (p) {
      var choisi = p.id === etat.pilote;
      return '<button type="button" class="carte-pilote" role="radio" aria-checked="' + choisi + '" data-id="' + p.id + '"' +
        ' style="border-color:' + (choisi ? p.couleur : '') + '">' +
        casque(p.couleur, 88) +
        '<span><span class="nom">' + esc(p.nom) + '</span><span class="role">' + esc(p.role) + '</span></span>' +
        '<span class="coche" style="background:' + p.couleur + '"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0D1017" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg></span>' +
        '</button>';
    }).join('');
    var p = GC.pilote(etat.pilote);
    $('detail-casque').innerHTML = casque(p.couleur, 96);
    $('detail-voiture').innerHTML = voitureVueDessus(p.couleur);
    $('detail-nom').textContent = p.nom;
    $('detail-voiture-nom').textContent = 'Voiture : ' + p.voiture;
    $('detail-desc').textContent = p.desc;
    var stats = [['Vitesse', p.v], ['Accélération', p.a], ['Maniabilité', p.m]];
    $('detail-stats').innerHTML = stats.map(function (s) {
      var segs = '';
      for (var i = 0; i < 5; i++) segs += '<span style="' + (i < s[1] ? 'background:' + p.couleur : '') + '"></span>';
      return '<div class="stat"><span class="lib">' + s[0] + '</span><div class="segs" role="img" aria-label="' + s[0] + ' ' + s[1] + ' sur 5">' + segs + '</div></div>';
    }).join('');
  }

  function initPerso() {
    $('grille-pilotes').addEventListener('click', function (e) {
      var carte = e.target.closest('.carte-pilote');
      if (!carte) return;
      etat.pilote = carte.dataset.id;
      GC.Son.ui('clic');
      ecrire('pilote', etat.pilote);
      rendrePilotes();
      var nouvelle = document.querySelector('.carte-pilote[data-id="' + etat.pilote + '"]');
      if (nouvelle) nouvelle.focus();
    });
    $('btn-vers-salon').addEventListener('click', allerAuSalon);
    $('retour-perso').addEventListener('click', allerAuPerso);
  }

  /* ---------- 3 · Salon ---------- */
  function moiJoueur() {
    return { id: monId(), pseudo: etat.profil.pseudo, nom: etat.profil.nom, pilote: etat.pilote };
  }
  function monId() { return (etat.reseau && etat.reseau.monId && !etat.horsLigne) ? etat.reseau.monId : 'moi'; }
  function suisHote() { return !etat.reseau || etat.reseau.hote || etat.horsLigne; }
  function connecte() {
    var r = etat.reseau;
    return !!r && !etat.horsLigne && (r.etat === 'en-ligne' || r.etat === 'connecte');
  }

  function allerAuSalon() {
    if (!etat.reseau) etat.reseau = new GC.Reseau({
      statut: surStatut, message: surMessage, connexion: function () {}, deconnexion: surDeconnexion
    });
    if (connecte()) {
      // déjà dans un salon : on met juste à jour son pilote
      if (etat.reseau.hote) {
        var moi = etat.joueurs.find(function (j) { return j.id === monId(); });
        if (moi) moi.pilote = etat.pilote;
        diffuserSalon();
      } else etat.reseau.envoyerHote({ t: 'pilote', pilote: etat.pilote });
    } else if (etat.codeAJoindre) {
      var c = etat.codeAJoindre; etat.codeAJoindre = null;
      etat.reseau.rejoindre(c);
    } else {
      etat.reseau.creerSalon();
    }
    afficher('salon');
    rendreSalon();
  }

  function surStatut(statut, detail) {
    var r = etat.reseau;
    if (statut === 'connexion') {
      etat.horsLigne = false;
      etat.joueurs = [];
    } else if (statut === 'en-ligne') {
      etat.horsLigne = false;
      etat.codeHote = r.code;
      etat.phase = 'salon';
      etat.joueurs = [moiJoueur()];
    } else if (statut === 'connecte') {
      etat.horsLigne = false;
      etat.codeHote = r.code;
      r.envoyerHote({ t: 'bonjour', joueur: { pseudo: etat.profil.pseudo, nom: etat.profil.nom, pilote: etat.pilote } });
    } else if (statut === 'hors-ligne') {
      etat.horsLigne = true;
      etat.codeHote = null;
      etat.joueurs = [moiJoueur()];
      if (etat.ecran === 'salon') toast("Impossible de joindre le serveur en ligne. Tu peux t'entraîner seul en attendant.");
    } else if (statut === 'introuvable') {
      toast('Salon introuvable. Vérifie le code avec ton ami (il doit garder le jeu ouvert).');
      r.creerSalon();
      return;
    } else if (statut === 'hote-parti') {
      toast("L'hôte a quitté le salon. Un nouveau salon a été créé pour toi.");
      arreterCourse();
      r.creerSalon();
      if (etat.ecran === 'course' || etat.ecran === 'resultats') afficher('salon');
      return;
    }
    rendreSalon();
  }

  function surMessage(msg, deQui) {
    if (!msg || typeof msg !== 'object') return;
    var r = etat.reseau;
    if (r.hote) {
      // messages reçus par l'hôte
      if (msg.t === 'bonjour') {
        var j = msg.joueur || {};
        if (etat.phase === 'course') { r.envoyerA(deQui, { t: 'refus', raison: 'course' }); r.exclure(deQui); return; }
        if (etat.joueurs.length >= GC.MAX_JOUEURS) { r.envoyerA(deQui, { t: 'refus', raison: 'complet' }); r.exclure(deQui); return; }
        etat.joueurs = etat.joueurs.filter(function (x) { return x.id !== deQui; });
        etat.joueurs.push({
          id: deQui, pseudo: String(j.pseudo || 'Pilote').slice(0, 12), nom: String(j.nom || '').slice(0, 40),
          pilote: GC.pilote(j.pilote).id
        });
        diffuserSalon();
        GC.Son.ui('rejoint');
        toast(String(j.pseudo || 'Un pilote').slice(0, 12) + ' a rejoint le salon.');
      } else if (msg.t === 'pilote') {
        var jo = etat.joueurs.find(function (x) { return x.id === deQui; });
        if (jo) { jo.pilote = GC.pilote(msg.pilote).id; diffuserSalon(); }
      } else if (msg.t === 'etat' && msg.e) {
        etat.etatsCourse[deQui] = msg.e;
      }
      return;
    }
    // messages reçus par un invité
    if (msg.t === 'salon') {
      var avant = etat.joueurs.length;
      etat.joueurs = msg.joueurs || [];
      if (avant && etat.joueurs.length > avant) GC.Son.ui('rejoint');
      else if (etat.joueurs.length < avant) GC.Son.ui('parti');
      etat.reglages = msg.reglages || etat.reglages;
      etat.phase = msg.phase || 'salon';
      if (msg.retour && (etat.ecran === 'course' || etat.ecran === 'resultats')) {
        arreterCourse();
        afficher('salon');
        toast("L'hôte a ouvert le salon pour une nouvelle course.");
      }
      rendreSalon();
    } else if (msg.t === 'depart') {
      demarrerCourse(msg);
    } else if (msg.t === 'etats' && etat.course) {
      etat.course.majEtats(msg.e || {});
    } else if (msg.t === 'parti' && etat.course) {
      etat.course.retirer(msg.id);
    } else if (msg.t === 'refus') {
      toast(msg.raison === 'complet' ? 'Ce salon est déjà complet (3 pilotes).' : 'Une course est en cours dans ce salon. Réessaie dans un moment.');
      r.creerSalon();
    }
  }

  function surDeconnexion(id) {
    var j = etat.joueurs.find(function (x) { return x.id === id; });
    etat.joueurs = etat.joueurs.filter(function (x) { return x.id !== id; });
    delete etat.etatsCourse[id];
    if (etat.course) etat.course.retirer(id);
    etat.reseau.diffuser({ t: 'parti', id: id });
    diffuserSalon();
    if (j) { GC.Son.ui('parti'); toast(j.pseudo + ' a quitté le salon.'); }
  }

  function diffuserSalon(retour) {
    if (etat.reseau && etat.reseau.hote && !etat.horsLigne) {
      etat.reseau.diffuser({
        t: 'salon', joueurs: etat.joueurs, reglages: etat.reglages, phase: etat.phase,
        code: etat.reseau.code, retour: !!retour
      });
    }
    rendreSalon();
  }

  function rendreSalon() {
    var r = etat.reseau;
    var hote = suisHote();
    var statut = $('statut-reseau'), txt = $('statut-texte');
    statut.className = 'statut-reseau';
    var code = etat.horsLigne ? null : (r && r.code);
    if (!r || r.etat === 'connexion') {
      txt.textContent = (r && !r.hote && r.code) ? 'Connexion au salon ' + GC.afficherCode(r.code) + '…' : 'Connexion…';
    } else if (etat.horsLigne) {
      statut.classList.add('hors-ligne'); txt.textContent = 'Hors ligne · entraînement solo';
    } else {
      statut.classList.add('en-ligne'); txt.textContent = r.hote ? 'En ligne · tu es l’hôte' : 'En ligne · connecté au salon';
    }
    $('code-salon').textContent = GC.afficherCode(code && (r.etat !== 'connexion' || !r.hote) ? code : null);
    $('btn-copier-code').disabled = !connecte();
    $('btn-copier-lien').disabled = !connecte();
    $('btn-copier-code').hidden = $('btn-copier-lien').hidden = etat.horsLigne;
    $('btn-reessayer').hidden = !etat.horsLigne;
    $('salon-sous-titre').textContent = etat.horsLigne
      ? "Le jeu n'arrive pas à se connecter au serveur en ligne. Vérifie ta connexion internet, puis réessaie."
      : (hote ? 'Envoie le code à tes amis. La course démarre quand tu la lances : à 3 c’est mieux !'
              : 'Tu es dans le salon de ton ami. La course démarrera quand l’hôte la lancera.');

    // places
    var html = '';
    var joueurs = etat.joueurs.length ? etat.joueurs : (r && r.etat === 'connexion' ? [] : [moiJoueur()]);
    for (var k = 0; k < GC.MAX_JOUEURS; k++) {
      var j = joueurs[k];
      if (j) {
        var p = GC.pilote(j.pilote);
        var estMoi = j.id === monId();
        html += '<div class="place" style="border-color:' + p.couleur + '">' +
          '<span class="etiquette">PILOTE ' + (k + 1) + (k === 0 ? ' · HÔTE' : '') + '</span>' +
          casque(p.couleur, 78) +
          '<span><span class="pseudo">' + esc(j.pseudo) + (estMoi ? ' <span style="font-weight:500;color:#FFB880">(toi)</span>' : '') + '</span><br>' +
          '<span class="perso">' + esc(p.nom) + ' · ' + esc(p.voiture) + '</span></span>' +
          '<span class="pret"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#45D483" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>Prêt</span>' +
          '</div>';
      } else {
        html += '<div class="place vide">' +
          '<span class="etiquette">PILOTE ' + (k + 1) + '</span>' +
          '<span class="plus"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#9AA4B5" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span>' +
          '<span class="attente">En attente du ' + (k + 1) + 'e pilote…</span>' +
          '<span class="partage">' + (code ? 'Partage le code ' + GC.afficherCode(code) : 'Le code apparaîtra une fois en ligne') + '</span>' +
          '</div>';
      }
    }
    $('places').innerHTML = html;

    // réglages
    var peutRegler = hote;
    $('reglages-note').textContent = peutRegler ? 'Tu choisis (hôte)' : "Choisis par l'hôte";
    $('liste-circuits').innerHTML = GC.CIRCUITS.map(function (c) {
      var on = c.id === etat.reglages.circuit;
      return '<button type="button" class="choix-circuit" role="radio" aria-checked="' + on + '" data-id="' + c.id + '"' + (peutRegler ? '' : ' disabled') + '>' +
        '<svg width="36" height="28" viewBox="0 0 36 28" aria-hidden="true"><path d="' + c.icone + '" fill="none" stroke="' + (on ? '#FF7A1A' : '#9AA4B5') + '" stroke-width="3" stroke-linejoin="round"/></svg>' +
        '<span class="txt"><strong>' + esc(c.nom) + '</strong><span>' + esc(c.desc) + '</span></span></button>';
    }).join('');
    $('choix-tours').innerHTML = [1, 3, 5].map(function (n) {
      var on = n === etat.reglages.tours;
      return '<button type="button" role="radio" aria-checked="' + on + '" data-tours="' + n + '"' + (peutRegler ? '' : ' disabled') + '>' + n + '</button>';
    }).join('');

    // lancement
    var btn = $('btn-lancer'), info = $('info-lancer');
    var n = joueurs.length;
    info.classList.toggle('complet', n >= GC.MAX_JOUEURS);
    if (hote) {
      var pret = etat.horsLigne || (r && r.etat === 'en-ligne');
      btn.disabled = !pret;
      $('btn-lancer-texte').textContent = 'LANCER LA COURSE';
      info.textContent = etat.horsLigne ? 'Course en solo pour t’entraîner'
        : (n >= GC.MAX_JOUEURS ? n + ' / 3 pilotes prêts'
          : n + ' / 3 pilotes prêts · tu peux lancer maintenant ou attendre tes amis');
    } else {
      btn.disabled = true;
      $('btn-lancer-texte').textContent = 'EN ATTENTE DE L’HÔTE';
      info.textContent = n + ' / 3 pilotes dans le salon';
    }
  }

  function initSalon() {
    $('btn-copier-code').addEventListener('click', function () {
      if (etat.reseau && etat.reseau.code) copier(GC.afficherCode(etat.reseau.code), 'Code copié : envoie-le à tes amis.');
    });
    $('btn-copier-lien').addEventListener('click', function () {
      if (!etat.reseau || !etat.reseau.code) return;
      var lien = location.origin + location.pathname + '?salon=' + etat.reseau.code;
      copier(lien, 'Lien copié : tes amis n’ont qu’à l’ouvrir.');
    });
    $('btn-reessayer').addEventListener('click', function () {
      etat.horsLigne = false;
      etat.reseau.creerSalon();
      rendreSalon();
    });
    $('form-rejoindre').addEventListener('submit', function (e) {
      e.preventDefault();
      var code = GC.normaliserCode($('code-ami').value);
      if (code.length !== 6) { toast('Le code fait 6 caractères, par exemple K7Q-29F.'); return; }
      if (etat.reseau && etat.reseau.code === code) { toast('C’est déjà ton salon.'); return; }
      $('code-ami').value = '';
      etat.horsLigne = false;
      etat.reseau.rejoindre(code);
      rendreSalon();
    });
    $('liste-circuits').addEventListener('click', function (e) {
      var b = e.target.closest('.choix-circuit');
      if (!b || b.disabled) return;
      etat.reglages.circuit = b.dataset.id;
      GC.Son.ui('clic');
      diffuserSalon();
    });
    $('choix-tours').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-tours]');
      if (!b || b.disabled) return;
      etat.reglages.tours = Number(b.dataset.tours);
      GC.Son.ui('clic');
      diffuserSalon();
    });
    $('btn-lancer').addEventListener('click', function () {
      if (!suisHote()) return;
      var joueurs = etat.horsLigne ? [moiJoueur()] : etat.joueurs.slice();
      if (!joueurs.length) joueurs = [moiJoueur()];
      var depart = { t: 'depart', circuit: etat.reglages.circuit, tours: etat.reglages.tours, joueurs: joueurs };
      etat.phase = 'course';
      etat.etatsCourse = {};
      if (!etat.horsLigne) etat.reseau.diffuser(depart);
      demarrerCourse(depart);
    });
  }

  /* ---------- 4 · Course ---------- */
  function hud() {
    return {
      position: $('hud-position'), positionSur: $('hud-position-sur'), tour: $('hud-tour'), temps: $('hud-temps'),
      meilleur: $('hud-meilleur'), vitesse: $('hud-vitesse'), turboBarre: $('hud-turbo-barre'), turboLabel: $('hud-turbo-label'),
      classement: $('classement'), minicarte: $('minicarte'), miniParcouru: $('mini-parcouru'), miniBarre: $('mini-barre'),
      message: $('message-course'), decompte: $('decompte')
    };
  }

  function arreterCourse() {
    if (etat.course) { etat.course.detruire(); etat.course = null; }
    $('menu-pause').hidden = true;
  }

  function demarrerCourse(depart) {
    arreterCourse();
    etat.phase = 'course';
    etat.reglages = { circuit: depart.circuit, tours: depart.tours };
    var c = GC.circuit(depart.circuit);
    $('mini-nom').textContent = 'CIRCUIT ' + c.nom.toUpperCase();
    $('mini-km').textContent = virgule(c.km, 1) + ' km';
    $('mini-tour-label').textContent = 'Tour en cours · parcouru';
    afficher('course');
    var id = monId();
    var joueurs = depart.joueurs.filter(function (j) { return j && j.id; });
    if (!joueurs.some(function (j) { return j.id === id; })) return; // course sans nous
    var solo = joueurs.length === 1;
    $('menu-note').textContent = solo ? 'La course est en pause.' : 'La course continue pour les autres pendant que ce menu est ouvert.';
    var hote = suisHote();
    etat.course = new GC.Course({
      canvas: $('canvas-course'), hud: hud(), circuit: depart.circuit, tours: depart.tours,
      joueurs: joueurs, monId: id, solo: solo,
      tic: function (e) {
        if (etat.horsLigne || !etat.reseau) return;
        if (hote) {
          etat.etatsCourse[id] = e;
          etat.reseau.diffuser({ t: 'etats', e: etat.etatsCourse });
          if (etat.course) etat.course.majEtats(etat.etatsCourse);
        } else etat.reseau.envoyerHote({ t: 'etat', e: e });
      },
      surFin: afficherResultats,
      surMenu: function (ouvert) {
        $('menu-pause').hidden = !ouvert;
        if (ouvert) $('btn-reprendre').focus();
      }
    });
    etat.derniereCourse = { circuit: depart.circuit, tours: depart.tours };
  }

  function initCourse() {
    $('btn-pause').addEventListener('click', function () { if (etat.course) etat.course.basculerMenu(true); });
    $('btn-reprendre').addEventListener('click', function () { if (etat.course) etat.course.basculerMenu(false); $('btn-pause').blur(); });
    $('btn-quitter-course').addEventListener('click', quitterPartie);
  }

  /* ---------- 5 · Résultats ---------- */
  function afficherResultats() {
    afficher('resultats');
    rendreResultats();
    clearInterval(etat.minuterieResultats);
    etat.minuterieResultats = setInterval(rendreResultats, 600);
  }

  function rendreResultats() {
    var course = etat.course;
    if (!course) return;
    var liste = course.resultats();
    var c = GC.circuit(etat.derniereCourse.circuit), tours = etat.derniereCourse.tours;
    $('res-surtitre').textContent = 'COURSE TERMINÉE · ' + c.nom.toUpperCase() + ' · ' + tours + (tours > 1 ? ' TOURS' : ' TOUR') + ' · ' + virgule(c.km * tours, 1) + ' KM';
    var finis = liste.filter(function (v) { return v.fini; });
    var titre;
    if (liste.length === 1) titre = 'Arrivée ! Ton temps : ' + GC.formatTemps(finis[0] ? finis[0].tf : null, true);
    else if (finis.length >= 2) titre = 'Arrivée ! ' + finis[0].pseudo + ' gagne de ' + virgule(finis[1].tf - finis[0].tf, 2) + ' s';
    else if (finis.length === 1) titre = 'Arrivée ! ' + finis[0].pseudo + ' passe la ligne en premier';
    else titre = 'Course terminée';
    $('res-titre').textContent = titre;

    // podium : 2e, 1er, 3e
    var ordre = [1, 0, 2], hauteurs = [210, 150, 110];
    $('podium').innerHTML = ordre.map(function (k) {
      var v = liste[k];
      if (!v) return '';
      var h = k === 0 ? hauteurs[0] : (k === 1 ? hauteurs[1] : hauteurs[2]);
      var taille = k === 0 ? 84 : (k === 1 ? 72 : 64);
      return '<div class="marche' + (k === 0 ? ' p1' : '') + '">' +
        (k === 0 ? '<svg width="28" height="28" viewBox="0 0 24 24" fill="#F5D33D" aria-hidden="true"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>' : '') +
        casque(v.pilote.couleur, taille) +
        '<span class="pseudo">' + esc(v.pseudo) + '</span>' +
        '<div class="bloc" style="height:' + h + 'px"><span>' + (v.fini || v.parti ? k + 1 : '…') + '</span></div></div>';
    }).join('');

    // bandeau personnel
    var moi = liste.find(function (v) { return v.moi; });
    var rang = liste.indexOf(moi) + 1;
    var gagnant = finis[0];
    var phrase;
    if (!moi.fini) phrase = 'Course en cours…';
    else if (rang === 1) phrase = liste.length > 1 ? 'Victoire ! Meilleur tour en ' + GC.formatTemps(moi.best, true) + '.' : 'Meilleur tour en ' + GC.formatTemps(moi.best, true) + '.';
    else phrase = 'Tu finis à ' + virgule(moi.tf - gagnant.tf, 2) + ' s de la victoire, avec un meilleur tour en ' + GC.formatTemps(moi.best, true) + '.';
    $('res-perso').innerHTML = '<span class="rang">' + rang + (rang === 1 ? 'er' : 'e') + '</span>' +
      '<span><strong>' + (rang === 1 && liste.length > 1 ? 'Bravo, ' : 'Bien joué, ') + esc(moi.pseudo) + ' !</strong><span class="txt">' + esc(phrase) + '</span></span>';

    // tableau
    var record = Math.min.apply(null, liste.map(function (v) { return v.best == null ? Infinity : v.best; }));
    $('res-table').innerHTML = liste.map(function (v, k) {
      var temps = v.fini ? GC.formatTemps(v.tf, true)
        : (v.parti ? '<span class="attente">Abandon</span>' : '<span class="attente">En course · tour ' + Math.min(tours, v.toursFaits + 1) + '/' + tours + '</span>');
      var best = v.best == null ? '<span class="attente">—</span>' : GC.formatTemps(v.best, true);
      return '<tr class="' + (k === 0 ? 'premier' : '') + '"><td class="pos">' + (k + 1) + '</td>' +
        '<th scope="row"><span class="qui"><span class="pastille" style="background:' + v.pilote.couleur + '"></span>' + esc(v.pseudo) +
        (v.moi ? ' <span class="toi">(toi)</span>' : '') + '</span></th>' +
        '<td class="perso">' + esc(v.pilote.nom) + '</td>' +
        '<td class="chrono">' + temps + '</td>' +
        '<td class="chrono' + (v.best != null && v.best === record && liste.length > 1 ? ' record' : '') + '">' + best + '</td></tr>';
    }).join('');

    $('btn-revanche').disabled = false;
  }

  function retourAuSalon(versPerso) {
    arreterCourse();
    if (suisHote()) {
      etat.phase = 'salon';
      etat.etatsCourse = {};
      diffuserSalon(true);
    }
    if (versPerso) allerAuPerso(); else { afficher('salon'); rendreSalon(); }
  }

  function quitterPartie() {
    arreterCourse();
    if (etat.reseau) etat.reseau.fermer();
    etat.reseau = null;
    etat.joueurs = [];
    etat.horsLigne = false;
    etat.phase = 'salon';
    afficher('accueil');
  }

  function initResultats() {
    $('btn-revanche').addEventListener('click', function () { retourAuSalon(false); });
    $('btn-changer').addEventListener('click', function () { retourAuSalon(true); });
    $('btn-quitter').addEventListener('click', quitterPartie);
  }

  /* ---------- Son ---------- */
  function majBoutonsSon() {
    var on = GC.Son.estActif();
    ['btn-son', 'btn-son-menu'].forEach(function (id) {
      var b = $(id);
      if (!b) return;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('coupe', !on);
      b.querySelector('.txt-son').textContent = on ? 'Son activé' : 'Son coupé';
    });
  }
  function initSon() {
    // les navigateurs n'autorisent le son qu'après un premier clic ou une touche
    document.addEventListener('pointerdown', GC.Son.debloquer, true);
    document.addEventListener('keydown', GC.Son.debloquer, true);
    ['btn-son', 'btn-son-menu'].forEach(function (id) {
      $(id).addEventListener('click', function () { GC.Son.basculer(); });
    });
    GC.Son.surChangement(majBoutonsSon);
    majBoutonsSon();
  }

  /* ---------- Démarrage ---------- */
  initSon();
  initAccueil();
  initPerso();
  initSalon();
  initCourse();
  initResultats();
  window.addEventListener('beforeunload', function () { if (etat.reseau) etat.reseau.fermer(); });
  // accès pour les tests automatiques
  window.GC._etat = etat;
})();
