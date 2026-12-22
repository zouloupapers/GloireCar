/* GloireCar — réseau : salon en ligne pair-à-pair avec PeerJS.
   L'hôte crée le salon (son code = identifiant PeerJS). Les autres s'y connectent.
   Tous les messages passent par l'hôte, qui les redistribue. */
window.GC = window.GC || {};

GC.ALPHABET_CODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

GC.nouveauCode = function () {
  var c = '';
  var aleas = new Uint32Array(6);
  (window.crypto || window.msCrypto).getRandomValues(aleas);
  for (var i = 0; i < 6; i++) c += GC.ALPHABET_CODE[aleas[i] % GC.ALPHABET_CODE.length];
  return c;
};
GC.normaliserCode = function (texte) {
  return String(texte || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
};
GC.afficherCode = function (code) {
  return code ? code.slice(0, 3) + '-' + code.slice(3) : '···-···';
};
GC.idPeer = function (code) { return 'gloirecar-' + code.toLowerCase(); };

GC.Reseau = function (rappels) {
  this.rappels = rappels;     // { statut(etat, detail), message(msg, deQui), connexion(id), deconnexion(id) }
  this.peer = null;
  this.hote = false;
  this.code = null;
  this.monId = null;
  this.connexions = new Map(); // côté hôte : id -> DataConnection
  this.connHote = null;        // côté invité
  this.etat = 'hors-ligne';
};

GC.Reseau.prototype.options = function () {
  var opts = { debug: 0 };
  // Pour tester avec un serveur PeerJS local : ?serveur=localhost:9000
  var srv = new URLSearchParams(location.search).get('serveur');
  if (srv) {
    var morceaux = srv.split(':');
    opts.host = morceaux[0];
    opts.port = Number(morceaux[1] || 9000);
    opts.path = '/';
    opts.secure = location.protocol === 'https:' && morceaux[0] !== 'localhost';
  }
  return opts;
};

GC.Reseau.prototype.statut = function (etat, detail) {
  this.etat = etat;
  if (this.rappels.statut) this.rappels.statut(etat, detail);
};

GC.Reseau.prototype.fermer = function () {
  this.connexions.forEach(function (c) { try { c.close(); } catch (e) {} });
  this.connexions.clear();
  if (this.connHote) { try { this.connHote.close(); } catch (e) {} }
  this.connHote = null;
  if (this.peer) {
    var p = this.peer;
    this.peer = null;
    try { p.destroy(); } catch (e) {}
  }
  this.hote = false;
  this.code = null;
  this.monId = null;
};

/* ---------- Hôte ---------- */
GC.Reseau.prototype.creerSalon = function (essai) {
  var self = this;
  essai = essai || 0;
  this.fermer();
  if (typeof Peer === 'undefined') { this.statut('hors-ligne', 'bibliotheque'); return; }
  this.hote = true;
  this.code = GC.nouveauCode();
  this.statut('connexion');
  var peer = new Peer(GC.idPeer(this.code), this.options());
  this.peer = peer;
  this.monId = peer.id;

  peer.on('open', function (id) {
    if (self.peer !== peer) return;
    self.monId = id;
    self.statut('en-ligne');
  });
  peer.on('connection', function (conn) {
    if (self.peer !== peer) return;
    conn.on('open', function () {
      self.connexions.set(conn.peer, conn);
      if (self.rappels.connexion) self.rappels.connexion(conn.peer);
    });
    conn.on('data', function (msg) {
      if (self.rappels.message) self.rappels.message(msg, conn.peer);
    });
    var fin = function () {
      if (!self.connexions.has(conn.peer)) return;
      self.connexions.delete(conn.peer);
      if (self.rappels.deconnexion) self.rappels.deconnexion(conn.peer);
    };
    conn.on('close', fin);
    conn.on('error', fin);
  });
  peer.on('disconnected', function () {
    // perte du serveur de signalisation : les parties déjà connectées continuent
    if (self.peer === peer && !peer.destroyed) { try { peer.reconnect(); } catch (e) {} }
  });
  peer.on('error', function (err) {
    if (self.peer !== peer) return;
    if (err.type === 'unavailable-id' && essai < 4) { self.creerSalon(essai + 1); return; }
    if (err.type === 'peer-unavailable') return;
    self.statut('hors-ligne', err.type);
  });
};

GC.Reseau.prototype.envoyerA = function (id, msg) {
  var c = this.connexions.get(id);
  if (c && c.open) { try { c.send(msg); } catch (e) {} }
};

GC.Reseau.prototype.diffuser = function (msg, sauf) {
  this.connexions.forEach(function (c, id) {
    if (id !== sauf && c.open) { try { c.send(msg); } catch (e) {} }
  });
};

GC.Reseau.prototype.exclure = function (id) {
  var c = this.connexions.get(id);
  this.connexions.delete(id);
  if (c) setTimeout(function () { try { c.close(); } catch (e) {} }, 300);
};

/* ---------- Invité ---------- */
GC.Reseau.prototype.rejoindre = function (code) {
  var self = this;
  this.fermer();
  if (typeof Peer === 'undefined') { this.statut('hors-ligne', 'bibliotheque'); return; }
  this.hote = false;
  this.code = code;
  this.statut('connexion');
  var peer = new Peer(this.options());
  this.peer = peer;
  var delai = null;

  peer.on('open', function (id) {
    if (self.peer !== peer) return;
    self.monId = id;
    var conn = peer.connect(GC.idPeer(code), { serialization: 'json', reliable: true });
    self.connHote = conn;
    delai = setTimeout(function () {
      if (self.connHote === conn && !conn.open) self.statut('introuvable');
    }, 12000);
    conn.on('open', function () {
      clearTimeout(delai);
      self.statut('connecte');
    });
    conn.on('data', function (msg) {
      if (self.rappels.message) self.rappels.message(msg, conn.peer);
    });
    conn.on('close', function () {
      if (self.connHote === conn) { self.connHote = null; self.statut('hote-parti'); }
    });
  });
  peer.on('error', function (err) {
    if (self.peer !== peer) return;
    clearTimeout(delai);
    if (err.type === 'peer-unavailable') self.statut('introuvable');
    else self.statut('hors-ligne', err.type);
  });
};

GC.Reseau.prototype.envoyerHote = function (msg) {
  if (this.connHote && this.connHote.open) { try { this.connHote.send(msg); } catch (e) {} }
};
