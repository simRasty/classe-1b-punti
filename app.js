"use strict";
/* Classe 1B - Punti
   App statica per GitHub Pages.
   - Senza configurazione Firebase: modalità demo locale (localStorage).
   - Con Firebase configurato in config.js: Auth + Firestore, tempo reale.
   Nessuna password viene salvata in chiaro da questa app:
   in demo si salva solo un hash con salt; online le gestisce Firebase Auth. */

const ADMIN_SLUG = "simone.rusticali";
const DEMO_KEY = "classe1b_demo_v1";
const SESSION_KEY = "classe1b_session_v1";
const SOUND_KEY = "classe1b_sound_v1";
const ONLINE_WINDOW_MS = 45000;

function slugifyName(firstName, lastName) {
  const clean = (s) => String(s || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().trim().replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "");
  return clean(firstName) + "." + clean(lastName);
}
function fullName(u) { return u ? (u.firstName + " " + u.lastName).trim() : ""; }
function initials(u) {
  if (!u) return "?";
  return ((u.firstName || "?")[0] + (u.lastName || "")[0] || "").toUpperCase();
}
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function fmtPoints(n) { return (n > 0 ? "+" : "") + n; }
function fmtDate(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  return d.toLocaleDateString("it-IT", { day: "numeric", month: "short" }) +
    " " + d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
}
function uid() {
  return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}
function isAdminUser(u) { return !!(u && u.isAdmin && u.status === "approved"); }
function isRepUser(u) { return !!(u && u.status === "approved" && (u.isAdmin || u.isClassRep)); }
function canApproveUser(actor, target) {
  if (!actor || !target || target.status !== "pending") return false;
  if (target.role === "teacher") return isAdminUser(actor);
  return isRepUser(actor);
}
function validateRulePoints(points) {
  return Number.isInteger(points) && points !== 0 && points >= -15 && points <= 15;
}
function computePoints(users, actions) {
  const map = {};
  (users || []).forEach((u) => { map[u.id] = 0; });
  (actions || []).forEach((a) => {
    if (a.status === "approved" && map[a.targetId] !== undefined) map[a.targetId] += a.points;
  });
  return map;
}
function groupPoints(group, pointsMap) {
  return (group.memberIds || []).reduce((sum, id) => sum + (pointsMap[id] || 0), 0);
}
function rankGroups(groups, pointsMap) {
  return (groups || []).map((g) => ({ group: g, points: groupPoints(g, pointsMap) }))
    .sort((a, b) => b.points - a.points || a.group.name.localeCompare(b.group.name, "it"));
}
function rankStudents(users, pointsMap) {
  return (users || []).filter((u) => u.role === "student" && u.status === "approved")
    .map((u) => ({ user: u, points: pointsMap[u.id] || 0 }))
    .sort((a, b) => b.points - a.points || fullName(a.user).localeCompare(fullName(b.user), "it"));
}
function groupOfUser(groups, userId) {
  return (groups || []).find((g) => (g.memberIds || []).includes(userId)) || null;
}
function notificationRelevant(n, me) {
  if (!me || n.createdBy === me.id) return false;
  if (n.audience === "all") return me.status === "approved";
  if (n.audience === "reps") return isRepUser(me);
  if (n.audience === "admin") return isAdminUser(me);
  if (n.audience === "user") return n.toUserId === me.id;
  return false;
}
async function hashPassword(password, salt) {
  const text = salt + "::" + password;
  if (typeof crypto !== "undefined" && crypto.subtle && crypto.subtle.digest) {
    const data = new TextEncoder().encode(text);
    const buf = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  // Ripiego solo per la demo in contesti senza crypto.subtle
  // (su GitHub Pages, in HTTPS, crypto.subtle e' sempre disponibile).
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let round = 0; round < 5000; round++) {
    for (let i = 0; i < text.length; i++) {
      h1 = Math.imul(h1 ^ text.charCodeAt(i), 0x01000193) >>> 0;
      h2 = Math.imul(h2 + text.charCodeAt(i) + round, 0x85ebca6b) >>> 0;
    }
  }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
}
function makeSalt() {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return Array.from(arr).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* ---------------- Suoni (WebAudio) ---------------- */
const Sound = {
  ctx: null,
  enabled: true,
  ensure() {
    if (!this.ctx && typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext)) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  },
  tone(freq, start, dur, type, gain) {
    const ctx = this.ensure();
    if (!ctx || !this.enabled) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
    g.gain.setValueAtTime(0.0001, ctx.currentTime + start);
    g.gain.exponentialRampToValueAtTime(gain || 0.08, ctx.currentTime + start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(ctx.currentTime + start);
    osc.stop(ctx.currentTime + start + dur + 0.05);
  },
  click() { this.tone(620, 0, 0.09, "triangle", 0.045); },
  success() { this.tone(660, 0, 0.14, "sine", 0.07); this.tone(880, 0.09, 0.18, "sine", 0.07); this.tone(1320, 0.18, 0.22, "sine", 0.05); },
  notify() { this.tone(1046, 0, 0.16, "sine", 0.07); this.tone(1568, 0.12, 0.24, "sine", 0.055); },
  error() { this.tone(220, 0, 0.2, "sine", 0.06); this.tone(185, 0.12, 0.26, "sine", 0.06); }
};

/* ---------------- Livello dati: DEMO locale ---------------- */
function emptyDemoData() {
  const now = Date.now();
  return {
    users: [],
    rules: [
      { id: "regola-aiuto", title: "Aiutare un compagno in un esercizio", points: 2, createdBy: "sistema", createdByName: "Regolamento iniziale", createdAt: now },
      { id: "regola-partecipare", title: "Partecipare bene alla lezione", points: 1, createdBy: "sistema", createdByName: "Regolamento iniziale", createdAt: now },
      { id: "regola-rutto", title: "Rutto in classe", points: -1, createdBy: "sistema", createdByName: "Regolamento iniziale", createdAt: now },
      { id: "regola-disturbare", title: "Disturbare la lezione", points: -2, createdBy: "sistema", createdByName: "Regolamento iniziale", createdAt: now }
    ],
    actions: [],
    groups: [],
    notifications: []
  };
}

class LocalStore {
  constructor(storage) {
    this.mode = "demo";
    this.storage = storage;
    this.listeners = [];
    this.data = this.load();
    this.sessionUserId = storage.getItem(SESSION_KEY) || null;
    if (typeof window !== "undefined" && window.addEventListener) {
      window.addEventListener("storage", (e) => {
        if (e.key === DEMO_KEY || e.key === SESSION_KEY) {
          this.data = this.load();
          this.sessionUserId = this.storage.getItem(SESSION_KEY) || null;
          this.emit();
        }
      });
    }
  }
  load() {
    try {
      const raw = this.storage.getItem(DEMO_KEY);
      if (!raw) return emptyDemoData();
      const parsed = JSON.parse(raw);
      const base = emptyDemoData();
      return {
        users: parsed.users || [],
        rules: parsed.rules || base.rules,
        actions: parsed.actions || [],
        groups: parsed.groups || [],
        notifications: parsed.notifications || []
      };
    } catch (e) { return emptyDemoData(); }
  }
  save() { this.storage.setItem(DEMO_KEY, JSON.stringify(this.data)); }
  onState(fn) { this.listeners.push(fn); fn(this.state()); }
  state() {
    const me = this.data.users.find((u) => u.id === this.sessionUserId) || null;
    return {
      mode: this.mode, ready: true, me,
      users: this.data.users.map(publicUser),
      rules: this.data.rules, actions: this.data.actions,
      groups: this.data.groups, notifications: this.data.notifications
    };
  }
  emit() { const s = this.state(); this.listeners.forEach((fn) => fn(s)); }
  notify(audience, text, createdBy, toUserId) {
    this.data.notifications.push({
      id: uid(), audience, text, createdBy, toUserId: toUserId || null,
      readBy: [createdBy], createdAt: Date.now()
    });
    this.data.notifications = this.data.notifications.slice(-300);
  }
  async register({ firstName, lastName, password, role, photo }) {
    firstName = firstName.trim(); lastName = lastName.trim();
    if (!firstName || !lastName) throw new Error("Scrivi nome e cognome.");
    if (!password || password.length < 6) throw new Error("La password deve avere almeno 6 caratteri.");
    const slug = slugifyName(firstName, lastName);
    if (this.data.users.some((u) => u.slug === slug)) {
      throw new Error("Esiste già un account con questo nome e cognome. Prova ad accedere.");
    }
    const adminExists = this.data.users.some((u) => u.isAdmin);
    const isAdmin = slug === ADMIN_SLUG && !adminExists;
    const salt = makeSalt();
    const user = {
      id: uid(), firstName, lastName, slug, role: isAdmin ? "student" : role,
      status: isAdmin ? "approved" : "pending",
      isAdmin, isClassRep: isAdmin, silenced: false,
      photo: photo || "", createdAt: Date.now(), lastSeen: Date.now(),
      salt, passwordHash: await hashPassword(password, salt)
    };
    this.data.users.push(user);
    if (!isAdmin) {
      this.notify(role === "teacher" ? "admin" : "reps",
        fullName(user) + (role === "teacher" ? " si è registrato come professore/professoressa e aspetta l'approvazione di Simone."
          : " si è registrato e aspetta di essere approvato."), user.id);
    }
    this.sessionUserId = user.id;
    this.storage.setItem(SESSION_KEY, user.id);
    this.save(); this.emit();
    return user;
  }
  async login({ firstName, lastName, password }) {
    const slug = slugifyName(firstName, lastName);
    const user = this.data.users.find((u) => u.slug === slug);
    if (!user) throw new Error("Account non trovato. Controlla nome e cognome, oppure registrati.");
    const hash = await hashPassword(password, user.salt);
    if (hash !== user.passwordHash) throw new Error("Password sbagliata. Riprova.");
    user.lastSeen = Date.now();
    this.sessionUserId = user.id;
    this.storage.setItem(SESSION_KEY, user.id);
    this.save(); this.emit();
    return user;
  }
  async logout() {
    const me = this.data.users.find((u) => u.id === this.sessionUserId);
    if (me) me.lastSeen = 0;
    this.sessionUserId = null;
    this.storage.removeItem(SESSION_KEY);
    this.save(); this.emit();
  }
  me() { return this.data.users.find((u) => u.id === this.sessionUserId) || null; }
  requireMe() { const m = this.me(); if (!m) throw new Error("Devi prima accedere."); return m; }
  async deleteOwnRegistration() {
    const me = this.requireMe();
    if (me.isAdmin) throw new Error("L'amministratore non può eliminare il proprio account da qui.");
    this.data.users = this.data.users.filter((u) => u.id !== me.id);
    this.data.groups.forEach((g) => { g.memberIds = g.memberIds.filter((id) => id !== me.id); });
    this.sessionUserId = null;
    this.storage.removeItem(SESSION_KEY);
    this.save(); this.emit();
  }
  async heartbeat() {
    const me = this.me();
    if (!me) return;
    me.lastSeen = Date.now();
    this.save();
  }
  async updatePhoto(photo) {
    const me = this.requireMe();
    me.photo = photo || "";
    this.save(); this.emit();
  }
  async changePassword(currentPassword, newPassword) {
    const me = this.requireMe();
    if (!newPassword || newPassword.length < 6) throw new Error("La nuova password deve avere almeno 6 caratteri.");
    const hash = await hashPassword(currentPassword, me.salt);
    if (hash !== me.passwordHash) throw new Error("La password attuale non è corretta.");
    me.salt = makeSalt();
    me.passwordHash = await hashPassword(newPassword, me.salt);
    this.save(); this.emit();
  }
  async setUserStatus(userId, status) {
    const me = this.requireMe();
    const target = this.data.users.find((u) => u.id === userId);
    if (!target) throw new Error("Utente non trovato.");
    if (!canApproveUser(me, target)) throw new Error("Non hai il permesso di approvare questa persona.");
    target.status = status;
    this.notify("user", status === "approved"
      ? "Il tuo account è stato approvato. Benvenuto in Classe 1B!"
      : "La tua registrazione non è stata approvata.", me.id, target.id);
    this.save(); this.emit();
  }
  async toggleClassRep(userId) {
    const me = this.requireMe();
    if (!isAdminUser(me)) throw new Error("Solo Simone può nominare i rappresentanti di classe.");
    const target = this.data.users.find((u) => u.id === userId);
    if (!target || target.role !== "student" || target.status !== "approved" || target.isAdmin) {
      throw new Error("Puoi nominare rappresentante solo uno studente approvato.");
    }
    target.isClassRep = !target.isClassRep;
    this.notify("user", target.isClassRep
      ? "Simone ti ha nominato rappresentante di classe."
      : "Non sei più rappresentante di classe.", me.id, target.id);
    this.save(); this.emit();
  }
  async toggleSilence(userId) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti possono silenziare.");
    const target = this.data.users.find((u) => u.id === userId);
    if (!target || target.isAdmin) throw new Error("Questa persona non può essere silenziata.");
    target.silenced = !target.silenced;
    this.notify("user", target.silenced
      ? "Sei stato silenziato: per ora non puoi segnalare azioni."
      : "Puoi di nuovo segnalare azioni.", me.id, target.id);
    this.save(); this.emit();
  }
  async renameUser(userId, firstName, lastName) {
    const me = this.requireMe();
    if (!isAdminUser(me)) throw new Error("Solo Simone può correggere i nomi degli altri.");
    const target = this.data.users.find((u) => u.id === userId);
    if (!target) throw new Error("Utente non trovato.");
    const slug = slugifyName(firstName, lastName);
    if (this.data.users.some((u) => u.id !== userId && u.slug === slug)) {
      throw new Error("Esiste già un account con questo nome e cognome.");
    }
    target.firstName = firstName.trim(); target.lastName = lastName.trim(); target.slug = slug;
    this.save(); this.emit();
  }
  async createRule(title, points) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti possono creare regole.");
    title = String(title || "").trim();
    if (!title) throw new Error("Scrivi il titolo della regola.");
    if (!validateRulePoints(points)) throw new Error("I punti devono essere da -15 a +15, senza lo zero.");
    const rule = { id: uid(), title, points, createdBy: me.id, createdByName: fullName(me), createdAt: Date.now() };
    this.data.rules.push(rule);
    this.notify("all", "Nuova regola nel regolamento: " + title + " (" + fmtPoints(points) + " punti).", me.id);
    this.save(); this.emit();
    return rule;
  }
  async deleteRule(ruleId) {
    const me = this.requireMe();
    if (!isAdminUser(me)) throw new Error("Solo Simone può eliminare una regola.");
    this.data.rules = this.data.rules.filter((r) => r.id !== ruleId);
    this.save(); this.emit();
  }
  async reportAction(targetId, ruleId, note) {
    const me = this.requireMe();
    if (me.status !== "approved" || me.role !== "student") throw new Error("Solo gli studenti approvati possono segnalare azioni.");
    if (me.silenced) throw new Error("Sei silenziato: non puoi segnalare azioni per ora.");
    const target = this.data.users.find((u) => u.id === targetId);
    const rule = this.data.rules.find((r) => r.id === ruleId);
    if (!target || target.status !== "approved" || target.role !== "student") throw new Error("Scegli un compagno valido.");
    if (target.id === me.id) throw new Error("Non puoi segnalare un'azione per te stesso.");
    if (!rule) throw new Error("Scegli una regola dal regolamento.");
    const action = {
      id: uid(), reporterId: me.id, reporterName: fullName(me),
      targetId: target.id, targetName: fullName(target),
      ruleId: rule.id, ruleTitle: rule.title, points: rule.points,
      note: String(note || "").trim().slice(0, 240),
      status: "pending", createdAt: Date.now(), decidedBy: null, decidedByName: "", decidedAt: null
    };
    this.data.actions.push(action);
    this.notify("reps", fullName(me) + " ha segnalato un'azione per " + fullName(target) +
      ": " + rule.title + " (" + fmtPoints(rule.points) + "). Da approvare.", me.id);
    this.save(); this.emit();
    return action;
  }
  async decideAction(actionId, decision) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti possono approvare le azioni.");
    const action = this.data.actions.find((a) => a.id === actionId);
    if (!action || action.status !== "pending") throw new Error("Questa azione non è più in attesa.");
    action.status = decision;
    action.decidedBy = me.id; action.decidedByName = fullName(me); action.decidedAt = Date.now();
    if (decision === "approved") {
      this.notify("all", action.reporterName + " ha segnalato un'azione per " + action.targetName +
        ": " + action.ruleTitle + " (" + fmtPoints(action.points) + " punti). Approvata.", me.id);
    } else {
      this.notify("user", "La tua segnalazione per " + action.targetName + " (" + action.ruleTitle + ") non è stata approvata.", me.id, action.reporterId);
    }
    this.save(); this.emit();
  }
  async createGroup(name) {
    const me = this.requireMe();
    if (!isAdminUser(me)) throw new Error("Solo Simone può creare i gruppi.");
    name = String(name || "").trim();
    if (!name) throw new Error("Scrivi il nome del gruppo.");
    const group = { id: uid(), name, leaderId: "", memberIds: [], createdAt: Date.now() };
    this.data.groups.push(group);
    this.save(); this.emit();
    return group;
  }
  async updateGroup(groupId, { name, memberIds, leaderId }) {
    const me = this.requireMe();
    const group = this.data.groups.find((g) => g.id === groupId);
    if (!group) throw new Error("Gruppo non trovato.");
    const isLeader = group.leaderId === me.id;
    if (!isAdminUser(me) && !isLeader) throw new Error("Non hai il permesso di modificare questo gruppo.");
    if (name !== undefined) {
      name = String(name).trim();
      if (!name) throw new Error("Il nome del gruppo non può essere vuoto.");
      group.name = name;
    }
    if (isAdminUser(me) && memberIds !== undefined) {
      const valid = memberIds.filter((id) => {
        const u = this.data.users.find((x) => x.id === id);
        return u && u.role === "student" && u.status === "approved";
      });
      this.data.groups.forEach((g) => {
        if (g.id !== groupId) g.memberIds = g.memberIds.filter((id) => !valid.includes(id));
      });
      group.memberIds = valid;
      if (group.leaderId && !valid.includes(group.leaderId)) group.leaderId = "";
    }
    if (isAdminUser(me) && leaderId !== undefined) {
      group.leaderId = group.memberIds.includes(leaderId) ? leaderId : "";
    }
    this.save(); this.emit();
  }
  async deleteGroup(groupId) {
    const me = this.requireMe();
    if (!isAdminUser(me)) throw new Error("Solo Simone può eliminare un gruppo.");
    this.data.groups = this.data.groups.filter((g) => g.id !== groupId);
    this.save(); this.emit();
  }
  async markNotificationsRead() {
    const me = this.me();
    if (!me) return;
    let changed = false;
    this.data.notifications.forEach((n) => {
      if (notificationRelevant(n, me) && !n.readBy.includes(me.id)) { n.readBy.push(me.id); changed = true; }
    });
    if (changed) { this.save(); this.emit(); }
  }
}
function publicUser(u) {
  if (!u) return u;
  const copy = Object.assign({}, u);
  delete copy.salt; delete copy.passwordHash;
  return copy;
}

/* ---------------- Livello dati: Firebase (online, tempo reale) ----------------
   L'utente vede solo nome e cognome. Dentro Firebase Auth l'account usa
   un'email interna derivata dal nome (es. mario.rossi@classe1b.example.com),
   che non è una vera casella email: per questo il recupero password via
   email non è possibile (vedi README). La foto profilo è una piccola
   immagine compressa salvata nel documento utente: niente Storage a pagamento. */
function internalEmail(slug) { return slug + "@classe1b.example.com"; }

class FirebaseStore {
  constructor(config) {
    this.mode = "online";
    this.listeners = [];
    this.authUser = null;
    this.meDoc = null;
    this.readyFlag = false;
    this.collections = { users: [], rules: [], actions: [], groups: [], notifications: [] };
    this.unsubscribers = [];
    firebase.initializeApp(config);
    this.auth = firebase.auth();
    this.db = firebase.firestore();
    this.auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => {});
    this.auth.onAuthStateChanged((user) => this.onAuth(user));
  }
  onState(fn) { this.listeners.push(fn); fn(this.state()); }
  state() {
    return {
      mode: this.mode, ready: this.readyFlag !== false,
      me: this.meDoc,
      users: this.collections.users, rules: this.collections.rules,
      actions: this.collections.actions, groups: this.collections.groups,
      notifications: this.collections.notifications
    };
  }
  emit() { const s = this.state(); this.listeners.forEach((fn) => fn(s)); }
  clearSubs() { this.unsubscribers.forEach((u) => { try { u(); } catch (e) {} }); this.unsubscribers = []; }
  onAuth(user) {
    this.readyFlag = true;
    this.authUser = user;
    this.subscribedAll = false;
    this.clearSubs();
    this.meDoc = null;
    this.collections = { users: [], rules: [], actions: [], groups: [], notifications: [] };
    if (!user) { this.emit(); return; }
    const unsubMe = this.db.collection("users").doc(user.uid).onSnapshot((doc) => {
      this.meDoc = doc.exists ? Object.assign({ id: doc.id }, doc.data()) : null;
      if (this.meDoc && this.meDoc.status === "approved") this.subscribeAll();
      this.emit();
    }, () => this.emit());
    this.unsubscribers.push(unsubMe);
  }
  subscribeAll() {
    if (this.subscribedAll) return;
    this.subscribedAll = true;
    ["users", "rules", "actions", "groups", "notifications"].forEach((name) => {
      const unsub = this.db.collection(name).onSnapshot((snap) => {
        this.collections[name] = snap.docs.map((d) => Object.assign({ id: d.id }, d.data()));
        this.emit();
      }, () => {});
      this.unsubscribers.push(unsub);
    });
  }
  me() { return this.meDoc; }
  requireMe() {
    if (!this.authUser || !this.meDoc) throw new Error("Devi prima accedere.");
    return this.meDoc;
  }
  async notify(audience, text, createdBy, toUserId) {
    await this.db.collection("notifications").add({
      audience, text, createdBy, toUserId: toUserId || null,
      readBy: [createdBy], createdAt: Date.now()
    });
  }
  async register({ firstName, lastName, password, role, photo }) {
    firstName = firstName.trim(); lastName = lastName.trim();
    if (!firstName || !lastName) throw new Error("Scrivi nome e cognome.");
    if (!password || password.length < 6) throw new Error("La password deve avere almeno 6 caratteri.");
    const slug = slugifyName(firstName, lastName);
    const existing = await this.db.collection("usernames").doc(slug).get();
    if (existing.exists) throw new Error("Esiste già un account con questo nome e cognome. Prova ad accedere.");
    let isAdmin = false;
    if (slug === ADMIN_SLUG) {
      const meta = await this.db.collection("meta").doc("app").get();
      isAdmin = !meta.exists;
      if (!isAdmin) throw new Error("L'account amministratore esiste già.");
    }
    let cred;
    try {
      cred = await this.auth.createUserWithEmailAndPassword(internalEmail(slug), password);
    } catch (e) {
      if (e.code === "auth/email-already-in-use") throw new Error("Esiste già un account con questo nome e cognome. Prova ad accedere.");
      throw new Error("Registrazione non riuscita: " + e.message);
    }
    const userDoc = {
      firstName, lastName, slug, email: internalEmail(slug),
      role: isAdmin ? "student" : role,
      status: isAdmin ? "approved" : "pending",
      isAdmin, isClassRep: isAdmin, silenced: false,
      photo: photo || "", createdAt: Date.now(), lastSeen: Date.now()
    };
    await this.db.collection("users").doc(cred.user.uid).set(userDoc);
    await this.db.collection("usernames").doc(slug).set({ uid: cred.user.uid, email: internalEmail(slug) });
    if (isAdmin) {
      await this.db.collection("meta").doc("app").set({ adminUid: cred.user.uid, createdAt: Date.now() });
    } else {
      await this.notify(role === "teacher" ? "admin" : "reps",
        firstName + " " + lastName + (role === "teacher"
          ? " si è registrato come professore/professoressa e aspetta l'approvazione di Simone."
          : " si è registrato e aspetta di essere approvato."), cred.user.uid);
    }
    return Object.assign({ id: cred.user.uid }, userDoc);
  }
  async login({ firstName, lastName, password }) {
    const slug = slugifyName(firstName, lastName);
    let email = internalEmail(slug);
    try {
      const doc = await this.db.collection("usernames").doc(slug).get();
      if (doc.exists && doc.data().email) email = doc.data().email;
    } catch (e) { /* si prova comunque con l'email derivata */ }
    try {
      const cred = await this.auth.signInWithEmailAndPassword(email, password);
      await this.db.collection("users").doc(cred.user.uid).update({ lastSeen: Date.now() }).catch(() => {});
      return cred.user;
    } catch (e) {
      throw new Error("Accesso non riuscito: controlla nome, cognome e password.");
    }
  }
  async logout() {
    if (this.authUser) {
      await this.db.collection("users").doc(this.authUser.uid).update({ lastSeen: 0 }).catch(() => {});
    }
    this.subscribedAll = false;
    await this.auth.signOut();
  }
  async deleteOwnRegistration() {
    const me = this.requireMe();
    if (me.isAdmin) throw new Error("L'amministratore non può eliminare il proprio account da qui.");
    await this.db.collection("usernames").doc(me.slug).delete().catch(() => {});
    await this.db.collection("users").doc(me.id).delete().catch(() => {});
    this.subscribedAll = false;
    await this.auth.currentUser.delete();
  }
  async heartbeat() {
    if (!this.authUser || !this.meDoc) return;
    await this.db.collection("users").doc(this.authUser.uid).update({ lastSeen: Date.now() }).catch(() => {});
  }
  async updatePhoto(photo) {
    const me = this.requireMe();
    await this.db.collection("users").doc(me.id).update({ photo: photo || "" });
  }
  async changePassword(currentPassword, newPassword) {
    const me = this.requireMe();
    if (!newPassword || newPassword.length < 6) throw new Error("La nuova password deve avere almeno 6 caratteri.");
    const credential = firebase.auth.EmailAuthProvider.credential(me.email, currentPassword);
    try {
      await this.auth.currentUser.reauthenticateWithCredential(credential);
    } catch (e) { throw new Error("La password attuale non è corretta."); }
    await this.auth.currentUser.updatePassword(newPassword);
  }
  async setUserStatus(userId, status) {
    const me = this.requireMe();
    const target = this.collections.users.find((u) => u.id === userId);
    if (!canApproveUser(me, target)) throw new Error("Non hai il permesso di approvare questa persona.");
    await this.db.collection("users").doc(userId).update({ status });
    await this.notify("user", status === "approved"
      ? "Il tuo account è stato approvato. Benvenuto in Classe 1B!"
      : "La tua registrazione non è stata approvata.", me.id, userId);
  }
  async toggleClassRep(userId) {
    const me = this.requireMe();
    if (!isAdminUser(me)) throw new Error("Solo Simone può nominare i rappresentanti di classe.");
    const target = this.collections.users.find((u) => u.id === userId);
    if (!target || target.role !== "student" || target.status !== "approved" || target.isAdmin) {
      throw new Error("Puoi nominare rappresentante solo uno studente approvato.");
    }
    await this.db.collection("users").doc(userId).update({ isClassRep: !target.isClassRep });
    await this.notify("user", !target.isClassRep
      ? "Simone ti ha nominato rappresentante di classe."
      : "Non sei più rappresentante di classe.", me.id, userId);
  }
  async toggleSilence(userId) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti possono silenziare.");
    const target = this.collections.users.find((u) => u.id === userId);
    if (!target || target.isAdmin) throw new Error("Questa persona non può essere silenziata.");
    await this.db.collection("users").doc(userId).update({ silenced: !target.silenced });
    await this.notify("user", !target.silenced
      ? "Sei stato silenziato: per ora non puoi segnalare azioni."
      : "Puoi di nuovo segnalare azioni.", me.id, userId);
  }
  async renameUser(userId, firstName, lastName) {
    const me = this.requireMe();
    if (!isAdminUser(me)) throw new Error("Solo Simone può correggere i nomi degli altri.");
    const target = this.collections.users.find((u) => u.id === userId);
    if (!target) throw new Error("Utente non trovato.");
    const slug = slugifyName(firstName, lastName);
    if (slug !== target.slug) {
      const existing = await this.db.collection("usernames").doc(slug).get();
      if (existing.exists) throw new Error("Esiste già un account con questo nome e cognome.");
    }
    await this.db.collection("users").doc(userId).update({
      firstName: firstName.trim(), lastName: lastName.trim(), slug
    });
    if (slug !== target.slug) {
      await this.db.collection("usernames").doc(slug).set({ uid: userId, email: target.email });
      await this.db.collection("usernames").doc(target.slug).delete().catch(() => {});
    }
  }
  async createRule(title, points) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti possono creare regole.");
    title = String(title || "").trim();
    if (!title) throw new Error("Scrivi il titolo della regola.");
    if (!validateRulePoints(points)) throw new Error("I punti devono essere da -15 a +15, senza lo zero.");
    const ref = await this.db.collection("rules").add({
      title, points, createdBy: me.id, createdByName: fullName(me), createdAt: Date.now()
    });
    await this.notify("all", "Nuova regola nel regolamento: " + title + " (" + fmtPoints(points) + " punti).", me.id);
    return { id: ref.id, title, points };
  }
  async deleteRule(ruleId) {
    const me = this.requireMe();
    if (!isAdminUser(me)) throw new Error("Solo Simone può eliminare una regola.");
    await this.db.collection("rules").doc(ruleId).delete();
  }
  async reportAction(targetId, ruleId, note) {
    const me = this.requireMe();
    if (me.status !== "approved" || me.role !== "student") throw new Error("Solo gli studenti approvati possono segnalare azioni.");
    if (me.silenced) throw new Error("Sei silenziato: non puoi segnalare azioni per ora.");
    const target = this.collections.users.find((u) => u.id === targetId);
    const rule = this.collections.rules.find((r) => r.id === ruleId);
    if (!target || target.status !== "approved" || target.role !== "student") throw new Error("Scegli un compagno valido.");
    if (target.id === me.id) throw new Error("Non puoi segnalare un'azione per te stesso.");
    if (!rule) throw new Error("Scegli una regola dal regolamento.");
    const ref = await this.db.collection("actions").add({
      reporterId: me.id, reporterName: fullName(me),
      targetId: target.id, targetName: fullName(target),
      ruleId: rule.id, ruleTitle: rule.title, points: rule.points,
      note: String(note || "").trim().slice(0, 240),
      status: "pending", createdAt: Date.now(), decidedBy: null, decidedByName: "", decidedAt: null
    });
    await this.notify("reps", fullName(me) + " ha segnalato un'azione per " + fullName(target) +
      ": " + rule.title + " (" + fmtPoints(rule.points) + "). Da approvare.", me.id);
    return { id: ref.id };
  }
  async decideAction(actionId, decision) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti possono approvare le azioni.");
    const action = this.collections.actions.find((a) => a.id === actionId);
    if (!action || action.status !== "pending") throw new Error("Questa azione non è più in attesa.");
    await this.db.collection("actions").doc(actionId).update({
      status: decision, decidedBy: me.id, decidedByName: fullName(me), decidedAt: Date.now()
    });
    if (decision === "approved") {
      await this.notify("all", action.reporterName + " ha segnalato un'azione per " + action.targetName +
        ": " + action.ruleTitle + " (" + fmtPoints(action.points) + " punti). Approvata.", me.id);
    } else {
      await this.notify("user", "La tua segnalazione per " + action.targetName + " (" + action.ruleTitle + ") non è stata approvata.", me.id, action.reporterId);
    }
  }
  async createGroup(name) {
    const me = this.requireMe();
    if (!isAdminUser(me)) throw new Error("Solo Simone può creare i gruppi.");
    name = String(name || "").trim();
    if (!name) throw new Error("Scrivi il nome del gruppo.");
    const ref = await this.db.collection("groups").add({
      name, leaderId: "", memberIds: [], createdAt: Date.now()
    });
    return { id: ref.id, name };
  }
  async updateGroup(groupId, { name, memberIds, leaderId }) {
    const me = this.requireMe();
    const group = this.collections.groups.find((g) => g.id === groupId);
    if (!group) throw new Error("Gruppo non trovato.");
    const isLeader = group.leaderId === me.id;
    if (!isAdminUser(me) && !isLeader) throw new Error("Non hai il permesso di modificare questo gruppo.");
    if (!isAdminUser(me)) {
      const cleanName = String(name || "").trim();
      if (!cleanName) throw new Error("Il nome del gruppo non può essere vuoto.");
      await this.db.collection("groups").doc(groupId).update({ name: cleanName });
      return;
    }
    const batch = this.db.batch();
    const update = {};
    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (!cleanName) throw new Error("Il nome del gruppo non può essere vuoto.");
      update.name = cleanName;
    }
    let finalMembers = group.memberIds || [];
    if (memberIds !== undefined) {
      finalMembers = memberIds.filter((id) => {
        const u = this.collections.users.find((x) => x.id === id);
        return u && u.role === "student" && u.status === "approved";
      });
      this.collections.groups.forEach((g) => {
        if (g.id !== groupId && (g.memberIds || []).some((id) => finalMembers.includes(id))) {
          batch.update(this.db.collection("groups").doc(g.id), {
            memberIds: g.memberIds.filter((id) => !finalMembers.includes(id)),
            leaderId: finalMembers.includes(g.leaderId) ? "" : (g.leaderId || "")
          });
        }
      });
      update.memberIds = finalMembers;
    }
    if (leaderId !== undefined) {
      update.leaderId = finalMembers.includes(leaderId) ? leaderId : "";
    } else if (memberIds !== undefined && group.leaderId && !finalMembers.includes(group.leaderId)) {
      update.leaderId = "";
    }
    batch.update(this.db.collection("groups").doc(groupId), update);
    await batch.commit();
  }
  async deleteGroup(groupId) {
    const me = this.requireMe();
    if (!isAdminUser(me)) throw new Error("Solo Simone può eliminare un gruppo.");
    await this.db.collection("groups").doc(groupId).delete();
  }
  async markNotificationsRead() {
    const me = this.me();
    if (!me) return;
    const unread = this.collections.notifications.filter(
      (n) => notificationRelevant(n, me) && !(n.readBy || []).includes(me.id));
    if (!unread.length) return;
    const batch = this.db.batch();
    unread.forEach((n) => {
      batch.update(this.db.collection("notifications").doc(n.id), {
        readBy: firebase.firestore.FieldValue.arrayUnion(me.id)
      });
    });
    await batch.commit().catch(() => {});
  }
}

/* ---------------- Interfaccia ----------------
   Navigazione semplice: Home, Segnala, Classifica, Regole, Altro.
   Le sezioni secondarie stanno in "Altro" con una spiegazione ciascuna. */
const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11.5 12 4l8 7.5"/><path d="M6 10v10h12V10"/></svg>',
  azioni: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
  classifiche: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 21v-6M12 21V5M19 21v-9"/></svg>',
  regolamento: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h13a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5z"/><path d="M5 4v16M9 8h6M9 12h6"/></svg>',
  altro: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>',
  cronologia: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
  persone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M3 20c.6-3.4 3-5 6-5s5.4 1.6 6 5M16 5.2a3.5 3.5 0 0 1 0 6M18.4 15.4c1.5.7 2.4 2.2 2.7 4.6"/></svg>',
  notifiche: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15zM10 21a2.2 2.2 0 0 0 4 0"/></svg>',
  gruppi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg>',
  gestione: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2.2"/><circle cx="10" cy="17" r="2.2"/></svg>',
  profilo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-3.8 3.8-5.5 7.5-5.5s6.7 1.7 7.5 5.5"/></svg>',
  attesa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>'
};

let store = null;
let S = null; // stato corrente
let currentView = "home";
let authTab = "login";
let authError = "";
let authNotice = "";
let pendingPhoto = "";
let profilePhotoDraft = null;
let historyFilter = "";
let seenNotificationIds = null;
let lastMeId = null;

function avatarHtml(user, sizeClass, showOnline) {
  const online = user && user.lastSeen && (Date.now() - user.lastSeen < ONLINE_WINDOW_MS);
  const inner = user && user.photo
    ? '<img src="' + esc(user.photo) + '" alt="">'
    : esc(initials(user));
  return '<span class="avatar ' + (sizeClass || "") + '">' + inner +
    (showOnline ? '<span class="online-dot' + (online ? "" : " off") + '"></span>' : "") + "</span>";
}
function roleTags(user) {
  let tags = "";
  if (user.isAdmin) tags += '<span class="tag gold">Amministratore</span>';
  else if (user.isClassRep) tags += '<span class="tag blue">Rappresentante</span>';
  if (user.role === "teacher") tags += '<span class="tag">Professore/Professoressa</span>';
  if (user.silenced) tags += '<span class="tag red">Silenziato</span>';
  return tags;
}
function pointsPill(n) {
  return '<span class="points-pill' + (n < 0 ? " negative" : "") + '">' + fmtPoints(n) + "</span>";
}
function userById(id) { return (S.users || []).find((u) => u.id === id) || null; }
function approvedStudents() {
  return S.users.filter((u) => u.role === "student" && u.status === "approved")
    .sort((a, b) => fullName(a).localeCompare(fullName(b), "it"));
}
function unreadCount() {
  if (!S.me) return 0;
  return S.notifications.filter((n) => notificationRelevant(n, S.me) && !(n.readBy || []).includes(S.me.id)).length;
}
function pendingCounts() {
  const me = S.me;
  return {
    registrations: S.users.filter((u) => u.status === "pending" && canApproveUser(me, u)).length,
    actions: isRepUser(me) ? S.actions.filter((a) => a.status === "pending").length : 0
  };
}
function screenHead(title, desc) {
  return '<div class="screen-head"><h1>' + title + "</h1>" +
    (desc ? "<p>" + desc + "</p>" : "") + "</div>";
}

function captureFormState() {
  const saved = [];
  document.querySelectorAll("[data-form]").forEach((form) => {
    form.querySelectorAll("input, select, textarea").forEach((el) => {
      if (!el.name || el.type === "file" || el.type === "password") return;
      saved.push({
        form: form.dataset.form, formId: form.dataset.id || "", name: el.name,
        value: el.value, checked: el.checked, type: el.type
      });
    });
  });
  const active = document.activeElement;
  return {
    saved,
    focusName: active && active.name ? active.name : "",
    focusForm: active && active.closest("[data-form]") ? active.closest("[data-form]").dataset.form : ""
  };
}
function restoreFormState(state) {
  if (!state) return;
  state.saved.forEach((item) => {
    const selector = '[data-form="' + item.form + '"]' +
      (item.formId ? '[data-id="' + item.formId + '"]' : "") +
      ' [name="' + item.name + '"]';
    document.querySelectorAll(selector).forEach((el) => {
      if (item.type === "checkbox" || item.type === "radio") {
        if (el.value === item.value) el.checked = item.checked;
      } else if (document.activeElement === el || el.value !== item.value) {
        el.value = item.value;
      }
    });
  });
  if (state.focusName && state.focusForm) {
    const el = document.querySelector('[data-form="' + state.focusForm + '"] [name="' + state.focusName + '"]');
    if (el && document.activeElement !== el) el.focus({ preventScroll: true });
  }
}
function render() {
  if (!S) return;
  const formState = captureFormState();
  const demoBanner = document.getElementById("demo-banner");
  demoBanner.hidden = S.mode !== "demo";
  renderHeader();
  const app = document.getElementById("app");
  const nav = document.getElementById("bottom-nav");
  if (S.ready === false) {
    nav.hidden = true;
    app.innerHTML = '<section class="card center-card center"><div class="waiting-icon">' +
      ICONS.attesa + "</div><h1>Caricamento…</h1>" +
      '<p class="muted">Sto controllando il tuo accesso.</p></section>';
    return;
  }
  if (!S.me) {
    nav.hidden = true;
    app.innerHTML = authView();
    bindAuthPhoto();
    restoreFormState(formState);
    return;
  }
  if (S.me.status !== "approved") {
    nav.hidden = true;
    app.innerHTML = waitingView();
    restoreFormState(formState);
    return;
  }
  const allowed = allowedViews();
  if (!allowed.includes(currentView)) currentView = S.me.role === "teacher" ? "classifiche" : "home";
  const navViews = availableViews();
  const activeNav = navViews.some((v) => v.id === currentView) ? currentView : "altro";
  nav.hidden = false;
  nav.innerHTML = navViews.map((v) => {
    let badge = "";
    const pending = pendingCounts();
    if (v.id === "altro") {
      const total = unreadCount() + pending.registrations + pending.actions;
      if (total > 0) badge = '<span class="badge-count">' + total + "</span>";
    }
    if (v.id === "azioni" && pending.actions > 0) {
      badge = '<span class="badge-count">' + pending.actions + "</span>";
    }
    return '<button type="button" data-action="nav" data-view="' + v.id + '" class="' +
      (activeNav === v.id ? "active" : "") + '" aria-current="' + (activeNav === v.id ? "page" : "false") + '">' +
      ICONS[v.id] + "<span>" + v.label + "</span>" + badge + "</button>";
  }).join("");
  const renderers = {
    home: homeView, azioni: azioniView, classifiche: classificheView,
    regolamento: regolamentoView, altro: altroView, cronologia: cronologiaView,
    persone: personeView, gruppi: gruppiView, notifiche: notificheView,
    gestione: gestioneView, profilo: profiloView
  };
  app.innerHTML = renderers[currentView]();
  restoreFormState(formState);
  if (currentView === "notifiche") {
    setTimeout(() => store.markNotificationsRead(), 600);
  }
}
function availableViews() {
  if (S.me.role === "teacher") {
    return [
      { id: "classifiche", label: "Classifica" },
      { id: "regolamento", label: "Regole" },
      { id: "profilo", label: "Profilo" }
    ];
  }
  return [
    { id: "home", label: "Home" },
    { id: "azioni", label: "Segnala" },
    { id: "classifiche", label: "Classifica" },
    { id: "regolamento", label: "Regole" },
    { id: "altro", label: "Altro" }
  ];
}
function allowedViews() {
  if (S.me.role === "teacher") return ["classifiche", "regolamento", "profilo"];
  const views = ["home", "azioni", "classifiche", "regolamento", "altro",
    "cronologia", "persone", "gruppi", "notifiche", "profilo"];
  if (isRepUser(S.me)) views.push("gestione");
  return views;
}
function renderHeader() {
  const el = document.getElementById("header-user");
  if (!S.me) { el.innerHTML = ""; return; }
  el.innerHTML = '<div class="who"><strong>' + esc(fullName(S.me)) + "</strong><small>" +
    (S.me.isAdmin ? "Amministratore" : S.me.isClassRep ? "Rappresentante di classe"
      : S.me.role === "teacher" ? "Professore/Professoressa" : "Studente") +
    '</small></div>' + avatarHtml(S.me, "small-av", true) +
    '<button type="button" class="ghost" data-action="logout">Esci</button>';
}

/* ---------------- Accesso e attesa ---------------- */
function authView() {
  const isLogin = authTab === "login";
  return '<section class="card center-card">' +
    "<h1>" + (isLogin ? "Bentornato in Classe 1B" : "Registrati in Classe 1B") + "</h1>" +
    '<p class="muted">' + (isLogin
      ? "Accedi con nome, cognome e password. Resterai collegato su questo dispositivo."
      : "Dopo la registrazione, un rappresentante di classe dovrà approvare il tuo account.") + "</p>" +
    '<div class="tabs" role="tablist">' +
    '<button type="button" data-action="auth-tab" data-tab="login" class="' + (isLogin ? "active-tab" : "inactive-tab") + '">Accedi</button>' +
    '<button type="button" data-action="auth-tab" data-tab="register" class="' + (!isLogin ? "active-tab" : "inactive-tab") + '">Registrati</button>' +
    "</div>" +
    (authError ? '<div class="error-box">' + esc(authError) + "</div>" : "") +
    (authNotice ? '<div class="ok-box">' + esc(authNotice) + "</div>" : "") +
    (isLogin ? loginForm() : registerForm()) +
    '<p class="progress-note" style="margin-top:16px">Simone Rusticali deve registrarsi per primo: il suo account diventa amministratore e poi resta bloccato agli altri.</p>' +
    "</section>";
}
function loginForm() {
  return '<form data-form="login">' +
    '<div class="form-row two"><div><label for="login-first">Nome</label>' +
    '<input id="login-first" name="firstName" autocomplete="given-name" required></div>' +
    '<div><label for="login-last">Cognome</label>' +
    '<input id="login-last" name="lastName" autocomplete="family-name" required></div></div>' +
    '<label for="login-password">Password</label>' +
    '<input id="login-password" name="password" type="password" autocomplete="current-password" required>' +
    '<div class="actions-row"><button type="submit">Entra</button></div></form>';
}
function registerForm() {
  return '<form data-form="register">' +
    '<div class="form-row two"><div><label for="reg-first">Nome</label>' +
    '<input id="reg-first" name="firstName" autocomplete="given-name" required></div>' +
    '<div><label for="reg-last">Cognome</label>' +
    '<input id="reg-last" name="lastName" autocomplete="family-name" required></div></div>' +
    "<label>Chi sei?</label>" +
    '<div class="role-picker">' +
    '<label><input type="radio" name="role" value="student" checked>' +
    '<span class="role-name">Studente</span><span class="role-desc">Segnala azioni, vede punti e classifica</span></label>' +
    '<label><input type="radio" name="role" value="teacher">' +
    '<span class="role-name">Professore / Professoressa</span><span class="role-desc">Vede solo regole e classifica</span></label>' +
    "</div>" +
    '<label for="reg-photo">Foto profilo <span class="muted">(facoltativa)</span></label>' +
    '<div class="photo-row"><span id="reg-photo-preview">' +
    avatarHtml({ firstName: "?", lastName: "", photo: pendingPhoto }, "large", false) + "</span>" +
    '<input id="reg-photo" type="file" accept="image/*"></div>' +
    '<label for="reg-password">Password</label>' +
    '<input id="reg-password" name="password" type="password" autocomplete="new-password" required minlength="6">' +
    '<p class="help">Almeno 6 caratteri. Scegline una che ricordi: non c\'è il recupero via email.</p>' +
    '<label for="reg-password2">Ripeti la password</label>' +
    '<input id="reg-password2" name="password2" type="password" autocomplete="new-password" required minlength="6">' +
    '<div class="actions-row"><button type="submit">Crea il mio account</button></div></form>';
}
function waitingView() {
  const me = S.me;
  if (me.status === "rejected") {
    return '<section class="card center-card center">' +
      '<div class="waiting-icon">' + ICONS.attesa + "</div>" +
      "<h1>Registrazione non approvata</h1>" +
      '<p class="muted">Ciao ' + esc(fullName(me)) + ", la tua registrazione non è stata approvata. " +
      "Parlane con Simone o con un rappresentante di classe.</p>" +
      '<div class="actions-row" style="justify-content:center"><button type="button" class="secondary" data-action="logout">Esci</button>' +
      '<button type="button" class="danger" data-action="delete-registration">Elimina e riprova</button></div></section>';
  }
  return '<section class="card center-card center">' +
    '<div class="waiting-icon">' + ICONS.attesa + "</div>" +
    "<h1>In attesa di approvazione</h1>" +
    '<p class="muted">Ciao ' + esc(fullName(me)) + "! Il tuo account è stato creato. " +
    (me.role === "teacher"
      ? "Simone deve approvarlo prima che tu possa entrare."
      : "Un rappresentante di classe deve approvarlo prima che tu possa entrare.") +
    "</p>" +
    '<p class="progress-note">Questa pagina si aggiorna da sola appena vieni approvato.</p>' +
    '<div class="actions-row" style="justify-content:center"><button type="button" class="secondary" data-action="logout">Esci</button></div></section>';
}

/* ---------------- Home ---------------- */
function homeView() {
  const points = computePoints(S.users, S.actions);
  const myPoints = points[S.me.id] || 0;
  const myGroup = groupOfUser(S.groups, S.me.id);
  const groupRanking = rankGroups(S.groups, points);
  const myGroupRank = myGroup ? groupRanking.findIndex((r) => r.group.id === myGroup.id) + 1 : 0;
  const studentRanking = rankStudents(S.users, points);
  const myRank = studentRanking.findIndex((r) => r.user.id === S.me.id) + 1;
  const pending = pendingCounts();
  const toApprove = pending.registrations + pending.actions;
  const now = Date.now();
  const onlineCount = S.users.filter((u) => u.status === "approved" && now - (u.lastSeen || 0) < ONLINE_WINDOW_MS).length;
  const recent = S.actions.filter((a) => a.status === "approved")
    .sort((a, b) => (b.decidedAt || b.createdAt) - (a.decidedAt || a.createdAt)).slice(0, 4);

  let html = screenHead("Ciao, " + esc(S.me.firstName),
    "Qui vedi i tuoi punti e le cose principali della classe.");

  html += '<section class="card summary-card">' +
    '<div class="summary-points"><div class="num' + (myPoints < 0 ? " negative" : "") + '">' + myPoints + "</div>" +
    '<div class="label">I tuoi punti</div></div>' +
    '<div class="summary-side">' +
    '<div class="row-title">' + (myRank ? myRank + "° in classifica" : "Classifica da iniziare") + "</div>" +
    '<div class="row-sub">' + (myGroup
      ? esc(myGroup.name) + ": " + groupPoints(myGroup, points) + " punti" +
        (myGroupRank ? " · " + myGroupRank + "° gruppo" : "")
      : "Non sei ancora in un gruppo. Li crea Simone.") + "</div>" +
    "</div></section>";

  if (isRepUser(S.me) && toApprove > 0) {
    html += '<button type="button" class="alert-row" data-action="nav" data-view="gestione">' +
      "<span><strong>" + toApprove + (toApprove === 1 ? " cosa" : " cose") + " da approvare</strong>" +
      (pending.registrations ? " · " + pending.registrations + (pending.registrations === 1 ? " registrazione" : " registrazioni") : "") +
      (pending.actions ? " · " + pending.actions + (pending.actions === 1 ? " azione" : " azioni") : "") +
      '</span><span class="chev" aria-hidden="true">›</span></button>';
  }

  const quick = (view, icon, title, desc) =>
    '<button type="button" class="quick-btn" data-action="nav" data-view="' + view + '">' +
    '<span class="q-icon">' + ICONS[icon] + '</span><span class="q-title">' + title + "</span>" +
    '<span class="q-desc">' + desc + "</span></button>";
  html += '<div class="quick-grid">' +
    quick("azioni", "azioni", "Segnala un'azione", "Un compagno ha fatto qualcosa? Segnalalo qui.") +
    quick("classifiche", "classifiche", "Guarda la classifica", "Gruppi e persone, dal primo all'ultimo.") +
    quick("regolamento", "regolamento", "Leggi le regole", "Cosa vale punti positivi e cosa negativi.") +
    quick("persone", "persone", "Chi è online", onlineCount + (onlineCount === 1 ? " persona online ora." : " persone online ora.")) +
    "</div>";

  html += '<section class="card"><div class="section-title"><h2>Ultime azioni approvate</h2>' +
    '<button type="button" class="ghost" data-action="nav" data-view="cronologia">Cronologia</button></div>';
  html += recent.length ? '<div class="list">' + recent.map(actionRow).join("") + "</div>"
    : '<div class="empty">Ancora nessuna azione approvata.<br>Segnala la prima con il tasto Segnala.</div>';
  html += "</section>";
  return html;
}
function actionRow(a) {
  const target = userById(a.targetId);
  return '<div class="row-item">' + avatarHtml(target || { firstName: a.targetName, lastName: "" }, "small-av", false) +
    '<div class="row-main"><div class="row-title">' + esc(a.targetName) + " — " + esc(a.ruleTitle) + "</div>" +
    '<div class="row-sub">Segnalata da ' + esc(a.reporterName) +
    (a.decidedByName ? " · approvata da " + esc(a.decidedByName) : "") +
    " · " + fmtDate(a.decidedAt || a.createdAt) +
    (a.note ? "<br>Nota: " + esc(a.note) : "") + "</div></div>" + pointsPill(a.points) + "</div>";
}

/* ---------------- Altro ---------------- */
function altroView() {
  const pending = pendingCounts();
  const row = (view, title, desc, badge) =>
    '<button type="button" class="menu-row" data-action="nav" data-view="' + view + '">' +
    '<span class="m-icon">' + ICONS[view] + '</span>' +
    '<span class="m-main"><span class="m-title">' + title + '</span>' +
    '<span class="m-desc">' + desc + "</span></span>" +
    (badge ? '<span class="m-badge">' + badge + "</span>" : "") +
    '<span class="chev" aria-hidden="true">›</span></button>';
  let html = screenHead("Altro", "Le altre sezioni dell'app, spiegate una per una.");
  html += '<div class="menu-list">' +
    row("cronologia", "Cronologia", "Tutte le azioni approvate e i punti dati o tolti.") +
    row("persone", "Persone online", "Chi è nell'app in questo momento e i punti di ognuno.") +
    row("gruppi", "Gruppi", "I gruppi della classe, chi ne fa parte e i loro punti.") +
    row("notifiche", "Notifiche", "Registrazioni, segnalazioni e approvazioni recenti.", unreadCount() || "") +
    (isRepUser(S.me)
      ? row("gestione", "Gestione", "Per i rappresentanti: approva registrazioni e azioni.",
          (pending.registrations + pending.actions) || "")
      : "") +
    row("profilo", "Profilo", "Foto, password, suoni e uscita dall'account.") +
    "</div>";
  return html;
}

/* ---------------- Classifica e Regole ---------------- */
function rankRow(rank, mainHtml, pill) {
  return '<div class="row-item"><span class="rank-num ' +
    (rank === 1 ? "first" : rank === 2 ? "second" : rank === 3 ? "third" : "") + '">' + rank + "</span>" +
    mainHtml + pill + "</div>";
}
function classificheView() {
  const points = computePoints(S.users, S.actions);
  const groupRanking = rankGroups(S.groups, points);
  const studentRanking = rankStudents(S.users, points);
  let html = screenHead("Classifica",
    "I punti del gruppo sono la somma dei punti dei suoi membri. Vince il gruppo con più punti.");
  html += '<section class="card"><h2>Gruppi</h2>';
  html += groupRanking.length ? '<div class="list">' + groupRanking.map((r, i) => {
    const leader = userById(r.group.leaderId);
    const members = (r.group.memberIds || []).map((id) => {
      const u = userById(id); return u ? esc(fullName(u)) : "";
    }).filter(Boolean).join(", ");
    return rankRow(i + 1,
      '<div class="row-main"><div class="row-title">' + esc(r.group.name) + "</div>" +
      '<div class="row-sub">' + (members || "Nessuna persona per ora") +
      (leader ? "<br>Rappresentante: " + esc(fullName(leader)) : "") + "</div></div>",
      pointsPill(r.points));
  }).join("") + "</div>" : '<div class="empty">Nessun gruppo creato per ora.</div>';
  html += '</section><section class="card"><h2>Persone</h2>';
  html += studentRanking.length ? '<div class="list">' + studentRanking.map((r, i) => {
    const g = groupOfUser(S.groups, r.user.id);
    return rankRow(i + 1,
      avatarHtml(r.user, "small-av", true) +
      '<div class="row-main"><div class="row-title">' + esc(fullName(r.user)) + roleTags(r.user) + "</div>" +
      '<div class="row-sub">' + (g ? esc(g.name) : "Senza gruppo") + "</div></div>",
      pointsPill(r.points));
  }).join("") + "</div>" : '<div class="empty">Nessuno studente approvato per ora.</div>';
  html += "</section>";
  return html;
}
function regolamentoView() {
  const positive = S.rules.filter((r) => r.points > 0).sort((a, b) => b.points - a.points);
  const negative = S.rules.filter((r) => r.points < 0).sort((a, b) => a.points - b.points);
  const ruleRow = (r) => '<div class="row-item"><div class="row-main"><div class="row-title">' + esc(r.title) + "</div>" +
    (r.createdByName ? '<div class="row-sub">Aggiunta da ' + esc(r.createdByName) + "</div>" : "") + "</div>" +
    pointsPill(r.points) +
    (isAdminUser(S.me) ? '<button type="button" class="danger small-btn" data-action="delete-rule" data-id="' + r.id + '">Elimina</button>' : "") +
    "</div>";
  let html = screenHead("Regole",
    "Ogni regola vale dei punti, da -15 a +15. I punti arrivano solo dopo l'approvazione di un rappresentante.");
  if (isRepUser(S.me)) html += ruleFormCard();
  html += '<section class="card"><h2>Azioni positive</h2>' +
    (positive.length ? '<div class="list">' + positive.map(ruleRow).join("") + "</div>"
      : '<div class="empty">Nessuna regola positiva per ora.</div>') + "</section>";
  html += '<section class="card"><h2>Azioni negative</h2>' +
    (negative.length ? '<div class="list">' + negative.map(ruleRow).join("") + "</div>"
      : '<div class="empty">Nessuna regola negativa per ora.</div>') + "</section>";
  return html;
}
function ruleFormCard() {
  let options = "";
  for (let p = 15; p >= -15; p--) {
    if (p === 0) continue;
    options += '<option value="' + p + '"' + (p === 1 ? " selected" : "") + ">" + fmtPoints(p) + " punti</option>";
  }
  return '<details class="card disclosure"><summary>Aggiungi una regola</summary>' +
    '<div class="disclosure-body">' +
    '<p class="muted small">Solo i rappresentanti di classe possono farlo. La regola compare subito per tutti.</p>' +
    '<form data-form="create-rule"><label for="rule-title">Titolo breve della regola</label>' +
    '<input id="rule-title" name="title" maxlength="90" placeholder="Esempio: aiutare un compagno in un esercizio" required>' +
    '<label for="rule-points">Quanto vale?</label><select id="rule-points" name="points">' + options + "</select>" +
    '<div class="actions-row"><button type="submit">Aggiungi alle regole</button></div></form></div></details>';
}

/* ---------------- Segnala ---------------- */
function azioniView() {
  const students = approvedStudents().filter((u) => u.id !== S.me.id);
  const positive = S.rules.filter((r) => r.points > 0).sort((a, b) => b.points - a.points);
  const negative = S.rules.filter((r) => r.points < 0).sort((a, b) => a.points - b.points);
  let html = screenHead("Segnala un'azione",
    "Tre passaggi semplici. Un rappresentante dovrà approvare prima che i punti vengano assegnati.");
  html += '<section class="card">';
  if (S.me.silenced) {
    html += '<div class="error-box">Sei silenziato: per ora non puoi segnalare azioni. Parlane con un rappresentante.</div>';
  } else if (!students.length) {
    html += '<div class="empty">Non ci sono ancora altri studenti approvati da scegliere.</div>';
  } else if (!S.rules.length) {
    html += '<div class="empty">Le regole sono vuote: un rappresentante deve prima aggiungerle.</div>';
  } else {
    const choiceGroup = (title, cls, list) => !list.length ? "" :
      '<div class="choice-group"><p class="choice-group-title ' + cls + '">' + title + "</p>" +
      '<div class="choice-list">' + list.map((r) =>
        '<label class="choice-item"><input type="radio" name="ruleId" value="' + r.id + '" required>' +
        '<span class="c-title">' + esc(r.title) + "</span>" + pointsPill(r.points) + "</label>").join("") +
      "</div></div>";
    html += '<form data-form="report-action">' +
      '<div class="step"><div class="step-head"><span class="step-num">1</span>' +
      '<span><span class="step-title">Chi?</span><br><span class="step-desc">Il compagno che ha fatto l\'azione.</span></span></div>' +
      '<select id="action-target" name="targetId" required aria-label="Chi ha fatto l\'azione">' +
      students.map((u) => '<option value="' + u.id + '">' + esc(fullName(u)) + "</option>").join("") + "</select></div>" +
      '<div class="step"><div class="step-head"><span class="step-num">2</span>' +
      '<span><span class="step-title">Cosa ha fatto?</span><br><span class="step-desc">Scegli una regola dalla lista.</span></span></div>' +
      choiceGroup("Azioni positive", "pos", positive) +
      choiceGroup("Azioni negative", "neg", negative) +
      "</div>" +
      '<div class="step"><div class="step-head"><span class="step-num">3</span>' +
      '<span><span class="step-title">Invia</span><br><span class="step-desc">La nota è facoltativa.</span></span></div>' +
      '<textarea id="action-note" name="note" maxlength="240" placeholder="Nota facoltativa. Esempio: ha aiutato Marco con i compiti" aria-label="Nota facoltativa"></textarea>' +
      '<div class="actions-row"><button type="submit">Invia la segnalazione</button></div></div></form>';
  }
  html += "</section>";
  if (isRepUser(S.me)) html += pendingActionsCard();
  const mine = S.actions.filter((a) => a.reporterId === S.me.id)
    .sort((a, b) => b.createdAt - a.createdAt).slice(0, 10);
  html += '<section class="card"><h2>Le tue segnalazioni</h2>' +
    (mine.length ? '<div class="list">' + mine.map((a) =>
      '<div class="row-item"><div class="row-main"><div class="row-title">' + esc(a.targetName) + " — " + esc(a.ruleTitle) + "</div>" +
      '<div class="row-sub">' + fmtDate(a.createdAt) + " · " +
      (a.status === "pending" ? "In attesa di approvazione" : a.status === "approved" ? "Approvata" : "Non approvata") +
      "</div></div>" + pointsPill(a.points) + "</div>").join("") + "</div>"
      : '<div class="empty">Non hai ancora segnalato nessuna azione.</div>') + "</section>";
  return html;
}
function pendingActionsCard() {
  const pending = S.actions.filter((a) => a.status === "pending")
    .sort((a, b) => a.createdAt - b.createdAt);
  let html = '<section class="card"><h2>Azioni da approvare (' + pending.length + ")</h2>";
  if (!pending.length) {
    html += '<div class="empty">Nessuna azione in attesa. Tutto a posto.</div>';
  } else {
    html += '<div class="list">' + pending.map((a) =>
      '<div class="row-item"><div class="row-main"><div class="row-title">' + esc(a.targetName) + " — " + esc(a.ruleTitle) + "</div>" +
      '<div class="row-sub">Segnalata da ' + esc(a.reporterName) + " · " + fmtDate(a.createdAt) +
      (a.note ? "<br>Nota: " + esc(a.note) : "") + "</div></div>" + pointsPill(a.points) +
      '<div class="inline-actions">' +
      '<button type="button" class="small-btn" data-action="decide-action" data-id="' + a.id + '" data-decision="approved">Approva</button>' +
      '<button type="button" class="danger small-btn" data-action="decide-action" data-id="' + a.id + '" data-decision="rejected">Rifiuta</button>' +
      "</div></div>").join("") + "</div>";
  }
  return html + "</section>";
}

/* ---------------- Sezioni secondarie ---------------- */
function cronologiaView() {
  const students = approvedStudents();
  let list = S.actions.filter((a) => a.status === "approved");
  if (historyFilter) list = list.filter((a) => a.targetId === historyFilter);
  list = list.sort((a, b) => (b.decidedAt || b.createdAt) - (a.decidedAt || a.createdAt));
  return screenHead("Cronologia", "Tutte le azioni approvate, con i punti assegnati o tolti.") +
    '<section class="card"><label for="history-filter" style="margin-top:0">Mostra solo le azioni di</label>' +
    '<select id="history-filter" data-change="history-filter">' +
    '<option value="">Tutta la classe</option>' +
    students.map((u) => '<option value="' + u.id + '"' + (historyFilter === u.id ? " selected" : "") + ">" +
      esc(fullName(u)) + "</option>").join("") + "</select></section>" +
    '<section class="card">' +
    (list.length ? '<div class="list">' + list.map(actionRow).join("") + "</div>"
      : '<div class="empty">Nessuna azione approvata da mostrare.</div>') + "</section>";
}
function personeView() {
  const points = computePoints(S.users, S.actions);
  const now = Date.now();
  const people = S.users.filter((u) => u.status === "approved")
    .sort((a, b) => {
      const ao = now - (a.lastSeen || 0) < ONLINE_WINDOW_MS ? 0 : 1;
      const bo = now - (b.lastSeen || 0) < ONLINE_WINDOW_MS ? 0 : 1;
      return ao - bo || fullName(a).localeCompare(fullName(b), "it");
    });
  const onlineCount = people.filter((u) => now - (u.lastSeen || 0) < ONLINE_WINDOW_MS).length;
  let html = screenHead("Persone online",
    onlineCount + (onlineCount === 1 ? " persona online" : " persone online") + " in questo momento, con i punti di ognuno.");
  html += '<section class="card"><div class="list">' + people.map((u) => {
    const online = now - (u.lastSeen || 0) < ONLINE_WINDOW_MS;
    const g = groupOfUser(S.groups, u.id);
    let controls = "";
    if (isRepUser(S.me) && !u.isAdmin && u.id !== S.me.id) {
      controls += '<button type="button" class="secondary small-btn" data-action="toggle-silence" data-id="' + u.id + '">' +
        (u.silenced ? "Riattiva" : "Silenzia") + "</button>";
    }
    if (isAdminUser(S.me) && u.role === "student" && !u.isAdmin) {
      controls += '<button type="button" class="secondary small-btn" data-action="toggle-rep" data-id="' + u.id + '">' +
        (u.isClassRep ? "Togli rappresentante" : "Fai rappresentante") + "</button>";
    }
    if (isAdminUser(S.me) && u.id !== S.me.id) {
      controls += '<button type="button" class="secondary small-btn" data-action="rename-user" data-id="' + u.id + '">Correggi nome</button>';
    }
    return '<div class="row-item">' + avatarHtml(u, "small-av", true) +
      '<div class="row-main"><div class="row-title">' + esc(fullName(u)) + roleTags(u) + "</div>" +
      '<div class="row-sub">' + (online ? "Online ora" : "Non online") +
      (g ? " · " + esc(g.name) : "") +
      (u.role === "student" ? " · " + (points[u.id] || 0) + " punti" : "") + "</div></div>" +
      (controls ? '<div class="inline-actions">' + controls + "</div>" : "") + "</div>";
  }).join("") + "</div></section>";
  if (isRepUser(S.me)) {
    html += '<section class="card"><h2>Per i rappresentanti</h2>' +
      '<p class="muted" style="margin:0">Se qualcuno spamma segnalazioni o segnala cose non vere, puoi silenziarlo: non potrà più segnalare azioni finché non lo riattivi.' +
      (isAdminUser(S.me) ? " Solo tu, Simone, puoi nominare altri rappresentanti e correggere i nomi. Le password degli altri restano private." : "") +
      "</p></section>";
  }
  return html;
}
function gruppiView() {
  const points = computePoints(S.users, S.actions);
  const ranking = rankGroups(S.groups, points);
  let html = screenHead("Gruppi",
    "Simone crea i gruppi e assegna le persone. Il rappresentante di ogni gruppo può cambiarne il nome.");
  if (isAdminUser(S.me)) {
    html += '<details class="card disclosure"><summary>Crea un nuovo gruppo</summary>' +
      '<div class="disclosure-body"><form data-form="create-group">' +
      '<label for="group-name" style="margin-top:0">Nome del gruppo</label>' +
      '<input id="group-name" name="name" maxlength="60" placeholder="Esempio: Gruppo A" required>' +
      '<div class="actions-row"><button type="submit">Crea gruppo</button></div></form></div></details>';
  }
  if (!ranking.length) {
    html += '<section class="card"><div class="empty">Nessun gruppo creato per ora.</div></section>';
    return html;
  }
  html += ranking.map((r, i) => {
    const g = r.group;
    const leader = userById(g.leaderId);
    const members = (g.memberIds || []).map(userById).filter(Boolean);
    let card = '<section class="card"><div class="section-title"><h2>' + (i + 1) + "° — " + esc(g.name) + "</h2>" +
      pointsPill(r.points) + "</div>" +
      '<p class="muted small">Rappresentante del gruppo: <strong>' +
      (leader ? esc(fullName(leader)) : "non ancora nominato") + "</strong></p>";
    card += members.length ? '<div class="list">' + members.map((u) =>
      '<div class="row-item">' + avatarHtml(u, "small-av", true) +
      '<div class="row-main"><div class="row-title">' + esc(fullName(u)) +
      (g.leaderId === u.id ? '<span class="tag gold">Rappresentante</span>' : "") + "</div></div>" +
      pointsPill(points[u.id] || 0) + "</div>").join("") + "</div>"
      : '<div class="empty">Nessuna persona in questo gruppo per ora.</div>';
    if (g.leaderId === S.me.id && !isAdminUser(S.me)) {
      card += '<hr class="sep"><form data-form="rename-group" data-id="' + g.id + '">' +
        '<label style="margin-top:0">Nuovo nome del tuo gruppo</label>' +
        '<input name="name" maxlength="60" value="' + esc(g.name) + '" required>' +
        '<div class="actions-row"><button type="submit" class="secondary">Cambia nome</button></div></form>';
    }
    if (isAdminUser(S.me)) {
      const students = approvedStudents();
      card += '<hr class="sep"><details class="disclosure" style="box-shadow:none;border:0;margin:0">' +
        "<summary style=\"padding:4px 0\">Modifica gruppo</summary>" +
        '<div class="disclosure-body" style="padding:8px 0 0">' +
        '<form data-form="manage-group" data-id="' + g.id + '">' +
        '<label style="margin-top:0">Nome del gruppo</label><input name="name" maxlength="60" value="' + esc(g.name) + '" required>' +
        "<label>Persone nel gruppo</label>" +
        '<div class="check-list">' + students.map((u) => {
          const other = groupOfUser(S.groups, u.id);
          const inThis = (g.memberIds || []).includes(u.id);
          return '<label class="check-item"><input type="checkbox" name="member" value="' + u.id + '"' +
            (inThis ? " checked" : "") + ">" + avatarHtml(u, "small-av", false) +
            "<span>" + esc(fullName(u)) +
            (other && !inThis ? ' <span class="muted small">(ora in ' + esc(other.name) + ")</span>" : "") +
            "</span></label>";
        }).join("") + "</div>" +
        '<label>Rappresentante del gruppo</label><select name="leaderId">' +
        '<option value="">Nessuno per ora</option>' +
        students.map((u) => '<option value="' + u.id + '"' + (g.leaderId === u.id ? " selected" : "") + ">" +
          esc(fullName(u)) + "</option>").join("") + "</select>" +
        '<p class="help">Il rappresentante deve essere una delle persone del gruppo.</p>' +
        '<div class="actions-row"><button type="submit">Salva gruppo</button>' +
        '<button type="button" class="danger" data-action="delete-group" data-id="' + g.id + '">Elimina gruppo</button></div></form>' +
        "</div></details>";
    }
    return card + "</section>";
  }).join("");
  return html;
}
function notificheView() {
  const list = S.notifications.filter((n) => notificationRelevant(n, S.me))
    .sort((a, b) => b.createdAt - a.createdAt).slice(0, 60);
  const canAsk = typeof Notification !== "undefined" && Notification.permission === "default";
  let html = screenHead("Notifiche",
    "Registrazioni, segnalazioni e approvazioni, in tempo reale.");
  if (canAsk) {
    html += '<section class="card"><p class="muted">Vuoi riceverle anche fuori dall\'app, sul telefono o sul computer?</p>' +
      '<div class="actions-row"><button type="button" class="gold" data-action="enable-notifications">' +
      "Attiva le notifiche del dispositivo</button></div></section>";
  } else if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    html += '<div class="ok-box">Notifiche del dispositivo attive.</div>';
  }
  html += '<section class="card">';
  html += list.length ? '<div class="list">' + list.map((n) => {
    const unread = !(n.readBy || []).includes(S.me.id);
    return '<div class="row-item"><div class="row-main"><div class="row-title" style="font-weight:600">' + esc(n.text) +
      (unread ? '<span class="tag red">Nuova</span>' : "") + "</div>" +
      '<div class="row-sub">' + fmtDate(n.createdAt) + "</div></div></div>";
  }).join("") + "</div>" : '<div class="empty">Nessuna notifica per ora.</div>';
  return html + "</section>";
}
function gestioneView() {
  const pendingUsers = S.users.filter((u) => u.status === "pending")
    .sort((a, b) => a.createdAt - b.createdAt);
  let html = screenHead("Gestione",
    "Per i rappresentanti: qui approvi le registrazioni e le azioni segnalate.");
  html += '<section class="card"><h2>Registrazioni da approvare (' + pendingUsers.length + ")</h2>";
  if (!pendingUsers.length) {
    html += '<div class="empty">Nessuna registrazione in attesa.</div>';
  } else {
    html += '<div class="list">' + pendingUsers.map((u) => {
      const can = canApproveUser(S.me, u);
      return '<div class="row-item">' + avatarHtml(u, "small-av", false) +
        '<div class="row-main"><div class="row-title">' + esc(fullName(u)) + roleTags(u) + "</div>" +
        '<div class="row-sub">Registrato il ' + fmtDate(u.createdAt) +
        (u.role === "teacher" && !isAdminUser(S.me) ? " · può approvarlo solo Simone" : "") + "</div></div>" +
        (can ? '<div class="inline-actions">' +
          '<button type="button" class="small-btn" data-action="approve-user" data-id="' + u.id + '">Approva</button>' +
          '<button type="button" class="danger small-btn" data-action="reject-user" data-id="' + u.id + '">Rifiuta</button></div>' : "") +
        "</div>";
    }).join("") + "</div>";
  }
  html += "</section>";
  html += pendingActionsCard();
  html += ruleFormCard();
  if (isAdminUser(S.me)) {
    html += '<section class="card"><h2>Poteri dell\'amministratore</h2>' +
      '<p class="muted">In Persone nomini i rappresentanti, silenzi chi spamma e correggi i nomi. ' +
      "In Gruppi crei i gruppi e assegni le persone. Le password degli altri restano private.</p>" +
      '<div class="actions-row"><button type="button" class="secondary" data-action="nav" data-view="persone">Vai a Persone</button>' +
      '<button type="button" class="secondary" data-action="nav" data-view="gruppi">Vai a Gruppi</button></div></section>';
  }
  return html;
}
function profiloView() {
  const me = S.me;
  const photo = profilePhotoDraft !== null ? profilePhotoDraft : me.photo;
  const points = computePoints(S.users, S.actions);
  const g = groupOfUser(S.groups, me.id);
  return screenHead("Profilo", "La tua foto, la password e le impostazioni.") +
    '<section class="card"><div class="photo-row" style="margin-top:0">' +
    avatarHtml(Object.assign({}, me, { photo }), "large", true) +
    '<div><div class="row-title" style="font-size:18px">' + esc(fullName(me)) + roleTags(me) + "</div>" +
    '<div class="row-sub">' + (me.role === "teacher"
      ? "Vedi solo regole e classifica."
      : (points[me.id] || 0) + " punti" + (g ? " · " + esc(g.name) : " · senza gruppo")) + "</div></div></div>" +
    '<form data-form="profile-photo"><label for="profile-photo-input">Cambia foto profilo</label>' +
    '<input id="profile-photo-input" type="file" accept="image/*">' +
    '<div class="actions-row"><button type="submit">Salva foto</button>' +
    '<button type="button" class="secondary" data-action="remove-photo">Togli foto</button></div></form></section>' +
    '<section class="card"><h2>Cambia password</h2>' +
    '<form data-form="change-password">' +
    '<label for="current-password" style="margin-top:0">Password attuale</label>' +
    '<input id="current-password" name="currentPassword" type="password" autocomplete="current-password" required>' +
    '<label for="new-password">Nuova password</label>' +
    '<input id="new-password" name="newPassword" type="password" autocomplete="new-password" required minlength="6">' +
    '<p class="help">Almeno 6 caratteri.</p>' +
    '<label for="new-password2">Ripeti la nuova password</label>' +
    '<input id="new-password2" name="newPassword2" type="password" autocomplete="new-password" required minlength="6">' +
    '<div class="actions-row"><button type="submit">Cambia password</button></div></form></section>' +
    '<section class="card"><h2>Suoni e notifiche</h2>' +
    '<div class="actions-row" style="margin-top:0"><button type="button" class="secondary" data-action="toggle-sound">' +
    (Sound.enabled ? "Disattiva i suoni" : "Attiva i suoni") + "</button>" +
    (typeof Notification !== "undefined" && Notification.permission === "default"
      ? '<button type="button" class="gold" data-action="enable-notifications">Attiva notifiche dispositivo</button>' : "") +
    "</div></section>" +
    '<section class="card"><h2>Uscita</h2>' +
    '<p class="muted">Su questo dispositivo l\'accesso viene ricordato. Se esci, per rientrare servono nome, cognome e password.</p>' +
    '<div class="actions-row"><button type="button" class="danger" data-action="logout">Esci dal tuo account</button></div></section>';
}


/* ---------------- Foto profilo: ridimensiona e comprimi ---------------- */
function processPhotoFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) { resolve(""); return; }
    if (!file.type.startsWith("image/")) { reject(new Error("Scegli un file immagine.")); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const size = 256;
      const scale = Math.min(1, size / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Non riesco a leggere questa immagine.")); };
    img.src = url;
  });
}
function bindAuthPhoto() {
  const input = document.getElementById("reg-photo");
  if (!input) return;
  input.addEventListener("change", async () => {
    try {
      pendingPhoto = await processPhotoFile(input.files[0]);
      const preview = document.getElementById("reg-photo-preview");
      if (preview) preview.innerHTML = avatarHtml({ firstName: "?", lastName: "", photo: pendingPhoto }, "large", false);
      Sound.success();
    } catch (e) { showToast("Foto non valida", e.message); Sound.error(); }
  });
}

/* ---------------- Toast e notifiche ---------------- */
function showToast(title, text) {
  const box = document.getElementById("toasts");
  if (!box) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = "<strong>" + esc(title) + "</strong>" + esc(text);
  el.addEventListener("click", () => el.remove());
  box.appendChild(el);
  setTimeout(() => {
    el.classList.add("leaving");
    setTimeout(() => el.remove(), 350);
  }, 5200);
}
function checkNewNotifications() {
  if (!S || !S.me) { seenNotificationIds = null; lastMeId = null; return; }
  if (lastMeId !== S.me.id) {
    lastMeId = S.me.id;
    seenNotificationIds = new Set(S.notifications.map((n) => n.id));
    return;
  }
  if (!seenNotificationIds) seenNotificationIds = new Set();
  S.notifications.forEach((n) => {
    if (seenNotificationIds.has(n.id)) return;
    seenNotificationIds.add(n.id);
    if (notificationRelevant(n, S.me) && !(n.readBy || []).includes(S.me.id)) {
      showToast("Classe 1B", n.text);
      Sound.notify();
      if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
        try { new Notification("Classe 1B", { body: n.text }); } catch (e) {}
      }
    }
  });
}

/* ---------------- Eventi ---------------- */
async function run(action, successText) {
  try {
    const result = await action();
    if (successText) { showToast("Fatto", successText); Sound.success(); }
    return result;
  } catch (e) {
    showToast("Attenzione", e.message || "Qualcosa non ha funzionato.");
    Sound.error();
    throw e;
  }
}
function bindEvents() {
  document.addEventListener("click", async (event) => {
    const btn = event.target.closest("[data-action]");
    Sound.ensure();
    if (event.target.closest("button")) Sound.click();
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    try {
      if (action === "nav") { currentView = btn.dataset.view; render(); window.scrollTo({ top: 0, behavior: "smooth" }); }
      else if (action === "auth-tab") { authTab = btn.dataset.tab; authError = ""; render(); }
      else if (action === "logout") {
        profilePhotoDraft = null; authTab = "login"; authError = ""; currentView = "home";
        await run(() => store.logout());
      }
      else if (action === "delete-registration") {
        if (confirm("Vuoi eliminare questa registrazione e riprovare?")) await run(() => store.deleteOwnRegistration());
      }
      else if (action === "approve-user") await run(() => store.setUserStatus(id, "approved"), "Account approvato.");
      else if (action === "reject-user") {
        if (confirm("Vuoi rifiutare questa registrazione?")) await run(() => store.setUserStatus(id, "rejected"), "Registrazione rifiutata.");
      }
      else if (action === "decide-action") {
        await run(() => store.decideAction(id, btn.dataset.decision),
          btn.dataset.decision === "approved" ? "Azione approvata, punti aggiornati per tutti." : "Azione rifiutata.");
      }
      else if (action === "delete-rule") {
        if (confirm("Vuoi eliminare questa regola dal regolamento?")) await run(() => store.deleteRule(id), "Regola eliminata.");
      }
      else if (action === "toggle-silence") await run(() => store.toggleSilence(id), "Fatto.");
      else if (action === "toggle-rep") await run(() => store.toggleClassRep(id), "Fatto.");
      else if (action === "rename-user") {
        const target = userById(id);
        if (!target) return;
        const firstName = prompt("Nome corretto:", target.firstName);
        if (firstName === null) return;
        const lastName = prompt("Cognome corretto:", target.lastName);
        if (lastName === null) return;
        await run(() => store.renameUser(id, firstName, lastName), "Nome corretto. Ora deve accedere con il nome nuovo.");
      }
      else if (action === "delete-group") {
        if (confirm("Vuoi eliminare questo gruppo? I punti delle persone restano.")) {
          await run(() => store.deleteGroup(id), "Gruppo eliminato.");
        }
      }
      else if (action === "remove-photo") {
        profilePhotoDraft = "";
        await run(() => store.updatePhoto(""), "Foto rimossa.");
        profilePhotoDraft = null;
      }
      else if (action === "toggle-sound") {
        Sound.enabled = !Sound.enabled;
        try { localStorage.setItem(SOUND_KEY, Sound.enabled ? "1" : "0"); } catch (e) {}
        if (Sound.enabled) Sound.success();
        render();
      }
      else if (action === "enable-notifications") {
        if (typeof Notification === "undefined") {
          showToast("Notifiche", "Questo browser non supporta le notifiche del dispositivo. Le vedrai comunque qui nell'app.");
        } else {
          const permission = await Notification.requestPermission();
          showToast("Notifiche", permission === "granted"
            ? "Notifiche attive: le riceverai anche fuori dall'app."
            : "Notifiche non attivate. Le vedrai comunque qui nell'app.");
          render();
        }
      }
    } catch (e) { /* messaggio già mostrato */ }
  });

  document.addEventListener("change", async (event) => {
    const el = event.target;
    if (el.dataset && el.dataset.change === "history-filter") {
      historyFilter = el.value;
      render();
    }
    if (el.id === "profile-photo-input" && el.files && el.files[0]) {
      try {
        profilePhotoDraft = await processPhotoFile(el.files[0]);
        render();
        showToast("Foto pronta", "Premi Salva foto per confermare.");
      } catch (e) { showToast("Foto non valida", e.message); Sound.error(); }
    }
  });

  document.addEventListener("submit", async (event) => {
    const form = event.target.closest("[data-form]");
    if (!form) return;
    event.preventDefault();
    Sound.ensure();
    const data = new FormData(form);
    const kind = form.dataset.form;
    try {
      if (kind === "login") {
        authError = "";
        await store.login({
          firstName: data.get("firstName"), lastName: data.get("lastName"), password: data.get("password")
        });
        currentView = "home";
        render();
        Sound.success();
      } else if (kind === "register") {
        authError = "";
        if (data.get("password") !== data.get("password2")) throw new Error("Le due password non sono uguali.");
        await store.register({
          firstName: data.get("firstName"), lastName: data.get("lastName"),
          password: data.get("password"), role: data.get("role"), photo: pendingPhoto
        });
        pendingPhoto = "";
        currentView = "home";
        render();
        Sound.success();
      } else if (kind === "create-rule") {
        await run(() => store.createRule(data.get("title"), parseInt(data.get("points"), 10)),
          "Regola aggiunta al regolamento di tutti.");
        form.reset();
      } else if (kind === "report-action") {
        await run(() => store.reportAction(data.get("targetId"), data.get("ruleId"), data.get("note")),
          "Segnalazione inviata: un rappresentante deve approvarla.");
        form.reset();
      } else if (kind === "create-group") {
        await run(() => store.createGroup(data.get("name")), "Gruppo creato. Ora assegna le persone.");
        form.reset();
      } else if (kind === "rename-group") {
        await run(() => store.updateGroup(form.dataset.id, { name: data.get("name") }), "Nome del gruppo cambiato.");
      } else if (kind === "manage-group") {
        const memberIds = data.getAll("member");
        await run(() => store.updateGroup(form.dataset.id, {
          name: data.get("name"), memberIds, leaderId: data.get("leaderId") || ""
        }), "Gruppo salvato.");
      } else if (kind === "profile-photo") {
        if (profilePhotoDraft === null) {
          showToast("Foto", "Scegli prima una foto dal telefono o dal computer.");
          return;
        }
        await run(() => store.updatePhoto(profilePhotoDraft), "Foto profilo salvata.");
        profilePhotoDraft = null;
      } else if (kind === "change-password") {
        if (data.get("newPassword") !== data.get("newPassword2")) throw new Error("Le due nuove password non sono uguali.");
        await run(() => store.changePassword(data.get("currentPassword"), data.get("newPassword")),
          "Password cambiata.");
        form.reset();
      }
    } catch (e) {
      if (kind === "login" || kind === "register") {
        authError = e.message;
        render();
      } else {
        showToast("Attenzione", e.message || "Qualcosa non ha funzionato.");
      }
      Sound.error();
    }
  });
}

/* ---------------- Avvio ---------------- */
function initApp() {
  try { Sound.enabled = localStorage.getItem(SOUND_KEY) !== "0"; } catch (e) {}
  const config = (typeof window !== "undefined" && window.APP_CONFIG && window.APP_CONFIG.firebaseConfig) || {};
  const firebaseReady = !!(config.apiKey && config.projectId &&
    typeof firebase !== "undefined" && firebase.initializeApp);
  store = firebaseReady ? new FirebaseStore(config) : new LocalStore(window.localStorage);
  bindEvents();
  store.onState((state) => {
    S = state;
    checkNewNotifications();
    render();
  });
  setInterval(() => { if (store && S && S.me) store.heartbeat(); }, 20000);
  setInterval(() => {
    if (S && S.me && S.me.status === "approved" && currentView === "persone") render();
  }, 30000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && store && S && S.me) store.heartbeat();
  });
}
if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initApp);
  else initApp();
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    slugifyName, fullName, validateRulePoints, computePoints, groupPoints,
    rankGroups, rankStudents, groupOfUser, canApproveUser, isAdminUser,
    isRepUser, notificationRelevant, LocalStore, emptyDemoData, ADMIN_SLUG
  };
}
