"use strict";
/* Classe 1B - Punti
   App statica per GitHub Pages, collegata a Firebase (Auth + Firestore).
   Se config.js non e' compilato usa dati locali sul dispositivo.
   Nessuna password viene salvata in chiaro da questa app:
   in locale si salva solo un hash con salt; online le gestisce Firebase Auth. */

const ADMIN_SLUG = "simone.rusticali";
const DEMO_KEY = "classe1b_demo_v1";
const SESSION_KEY = "classe1b_session_v1";
const SOUND_KEY = "classe1b_sound_v1";
const NOTIFICATIONS_KEY = "classe1b_notifications_v1";
const ONLINE_WINDOW_MS = 45000;
const APP_VERSION = 29;
const APP_VERSION_LABEL = "v29";
const ANDROID_APK_URL = "classe-1b-punti.apk";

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
const DEFAULT_RULES = [
  { id: "regola-aiuto", title: "Aiutare un compagno in un esercizio", points: 2 },
  { id: "regola-partecipare", title: "Partecipare bene alla lezione", points: 1 },
  { id: "regola-rutto", title: "Rutto in classe", points: -1 },
  { id: "regola-disturbare", title: "Disturbare la lezione", points: -2 }
];
const ACCOUNT_DELETE_ONLY_ADMIN_MESSAGE =
  "Solo l'amministratore può eliminare un account. Se hai problemi chiedi a Simone.";
function canDeleteAccount(actor, target) {
  // Solo Simone/amministratore elimina account altrui. Rappresentanti,
  // studenti e professoressa non eliminano account; nessuno elimina
  // se stesso e l'amministratore non viene mai eliminato da qui.
  return !!(actor && target && actor.id !== target.id && !target.isAdmin &&
    isAdminUser(actor));
}
function canCleanupOwnPendingRegistration(user) {
  // Pulizia interna senza interfaccia: solo una registrazione ancora
  // in attesa e non amministratore. Un account approvato non si puo'
  // mai cancellare da solo.
  return !!(user && !user.isAdmin && user.status === "pending");
}
function canSilenceUser(actor, target) {
  if (!actor || !target || actor.id === target.id || target.isAdmin) return false;
  if (isAdminUser(actor)) return target.role === "student";
  return isRepUser(actor) && target.role === "student" && !target.isClassRep;
}
function canRenameUser(actor, target) {
  if (!actor || !target || actor.id === target.id || target.isAdmin) return false;
  if (isAdminUser(actor)) return true;
  return isRepUser(actor) && !target.isClassRep;
}
function canManageClassContent(actor) {
  // Gruppi, regole e comunicazioni: rappresentanti e amministratore.
  return isRepUser(actor);
}
const ANNOUNCEMENT_TEXT_MAX = 500;
function cleanAnnouncementText(text) {
  const clean = String(text || "").trim();
  if (!clean) throw new Error("Scrivi la comunicazione.");
  if (clean.length > ANNOUNCEMENT_TEXT_MAX) {
    throw new Error("La comunicazione è troppo lunga: massimo " + ANNOUNCEMENT_TEXT_MAX + " caratteri.");
  }
  return clean;
}
function canSeeAnnouncements(user) {
  return !!(user && user.status === "approved" && user.role === "student");
}
function canSeeOnlineStatus(user) {
  // Solo gli studenti vedono chi e' online, professoressa compresa.
  // La professoressa non vede lo stato online di nessuno.
  return !!(user && user.status === "approved" && user.role === "student");
}
function comparePeopleBySurname(a, b) {
  const bySurname = String(a && a.lastName || "").localeCompare(
    String(b && b.lastName || ""), "it", { sensitivity: "base" });
  if (bySurname) return bySurname;
  const byFirstName = String(a && a.firstName || "").localeCompare(
    String(b && b.firstName || ""), "it", { sensitivity: "base" });
  if (byFirstName) return byFirstName;
  return fullName(a).localeCompare(fullName(b), "it", { sensitivity: "base" });
}
function sortPeopleForViewer(users, viewer) {
  // Come il registro: cognome in ordine alfabetico. Il proprio profilo
  // resta in alto solo nella propria schermata; gli altri lo vedono
  // nella sua posizione normale per cognome.
  return (users || []).slice().sort((a, b) => {
    const aIsViewer = !!(viewer && a.id === viewer.id);
    const bIsViewer = !!(viewer && b.id === viewer.id);
    if (aIsViewer !== bIsViewer) return aIsViewer ? -1 : 1;
    return comparePeopleBySurname(a, b);
  });
}
function presenceLastSeen(user, presence) {
  if (!user) return 0;
  if (presence && Object.prototype.hasOwnProperty.call(presence, user.id)) {
    const value = presence[user.id];
    return Number(value && typeof value === "object" ? value.lastSeen : value) || 0;
  }
  // Compatibilita' breve con le versioni vecchie ancora aperte.
  return Number(user.lastSeen) || 0;
}
function isUserOnline(user, presence, now) {
  const lastSeen = presenceLastSeen(user, presence);
  return !!lastSeen && ((now || Date.now()) - lastSeen < ONLINE_WINDOW_MS);
}
function canWriteAnnouncements(user) { return isRepUser(user); }
function canDirectAddAction(actor, target) {
  // Un rappresentante aggiunge subito un'azione a un compagno.
  // Se la aggiunge a se stesso serve il consenso dell'altro
  // rappresentante, quindi resta in attesa. Al professore mai:
  // il bersaglio deve essere uno studente approvato.
  return !!(isRepUser(actor) && target && target.status === "approved" &&
    target.role === "student" && actor.id !== target.id);
}
function actionInitialStatus(actor, target) {
  return canDirectAddAction(actor, target) ? "approved" : "pending";
}
function canModifyAction(actor, action) {
  return !!(isRepUser(actor) && action &&
    (action.status === "approved" || action.status === "pending"));
}
function canSeeAppDownloads(user) {
  return !!(user && user.status === "approved" && user.role === "student");
}
const GROUP_MESSAGE_MAX = 500;
function isGroupMember(user, group) {
  return !!(user && user.status === "approved" && user.role === "student" &&
    group && Array.isArray(group.memberIds) && group.memberIds.includes(user.id));
}
function canSeeGroupChat(user, group) { return isGroupMember(user, group); }
function cleanGroupMessageText(text) {
  return String(text || "").trim().slice(0, GROUP_MESSAGE_MAX);
}
function visibleGroupMessages(user, groups, messages) {
  const allowed = new Set((groups || []).filter((g) => canSeeGroupChat(user, g)).map((g) => g.id));
  return (messages || []).filter((m) => allowed.has(m.groupId))
    .slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}
function isNewerAppVersion(latestVersion, currentVersion) {
  return Number(latestVersion) > Number(currentVersion || APP_VERSION);
}
function sortAnnouncements(announcements) {
  return (announcements || []).slice()
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}
function announcementNotificationText(authorName, text) {
  const preview = String(text || "").trim().slice(0, 180);
  return "Nuova comunicazione di " + authorName + ": " + preview;
}
const PASSWORD_MIN_LENGTH = 6;
const PASSWORD_CHANGED_MESSAGE = "Password cambiata: dalla prossima volta entra con quella nuova";
const RECENT_LOGIN_PASSWORD_MESSAGE = "Per sicurezza esci, rientra con la password attuale e subito dopo cambia password da qui: non ti chiederà quella vecchia.";
function validateNewPassword(newPassword, repeatedPassword) {
  if (!newPassword || newPassword.length < PASSWORD_MIN_LENGTH) {
    throw new Error("La nuova password deve avere almeno 6 caratteri.");
  }
  if (repeatedPassword !== undefined && newPassword !== repeatedPassword) {
    throw new Error("Le due nuove password non sono uguali.");
  }
  return true;
}
function isPasswordField(el) {
  if (!el) return false;
  return el.type === "password" ||
    (el.dataset && el.dataset.passwordField === "1") ||
    el.autocomplete === "current-password" ||
    el.autocomplete === "new-password";
}
let zoomLockInstalled = false;
function isInteractiveZoomTarget(target) {
  return !!(target && target.closest &&
    target.closest("button,a,input,select,textarea,label,summary,[data-action],[contenteditable='true']"));
}
function installZoomLock(doc) {
  const targetDoc = doc || (typeof document !== "undefined" ? document : null);
  if (!targetDoc || !targetDoc.addEventListener || zoomLockInstalled) return false;
  zoomLockInstalled = true;
  const prevent = (event) => { if (event && event.preventDefault) event.preventDefault(); };
  // Safari/iOS: niente pinch per ingrandire o rimpicciolire.
  ["gesturestart", "gesturechange", "gestureend"].forEach((type) => {
    targetDoc.addEventListener(type, prevent, { passive: false });
  });
  // Altri browser: blocca solo gesti con piu' dita; scroll, tocchi,
  // form e scelta foto con un dito restano normali.
  ["touchstart", "touchmove"].forEach((type) => {
    targetDoc.addEventListener(type, (event) => {
      if (event.touches && event.touches.length > 1) prevent(event);
    }, { passive: false });
  });
  // Doppio tocco zoom sulle parti non interattive. Pulsanti, campi e
  // controlli restano toccabili anche rapidamente.
  let lastTouchEndAt = 0;
  let lastTouchX = 0;
  let lastTouchY = 0;
  targetDoc.addEventListener("touchend", (event) => {
    const touch = event.changedTouches && event.changedTouches[0];
    const now = Date.now();
    const x = touch ? touch.clientX : 0;
    const y = touch ? touch.clientY : 0;
    const closeToLast = Math.abs(x - lastTouchX) < 40 && Math.abs(y - lastTouchY) < 40;
    if (now - lastTouchEndAt <= 300 && closeToLast && !isInteractiveZoomTarget(event.target)) {
      prevent(event);
      lastTouchEndAt = 0;
      return;
    }
    lastTouchEndAt = now;
    lastTouchX = x;
    lastTouchY = y;
  }, { passive: false });
  targetDoc.addEventListener("dblclick", (event) => {
    if (!isInteractiveZoomTarget(event.target)) prevent(event);
  }, { passive: false });
  // Trackpad/desktop: pinch arriva spesso come rotella con Ctrl.
  targetDoc.addEventListener("wheel", (event) => {
    if (event.ctrlKey || event.metaKey) prevent(event);
  }, { passive: false });
  targetDoc.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && ["+", "-", "=", "0"].includes(event.key)) {
      prevent(event);
    }
  });
  return true;
}
function friendlyError(error, fallback) {
  const code = error && error.code ? String(error.code) : "";
  const message = error && error.message ? String(error.message) : "";
  if (/permission-denied|insufficient permissions/i.test(code + " " + message)) {
    return "Non hai il permesso di fare questa cosa. Se pensi sia un errore, parlane con Simone.";
  }
  if (/unavailable|network|offline|failed to fetch/i.test(code + " " + message)) {
    return "Connessione non riuscita. Controlla internet e riprova.";
  }
  if (/too-many-requests/i.test(code)) return "Troppi tentativi. Aspetta un po' e riprova.";
  if (/weak-password/i.test(code)) return "La password deve avere almeno 6 caratteri.";
  if (/email-already-in-use/i.test(code)) return "Esiste già un account con questo nome e cognome. Prova ad accedere.";
  if (/requires-recent-login/i.test(code + " " + message)) return RECENT_LOGIN_PASSWORD_MESSAGE;
  if (/^(auth|firestore|storage)\//.test(code)) return fallback || "Qualcosa non ha funzionato. Riprova tra un attimo.";
  return message || fallback || "Qualcosa non ha funzionato. Riprova tra un attimo.";
}
function operationError(error, permissionMessage) {
  const code = error && error.code ? String(error.code) : "";
  const message = error && error.message ? String(error.message) : "";
  if (/permission-denied|insufficient permissions/i.test(code + " " + message)) {
    return new Error(permissionMessage);
  }
  return error;
}
function registrationError(error, slug) {
  const code = error && error.code ? String(error.code) : "";
  const message = error && error.message ? String(error.message) : "";
  if (/permission-denied|insufficient permissions/i.test(code + " " + message)) {
    return slug === ADMIN_SLUG
      ? "Registrazione amministratore bloccata dal database. O l'account amministratore esiste già, oppure le regole di sicurezza Firestore non sono aggiornate: ripubblica le regole e riprova con la stessa password."
      : "Registrazione bloccata dalle regole di sicurezza del database. Simone deve ripubblicare le regole Firestore, poi riprova con la stessa password.";
  }
  return friendlyError(error, "Registrazione non riuscita. Riprova tra un attimo.");
}
function validNameParts(firstName, lastName) {
  const slug = slugifyName(firstName, lastName);
  const parts = slug.split(".").filter(Boolean);
  return parts.length >= 2 ? slug : "";
}
function canApproveUser(actor, target) {
  if (!actor || !target || target.status !== "pending") return false;
  // Anche la professoressa: la approvano i rappresentanti di classe.
  return isRepUser(actor);
}
function localDayKey(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" +
    String(d.getDate()).padStart(2, "0");
}
function sameLocalDay(a, b) {
  return !!a && !!b && localDayKey(a) === localDayKey(b);
}
function fmtTime(ts) {
  if (!ts) return "";
  return new Date(ts).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
}
function canDecideAction(actor, action) {
  return !!(isRepUser(actor) && action && action.status === "pending" &&
    action.reporterId !== actor.id);
}
function canDeleteAction(actor, action) {
  if (!actor || !action || actor.status !== "approved") return false;
  if (isRepUser(actor)) return true;
  // Studente normale: solo le proprie segnalazioni ancora in attesa.
  return actor.role === "student" && action.status === "pending" &&
    action.reporterId === actor.id;
}
function actionDeletedNotification(action, byName) {
  return "Un'azione è stata tolta da " + byName + ": " + action.targetName +
    " — " + action.ruleTitle + " (" + fmtPoints(action.points) + " punti)" +
    (action.status === "approved" ? ". I punti sono stati tolti dalla classifica." : ".");
}
function duplicateActionKey(action) {
  return [action.targetId, action.ruleId, localDayKey(action.createdAt)].join("|");
}
function groupPendingActions(actions) {
  const pending = (actions || []).filter((a) => a.status === "pending")
    .sort((a, b) => a.createdAt - b.createdAt);
  const byKey = new Map();
  pending.forEach((action) => {
    const key = duplicateActionKey(action);
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(action);
  });
  return Array.from(byKey.entries()).map(([key, group]) => ({
    key, actions: group, isDuplicateGroup: group.length > 1
  })).sort((a, b) => a.actions[0].createdAt - b.actions[0].createdAt);
}
function approvedSameDayAction(action, actions) {
  if (!action) return null;
  const candidates = (actions || []).filter((a) =>
    a.id !== action.id && a.status === "approved" &&
    a.targetId === action.targetId && a.ruleId === action.ruleId &&
    (sameLocalDay(action.createdAt, a.createdAt) ||
      sameLocalDay(action.createdAt, a.decidedAt)));
  candidates.sort((a, b) => (b.decidedAt || b.createdAt) - (a.decidedAt || a.createdAt));
  return candidates[0] || null;
}
const PENDING_REPORT_MESSAGE = "Hai già segnalato questa azione: è in attesa di approvazione.";
function hasPendingIdenticalReport(actions, reporterId, targetId, ruleId) {
  return (actions || []).some((a) => a.status === "pending" &&
    a.reporterId === reporterId && a.targetId === targetId && a.ruleId === ruleId);
}
function dedupeActionsById(actions) {
  const seen = new Set();
  return (actions || []).filter((a) => {
    if (!a || !a.id) return true;
    if (seen.has(a.id)) return false;
    seen.add(a.id);
    return true;
  });
}
function validateRulePoints(points) {
  return Number.isInteger(points) && points !== 0 && points >= -15 && points <= 15;
}
function computePoints(users, actions) {
  const map = {};
  (users || []).forEach((u) => { map[u.id] = 0; });
  dedupeActionsById(actions).forEach((a) => {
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
    .sort((a, b) => b.points - a.points || comparePeopleBySurname(a.user, b.user));
}
function groupOfUser(groups, userId) {
  return (groups || []).find((g) => (g.memberIds || []).includes(userId)) || null;
}
function notificationRelevant(n, me) {
  if (!me || n.createdBy === me.id) return false;
  if (n.audience === "all") return me.status === "approved";
  if (n.audience === "students") return canSeeAnnouncements(me);
  if (n.audience === "reps") return isRepUser(me);
  if (n.audience === "admin") return isAdminUser(me);
  if (n.audience === "user") return n.toUserId === me.id;
  return false;
}
const REQUEST_TYPES = {
  domanda: "Domanda",
  richiesta: "Richiesta",
  problema: "Problema con l'app"
};
const REQUEST_STATUSES = {
  pending: "In attesa",
  read: "Letta",
  answered: "Con risposta",
  closed: "Chiusa"
};
const REQUEST_TEXT_MAX = 800;
function cleanRequestText(text, label) {
  const clean = String(text || "").trim();
  if (!clean) throw new Error("Scrivi " + (label || "il testo") + ".");
  if (clean.length > REQUEST_TEXT_MAX) {
    throw new Error("Il testo è troppo lungo: massimo " + REQUEST_TEXT_MAX + " caratteri.");
  }
  return clean;
}
function validateRequestInput(type, text) {
  if (!Object.prototype.hasOwnProperty.call(REQUEST_TYPES, type)) {
    throw new Error("Scegli se è una domanda, una richiesta o un problema con l'app.");
  }
  return { type, text: cleanRequestText(text, "la domanda o la richiesta") };
}
function requestStatusRank(status) {
  return { pending: 0, read: 1, answered: 2, closed: 3 }[status] ?? 4;
}
function sortRequests(requests, pendingFirst) {
  return (requests || []).slice().sort((a, b) => {
    if (pendingFirst) {
      const byStatus = requestStatusRank(a.status) - requestStatusRank(b.status);
      if (byStatus) return byStatus;
    }
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}
function visibleRequestsFor(user, requests) {
  if (!user || user.status !== "approved") return [];
  if (isRepUser(user)) return sortRequests(requests, true);
  return sortRequests((requests || []).filter((r) => r.authorId === user.id), false);
}
function pendingRequestCount(user, requests) {
  if (!isRepUser(user)) return 0;
  return (requests || []).filter((r) => r.status === "pending").length;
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
function androidNotificationBridge() {
  try {
    return typeof window !== "undefined" && window.Classe1BAndroid &&
      typeof window.Classe1BAndroid.notify === "function" ? window.Classe1BAndroid : null;
  } catch (e) { return null; }
}
function notificationPermissionState() {
  const bridge = androidNotificationBridge();
  if (bridge && typeof bridge.notificationPermission === "function") {
    try { return String(bridge.notificationPermission() || "default"); } catch (e) {}
  }
  if (typeof Notification !== "undefined") return Notification.permission;
  return "unsupported";
}
function notificationsEnabled() {
  try {
    const saved = localStorage.getItem(NOTIFICATIONS_KEY);
    if (saved === "1") return notificationPermissionState() === "granted";
    if (saved === "0") return false;
  } catch (e) {}
  return notificationPermissionState() === "granted";
}
function setNotificationsEnabled(enabled) {
  try { localStorage.setItem(NOTIFICATIONS_KEY, enabled ? "1" : "0"); } catch (e) {}
}
function currentPushToken() {
  const bridge = androidNotificationBridge();
  if (bridge && typeof bridge.getPushToken === "function") {
    try {
      const token = String(bridge.getPushToken() || "");
      if (token) { try { localStorage.setItem("classe1b_push_token", token); } catch (e) {} return token; }
    } catch (e) {}
  }
  try { return localStorage.getItem("classe1b_push_token") || ""; } catch (e) { return ""; }
}
async function syncPushToken() {
  if (!S || !S.me || S.me.status !== "approved" || !store || !store.savePushToken) return;
  const token = currentPushToken();
  if (!token) return;
  try { await store.savePushToken(token, notificationsEnabled()); } catch (e) {}
}
function notificationSettingsCard() {
  const enabled = notificationsEnabled();
  const permission = notificationPermissionState();
  const unsupported = permission === "unsupported";
  const isAndroid = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent || "");
  const status = enabled ? "Attive" : permission === "denied" ? "Bloccate" :
    unsupported ? "Serve app aggiornata" : "Disattivate";
  const mainText = enabled ? "Notifiche attive" :
    unsupported ? (isAndroid ? "Installa la nuova app Android" : "Installa l'app nella schermata Home") :
    "Attiva le notifiche";
  const subText = enabled ? "Tocca l'interruttore per disattivarle." :
    unsupported ? (isAndroid
      ? "Scaricarla non basta: apri il file scaricato e tocca Installa/Aggiorna. Poi apri la nuova app: le notifiche arrivano anche a app chiusa, come WhatsApp."
      : "Da questa schermata il telefono non puo' mandarle. Installa l'app da Safari, poi torna qui.") :
    "Tocca l'interruttore e consenti quando il telefono lo chiede.";
  const toggle = unsupported && isAndroid
    ? '<a class="notification-toggle unsupported" href="' + ANDROID_APK_URL + '" download="classe-1b-punti.apk">' +
      '<span class="notification-bell" aria-hidden="true">' + ICONS.notifiche + "</span>" +
      '<span class="notification-toggle-text"><strong>' + mainText + "</strong><small>" + subText + "</small></span>" +
      '<span class="chev" aria-hidden="true">›</span></a>'
    : '<button type="button" class="notification-toggle ' + (enabled ? "on" : "off") +
      '" data-action="toggle-notifications" aria-pressed="' + (enabled ? "true" : "false") + '">' +
      '<span class="notification-bell" aria-hidden="true">' + ICONS.notifiche + "</span>" +
      '<span class="notification-toggle-text"><strong>' + mainText + "</strong><small>" + subText + "</small></span>" +
      '<span class="notification-switch" aria-hidden="true"><span></span></span></button>';
  return '<section class="card notification-settings"><div class="notification-settings-head">' +
    '<div class="row-main"><h2 style="margin:0">Notifiche sul telefono</h2>' +
    '<p class="muted small" style="margin:4px 0 0">Azioni, approvazioni, comunicazioni e messaggi dei gruppi.</p></div>' +
    '<span class="tag ' + (enabled ? "green" : "red") + '">' + status + "</span></div>" + toggle +
    (enabled ? '<div class="actions-row"><button type="button" class="secondary" data-action="test-notification">Mandami una notifica di prova</button></div>' : "") +
    (permission === "denied" ? '<p class="help">Il telefono le ha bloccate: apri le impostazioni del telefono, cerca Classe 1B o il browser e consenti le notifiche. Poi torna qui e attiva l\'interruttore.</p>' : "") +
    "</section>";
}
async function sendDeviceNotification(title, body, force) {
  if (!notificationsEnabled()) return false;
  if (!force && typeof document !== "undefined" && !document.hidden) return false;
  const bridge = androidNotificationBridge();
  if (bridge) {
    try { bridge.notify(String(title || "Classe 1B"), String(body || "")); return true; } catch (e) {}
  }
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;
  const options = { body: String(body || ""), icon: "icon-192.png", badge: "icon-192.png",
    tag: "classe-1b", renotify: true, data: { url: "./" } };
  try {
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification(String(title || "Classe 1B"), options);
      return true;
    }
  } catch (e) {}
  try { new Notification(String(title || "Classe 1B"), options); return true; } catch (e) { return false; }
}
if (typeof window !== "undefined") {
  window.__classe1bNotificationPermission = function (permission) {
    if (permission === "granted") {
      setNotificationsEnabled(true);
      syncPushToken();
      sendDeviceNotification("Classe 1B", "Notifiche attive. Le riceverai anche fuori dall'app.", true);
      showToast("Notifiche", "Notifiche attive.");
    } else {
      setNotificationsEnabled(false);
      syncPushToken();
      showToast("Notifiche", "Permesso non concesso. Puoi riprovare dalle impostazioni notifiche.");
    }
    render(true);
  };
}
if (typeof window !== "undefined") {
  window.__classe1bPushToken = function (token) {
    if (token) {
      try { localStorage.setItem("classe1b_push_token", String(token)); } catch (e) {}
      syncPushToken();
    }
  };
}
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
  vibrate(pattern) {
    if (!this.enabled) return;
    try {
      if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(pattern);
    } catch (e) {}
  },
  click() { this.vibrate(12); this.tone(620, 0, 0.09, "triangle", 0.045); },
  success() { this.vibrate([18, 40, 24]); this.tone(660, 0, 0.14, "sine", 0.07); this.tone(880, 0.09, 0.18, "sine", 0.07); this.tone(1320, 0.18, 0.22, "sine", 0.05); },
  notify() { this.vibrate(20); this.tone(1046, 0, 0.16, "sine", 0.07); this.tone(1568, 0.12, 0.24, "sine", 0.055); },
  error() { this.vibrate([35, 50, 35]); this.tone(220, 0, 0.2, "sine", 0.06); this.tone(185, 0.12, 0.26, "sine", 0.06); }
};

/* ---------------- Livello dati: DEMO locale ---------------- */
function emptyDemoData() {
  const now = Date.now();
  return {
    users: [],
    rules: DEFAULT_RULES.map((r) => Object.assign({}, r, {
      createdBy: "sistema", createdByName: "Regolamento iniziale", createdAt: now
    })),
    actions: [],
    groups: [],
    notifications: [],
    requests: [],
    announcements: [],
    groupMessages: [],
    presence: {}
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
        notifications: parsed.notifications || [],
        requests: parsed.requests || [],
        announcements: parsed.announcements || [],
        groupMessages: parsed.groupMessages || [],
        presence: parsed.presence || {}
      };
    } catch (e) { return emptyDemoData(); }
  }
  save() { this.storage.setItem(DEMO_KEY, JSON.stringify(this.data)); }
  onState(fn) { this.listeners.push(fn); fn(this.state()); }
  state() {
    const me = this.data.users.find((u) => u.id === this.sessionUserId) || null;
    return {
      mode: this.mode, ready: true, rulesLoaded: true, orphanAuth: false, me,
      users: this.data.users.map(publicUser),
      rules: this.data.rules, actions: this.data.actions,
      groups: this.data.groups, notifications: this.data.notifications,
      requests: this.data.requests || [],
      announcements: canSeeAnnouncements(me) ? (this.data.announcements || []) : [],
      groupMessages: visibleGroupMessages(me, this.data.groups, this.data.groupMessages || []),
      presence: canSeeOnlineStatus(me) ? (this.data.presence || {}) : {}
    };
  }
  emit() { const s = this.state(); this.listeners.forEach((fn) => fn(s)); }
  async savePushToken() {}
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
    const slug = validNameParts(firstName, lastName);
    if (!slug) throw new Error("Scrivi nome e cognome veri, con le lettere.");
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
      photo: photo || "", createdAt: Date.now(), lastSeen: 0,
      salt, passwordHash: await hashPassword(password, salt)
    };
    this.data.users.push(user);
    if (!this.data.presence) this.data.presence = {};
    this.data.presence[user.id] = Date.now();
    if (!isAdmin) {
      this.notify("reps",
        fullName(user) + (role === "teacher" ? " si è registrato come professore/professoressa e aspetta l'approvazione di un rappresentante di classe."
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
    user.lastSeen = 0;
    if (!this.data.presence) this.data.presence = {};
    this.data.presence[user.id] = Date.now();
    this.sessionUserId = user.id;
    this.storage.setItem(SESSION_KEY, user.id);
    this.save(); this.emit();
    return user;
  }
  async logout() {
    const me = this.data.users.find((u) => u.id === this.sessionUserId);
    if (me) {
      me.lastSeen = 0;
      if (!this.data.presence) this.data.presence = {};
      this.data.presence[me.id] = 0;
    }
    this.sessionUserId = null;
    this.storage.removeItem(SESSION_KEY);
    this.save(); this.emit();
  }
  me() { return this.data.users.find((u) => u.id === this.sessionUserId) || null; }
  requireMe() { const m = this.me(); if (!m) throw new Error("Devi prima accedere."); return m; }
  async deleteOwnRegistration() {
    const me = this.requireMe();
    if (!canCleanupOwnPendingRegistration(me)) {
      throw new Error(ACCOUNT_DELETE_ONLY_ADMIN_MESSAGE);
    }
    this.cleanupUserData(me.id);
    this.sessionUserId = null;
    this.storage.removeItem(SESSION_KEY);
    this.save(); this.emit();
  }
  cleanupUserData(userId) {
    if (this.data.presence) delete this.data.presence[userId];
    this.data.users = this.data.users.filter((u) => u.id !== userId);
    this.data.actions = this.data.actions.filter((a) => a.targetId !== userId && a.reporterId !== userId);
    this.data.notifications = this.data.notifications.filter((n) => n.createdBy !== userId && n.toUserId !== userId);
    this.data.requests = (this.data.requests || []).filter((r) => r.authorId !== userId);
    this.data.announcements = (this.data.announcements || []).filter((a) => a.authorId !== userId);
    this.data.groupMessages = (this.data.groupMessages || []).filter((m) => m.authorId !== userId);
    this.data.groups.forEach((g) => {
      g.memberIds = (g.memberIds || []).filter((id) => id !== userId);
      if (g.leaderId === userId) g.leaderId = "";
    });
  }
  async deleteAccount(userId) {
    const me = this.requireMe();
    const target = this.data.users.find((u) => u.id === userId);
    if (!target) throw new Error("Account non trovato.");
    if (!canDeleteAccount(me, target)) throw new Error(ACCOUNT_DELETE_ONLY_ADMIN_MESSAGE);
    this.cleanupUserData(userId);
    this.save(); this.emit();
  }
  async ensureDefaultRules() {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo un rappresentante di classe può creare le regole di esempio.");
    const now = Date.now();
    const titles = new Set(this.data.rules.map((r) => r.title.trim().toLowerCase()));
    DEFAULT_RULES.forEach((r) => {
      if (!this.data.rules.some((x) => x.id === r.id) && !titles.has(r.title.trim().toLowerCase())) {
        this.data.rules.push(Object.assign({}, r, {
          createdBy: me.id, createdByName: fullName(me), createdAt: now
        }));
      }
    });
    this.save(); this.emit();
    return true;
  }
  async heartbeat() {
    const me = this.me();
    if (!me) return;
    me.lastSeen = 0;
    if (!this.data.presence) this.data.presence = {};
    this.data.presence[me.id] = Date.now();
    this.save();
  }
  async updatePhoto(photo) {
    const me = this.requireMe();
    if (photo && photo.length >= 90000) throw new Error("Questa foto è troppo pesante. Scegline una più piccola.");
    me.photo = photo || "";
    this.save(); this.emit();
  }
  async verifyPhoto(photo) {
    const me = this.me();
    return !!me && (me.photo || "") === (photo || "");
  }
  async changePassword(newPassword) {
    const me = this.requireMe();
    validateNewPassword(newPassword);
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
      ? "Sei stato nominato rappresentante di classe."
      : "Non sei più rappresentante di classe.", me.id, target.id);
    this.save(); this.emit();
  }
  async toggleSilence(userId) {
    const me = this.requireMe();
    const target = this.data.users.find((u) => u.id === userId);
    if (!canSilenceUser(me, target)) throw new Error("Non hai il permesso di silenziare questa persona.");
    target.silenced = !target.silenced;
    this.notify("user", target.silenced
      ? "Sei stato silenziato: per ora non puoi segnalare azioni."
      : "Puoi di nuovo segnalare azioni.", me.id, target.id);
    this.save(); this.emit();
  }
  async renameUser(userId, firstName, lastName) {
    const me = this.requireMe();
    const target = this.data.users.find((u) => u.id === userId);
    if (!target) throw new Error("Utente non trovato.");
    if (!canRenameUser(me, target)) throw new Error("Solo un rappresentante di classe può correggere i nomi degli altri.");
    if (target.isAdmin) throw new Error("Il nome dell'amministratore non si cambia da qui.");
    const slug = validNameParts(firstName, lastName);
    if (!slug) throw new Error("Scrivi nome e cognome veri, con le lettere.");
    if (slug === ADMIN_SLUG) throw new Error("Questo nome è riservato a Simone.");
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
    if (this.data.rules.some((r) => r.title.trim().toLowerCase() === title.toLowerCase())) {
      throw new Error("Questa regola esiste già nel regolamento.");
    }
    const rule = { id: uid(), title, points, createdBy: me.id, createdByName: fullName(me), createdAt: Date.now() };
    this.data.rules.push(rule);
    this.notify("all", "Nuova regola nel regolamento: " + title + " (" + fmtPoints(points) + " punti).", me.id);
    this.save(); this.emit();
    return rule;
  }
  async deleteRule(ruleId) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti possono eliminare una regola.");
    this.data.rules = this.data.rules.filter((r) => r.id !== ruleId);
    this.save(); this.emit();
  }
  async updateRule(ruleId, title, points) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti possono modificare le regole.");
    const rule = this.data.rules.find((r) => r.id === ruleId);
    if (!rule) throw new Error("Regola non trovata.");
    title = String(title || "").trim();
    if (!title) throw new Error("Scrivi il titolo della regola.");
    if (!validateRulePoints(points)) throw new Error("I punti devono essere da -15 a +15, senza lo zero.");
    if (this.data.rules.some((r) => r.id !== ruleId &&
        r.title.trim().toLowerCase() === title.toLowerCase())) {
      throw new Error("Questa regola esiste già nel regolamento.");
    }
    // Solo titolo e punti della regola: le azioni già approvate
    // conservano i punti che avevano quando sono state approvate.
    rule.title = title;
    rule.points = points;
    this.save(); this.emit();
    return rule;
  }
  async deleteAction(actionId) {
    const me = this.requireMe();
    const action = this.data.actions.find((a) => a.id === actionId);
    if (!action) throw new Error("Azione non trovata.");
    if (!canDeleteAction(me, action)) {
      throw new Error("Puoi togliere solo le tue segnalazioni ancora in attesa. Per le altre chiedi a un rappresentante di classe.");
    }
    const snapshot = Object.assign({}, action);
    this.data.actions = this.data.actions.filter((a) => a.id !== actionId);
    const text = actionDeletedNotification(snapshot, fullName(me));
    const notified = new Set([me.id]);
    [snapshot.targetId, snapshot.reporterId].forEach((userId) => {
      if (userId && !notified.has(userId)) {
        notified.add(userId);
        this.notify("user", text, me.id, userId);
      }
    });
    if (!isRepUser(me)) {
      this.notify("reps", fullName(me) + " ha tolto una sua segnalazione in attesa per " +
        snapshot.targetName + ": " + snapshot.ruleTitle + ".", me.id);
    }
    this.save(); this.emit();
  }
  async updateAction(actionId, ruleId, note) {
    const me = this.requireMe();
    const action = this.data.actions.find((a) => a.id === actionId);
    if (!action) throw new Error("Azione non trovata.");
    if (!canModifyAction(me, action)) {
      throw new Error("Solo un rappresentante di classe può modificare le azioni.");
    }
    const rule = this.data.rules.find((r) => r.id === ruleId);
    if (!rule) throw new Error("Scegli una regola dal regolamento.");
    action.ruleId = rule.id;
    action.ruleTitle = rule.title;
    action.points = rule.points;
    action.note = String(note || "").trim().slice(0, 240);
    const text = fullName(me) + " ha modificato un'azione per " + action.targetName +
      ": " + action.ruleTitle + " (" + fmtPoints(action.points) + " punti).";
    [action.targetId, action.reporterId].forEach((userId) => {
      if (userId && userId !== me.id) this.notify("user", text, me.id, userId);
    });
    this.save(); this.emit();
    return action;
  }
  async reportAction(targetId, ruleId, note) {
    const me = this.requireMe();
    if (me.status !== "approved" || me.role !== "student") throw new Error("Solo gli studenti approvati possono segnalare azioni.");
    if (me.silenced) throw new Error("Sei silenziato: non puoi segnalare azioni per ora.");
    const target = this.data.users.find((u) => u.id === targetId);
    const rule = this.data.rules.find((r) => r.id === ruleId);
    if (!target || target.status !== "approved" || target.role !== "student") throw new Error("Scegli un compagno valido.");
    if (!rule) throw new Error("Scegli una regola dal regolamento.");
    if (hasPendingIdenticalReport(this.data.actions, me.id, target.id, rule.id)) {
      throw new Error(PENDING_REPORT_MESSAGE);
    }
    const direct = canDirectAddAction(me, target);
    const now = Date.now();
    const action = {
      id: uid(), reporterId: me.id, reporterName: fullName(me),
      targetId: target.id, targetName: fullName(target),
      ruleId: rule.id, ruleTitle: rule.title, points: rule.points,
      note: String(note || "").trim().slice(0, 240),
      status: direct ? "approved" : "pending", createdAt: now,
      decidedBy: direct ? me.id : null,
      decidedByName: direct ? fullName(me) : "",
      decidedAt: direct ? now : null
    };
    this.data.actions.push(action);
    if (direct) {
      this.notify("all", fullName(me) + " ha aggiunto un'azione per " + fullName(target) +
        ": " + rule.title + " (" + fmtPoints(rule.points) + " punti).", me.id);
    } else {
      this.notify("reps", fullName(me) + " ha segnalato un'azione per " + fullName(target) +
        ": " + rule.title + " (" + fmtPoints(rule.points) + "). Da approvare.", me.id);
    }
    this.save(); this.emit();
    return action;
  }
  async decideAction(actionId, decision) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti possono approvare le azioni.");
    const action = this.data.actions.find((a) => a.id === actionId);
    if (!action || action.status !== "pending") throw new Error("Questa azione non è più in attesa.");
    if (action.reporterId === me.id) {
      throw new Error("Deve approvarla un altro rappresentante: non puoi decidere una segnalazione fatta da te.");
    }
    if (!["approved", "rejected", "duplicate"].includes(decision)) {
      throw new Error("Decisione non valida.");
    }
    action.status = decision;
    action.decidedBy = me.id; action.decidedByName = fullName(me); action.decidedAt = Date.now();
    if (decision === "approved") {
      this.notify("all", action.reporterName + " ha segnalato un'azione per " + action.targetName +
        ": " + action.ruleTitle + " (" + fmtPoints(action.points) + " punti). Approvata.", me.id);
    } else if (decision === "duplicate") {
      this.notify("user", "La tua segnalazione per " + action.targetName + " (" + action.ruleTitle +
        ") è stata segnata come doppione: nessun punto in più.", me.id, action.reporterId);
    } else {
      this.notify("user", "La tua segnalazione per " + action.targetName + " (" + action.ruleTitle + ") non è stata approvata.", me.id, action.reporterId);
    }
    this.save(); this.emit();
  }
  async decideActionGroup(actionIds, decision) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti possono approvare le azioni.");
    const ids = Array.from(new Set(actionIds || []));
    const actions = ids.map((id) => this.data.actions.find((a) => a.id === id));
    if (actions.length < 2 || actions.some((a) => !a || a.status !== "pending")) {
      throw new Error("Queste azioni non sono più tutte in attesa.");
    }
    if (actions.some((a) => a.reporterId === me.id)) {
      throw new Error("Deve approvarla un altro rappresentante: non puoi decidere un gruppo con una segnalazione fatta da te.");
    }
    if (new Set(actions.map(duplicateActionKey)).size !== 1) {
      throw new Error("Queste azioni non sono possibili doppioni della stessa giornata.");
    }
    if (!["one", "all", "rejected"].includes(decision)) throw new Error("Decisione non valida.");
    const sorted = actions.slice().sort((a, b) => a.createdAt - b.createdAt);
    const now = Date.now();
    sorted.forEach((action, index) => {
      action.status = decision === "rejected" ? "rejected"
        : decision === "all" || index === 0 ? "approved" : "duplicate";
      action.decidedBy = me.id; action.decidedByName = fullName(me); action.decidedAt = now;
    });
    const first = sorted[0];
    const approvedCount = sorted.filter((a) => a.status === "approved").length;
    if (approvedCount) {
      this.notify("all", first.targetName + " — " + first.ruleTitle + " (" +
        fmtPoints(first.points) + " punti). " +
        (approvedCount === 1 ? "Approvata una volta." : "Approvata " + approvedCount + " volte."), me.id);
    }
    sorted.filter((a) => a.status !== "approved").forEach((action) => {
      this.notify("user", action.status === "duplicate"
        ? "La tua segnalazione per " + action.targetName + " (" + action.ruleTitle +
          ") è stata segnata come doppione: nessun punto in più."
        : "La tua segnalazione per " + action.targetName + " (" + action.ruleTitle +
          ") non è stata approvata.", me.id, action.reporterId);
    });
    this.save(); this.emit();
  }
  async createGroup(name) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti di classe possono creare i gruppi.");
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
    if (!isRepUser(me) && !isLeader) throw new Error("Non hai il permesso di modificare questo gruppo.");
    if (name !== undefined) {
      name = String(name).trim();
      if (!name) throw new Error("Il nome del gruppo non può essere vuoto.");
      group.name = name;
    }
    if (isRepUser(me) && memberIds !== undefined) {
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
    if (isRepUser(me) && leaderId !== undefined) {
      group.leaderId = group.memberIds.includes(leaderId) ? leaderId : "";
    }
    this.save(); this.emit();
  }
  async deleteGroup(groupId) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti di classe possono eliminare un gruppo.");
    this.data.groups = this.data.groups.filter((g) => g.id !== groupId);
    this.save(); this.emit();
  }
  async sendGroupMessage(groupId, text) {
    const me = this.requireMe();
    const group = this.data.groups.find((g) => g.id === groupId);
    if (!canSeeGroupChat(me, group)) throw new Error("Questa chat è solo per i membri del gruppo.");
    const clean = cleanGroupMessageText(text);
    if (!clean) throw new Error("Scrivi un messaggio.");
    const message = {
      id: uid(), groupId, authorId: me.id, authorName: fullName(me),
      text: clean, createdAt: Date.now()
    };
    if (!Array.isArray(this.data.groupMessages)) this.data.groupMessages = [];
    this.data.groupMessages.push(message);
    this.save(); this.emit();
    return message;
  }
  async deleteGroupMessage(messageId) {
    const me = this.requireMe();
    const message = (this.data.groupMessages || []).find((m) => m.id === messageId);
    if (!message) throw new Error("Messaggio non trovato.");
    if (message.authorId !== me.id) throw new Error("Puoi eliminare solo i tuoi messaggi.");
    this.data.groupMessages = this.data.groupMessages.filter((m) => m.id !== messageId);
    this.save(); this.emit();
  }
  async createRequest(type, text) {
    const me = this.requireMe();
    if (me.status !== "approved") throw new Error("Solo gli utenti approvati possono inviare domande e richieste.");
    const clean = validateRequestInput(type, text);
    const now = Date.now();
    const request = {
      id: uid(), authorId: me.id, authorName: fullName(me), authorRole: me.role,
      type: clean.type, text: clean.text, status: "pending",
      reply: "", replyBy: null, replyByName: "", createdAt: now, updatedAt: now
    };
    if (!Array.isArray(this.data.requests)) this.data.requests = [];
    this.data.requests.push(request);
    this.notify("reps", fullName(me) + " ha inviato una " +
      REQUEST_TYPES[clean.type].toLowerCase() + " in Domande e richieste.", me.id);
    this.save(); this.emit();
    return request;
  }
  async replyToRequest(requestId, reply) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti di classe possono rispondere alle richieste.");
    const request = (this.data.requests || []).find((r) => r.id === requestId);
    if (!request) throw new Error("Richiesta non trovata.");
    request.reply = cleanRequestText(reply, "la risposta");
    request.replyBy = me.id;
    request.replyByName = fullName(me);
    request.status = "answered";
    request.updatedAt = Date.now();
    if (request.authorId !== me.id) {
      this.notify("user", "Un rappresentante di classe ha risposto alla tua richiesta in Domande e richieste.",
        me.id, request.authorId);
    }
    this.save(); this.emit();
    return request;
  }
  async setRequestStatus(requestId, status) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti di classe possono gestire le richieste.");
    if (!["pending", "read", "closed"].includes(status)) throw new Error("Stato della richiesta non valido.");
    const request = (this.data.requests || []).find((r) => r.id === requestId);
    if (!request) throw new Error("Richiesta non trovata.");
    request.status = status;
    request.updatedAt = Date.now();
    this.save(); this.emit();
    return request;
  }
  async deleteRequest(requestId) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti di classe possono eliminare le richieste.");
    const before = (this.data.requests || []).length;
    this.data.requests = (this.data.requests || []).filter((r) => r.id !== requestId);
    if (this.data.requests.length === before) throw new Error("Richiesta non trovata.");
    this.save(); this.emit();
  }
  async createAnnouncement(text) {
    const me = this.requireMe();
    if (!canWriteAnnouncements(me)) throw new Error("Solo i rappresentanti di classe possono scrivere comunicazioni.");
    const clean = cleanAnnouncementText(text);
    const now = Date.now();
    const announcement = {
      id: uid(), text: clean, authorId: me.id, authorName: fullName(me),
      createdAt: now, updatedAt: now
    };
    if (!Array.isArray(this.data.announcements)) this.data.announcements = [];
    this.data.announcements.push(announcement);
    this.notify("students", announcementNotificationText(fullName(me), clean), me.id);
    this.save(); this.emit();
    return announcement;
  }
  async updateAnnouncement(announcementId, text) {
    const me = this.requireMe();
    if (!canWriteAnnouncements(me)) throw new Error("Solo i rappresentanti di classe possono modificare le comunicazioni.");
    const announcement = (this.data.announcements || []).find((a) => a.id === announcementId);
    if (!announcement) throw new Error("Comunicazione non trovata.");
    announcement.text = cleanAnnouncementText(text);
    announcement.updatedAt = Date.now();
    this.save(); this.emit();
    return announcement;
  }
  async deleteAnnouncement(announcementId) {
    const me = this.requireMe();
    if (!canWriteAnnouncements(me)) throw new Error("Solo i rappresentanti di classe possono eliminare le comunicazioni.");
    const before = (this.data.announcements || []).length;
    this.data.announcements = (this.data.announcements || []).filter((a) => a.id !== announcementId);
    if (this.data.announcements.length === before) throw new Error("Comunicazione non trovata.");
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
   L'utente vede solo nome e cognome. Dentro Firebase Auth le nuove
   registrazioni usano un'email interna univoca collegata al nome nella
   raccolta usernames (i vecchi account con email derivata dal nome
   continuano a funzionare). Non è una vera casella email: per questo il
   recupero password via email non è possibile (vedi README). La foto
   profilo è una piccola
   immagine compressa salvata nel documento utente: niente Storage a pagamento. */
function internalEmail(slug) { return slug + "@classe1b.example.com"; }

class FirebaseStore {
  constructor(config) {
    this.mode = "online";
    this.listeners = [];
    this.authUser = null;
    this.meDoc = null;
    this.readyFlag = false;
    this.rulesLoaded = false;
    this.busyAuth = false;
    this.requestsUnsub = null;
    this.requestsMode = "";
    this.announcementsUnsub = null;
    this.presenceUnsub = null;
    this.groupChatUnsubs = {};
    this.groupChatUnsubs = {};
    this.collections = { users: [], rules: [], actions: [], groups: [], notifications: [], requests: [], announcements: [], groupMessages: [], presence: {} };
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
      rulesLoaded: this.rulesLoaded,
      orphanAuth: !!(this.authUser && this.readyFlag && !this.meDoc && !this.busyAuth),
      me: this.meDoc,
      users: this.collections.users, rules: this.collections.rules,
      actions: this.collections.actions, groups: this.collections.groups,
      notifications: this.collections.notifications,
      requests: this.collections.requests || [],
      announcements: canSeeAnnouncements(this.meDoc) ? (this.collections.announcements || []) : [],
      groupMessages: visibleGroupMessages(this.meDoc, this.collections.groups, this.collections.groupMessages || []),
      presence: canSeeOnlineStatus(this.meDoc) ? (this.collections.presence || {}) : {}
    };
  }
  emit() { const s = this.state(); this.listeners.forEach((fn) => fn(s)); }
  clearSubs() {
    this.unsubscribers.forEach((u) => { try { u(); } catch (e) {} });
    this.unsubscribers = [];
    if (this.requestsUnsub) { try { this.requestsUnsub(); } catch (e) {} }
    this.requestsUnsub = null;
    this.requestsMode = "";
    if (this.announcementsUnsub) { try { this.announcementsUnsub(); } catch (e) {} }
    this.announcementsUnsub = null;
    if (this.presenceUnsub) { try { this.presenceUnsub(); } catch (e) {} }
    this.presenceUnsub = null;
    Object.values(this.groupChatUnsubs || {}).forEach((u) => { try { u(); } catch (e) {} });
    this.groupChatUnsubs = {};
  }
  onAuth(user) {
    this.readyFlag = true;
    this.authUser = user;
    this.rulesLoaded = false;
    this.subscribedAll = false;
    this.clearSubs();
    this.meDoc = null;
    this.collections = { users: [], rules: [], actions: [], groups: [], notifications: [], requests: [], announcements: [], groupMessages: [], presence: {} };
    if (!user) { this.emit(); return; }
    const unsubMe = this.db.collection("users").doc(user.uid).onSnapshot((doc) => {
      this.meDoc = doc.exists ? Object.assign({ id: doc.id }, doc.data()) : null;
      if (this.meDoc && this.meDoc.status === "approved") {
        this.subscribeAll();
        // Se Simone nomina o toglie un rappresentante mentre è dentro,
        // la lettura delle richieste passa da "solo le mie" a "tutte" o viceversa.
        this.subscribeRequests();
        this.subscribeAnnouncements();
        this.subscribePresence();
        this.subscribeGroupChats();
      }
      this.emit();
    }, () => this.emit());
    this.unsubscribers.push(unsubMe);
  }
  subscribeRequests() {
    if (!this.meDoc || this.meDoc.status !== "approved") return;
    const mode = isRepUser(this.meDoc) ? "all" : "own";
    if (this.requestsUnsub && this.requestsMode === mode) return;
    if (this.requestsUnsub) { try { this.requestsUnsub(); } catch (e) {} }
    this.requestsMode = mode;
    // Le regole Firestore non sono un filtro: un compagno normale deve
    // chiedere esplicitamente solo le proprie richieste, altrimenti la
    // lettura di tutta la raccolta viene respinta. I rappresentanti
    // possono leggere tutta la raccolta.
    const query = mode === "all"
      ? this.db.collection("requests")
      : this.db.collection("requests").where("authorId", "==", this.meDoc.id);
    this.requestsUnsub = query.onSnapshot((snap) => {
      this.collections.requests = snap.docs.map((d) => Object.assign({ id: d.id }, d.data()));
      this.emit();
    }, () => {});
  }
  subscribeAnnouncements() {
    // Solo studenti: la professoressa non si iscrive nemmeno, e le
    // regole Firestore le negano la lettura delle comunicazioni.
    if (!canSeeAnnouncements(this.meDoc)) {
      if (this.announcementsUnsub) { try { this.announcementsUnsub(); } catch (e) {} }
      this.announcementsUnsub = null;
      this.collections.announcements = [];
      return;
    }
    if (this.announcementsUnsub) return;
    this.announcementsUnsub = this.db.collection("announcements").onSnapshot((snap) => {
      this.collections.announcements = snap.docs.map((d) => Object.assign({ id: d.id }, d.data()));
      this.emit();
    }, () => {});
  }
  subscribePresence() {
    // Solo studenti: la professoressa non si iscrive nemmeno alla
    // presenza online, e le regole Firestore le negano la lettura.
    // Gli studenti invece vedono anche se la professoressa e' online.
    if (!canSeeOnlineStatus(this.meDoc)) {
      if (this.presenceUnsub) { try { this.presenceUnsub(); } catch (e) {} }
      this.presenceUnsub = null;
      this.collections.presence = {};
      return;
    }
    if (this.presenceUnsub) return;
    this.presenceUnsub = this.db.collection("presence").onSnapshot((snap) => {
      const presence = {};
      snap.docs.forEach((d) => { presence[d.id] = Number(d.data().lastSeen) || 0; });
      this.collections.presence = presence;
      this.emit();
    }, () => {});
  }
  subscribeGroupChats() {
    // Chat private: ci si iscrive solo ai gruppi di cui si e' membri.
    // Rappresentanti non membri e professoressa non ricevono nulla,
    // e le regole Firestore negano loro la lettura.
    if (!this.meDoc || this.meDoc.status !== "approved" || this.meDoc.role !== "student") {
      Object.values(this.groupChatUnsubs || {}).forEach((u) => { try { u(); } catch (e) {} });
      this.groupChatUnsubs = {};
      this.collections.groupMessages = [];
      return;
    }
    const myGroupIds = (this.collections.groups || [])
      .filter((g) => canSeeGroupChat(this.meDoc, g)).map((g) => g.id);
    Object.keys(this.groupChatUnsubs || {}).forEach((groupId) => {
      if (!myGroupIds.includes(groupId)) {
        try { this.groupChatUnsubs[groupId](); } catch (e) {}
        delete this.groupChatUnsubs[groupId];
      }
    });
    this.collections.groupMessages = (this.collections.groupMessages || [])
      .filter((m) => myGroupIds.includes(m.groupId));
    myGroupIds.forEach((groupId) => {
      if (this.groupChatUnsubs[groupId]) return;
      this.groupChatUnsubs[groupId] = this.db.collection("groupMessages")
        .where("groupId", "==", groupId)
        .onSnapshot((snap) => {
          const others = (this.collections.groupMessages || [])
            .filter((m) => m.groupId !== groupId);
          this.collections.groupMessages = others.concat(
            snap.docs.map((d) => Object.assign({ id: d.id }, d.data())));
          this.emit();
        }, () => {});
    });
  }
  subscribeAll() {
    if (this.subscribedAll) return;
    this.subscribedAll = true;
    this.subscribeRequests();
    this.subscribeAnnouncements();
    this.subscribePresence();
    ["users", "rules", "actions", "groups", "notifications"].forEach((name) => {
      const unsub = this.db.collection(name).onSnapshot((snap) => {
        this.collections[name] = snap.docs.map((d) => Object.assign({ id: d.id }, d.data()));
        if (name === "rules") this.rulesLoaded = true;
        if (name === "groups") this.subscribeGroupChats();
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
  async savePushToken(token, enabled) {
    const me = this.requireMe();
    if (!token) return;
    let deviceId = "";
    try {
      deviceId = localStorage.getItem("classe1b_device_id") || "";
      if (!deviceId) {
        deviceId = Math.random().toString(36).slice(2, 10);
        localStorage.setItem("classe1b_device_id", deviceId);
      }
    } catch (e) { deviceId = "telefono"; }
    await this.db.collection("pushTokens").doc(me.id + "_" + deviceId).set({
      userId: me.id, token: String(token), platform: "android",
      enabled: !!enabled, updatedAt: Date.now()
    });
  }
  async notify(audience, text, createdBy, toUserId) {
    await this.db.collection("notifications").add({
      audience, text, createdBy, toUserId: toUserId || null,
      readBy: [createdBy], createdAt: Date.now()
    });
  }
  async notifySafe(audience, text, createdBy, toUserId) {
    // La notifica e' secondaria: se fallisce, l'operazione principale
    // gia' riuscita (regola creata, approvazione, azione...) resta valida.
    try { await this.notify(audience, text, createdBy, toUserId); } catch (e) {}
  }
  async writeProfileAndIndex({ uid, email, firstName, lastName, slug, role, photo, isAdmin }) {
    const userDoc = {
      firstName, lastName, slug, email,
      role: isAdmin ? "student" : role,
      status: isAdmin ? "approved" : "pending",
      isAdmin, isClassRep: isAdmin, silenced: false,
      photo: photo && photo.length < 90000 ? photo : "",
      createdAt: Date.now(), lastSeen: 0
    };
    await this.db.collection("users").doc(uid).set(userDoc);
    await this.db.collection("usernames").doc(slug).set({ uid, email });
    if (isAdmin) {
      await this.db.collection("meta").doc("app").set({ adminUid: uid, createdAt: Date.now() });
    } else {
      await this.notifySafe("reps",
        firstName + " " + lastName + (role === "teacher"
          ? " si è registrato come professore/professoressa e aspetta l'approvazione di un rappresentante di classe."
          : " si è registrato e aspetta di essere approvato."), uid);
    }
    this.meDoc = Object.assign({ id: uid }, userDoc);
    return this.meDoc;
  }
  async ensureAdminMeta(uid) {
    const meta = await this.db.collection("meta").doc("app").get();
    if (!meta.exists || meta.data().adminUid !== uid) {
      await this.db.collection("meta").doc("app").set({ adminUid: uid, createdAt: Date.now() });
    }
  }
  // Registrazione rimasta a meta' (accesso creato, profilo mancante):
  // con la stessa password si completa senza intervento in console.
  async tryCompletePartialRegistration({ firstName, lastName, slug, password, role, photo, usernameData }) {
    if (!usernameData || !usernameData.email) return null;
    let cred = null;
    try {
      cred = await this.auth.signInWithEmailAndPassword(usernameData.email, password);
    } catch (e) { return null; }
    const profile = await this.db.collection("users").doc(cred.user.uid).get().catch(() => null);
    if (profile && profile.exists) {
      const data = profile.data();
      if (data.slug !== slug) { await this.auth.signOut().catch(() => {}); return null; }
      if (data.isAdmin) await this.ensureAdminMeta(cred.user.uid).catch(() => {});
      this.meDoc = Object.assign({ id: cred.user.uid }, data);
      return this.meDoc;
    }
    if (usernameData.uid && usernameData.uid !== cred.user.uid) {
      await this.auth.signOut().catch(() => {});
      return null;
    }
    try {
      return await this.writeProfileAndIndex({
        uid: cred.user.uid, email: usernameData.email, firstName, lastName, slug,
        role, photo, isAdmin: slug === ADMIN_SLUG
      });
    } catch (e) {
      await this.auth.signOut().catch(() => {});
      return null;
    }
  }
  async register({ firstName, lastName, password, role, photo }) {
    firstName = firstName.trim(); lastName = lastName.trim();
    if (!firstName || !lastName) throw new Error("Scrivi nome e cognome.");
    if (firstName.length >= 60 || lastName.length >= 60) {
      throw new Error("Nome o cognome troppo lungo: accorcialo e riprova.");
    }
    if (!password || password.length < 6) throw new Error("La password deve avere almeno 6 caratteri.");
    const slug = validNameParts(firstName, lastName);
    if (!slug) throw new Error("Scrivi nome e cognome veri, con le lettere.");
    this.busyAuth = true;
    try {
      // Controllo preliminare: se la lettura viene respinta (regole non
      // aggiornate) non bloccare tutto qui; le scritture dopo l'accesso
      // diranno la verita' e le regole Firestore restano l'autorita'.
      let existing = null;
      try {
        existing = await this.db.collection("usernames").doc(slug).get();
      } catch (e) {
        if (!/permission-denied|insufficient permissions/i.test((e.code || "") + " " + (e.message || ""))) {
          throw new Error(registrationError(e, slug));
        }
      }
      if (existing && existing.exists) {
        const recovered = await this.tryCompletePartialRegistration({
          firstName, lastName, slug, password, role, photo, usernameData: existing.data()
        });
        if (recovered) return recovered;
        if (slug !== ADMIN_SLUG) {
          throw new Error("Esiste già un account con questo nome e cognome. Prova ad accedere.");
        }
        // Nome amministratore occupato da una registrazione parziale:
        // si prosegue e decidono le regole (se un admin vero esiste
        // gia', la scrittura del profilo viene respinta).
      }
      // Email interna univoca: se un account falso viene eliminato, il vero
      // studente puo' registrarsi con lo stesso nome senza scontri con il
      // vecchio account di accesso rimasto in Firebase Auth.
      let email = "";
      let cred = null;
      for (let attempt = 0; attempt < 3 && !cred; attempt++) {
        email = slug + "." + Math.random().toString(36).slice(2, 10) + "@classe1b.example.com";
        try {
          cred = await this.auth.createUserWithEmailAndPassword(email, password);
        } catch (e) {
          if (e.code !== "auth/email-already-in-use" || attempt === 2) {
            throw new Error(registrationError(e, slug));
          }
        }
      }
      try {
        return await this.writeProfileAndIndex({
          uid: cred.user.uid, email, firstName, lastName, slug, role, photo,
          isAdmin: slug === ADMIN_SLUG
        });
      } catch (e) {
        // Pulizia sicura: cancella solo cio' che appartiene a questo
        // tentativo, mai il nome di accesso di un altro account.
        const indexDoc = await this.db.collection("usernames").doc(slug).get().catch(() => null);
        const indexIsMine = !!(indexDoc && indexDoc.exists && indexDoc.data().uid === cred.user.uid);
        const indexIsOthers = !!(indexDoc && indexDoc.exists && indexDoc.data().uid !== cred.user.uid);
        if (indexIsMine) {
          // Profilo ancora in attesa e nome spariscono nello stesso lotto:
          // e' solo pulizia di una registrazione incompleta, senza UI.
          const cleanupBatch = this.db.batch();
          cleanupBatch.delete(this.db.collection("usernames").doc(slug));
          cleanupBatch.delete(this.db.collection("users").doc(cred.user.uid));
          await cleanupBatch.commit().catch(async () => {
            await this.db.collection("users").doc(cred.user.uid).delete().catch(() => {});
          });
        } else {
          await this.db.collection("users").doc(cred.user.uid).delete().catch(() => {});
        }
        await cred.user.delete().catch(() => {});
        if (indexIsOthers && slug !== ADMIN_SLUG) {
          throw new Error("Esiste già un account con questo nome e cognome. Prova ad accedere.");
        }
        throw new Error(registrationError(e, slug));
      }
    } finally {
      this.busyAuth = false;
      this.emit();
    }
  }
  async login({ firstName, lastName, password }) {
    const slug = slugifyName(firstName, lastName);
    let email = internalEmail(slug);
    let usernameDoc = null;
    try {
      const doc = await this.db.collection("usernames").doc(slug).get();
      if (doc.exists) { usernameDoc = doc.data(); if (usernameDoc.email) email = usernameDoc.email; }
    } catch (e) { /* si prova comunque con l'email derivata */ }
    this.busyAuth = true;
    try {
      const cred = await this.auth.signInWithEmailAndPassword(email, password);
      const profile = await this.db.collection("users").doc(cred.user.uid).get().catch(() => null);
      if (!profile || !profile.exists) {
        // Registrazione rimasta a meta': se il nome di accesso punta a
        // questo account, completa il profilo invece di respingerlo.
        if (usernameDoc && usernameDoc.uid === cred.user.uid) {
          try {
            await this.writeProfileAndIndex({
              uid: cred.user.uid, email: usernameDoc.email || email,
              firstName: firstName.trim(), lastName: lastName.trim(), slug,
              role: "student", photo: "", isAdmin: slug === ADMIN_SLUG
            });
            return cred.user;
          } catch (e) { /* sotto: account non recuperabile da qui */ }
        }
        // Account eliminato dall'amministratore: l'accesso residuo non deve rientrare.
        await this.auth.signOut().catch(() => {});
        throw new Error("Questo account non esiste più. Se sei tu il vero studente, registrati di nuovo con il tuo nome.");
      }
      const data = profile.data();
      if (data.slug !== slug) {
        await this.auth.signOut().catch(() => {});
        throw new Error("Accesso non riuscito: controlla nome, cognome e password.");
      }
      if (!usernameDoc) {
        await this.db.collection("usernames").doc(slug)
          .set({ uid: cred.user.uid, email: data.email || email }).catch(() => {});
      }
      if (data.isAdmin) await this.ensureAdminMeta(cred.user.uid).catch(() => {});
      await this.db.collection("users").doc(cred.user.uid).update({ lastSeen: 0 }).catch(() => {});
      if (data.status === "approved") {
        await this.db.collection("presence").doc(cred.user.uid)
          .set({ lastSeen: Date.now() }).catch(() => {});
      }
      return cred.user;
    } catch (e) {
      if (e && /account non esiste|Accesso non riuscito/.test(e.message || "")) throw e;
      throw new Error("Accesso non riuscito: controlla nome, cognome e password.");
    } finally {
      this.busyAuth = false;
      this.emit();
    }
  }
  async logout() {
    if (this.authUser) {
      await this.db.collection("presence").doc(this.authUser.uid)
        .set({ lastSeen: 0 }).catch(() => {});
      await this.db.collection("users").doc(this.authUser.uid).update({ lastSeen: 0 }).catch(() => {});
    }
    this.subscribedAll = false;
    await this.auth.signOut();
  }
  async deleteOwnRegistration() {
    const me = this.requireMe();
    if (!canCleanupOwnPendingRegistration(me)) {
      throw new Error(ACCOUNT_DELETE_ONLY_ADMIN_MESSAGE);
    }
    await this.deleteAccountData(me);
    this.subscribedAll = false;
    try { await this.auth.currentUser.delete(); }
    catch (e) { await this.auth.signOut().catch(() => {}); }
  }
  async deleteAccountData(target) {
    // Elimina profilo, nome di accesso, azioni, notifiche e gruppi.
    // L'account in Firebase Auth di un'altra persona non si puo' cancellare
    // dal browser: resta orfano, senza profilo, e l'app gli impedisce di
    // rientrare (vedi login). Le nuove registrazioni usano email interne
    // univoche, quindi il nome torna libero per il vero studente.
    const userId = target.id;
    const ops = [];
    this.collections.actions
      .filter((a) => a.targetId === userId || a.reporterId === userId)
      .forEach((a) => ops.push((batch) => batch.delete(this.db.collection("actions").doc(a.id))));
    this.collections.notifications
      .filter((n) => n.createdBy === userId || n.toUserId === userId)
      .forEach((n) => ops.push((batch) => batch.delete(this.db.collection("notifications").doc(n.id))));
    (this.collections.requests || [])
      .filter((r) => r.authorId === userId)
      .forEach((r) => ops.push((batch) => batch.delete(this.db.collection("requests").doc(r.id))));
    (this.collections.announcements || [])
      .filter((a) => a.authorId === userId)
      .forEach((a) => ops.push((batch) => batch.delete(this.db.collection("announcements").doc(a.id))));
    (this.collections.groupMessages || [])
      .filter((m) => m.authorId === userId)
      .forEach((m) => ops.push((batch) => batch.delete(this.db.collection("groupMessages").doc(m.id))));
    ops.push((batch) => batch.delete(this.db.collection("presence").doc(userId)));
    this.collections.groups
      .filter((g) => (g.memberIds || []).includes(userId) || g.leaderId === userId)
      .forEach((g) => ops.push((batch) => batch.update(this.db.collection("groups").doc(g.id), {
        memberIds: (g.memberIds || []).filter((id) => id !== userId),
        leaderId: g.leaderId === userId ? "" : (g.leaderId || "")
      })));
    if (ops.length <= 498) {
      // Un solo lotto con profilo e nome: le regole vedono che l'account
      // sparisce insieme ai dati collegati. Per gli account approvati
      // puo' farlo solo l'amministratore; la pulizia propria e' ammessa
      // solo per una registrazione ancora in attesa.
      const batch = this.db.batch();
      ops.forEach((op) => op(batch));
      if (target.slug) batch.delete(this.db.collection("usernames").doc(target.slug));
      batch.delete(this.db.collection("users").doc(userId));
      await batch.commit();
      return;
    }
    // Lotti da 400: profilo e nome per ultimi, cosi' se qualcosa si
    // interrompe l'account resta visibile e si puo' riprovare.
    for (let i = 0; i < ops.length; i += 400) {
      const batch = this.db.batch();
      ops.slice(i, i + 400).forEach((op) => op(batch));
      await batch.commit();
    }
    const finalBatch = this.db.batch();
    if (target.slug) finalBatch.delete(this.db.collection("usernames").doc(target.slug));
    finalBatch.delete(this.db.collection("users").doc(userId));
    await finalBatch.commit();
  }
  async deleteAccount(userId) {
    const me = this.requireMe();
    const target = this.collections.users.find((u) => u.id === userId);
    if (!target) throw new Error("Account non trovato.");
    if (!canDeleteAccount(me, target)) throw new Error(ACCOUNT_DELETE_ONLY_ADMIN_MESSAGE);
    try { await this.deleteAccountData(target); }
    catch (e) { throw operationError(e, ACCOUNT_DELETE_ONLY_ADMIN_MESSAGE); }
  }
  async ensureDefaultRules() {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo un rappresentante di classe può creare le regole di esempio.");
    let snap;
    try {
      // Lettura fresca dal database: non dipendere dall'elenco in memoria,
      // che potrebbe non essere ancora arrivato o essere rimasto vuoto.
      snap = await this.db.collection("rules").get();
    } catch (e) {
      throw operationError(e, "Non riesco a leggere le regole dal database. Controlla di essere entrato come rappresentante di classe, poi riprova.");
    }
    const existingIds = new Set(snap.docs.map((d) => d.id));
    const existingTitles = new Set(snap.docs.map((d) =>
      String(d.data().title || "").trim().toLowerCase()));
    // Crea solo quelle mancanti: set su un documento esistente sarebbe
    // un aggiornamento, che le regole di sicurezza vietano.
    const missing = DEFAULT_RULES.filter((r) =>
      !existingIds.has(r.id) && !existingTitles.has(r.title.trim().toLowerCase()));
    if (!missing.length) return true;
    const now = Date.now();
    const batch = this.db.batch();
    missing.forEach((r) => {
      batch.set(this.db.collection("rules").doc(r.id), {
        title: r.title, points: r.points,
        createdBy: me.id, createdByName: fullName(me), createdAt: now
      });
    });
    try {
      await batch.commit();
    } catch (e) {
      throw operationError(e, "Regole di esempio non create: il database ha rifiutato la scrittura. Controlla di essere entrato come rappresentante di classe, poi riprova.");
    }
    return true;
  }
  async heartbeat() {
    if (!this.authUser || !this.meDoc || this.meDoc.status !== "approved") return;
    await this.db.collection("presence").doc(this.authUser.uid)
      .set({ lastSeen: Date.now() }).catch(() => {});
  }
  async updatePhoto(photo) {
    const me = this.requireMe();
    if (photo && photo.length >= 90000) throw new Error("Questa foto è troppo pesante. Scegline una più piccola.");
    await this.db.collection("users").doc(me.id).update({ photo: photo || "" });
  }
  async verifyPhoto(photo) {
    const me = this.requireMe();
    const ref = this.db.collection("users").doc(me.id);
    let snap;
    try { snap = await ref.get({ source: "server" }); }
    catch (e) { snap = await ref.get(); }
    return snap.exists && (snap.data().photo || "") === (photo || "");
  }
  async changePassword(newPassword) {
    this.requireMe();
    validateNewPassword(newPassword);
    if (!this.auth.currentUser) throw new Error("Devi essere entrato nel tuo account per cambiare password.");
    try {
      await this.auth.currentUser.updatePassword(newPassword);
    } catch (e) {
      const code = e && e.code ? String(e.code) : "";
      const message = e && e.message ? String(e.message) : "";
      if (/requires-recent-login/i.test(code + " " + message)) {
        throw new Error(RECENT_LOGIN_PASSWORD_MESSAGE);
      }
      throw e;
    }
  }
  async setUserStatus(userId, status) {
    const me = this.requireMe();
    const target = this.collections.users.find((u) => u.id === userId);
    if (!canApproveUser(me, target)) throw new Error("Non hai il permesso di approvare questa persona.");
    try { await this.db.collection("users").doc(userId).update({ status }); }
    catch (e) { throw operationError(e, "Approvazione non salvata: il database ha rifiutato la modifica. Controlla di essere entrato come rappresentante di classe, poi riprova."); }
    await this.notifySafe("user", status === "approved"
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
    try { await this.db.collection("users").doc(userId).update({ isClassRep: !target.isClassRep }); }
    catch (e) { throw operationError(e, "Rappresentante non aggiornato: il database ha rifiutato la modifica. Solo Simone può nominare o togliere i rappresentanti."); }
    await this.notifySafe("user", !target.isClassRep
      ? "Sei stato nominato rappresentante di classe."
      : "Non sei più rappresentante di classe.", me.id, userId);
  }
  async toggleSilence(userId) {
    const me = this.requireMe();
    const target = this.collections.users.find((u) => u.id === userId);
    if (!canSilenceUser(me, target)) throw new Error("Non hai il permesso di silenziare questa persona.");
    try { await this.db.collection("users").doc(userId).update({ silenced: !target.silenced }); }
    catch (e) { throw operationError(e, "Silenziamento non salvato: il database ha rifiutato la modifica. Controlla di essere entrato come rappresentante di classe, poi riprova."); }
    await this.notifySafe("user", !target.silenced
      ? "Sei stato silenziato: per ora non puoi segnalare azioni."
      : "Puoi di nuovo segnalare azioni.", me.id, userId);
  }
  async renameUser(userId, firstName, lastName) {
    const me = this.requireMe();
    const target = this.collections.users.find((u) => u.id === userId);
    if (!target) throw new Error("Utente non trovato.");
    if (!canRenameUser(me, target)) throw new Error("Solo un rappresentante di classe può correggere i nomi degli altri.");
    if (target.isAdmin) throw new Error("Il nome dell'amministratore non si cambia da qui.");
    const slug = validNameParts(firstName, lastName);
    if (!slug) throw new Error("Scrivi nome e cognome veri, con le lettere.");
    if (slug === ADMIN_SLUG) throw new Error("Questo nome è riservato a Simone.");
    if (slug !== target.slug) {
      const existing = await this.db.collection("usernames").doc(slug).get();
      if (existing.exists) throw new Error("Esiste già un account con questo nome e cognome.");
    }
    try {
      // Un solo lotto: profilo e nome di accesso cambiano insieme, cosi'
      // le regole possono verificare il nuovo nome e liberare il vecchio.
      const batch = this.db.batch();
      batch.update(this.db.collection("users").doc(userId), {
        firstName: firstName.trim(), lastName: lastName.trim(), slug
      });
      if (slug !== target.slug) {
        batch.set(this.db.collection("usernames").doc(slug), { uid: userId, email: target.email });
        if (target.slug) batch.delete(this.db.collection("usernames").doc(target.slug));
      }
      await batch.commit();
    } catch (e) {
      throw operationError(e, "Nome non corretto: il database ha rifiutato la modifica. Controlla di essere entrato come rappresentante di classe, poi riprova.");
    }
  }
  async createRule(title, points) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti possono creare regole.");
    title = String(title || "").trim();
    if (!title) throw new Error("Scrivi il titolo della regola.");
    if (!validateRulePoints(points)) throw new Error("I punti devono essere da -15 a +15, senza lo zero.");
    if (this.collections.rules.some((r) => r.title.trim().toLowerCase() === title.toLowerCase())) {
      throw new Error("Questa regola esiste già nel regolamento.");
    }
    let ref;
    try {
      ref = await this.db.collection("rules").add({
        title, points, createdBy: me.id, createdByName: fullName(me), createdAt: Date.now()
      });
    } catch (e) {
      throw operationError(e, "Regola non aggiunta: il database ha rifiutato la scrittura. Controlla di essere entrato come rappresentante di classe, poi riprova.");
    }
    await this.notifySafe("all", "Nuova regola nel regolamento: " + title + " (" + fmtPoints(points) + " punti).", me.id);
    return { id: ref.id, title, points };
  }
  async deleteRule(ruleId) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti possono eliminare una regola.");
    try { await this.db.collection("rules").doc(ruleId).delete(); }
    catch (e) { throw operationError(e, "Regola non eliminata: il database ha rifiutato la modifica. Controlla di essere entrato come rappresentante di classe, poi riprova."); }
  }
  async updateRule(ruleId, title, points) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti possono modificare le regole.");
    const rule = this.collections.rules.find((r) => r.id === ruleId);
    if (!rule) throw new Error("Regola non trovata.");
    title = String(title || "").trim();
    if (!title) throw new Error("Scrivi il titolo della regola.");
    if (!validateRulePoints(points)) throw new Error("I punti devono essere da -15 a +15, senza lo zero.");
    if (this.collections.rules.some((r) => r.id !== ruleId &&
        r.title.trim().toLowerCase() === title.toLowerCase())) {
      throw new Error("Questa regola esiste già nel regolamento.");
    }
    try {
      // Solo titolo e punti: le azioni già approvate conservano i loro punti.
      await this.db.collection("rules").doc(ruleId).update({ title, points });
    } catch (e) {
      throw operationError(e, "Regola non modificata: il database ha rifiutato la modifica. Controlla di essere entrato come rappresentante di classe, poi riprova.");
    }
  }
  async deleteAction(actionId) {
    const me = this.requireMe();
    const action = this.collections.actions.find((a) => a.id === actionId);
    if (!action) throw new Error("Azione non trovata.");
    if (!canDeleteAction(me, action)) {
      throw new Error("Puoi togliere solo le tue segnalazioni ancora in attesa. Per le altre chiedi a un rappresentante di classe.");
    }
    const snapshot = Object.assign({}, action);
    try { await this.db.collection("actions").doc(actionId).delete(); }
    catch (e) {
      throw operationError(e, "Azione non tolta: il database ha rifiutato la modifica. Puoi togliere solo le tue segnalazioni in attesa; per le altre serve un rappresentante di classe.");
    }
    const text = actionDeletedNotification(snapshot, fullName(me));
    const notified = new Set([me.id]);
    for (const userId of [snapshot.targetId, snapshot.reporterId]) {
      if (userId && !notified.has(userId)) {
        notified.add(userId);
        await this.notifySafe("user", text, me.id, userId);
      }
    }
    if (!isRepUser(me)) {
      await this.notifySafe("reps", fullName(me) +
        " ha tolto una sua segnalazione in attesa per " + snapshot.targetName +
        ": " + snapshot.ruleTitle + ".", me.id);
    }
  }
  async updateAction(actionId, ruleId, note) {
    const me = this.requireMe();
    const action = this.collections.actions.find((a) => a.id === actionId);
    if (!action) throw new Error("Azione non trovata.");
    if (!canModifyAction(me, action)) {
      throw new Error("Solo un rappresentante di classe può modificare le azioni.");
    }
    const rule = this.collections.rules.find((r) => r.id === ruleId);
    if (!rule) throw new Error("Scegli una regola dal regolamento.");
    const cleanNote = String(note || "").trim().slice(0, 240);
    try {
      await this.db.collection("actions").doc(actionId).update({
        ruleId: rule.id, ruleTitle: rule.title, points: rule.points, note: cleanNote
      });
    } catch (e) {
      throw operationError(e, "Azione non modificata: il database ha rifiutato la modifica. Controlla di essere entrato come rappresentante di classe, poi riprova.");
    }
    const text = fullName(me) + " ha modificato un'azione per " + action.targetName +
      ": " + rule.title + " (" + fmtPoints(rule.points) + " punti).";
    for (const userId of [action.targetId, action.reporterId]) {
      if (userId && userId !== me.id) await this.notifySafe("user", text, me.id, userId);
    }
    return { id: actionId };
  }
  async reportAction(targetId, ruleId, note) {
    const me = this.requireMe();
    if (me.status !== "approved" || me.role !== "student") throw new Error("Solo gli studenti approvati possono segnalare azioni.");
    if (me.silenced) throw new Error("Sei silenziato: non puoi segnalare azioni per ora.");
    const target = this.collections.users.find((u) => u.id === targetId);
    const rule = this.collections.rules.find((r) => r.id === ruleId);
    if (!target || target.status !== "approved" || target.role !== "student") throw new Error("Scegli un compagno valido.");
    if (!rule) throw new Error("Scegli una regola dal regolamento.");
    const reportKey = me.id + "|" + target.id + "|" + rule.id;
    if (!this.reportingActionKeys) this.reportingActionKeys = new Set();
    if (this.reportingActionKeys.has(reportKey) ||
        hasPendingIdenticalReport(this.collections.actions, me.id, target.id, rule.id)) {
      throw new Error(PENDING_REPORT_MESSAGE);
    }
    this.reportingActionKeys.add(reportKey);
    let ref;
    try {
      // Lettura fresca delle proprie segnalazioni: blocca anche se
      // l'istantanea in memoria non è ancora aggiornata.
      const mine = await this.db.collection("actions")
        .where("reporterId", "==", me.id).get();
      const fresh = mine.docs.map((d) => Object.assign({ id: d.id }, d.data()));
      if (hasPendingIdenticalReport(fresh, me.id, target.id, rule.id)) {
        throw new Error(PENDING_REPORT_MESSAGE);
      }
      const direct = canDirectAddAction(me, target);
      const now = Date.now();
      ref = await this.db.collection("actions").add({
      reporterId: me.id, reporterName: fullName(me),
      targetId: target.id, targetName: fullName(target),
      ruleId: rule.id, ruleTitle: rule.title, points: rule.points,
      note: String(note || "").trim().slice(0, 240),
      status: direct ? "approved" : "pending", createdAt: now,
      decidedBy: direct ? me.id : null,
      decidedByName: direct ? fullName(me) : "",
      decidedAt: direct ? now : null
    });
    } catch (e) {
      if (e && e.message === PENDING_REPORT_MESSAGE) throw e;
      throw operationError(e, "Azione non inviata: il database ha rifiutato la scrittura. Controlla di essere uno studente approvato e non silenziato, poi riprova.");
    } finally {
      this.reportingActionKeys.delete(reportKey);
    }
    if (canDirectAddAction(me, target)) {
      await this.notifySafe("all", fullName(me) + " ha aggiunto un'azione per " + fullName(target) +
        ": " + rule.title + " (" + fmtPoints(rule.points) + " punti).", me.id);
    } else {
      await this.notifySafe("reps", fullName(me) + " ha segnalato un'azione per " + fullName(target) +
        ": " + rule.title + " (" + fmtPoints(rule.points) + "). Da approvare.", me.id);
    }
    return { id: ref.id };
  }
  async decideAction(actionId, decision) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti possono approvare le azioni.");
    const action = this.collections.actions.find((a) => a.id === actionId);
    if (!action || action.status !== "pending") throw new Error("Questa azione non è più in attesa.");
    if (action.reporterId === me.id) {
      throw new Error("Deve approvarla un altro rappresentante: non puoi decidere una segnalazione fatta da te.");
    }
    if (!["approved", "rejected", "duplicate"].includes(decision)) {
      throw new Error("Decisione non valida.");
    }
    try {
      await this.db.collection("actions").doc(actionId).update({
        status: decision, decidedBy: me.id, decidedByName: fullName(me), decidedAt: Date.now()
      });
    } catch (e) {
      throw operationError(e, "Decisione non salvata: il database ha rifiutato la modifica. Controlla di essere entrato come rappresentante di classe, poi riprova.");
    }
    if (decision === "approved") {
      await this.notifySafe("all", action.reporterName + " ha segnalato un'azione per " + action.targetName +
        ": " + action.ruleTitle + " (" + fmtPoints(action.points) + " punti). Approvata.", me.id);
    } else if (decision === "duplicate") {
      await this.notifySafe("user", "La tua segnalazione per " + action.targetName + " (" + action.ruleTitle +
        ") è stata segnata come doppione: nessun punto in più.", me.id, action.reporterId);
    } else {
      await this.notifySafe("user", "La tua segnalazione per " + action.targetName + " (" + action.ruleTitle + ") non è stata approvata.", me.id, action.reporterId);
    }
  }
  async decideActionGroup(actionIds, decision) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti possono approvare le azioni.");
    const ids = Array.from(new Set(actionIds || []));
    const actions = ids.map((id) => this.collections.actions.find((a) => a.id === id));
    if (actions.length < 2 || actions.some((a) => !a || a.status !== "pending")) {
      throw new Error("Queste azioni non sono più tutte in attesa.");
    }
    if (actions.some((a) => a.reporterId === me.id)) {
      throw new Error("Deve approvarla un altro rappresentante: non puoi decidere un gruppo con una segnalazione fatta da te.");
    }
    if (new Set(actions.map(duplicateActionKey)).size !== 1) {
      throw new Error("Queste azioni non sono possibili doppioni della stessa giornata.");
    }
    if (!["one", "all", "rejected"].includes(decision)) throw new Error("Decisione non valida.");
    const sorted = actions.slice().sort((a, b) => a.createdAt - b.createdAt);
    const now = Date.now();
    const statuses = sorted.map((action, index) =>
      decision === "rejected" ? "rejected"
        : decision === "all" || index === 0 ? "approved" : "duplicate");
    const batch = this.db.batch();
    sorted.forEach((action, index) => {
      batch.update(this.db.collection("actions").doc(action.id), {
        status: statuses[index], decidedBy: me.id,
        decidedByName: fullName(me), decidedAt: now
      });
    });
    try { await batch.commit(); }
    catch (e) {
      throw operationError(e, "Decisione non salvata: il database ha rifiutato la modifica. Controlla di essere entrato come rappresentante di classe, poi riprova.");
    }
    const first = sorted[0];
    const approvedCount = statuses.filter((status) => status === "approved").length;
    if (approvedCount) {
      await this.notifySafe("all", first.targetName + " — " + first.ruleTitle + " (" +
        fmtPoints(first.points) + " punti). " +
        (approvedCount === 1 ? "Approvata una volta." : "Approvata " + approvedCount + " volte."), me.id);
    }
    for (let i = 0; i < sorted.length; i++) {
      if (statuses[i] === "approved") continue;
      const action = sorted[i];
      await this.notifySafe("user", statuses[i] === "duplicate"
        ? "La tua segnalazione per " + action.targetName + " (" + action.ruleTitle +
          ") è stata segnata come doppione: nessun punto in più."
        : "La tua segnalazione per " + action.targetName + " (" + action.ruleTitle +
          ") non è stata approvata.", me.id, action.reporterId);
    }
  }
  async createGroup(name) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti di classe possono creare i gruppi.");
    name = String(name || "").trim();
    if (!name) throw new Error("Scrivi il nome del gruppo.");
    let ref;
    try {
      ref = await this.db.collection("groups").add({
        name, leaderId: "", memberIds: [], createdAt: Date.now()
      });
    } catch (e) {
      throw operationError(e, "Gruppo non creato: il database ha rifiutato la scrittura. Controlla di essere entrato come rappresentante di classe, poi riprova.");
    }
    return { id: ref.id, name };
  }
  async updateGroup(groupId, { name, memberIds, leaderId }) {
    const me = this.requireMe();
    const group = this.collections.groups.find((g) => g.id === groupId);
    if (!group) throw new Error("Gruppo non trovato.");
    const isLeader = group.leaderId === me.id;
    if (!isRepUser(me) && !isLeader) throw new Error("Non hai il permesso di modificare questo gruppo.");
    if (!isRepUser(me)) {
      const cleanName = String(name || "").trim();
      if (!cleanName) throw new Error("Il nome del gruppo non può essere vuoto.");
      try { await this.db.collection("groups").doc(groupId).update({ name: cleanName }); }
      catch (e) { throw operationError(e, "Nome del gruppo non cambiato: il database ha rifiutato la modifica. Può cambiarlo solo un rappresentante di classe o il rappresentante del gruppo."); }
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
    try { await batch.commit(); }
    catch (e) { throw operationError(e, "Gruppo non salvato: il database ha rifiutato la modifica. Controlla di essere entrato come rappresentante di classe, poi riprova."); }
  }
  async deleteGroup(groupId) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti di classe possono eliminare un gruppo.");
    try { await this.db.collection("groups").doc(groupId).delete(); }
    catch (e) { throw operationError(e, "Gruppo non eliminato: il database ha rifiutato la modifica. Controlla di essere entrato come rappresentante di classe, poi riprova."); }
  }
  async sendGroupMessage(groupId, text) {
    const me = this.requireMe();
    const group = this.collections.groups.find((g) => g.id === groupId);
    if (!canSeeGroupChat(me, group)) throw new Error("Questa chat è solo per i membri del gruppo.");
    const clean = cleanGroupMessageText(text);
    if (!clean) throw new Error("Scrivi un messaggio.");
    try {
      const ref = await this.db.collection("groupMessages").add({
        groupId, authorId: me.id, authorName: fullName(me),
        text: clean, createdAt: Date.now()
      });
      return { id: ref.id };
    } catch (e) {
      throw operationError(e, "Messaggio non inviato: questa chat è solo per i membri del gruppo.");
    }
  }
  async deleteGroupMessage(messageId) {
    const me = this.requireMe();
    const message = (this.collections.groupMessages || []).find((m) => m.id === messageId);
    if (!message) throw new Error("Messaggio non trovato.");
    if (message.authorId !== me.id) throw new Error("Puoi eliminare solo i tuoi messaggi.");
    try { await this.db.collection("groupMessages").doc(messageId).delete(); }
    catch (e) { throw operationError(e, "Messaggio non eliminato. Puoi eliminare solo i tuoi messaggi."); }
  }
  async createRequest(type, text) {
    const me = this.requireMe();
    if (me.status !== "approved") throw new Error("Solo gli utenti approvati possono inviare domande e richieste.");
    const clean = validateRequestInput(type, text);
    const now = Date.now();
    let ref;
    try {
      ref = await this.db.collection("requests").add({
        authorId: me.id, authorName: fullName(me), authorRole: me.role,
        type: clean.type, text: clean.text, status: "pending",
        reply: "", replyBy: null, replyByName: "", createdAt: now, updatedAt: now
      });
    } catch (e) {
      throw operationError(e, "Richiesta non inviata: il database ha rifiutato la scrittura. Controlla di essere un utente approvato, poi riprova.");
    }
    await this.notifySafe("reps", fullName(me) + " ha inviato una " +
      REQUEST_TYPES[clean.type].toLowerCase() + " in Domande e richieste.", me.id);
    return { id: ref.id };
  }
  async replyToRequest(requestId, reply) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti di classe possono rispondere alle richieste.");
    const request = (this.collections.requests || []).find((r) => r.id === requestId);
    if (!request) throw new Error("Richiesta non trovata.");
    const cleanReply = cleanRequestText(reply, "la risposta");
    try {
      await this.db.collection("requests").doc(requestId).update({
        reply: cleanReply, replyBy: me.id, replyByName: fullName(me),
        status: "answered", updatedAt: Date.now()
      });
    } catch (e) {
      throw operationError(e, "Risposta non salvata: il database ha rifiutato la modifica. Controlla di essere entrato come rappresentante di classe, poi riprova.");
    }
    if (request.authorId !== me.id) {
      await this.notifySafe("user", "Un rappresentante di classe ha risposto alla tua richiesta in Domande e richieste.",
        me.id, request.authorId);
    }
  }
  async setRequestStatus(requestId, status) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti di classe possono gestire le richieste.");
    if (!["pending", "read", "closed"].includes(status)) throw new Error("Stato della richiesta non valido.");
    const request = (this.collections.requests || []).find((r) => r.id === requestId);
    if (!request) throw new Error("Richiesta non trovata.");
    try {
      await this.db.collection("requests").doc(requestId).update({
        status, updatedAt: Date.now()
      });
    } catch (e) {
      throw operationError(e, "Stato non salvato: il database ha rifiutato la modifica. Controlla di essere entrato come rappresentante di classe, poi riprova.");
    }
  }
  async deleteRequest(requestId) {
    const me = this.requireMe();
    if (!isRepUser(me)) throw new Error("Solo i rappresentanti di classe possono eliminare le richieste.");
    try { await this.db.collection("requests").doc(requestId).delete(); }
    catch (e) {
      throw operationError(e, "Richiesta non eliminata: il database ha rifiutato la modifica. Controlla di essere entrato come rappresentante di classe, poi riprova.");
    }
  }
  async createAnnouncement(text) {
    const me = this.requireMe();
    if (!canWriteAnnouncements(me)) throw new Error("Solo i rappresentanti di classe possono scrivere comunicazioni.");
    const clean = cleanAnnouncementText(text);
    const now = Date.now();
    let ref;
    try {
      ref = await this.db.collection("announcements").add({
        text: clean, authorId: me.id, authorName: fullName(me),
        createdAt: now, updatedAt: now
      });
    } catch (e) {
      throw operationError(e, "Comunicazione non pubblicata: il database ha rifiutato la scrittura. Controlla di essere entrato come rappresentante di classe, poi riprova.");
    }
    await this.notifySafe("students", announcementNotificationText(fullName(me), clean), me.id);
    return { id: ref.id };
  }
  async updateAnnouncement(announcementId, text) {
    const me = this.requireMe();
    if (!canWriteAnnouncements(me)) throw new Error("Solo i rappresentanti di classe possono modificare le comunicazioni.");
    const clean = cleanAnnouncementText(text);
    try {
      await this.db.collection("announcements").doc(announcementId).update({
        text: clean, updatedAt: Date.now()
      });
    } catch (e) {
      throw operationError(e, "Comunicazione non modificata: il database ha rifiutato la modifica. Controlla di essere entrato come rappresentante di classe, poi riprova.");
    }
  }
  async deleteAnnouncement(announcementId) {
    const me = this.requireMe();
    if (!canWriteAnnouncements(me)) throw new Error("Solo i rappresentanti di classe possono eliminare le comunicazioni.");
    try { await this.db.collection("announcements").doc(announcementId).delete(); }
    catch (e) {
      throw operationError(e, "Comunicazione non eliminata: il database ha rifiutato la modifica. Controlla di essere entrato come rappresentante di classe, poi riprova.");
    }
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
   Semplice e breve: Home, Persone, Classifica, Altro.
   Il profilo si apre toccando la propria foto in alto a destra.
   Le azioni si aggiungono dalla lista Persone, a fianco di ogni compagno. */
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
  richieste: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-8 8H5l-2 2V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z"/><path d="M9.5 9.5A2.5 2.5 0 1 1 12 12v1"/><circle cx="12" cy="16.5" r=".6" fill="currentColor"/></svg>',
  profilo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-3.8 3.8-5.5 7.5-5.5s6.7 1.7 7.5 5.5"/></svg>',
  tutorial: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z"/></svg>',
  app: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>',
  installa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M12 7v7M8.8 11.2 12 14.4l3.2-3.2M10.8 18.2h2.4"/></svg>',
  attesa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>'
};
ICONS["impostazioni-notifiche"] = ICONS.notifiche;

let store = null;
let S = null;
let currentView = "home";
let lastRenderedView = "";
let authTab = "login";
let authError = "";
let authNotice = "";
let pendingPhoto = "";
let pendingPhotoPromise = null;
let pendingPhotoStatus = "";
let profilePhotoDraft = null;
let profilePhotoSaveFailed = false;
let profilePhotoStatus = "";
let photoProcessing = false;
let photoPickerOpen = false;
let photoRenderQueued = false;
let photoSelectionToken = 0;
let historyFilter = "";
// Stato dei form che sopravvive ai render da snapshot/presenza:
// bozze, sezioni <details> aperte e form appena svuotati dopo invio.
const formDrafts = new Map();
const detailsOpenState = new Map();
const clearedFormKeys = new Set();
let peopleFilter = "";
let latestAppVersion = APP_VERSION;
let selectedGroupId = "";
let selectedActionId = "";
let actionEditReturnView = "profilo-persona";
let selectedPersonId = "";
let photoViewerUserId = "";
let updateNoticeShownFor = 0;
let actionTargetId = "";
let seenNotificationIds = null;
let seenGroupMessageIds = null;
let lastMeId = null;
let seedingRulesFor = "";
let tutorialState = null;
let tutorialKeyHandler = null;
const tutorialSeenMemory = new Set();

const EYE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c6 0 9.5 6 9.5 6a17.6 17.6 0 0 1-3.3 3.7M6.6 6.9A16.9 16.9 0 0 0 2.5 12S6 18.5 12 18.5c1.5 0 2.9-.4 4.1-1"/></svg>';
function passwordFieldHtml({ id, name, autocomplete, minlength }) {
  return '<div class="password-field">' +
    '<input id="' + id + '" name="' + name + '" type="password" data-password-field="1" autocomplete="' +
    autocomplete + '" required' + (minlength ? ' minlength="' + minlength + '"' : "") + '>' +
    '<button type="button" class="password-toggle" data-action="toggle-password" data-target="' + id +
    '" aria-label="Mostra password" aria-pressed="false" title="Mostra password">' +
    EYE_ICON + '<span>Mostra</span></button></div>';
}
function togglePasswordVisibility(input, button) {
  if (!input || !button) return false;
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  button.setAttribute("aria-label", show ? "Nascondi password" : "Mostra password");
  button.setAttribute("aria-pressed", show ? "true" : "false");
  button.title = show ? "Nascondi password" : "Mostra password";
  button.innerHTML = (show ? EYE_OFF_ICON : EYE_ICON) +
    "<span>" + (show ? "Nascondi" : "Mostra") + "</span>";
  return show;
}
function hidePasswordFields(root) {
  const scope = root || (typeof document !== "undefined" ? document : null);
  if (!scope || !scope.querySelectorAll) return;
  scope.querySelectorAll('[data-password-field="1"]').forEach((input) => {
    if (input.type !== "password") {
      const button = scope.querySelector('[data-action="toggle-password"][data-target="' + input.id + '"]');
      if (button) togglePasswordVisibility(input, button);
      else input.type = "password";
    }
  });
}
function avatarHtml(user, sizeClass, showOnline) {
  const viewer = typeof S !== "undefined" && S ? S.me : null;
  const canShowOnline = !!(showOnline && canSeeOnlineStatus(viewer));
  const online = canShowOnline && isUserOnline(user, S.presence);
  const inner = user && user.photo
    ? '<img src="' + esc(user.photo) + '" alt="">'
    : esc(initials(user));
  return '<span class="avatar ' + (sizeClass || "") + '">' + inner +
    (canShowOnline ? '<span class="online-dot' + (online ? "" : " off") + '"></span>' : "") + "</span>";
}
function roleLabel(user) {
  if (!user) return "";
  if (user.isAdmin) return "Amministratore";
  if (user.isClassRep) return "Rappresentante";
  if (user.role === "teacher") return "Professore/Professoressa";
  return "Studente";
}
function roleTags(user) {
  let tags = "";
  if (user.isAdmin) tags += '<span class="tag gold">Amministratore</span>';
  else if (user.isClassRep) tags += '<span class="tag blue">Rappresentante</span>';
  if (user.role === "teacher") tags += '<span class="tag">Prof.</span>';
  if (user.silenced) tags += '<span class="tag red">Silenziato</span>';
  return tags;
}
function nameTitle(user, withTags) {
  return '<div class="row-title"><span class="name-text">' + esc(fullName(user)) + "</span>" +
    (withTags ? roleTags(user) : "") + "</div>";
}
function pointsPill(n) {
  return '<span class="points-pill' + (n < 0 ? " negative" : "") + '">' + fmtPoints(n) + "</span>";
}
function userById(id) { return (S.users || []).find((u) => u.id === id) || null; }
function approvedStudents() {
  return S.users.filter((u) => u.role === "student" && u.status === "approved")
    .sort(comparePeopleBySurname);
}
function unreadCount() {
  if (!S.me) return 0;
  return S.notifications.filter((n) => notificationRelevant(n, S.me) && !(n.readBy || []).includes(S.me.id)).length;
}
function pendingCounts() {
  const me = S.me;
  return {
    registrations: S.users.filter((u) => u.status === "pending" && canApproveUser(me, u)).length,
    actions: isRepUser(me) ? S.actions.filter((a) => a.status === "pending").length : 0,
    requests: pendingRequestCount(me, S.requests || [])
  };
}
function photoButtonHtml(user, sizeClass) {
  return '<button type="button" class="photo-open-btn" data-action="view-photo" data-id="' + user.id +
    '" aria-label="Ingrandisci la foto di ' + esc(fullName(user)) + '">' +
    avatarHtml(user, sizeClass, true) + "</button>";
}
function photoViewerHtml() {
  if (!photoViewerUserId || !S.me || S.me.role === "teacher") return "";
  const user = userById(photoViewerUserId);
  if (!user || user.status !== "approved") return "";
  const image = user.photo
    ? '<img class="photo-viewer-img" src="' + esc(user.photo) + '" alt="Foto di ' + esc(fullName(user)) + '">'
    : '<div class="photo-viewer-initials">' + avatarHtml(user, "photo-viewer-av", false) +
      '<p>Questa persona non ha ancora una foto.</p></div>';
  return '<div class="photo-viewer" role="dialog" aria-modal="true" aria-label="Foto di ' + esc(fullName(user)) + '">' +
    '<button type="button" class="photo-viewer-backdrop" data-action="close-photo" aria-label="Chiudi foto"></button>' +
    '<figure class="photo-viewer-card">' + image +
    '<figcaption>' + esc(fullName(user)) + "</figcaption>" +
    '<button type="button" class="photo-viewer-close" data-action="close-photo" aria-label="Chiudi">×</button>' +
    "</figure></div>";
}
function screenHead(icon, title, desc) {
  return '<div class="screen-head"><span class="screen-icon" aria-hidden="true">' + ICONS[icon] + "</span>" +
    '<div class="screen-head-text"><h1>' + title + "</h1>" +
    (desc ? "<p>" + desc + "</p>" : "") + "</div></div>";
}
function backButton(view, label) {
  return '<button type="button" class="ghost back-btn" data-action="nav" data-view="' + view + '">‹ ' + label + "</button>";
}
function formKeyOf(form) {
  return (form.dataset.form || "") + "|" + (form.dataset.id || "");
}
function fieldKeyOf(form, el) {
  const base = formKeyOf(form) + "|" + (el.name || "");
  return (el.type === "checkbox" || el.type === "radio")
    ? base + "|" + el.value : base;
}
function detailsKeyOf(details, index) {
  if (details.dataset && details.dataset.detailsKey) return details.dataset.detailsKey;
  const summary = details.querySelector ? details.querySelector("summary") : null;
  const label = summary ? String(summary.textContent || "").trim() : "";
  return "details|" + index + "|" + label;
}
function captureFormState(doc) {
  const root = doc || (typeof document !== "undefined" ? document : null);
  if (!root) return { saved: [], details: [] };
  const saved = [];
  root.querySelectorAll("[data-form]").forEach((form) => {
    const key = formKeyOf(form);
    if (clearedFormKeys.has(key)) return;
    form.querySelectorAll("input, select, textarea").forEach((el) => {
      if (!el.name || el.type === "file") return;
      const item = {
        key: fieldKeyOf(form, el),
        form: form.dataset.form, formId: form.dataset.id || "", name: el.name,
        value: el.value, checked: !!el.checked,
        type: isPasswordField(el) ? "password" : (el.type || "")
      };
      // Le password si conservano solo per questo render, mai nelle bozze:
      // anche quando l'occhio le rende temporaneamente visibili.
      if (!isPasswordField(el)) formDrafts.set(item.key, item);
      saved.push(item);
    });
  });
  const details = [];
  root.querySelectorAll("details").forEach((el, index) => {
    const key = detailsKeyOf(el, index);
    detailsOpenState.set(key, !!el.open);
    details.push({ key, open: !!el.open });
  });
  const active = root.activeElement;
  const activeForm = active && active.closest ? active.closest("[data-form]") : null;
  return {
    saved,
    details,
    focusName: active && active.name ? active.name : "",
    focusForm: activeForm ? activeForm.dataset.form : "",
    focusFormId: activeForm ? (activeForm.dataset.id || "") : "",
    focusId: active && active.id ? active.id : "",
    focusValue: active && (active.type === "checkbox" || active.type === "radio") ? active.value : "",
    selectionStart: active && typeof active.selectionStart === "number" ? active.selectionStart : null,
    selectionEnd: active && typeof active.selectionEnd === "number" ? active.selectionEnd : null,
    selectionDirection: active && active.selectionDirection ? active.selectionDirection : "none",
    scrollY: typeof window !== "undefined" && typeof window.scrollY === "number" ? window.scrollY : null
  };
}
function restoreFormState(state, doc) {
  const root = doc || (typeof document !== "undefined" ? document : null);
  if (!root) return;
  // Sezioni aperte (es. "Aggiungi una regola"): mai chiuse da un render.
  root.querySelectorAll("details").forEach((el, index) => {
    const key = detailsKeyOf(el, index);
    if (detailsOpenState.has(key)) el.open = !!detailsOpenState.get(key);
  });
  const items = new Map();
  formDrafts.forEach((item, key) => items.set(key, item));
  if (state && state.saved) state.saved.forEach((item) => items.set(item.key, item));
  items.forEach((item) => {
    if (clearedFormKeys.has(item.form + "|" + (item.formId || ""))) return;
    const selector = '[data-form="' + item.form + '"]' +
      (item.formId ? '[data-id="' + item.formId + '"]' : "") +
      ' [name="' + item.name + '"]';
    root.querySelectorAll(selector).forEach((el) => {
      if (item.type === "checkbox" || item.type === "radio") {
        if (el.value === item.value) el.checked = !!item.checked;
      } else if (el.value !== item.value) {
        el.value = item.value;
      }
    });
  });
  if (!state) return;
  let el = null;
  if (state.focusForm && state.focusName) {
    const selector = '[data-form="' + state.focusForm + '"]' +
      (state.focusFormId ? '[data-id="' + state.focusFormId + '"]' : "") +
      ' [name="' + state.focusName + '"]';
    const candidates = Array.from(root.querySelectorAll(selector));
    el = candidates.find((c) => !state.focusValue || c.value === state.focusValue) || candidates[0] || null;
  } else if (state.focusId) {
    el = root.getElementById(state.focusId);
  }
  if (el && root.activeElement !== el) {
    el.focus({ preventScroll: true });
    if (state.selectionStart !== null && el.setSelectionRange) {
      try {
        el.setSelectionRange(state.selectionStart,
          state.selectionEnd === null ? state.selectionStart : state.selectionEnd,
          state.selectionDirection || "none");
      } catch (e) {}
    }
  }
}
function clearFormDraft(formKind, formId, detailsKey) {
  const key = formKind + "|" + (formId || "");
  clearedFormKeys.add(key);
  Array.from(formDrafts.keys()).forEach((k) => {
    if (k.startsWith(key + "|")) formDrafts.delete(k);
  });
  if (detailsKey) detailsOpenState.set(detailsKey, false);
}
function maybeSeedDefaultRules() {
  if (!S || !S.me || S.me.status !== "approved" || !isRepUser(S.me)) return;
  if (S.rules.length) return;
  if (seedingRulesFor === S.me.id) return;
  seedingRulesFor = S.me.id;
  store.ensureDefaultRules().catch(() => {
    seedingRulesFor = "";
    showToast("Regole", "Non sono riuscito a creare le regole di esempio. Puoi crearle da Altro, poi Regole, con il pulsante Crea le 4 regole di esempio.");
  });
}
function render(force) {
  if (!S) return;
  // Snapshot/presenza frequenti ricreano tutto il DOM: se la cartella foto
  // e' aperta o la foto si sta elaborando/salvando, l'input file verrebbe
  // staccato e l'evento change si perderebbe (foto messa a volte si',
  // a volte no). In quel caso rimanda il render a fine operazione.
  if (!force && (photoPickerOpen || photoProcessing)) { photoRenderQueued = true; return; }
  photoRenderQueued = false;
  if (profilePhotoDraft !== null && S.me && (S.me.photo || "") === profilePhotoDraft && !profilePhotoSaveFailed) {
    profilePhotoDraft = null;
  }
  const formState = captureFormState();
  renderHeader();
  const app = document.getElementById("app");
  const nav = document.getElementById("bottom-nav");
  let viewKey = currentView;
  let html = "";
  if (S.ready === false) {
    viewKey = "caricamento";
    nav.hidden = true;
    html = '<section class="card center-card center"><div class="waiting-icon">' +
      ICONS.attesa + "</div><h1>Caricamento…</h1>" +
      '<p class="muted">Sto controllando il tuo accesso.</p></section>';
  } else if (!S.me && S.orphanAuth) {
    viewKey = "eliminato";
    nav.hidden = true;
    html = deletedAccountView();
  } else if (!S.me) {
    viewKey = "accesso";
    nav.hidden = true;
    html = authView();
  } else if (S.me.status !== "approved") {
    viewKey = "attesa";
    nav.hidden = true;
    html = waitingView();
  } else {
    const allowed = allowedViews();
    if (!allowed.includes(currentView)) currentView = S.me.role === "teacher" ? "classifiche" : "home";
    viewKey = currentView;
    const navViews = availableViews();
    const activeNav = navViews.some((v) => v.id === currentView) ? currentView
      : ["aggiungi-azione", "profilo-persona", "modifica-azione"].includes(currentView) ? "persone" : "altro";
    nav.hidden = false;
    const pending = pendingCounts();
    nav.innerHTML = navViews.map((v) => {
      let badge = "";
      if (v.id === "altro") {
        const total = unreadCount() + pending.registrations + pending.actions + pending.requests +
        (canSeeAppDownloads(S.me) && isNewerAppVersion(latestAppVersion) ? 1 : 0);
        if (total > 0) badge = '<span class="badge-count">' + total + "</span>";
      }
      return '<button type="button" data-action="nav" data-view="' + v.id + '" class="' +
        (activeNav === v.id ? "active" : "") + '" aria-current="' + (activeNav === v.id ? "page" : "false") + '">' +
        ICONS[v.id] + "<span>" + v.label + "</span>" + badge + "</button>";
    }).join("");
    const renderers = {
      home: homeView, persone: personeView, "aggiungi-azione": aggiungiAzioneView,
      classifiche: classificheView, regolamento: regolamentoView, altro: altroView,
      cronologia: cronologiaView, gruppi: gruppiView, notifiche: notificheView,
      richieste: richiesteView,
      gestione: gestioneView, profilo: profiloView, app: appDownloadsView, "impostazioni-notifiche": impostazioniNotificheView,
      "chat-gruppo": groupChatView, "modifica-azione": modificaAzioneView, "profilo-persona": profiloPersonaView
    };
    html = renderers[currentView]();
  }
  document.body.dataset.view = ["accesso", "attesa", "eliminato", "caricamento"].includes(viewKey) ? "home" : viewKey;
  const changed = viewKey !== lastRenderedView;
  lastRenderedView = viewKey;
  app.innerHTML = '<div class="' + (changed ? "page-enter" : "") + '">' + html + "</div>" + photoViewerHtml();
  if (viewKey === "accesso") bindAuthPhoto();
  bindProfilePhoto();
  restoreFormState(formState);
  clearedFormKeys.clear();
  if (!changed && formState.scrollY !== null && typeof window !== "undefined" &&
      Math.abs(window.scrollY - formState.scrollY) > 2) {
    window.scrollTo(0, formState.scrollY);
  }
  if ((currentView === "notifiche" || currentView === "impostazioni-notifiche") && S.me && S.me.status === "approved") {
    setTimeout(() => store.markNotificationsRead(), 600);
  }
  if (currentView === "chat-gruppo") {
    const list = document.getElementById("group-chat-list");
    if (list) list.scrollTop = list.scrollHeight;
  }
  maybeSeedDefaultRules();
  syncTutorialWithState();
}
function availableViews() {
  if (S.me.role === "teacher") {
    return [
      { id: "classifiche", label: "Classifica" },
      { id: "regolamento", label: "Regole" },
      { id: "altro", label: "Altro" }
    ];
  }
  return [
    { id: "home", label: "Home" },
    { id: "persone", label: "Persone" },
    { id: "classifiche", label: "Classifica" },
    { id: "altro", label: "Altro" }
  ];
}
function allowedViews() {
  if (S.me.role === "teacher") return ["classifiche", "regolamento", "altro", "richieste", "profilo", "impostazioni-notifiche"];
  const views = ["home", "persone", "aggiungi-azione", "classifiche", "altro",
    "regolamento", "cronologia", "gruppi", "chat-gruppo", "modifica-azione", "profilo-persona", "notifiche", "richieste", "profilo", "app", "impostazioni-notifiche"];
  if (isRepUser(S.me)) views.push("gestione");
  return views;
}
function renderHeader() {
  const el = document.getElementById("header-user");
  if (!S.me) { el.innerHTML = ""; return; }
  if (S.me.status === "approved") {
    el.innerHTML = '<button type="button" class="profile-avatar-btn" data-action="nav" data-view="profilo" ' +
      'aria-label="Apri il tuo profilo" title="Il tuo profilo">' +
      avatarHtml(S.me, "small-av", true) + "</button>";
  } else {
    el.innerHTML = avatarHtml(S.me, "small-av", false);
  }
}
function authView() {
  const isLogin = authTab === "login";
  return '<section class="card center-card auth-card">' +
    '<div class="hero-1b hero-auth" aria-hidden="true"><img src="sfondo-1b.jpg?v=29" alt=""></div>' +
    "<h1>" + (isLogin ? "Bentornato in Classe 1B" : "Registrati in Classe 1B") + "</h1>" +
    '<p class="muted">' + (isLogin
      ? "Accedi con nome, cognome e password."
      : "Dopo la registrazione, un rappresentante dovrà approvare il tuo account.") + "</p>" +
    '<div class="tabs" role="tablist">' +
    '<button type="button" data-action="auth-tab" data-tab="login" class="' + (isLogin ? "active-tab" : "inactive-tab") + '">Accedi</button>' +
    '<button type="button" data-action="auth-tab" data-tab="register" class="' + (!isLogin ? "active-tab" : "inactive-tab") + '">Registrati</button>' +
    "</div>" +
    (authError ? '<div class="error-box">' + esc(authError) + "</div>" : "") +
    (authNotice ? '<div class="ok-box">' + esc(authNotice) + "</div>" : "") +
    (isLogin ? loginForm() : registerForm()) +
    "</section>";
}
function loginForm() {
  return '<form data-form="login">' +
    '<div class="form-row two"><div><label for="login-first">Nome</label>' +
    '<input id="login-first" name="firstName" autocomplete="given-name" required></div>' +
    '<div><label for="login-last">Cognome</label>' +
    '<input id="login-last" name="lastName" autocomplete="family-name" required></div></div>' +
    '<label for="login-password">Password</label>' +
    passwordFieldHtml({ id: "login-password", name: "password", autocomplete: "current-password" }) +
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
    '<span class="role-name">Studente</span><span class="role-desc">Aggiunge azioni, vede punti e classifica</span></label>' +
    '<label><input type="radio" name="role" value="teacher">' +
    '<span class="role-name">Professore / Professoressa</span><span class="role-desc">Vede classifica, regole e Domande e richieste</span></label>' +
    "</div>" +
    '<label for="reg-photo">Foto profilo <span class="muted">(facoltativa)</span></label>' +
    '<div class="photo-row"><span id="reg-photo-preview">' +
    avatarHtml({ firstName: "?", lastName: "", photo: pendingPhoto }, "large", false) + "</span>" +
    '<input id="reg-photo" type="file" accept="image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif,.heic,.heif"' +
    (photoProcessing ? " disabled" : "") + '></div>' +
    '<p class="help" id="reg-photo-status">' + esc(pendingPhotoStatus || (pendingPhoto
      ? "Foto scelta: la vedrai nel tuo profilo appena l'account viene approvato."
      : "Puoi scegliere una foto dal computer o dal telefono: JPG, PNG o WebP vanno benissimo.")) + "</p>" +
    '<label for="reg-password">Password</label>' +
    passwordFieldHtml({ id: "reg-password", name: "password", autocomplete: "new-password", minlength: 6 }) +
    '<p class="help">Almeno 6 caratteri. Scegline una che ricordi: non c\'è il recupero via email.</p>' +
    '<label for="reg-password2">Ripeti la password</label>' +
    passwordFieldHtml({ id: "reg-password2", name: "password2", autocomplete: "new-password", minlength: 6 }) +
    '<div class="actions-row"><button type="submit">Crea il mio account</button></div></form>';
}
function waitingView() {
  const me = S.me;
  if (me.status === "rejected") {
    return '<section class="card center-card center">' +
      '<div class="waiting-icon">' + ICONS.attesa + "</div>" +
      "<h1>Registrazione non approvata</h1>" +
      '<p class="muted">Ciao ' + esc(fullName(me)) + ", la tua registrazione non è stata approvata. " +
      ACCOUNT_DELETE_ONLY_ADMIN_MESSAGE + "</p>" +
      '<div class="actions-row" style="justify-content:center"><button type="button" class="secondary" data-action="logout">Esci</button></div></section>';
  }
  return '<section class="card center-card center">' +
    '<div class="waiting-icon">' + ICONS.attesa + "</div>" +
    "<h1>In attesa di approvazione</h1>" +
    '<p class="muted">Ciao ' + esc(fullName(me)) + "! Il tuo account è stato creato. " +
    "Aspetta che un rappresentante di classe approvi il tuo account prima di entrare." +
    "</p>" +
    '<p class="progress-note">Questa pagina si aggiorna da sola appena vieni approvato.</p>' +
    '<div class="actions-row" style="justify-content:center"><button type="button" class="secondary" data-action="logout">Esci</button></div></section>';
}
function deletedAccountView() {
  return '<section class="card center-card center">' +
    '<div class="waiting-icon">' + ICONS.attesa + "</div>" +
    "<h1>Account eliminato</h1>" +
    '<p class="muted">Questo account è stato eliminato e non può più entrare. ' +
    "Se sei tu il vero studente, esci e registrati di nuovo con il tuo nome.</p>" +
    '<div class="actions-row" style="justify-content:center">' +
    '<button type="button" data-action="logout">Esci</button></div></section>';
}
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
  let html = '<div class="hero-1b hero-home" aria-hidden="true"><img src="sfondo-1b.jpg?v=29" alt="">' +
    '<span class="hero-label">Classe 1B</span></div>';
  html += screenHead("home", "Ciao, " + esc(S.me.firstName), "I tuoi punti e le cose principali.");
  html += '<section class="card summary-card">' +
    '<div class="summary-points"><div class="num' + (myPoints < 0 ? " negative" : "") + '">' + myPoints + "</div>" +
    '<div class="label">I tuoi punti</div></div>' +
    '<div class="summary-side">' +
    '<div class="row-title"><span class="name-text">' + (myRank ? myRank + "° in classifica" : "Classifica da iniziare") + "</span></div>" +
    '<div class="row-sub wrap-sub">' + (myGroup
      ? esc(myGroup.name) + ": " + groupPoints(myGroup, points) + " punti" +
        (myGroupRank ? " · " + myGroupRank + "° gruppo" : "")
      : "Non sei ancora in un gruppo. Li crea un rappresentante di classe.") + "</div>" +
    "</div></section>";
  if (isRepUser(S.me) && toApprove > 0) {
    html += '<button type="button" class="alert-row" data-action="nav" data-view="gestione">' +
      "<span><strong>" + toApprove + (toApprove === 1 ? " cosa" : " cose") + " da approvare</strong>" +
      (pending.registrations ? " · " + pending.registrations + (pending.registrations === 1 ? " registrazione" : " registrazioni") : "") +
      (pending.actions ? " · " + pending.actions + (pending.actions === 1 ? " azione" : " azioni") : "") +
      '</span><span class="chev" aria-hidden="true">›</span></button>';
  }
  const shortcut = (view, label) =>
    '<button type="button" class="shortcut-btn to-' + view + '" data-action="nav" data-view="' + view + '">' +
    ICONS[view] + "<span>" + label + "</span></button>";
  html += '<div class="shortcut-row">' +
    shortcut("persone", "Persone") +
    shortcut("classifiche", "Classifica") +
    shortcut("regolamento", "Regole") +
    "</div>";
  if (canSeeAnnouncements(S.me)) html += announcementsSection();
  return html;
}
function announcementsSection() {
  const list = sortAnnouncements(S.announcements || []);
  const rep = canWriteAnnouncements(S.me);
  let html = '<section class="card announcements-card"><h2>Comunicazioni</h2>' +
    '<p class="muted small">Messaggi dei rappresentanti di classe per gli studenti.</p>';
  if (rep) {
    html += '<details class="disclosure announcement-form" data-details-key="create-announcement">' +
      "<summary>Scrivi una comunicazione</summary>" +
      '<div class="disclosure-body"><form data-form="create-announcement">' +
      '<label for="announcement-text" style="margin-top:0">Comunicazione per gli studenti</label>' +
      '<textarea id="announcement-text" name="text" maxlength="' + ANNOUNCEMENT_TEXT_MAX +
      '" placeholder="Esempio: domani ricordatevi il quaderno di matematica" required></textarea>' +
      '<p class="help">La vedono solo gli studenti, non la professoressa. Massimo ' +
      ANNOUNCEMENT_TEXT_MAX + ' caratteri.</p>' +
      '<div class="actions-row"><button type="submit">Pubblica</button></div></form></div></details>';
  }
  if (!list.length) {
    html += '<div class="empty">Nessuna comunicazione per ora.</div>';
  } else {
    html += '<div class="announcement-list">' + list.map((a) => {
      let card = '<article class="announcement-item">' +
        '<div class="announcement-text">' + esc(a.text) + "</div>" +
        '<div class="row-sub wrap-sub">' + esc(a.authorName || "Rappresentante di classe") +
        " · " + fmtDate(a.createdAt) +
        (a.updatedAt && a.updatedAt !== a.createdAt ? " · modificata" : "") + "</div>";
      if (rep) {
        card += '<details class="disclosure announcement-edit" data-details-key="edit-announcement-' + a.id + '">' +
          "<summary>Modifica</summary>" +
          '<div class="disclosure-body"><form data-form="update-announcement" data-id="' + a.id + '">' +
          '<label style="margin-top:0">Testo della comunicazione</label>' +
          '<textarea name="text" maxlength="' + ANNOUNCEMENT_TEXT_MAX + '" required>' +
          esc(a.text) + "</textarea>" +
          '<div class="actions-row"><button type="submit" class="small-btn">Salva comunicazione</button></div>' +
          "</form></div></details>" +
          '<div class="inline-actions"><button type="button" class="danger small-btn" ' +
          'data-action="delete-announcement" data-id="' + a.id + '">Elimina comunicazione</button></div>';
      }
      return card + "</article>";
    }).join("") + "</div>";
  }
  return html + "</section>";
}
function actionAdminButtons(a) {
  if (!isRepUser(S.me)) return "";
  return '<div class="inline-actions action-admin-actions">' +
    (canModifyAction(S.me, a)
      ? '<button type="button" class="secondary small-btn" data-action="edit-action" data-id="' + a.id + '">Modifica</button>'
      : "") +
    '<button type="button" class="danger small-btn" data-action="delete-action" data-id="' + a.id + '">Elimina</button>' +
    "</div>";
}
function modificaAzioneView() {
  const a = (S.actions || []).find((x) => x.id === selectedActionId);
  let html = backButton(actionEditReturnView, "Profilo della persona");
  html += screenHead("azioni", "Modifica azione",
    "Amministratore e rappresentanti possono modificare o eliminare le azioni.");
  if (!a || !canModifyAction(S.me, a)) {
    return html + '<section class="card"><div class="empty">' +
      "Questa azione non è più disponibile oppure non hai il permesso di modificarla.</div></section>";
  }
  const rules = S.rules.slice().sort((x, y) => y.points - x.points);
  html += '<section class="card"><div class="row-item" style="padding:0;border:0">' +
    avatarHtml(userById(a.targetId) || { firstName: a.targetName, lastName: "" }, "", false) +
    '<div class="row-main"><div class="row-title"><span class="name-text">' + esc(a.targetName) + "</span></div>" +
    '<div class="row-sub wrap-sub">Segnalata da ' + esc(a.reporterName) + " · " + fmtDate(a.createdAt) +
    (a.status === "approved" ? " · approvata" : " · in attesa") + "</div></div>" +
    pointsPill(a.points) + "</div></section>";
  html += '<section class="card"><form data-form="update-action" data-id="' + a.id + '">' +
    '<label style="margin-top:0">Regola e punti</label><select name="ruleId" required>' +
    rules.map((r) => '<option value="' + r.id + '"' +
      (r.id === a.ruleId ? " selected" : "") + ">" + esc(r.title) +
      " (" + fmtPoints(r.points) + " punti)</option>").join("") + "</select>" +
    '<label>Nota</label><input name="note" maxlength="240" value="' + esc(a.note || "") + '">' +
    '<div class="actions-row"><button type="submit">Salva modifica</button></div></form>' +
    '<hr class="sep"><p class="muted small">Se l\'azione è sbagliata puoi eliminarla: ' +
    "i punti approvati si tolgono subito da classifica e gruppi.</p>" +
    '<div class="actions-row"><button type="button" class="danger" data-action="delete-action" data-id="' +
    a.id + '">Elimina azione</button></div></section>';
  return html;
}
function actionRow(a, showDelete) {
  const target = userById(a.targetId);
  const isDuplicate = a.status === "duplicate";
  const decidedText = isDuplicate
    ? " · segnata come doppione" + (a.decidedByName ? " da " + esc(a.decidedByName) : "") +
      " · nessun punto"
    : (a.decidedByName ? " · approvata da " + esc(a.decidedByName) : "");
  return '<div class="row-item">' + avatarHtml(target || { firstName: a.targetName, lastName: "" }, "small-av", false) +
    '<div class="row-main"><div class="row-title"><span class="name-text">' +
    esc(a.targetName) + " — " + esc(a.ruleTitle) + "</span>" +
    (isDuplicate ? '<span class="tag gold">Doppione</span>' : "") + "</div>" +
    '<div class="row-sub wrap-sub">Segnalata da ' + esc(a.reporterName) + decidedText +
    " · " + fmtDate(a.decidedAt || a.createdAt) +
    (a.note ? "<br>Nota: " + esc(a.note) : "") + "</div></div>" +
    (isDuplicate ? '<span class="points-pill duplicate">0 punti</span>' : pointsPill(a.points)) +
    "</div>";
}
function personeView() {
  const points = computePoints(S.users, S.actions);
  const now = Date.now();
  const filter = peopleFilter.trim().toLowerCase();
  const people = sortPeopleForViewer(
    S.users.filter((u) => u.status === "approved")
      .filter((u) => !filter || fullName(u).toLowerCase().includes(filter)),
    S.me);
  const onlineCount = S.users.filter((u) => u.status === "approved" &&
    isUserOnline(u, S.presence, now)).length;
  let html = screenHead("persone", "Persone",
    onlineCount + (onlineCount === 1 ? " persona online ora." : " persone online ora.") +
    " Tocca la foto per ingrandirla, il nome per il profilo e le azioni, + Azione per aggiungerne una.");
  html += '<div class="search-box"><input id="people-search" type="search" placeholder="Cerca una persona" ' +
    'aria-label="Cerca una persona" value="' + esc(peopleFilter) + '"></div>';
  html += '<section class="card">';
  if (!people.length) {
    html += '<div class="empty">Nessuna persona trovata.</div>';
  } else {
    html += '<div class="list">' + people.map((u) => {
      const online = isUserOnline(u, S.presence, now);
      const g = groupOfUser(S.groups, u.id);
      const canAdd = u.role === "student";
      const isMe = u.id === S.me.id;
      const sub = [online ? "Online ora" : "Non online", roleLabel(u),
        g ? g.name : ""].filter(Boolean).join(" · ");
      return '<div class="row-item person-row">' + photoButtonHtml(u, "small-av") +
        '<button type="button" class="person-open" data-action="open-person" data-id="' + u.id +
        '" aria-label="Apri il profilo di ' + esc(fullName(u)) + '">' +
        '<span class="row-main"><span class="row-title"><span class="name-text">' +
        esc(fullName(u)) + "</span>" +
        (isMe ? '<span class="tag blue">Tu</span>' : "") + "</span>" +
        '<span class="row-sub">' + esc(sub) + "</span></span></button>" +
        (u.role === "student" ? pointsPill(points[u.id] || 0) : "") +
        (canAdd ? '<button type="button" class="add-action-btn" data-action="add-action" data-id="' + u.id + '">+ Azione</button>' : "") +
        "</div>";
    }).join("") + "</div>";
  }
  html += "</section>";
  if (S.me.silenced) {
    html += '<div class="error-box">Sei silenziato: per ora non puoi aggiungere azioni. Parlane con un rappresentante.</div>';
  }
  return html;
}
function actionStatusLabel(status) {
  return status === "approved" ? "Approvata"
    : status === "pending" ? "In attesa"
    : status === "duplicate" ? "Doppione"
    : status === "rejected" ? "Rifiutata" : status;
}
function profiloPersonaView() {
  const person = userById(selectedPersonId);
  let html = backButton("persone", "Persone");
  if (!person || person.status !== "approved") {
    return html + screenHead("persone", "Profilo", "Persona non disponibile.") +
      '<section class="card"><div class="empty">Torna in Persone e scegli un compagno.</div></section>';
  }
  const points = computePoints(S.users, S.actions);
  const group = groupOfUser(S.groups, person.id);
  const online = isUserOnline(person, S.presence);
  html += screenHead("persone", fullName(person),
    roleLabel(person) + (group ? " · " + group.name : "") +
    " · " + (online ? "Online ora" : "Non online"));
  html += '<section class="card person-profile-card">' +
    '<div class="person-profile-head">' + photoButtonHtml(person, "profile-av") +
    '<div class="row-main"><div class="row-title"><span class="name-text">' + esc(fullName(person)) + "</span></div>" +
    '<div class="row-sub wrap-sub">' + esc(roleLabel(person)) +
    (group ? " · " + esc(group.name) : " · Nessun gruppo") + "</div></div>" +
    (person.role === "student" ? pointsPill(points[person.id] || 0) : "") + "</div>";
  if (person.role === "student") {
    html += '<div class="actions-row"><button type="button" data-action="add-action" data-id="' +
      person.id + '">+ Aggiungi azione</button></div>';
  } else {
    html += '<p class="muted small">Al professore non si possono mettere azioni.</p>';
  }
  html += "</section>";
  const actions = dedupeActionsById(S.actions)
    .filter((a) => a.targetId === person.id)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  html += '<section class="card"><h2>Azioni di ' + esc(person.firstName) + "</h2>";
  if (isRepUser(S.me)) {
    html += '<p class="muted small">Qui puoi modificare o eliminare ogni azione.</p>';
  }
  if (!actions.length) {
    html += '<div class="empty">Nessuna azione per ora.</div>';
  } else {
    html += '<div class="person-actions">' + actions.map((a) =>
      '<article class="person-action">' +
      '<div class="person-action-top"><div class="row-main">' +
      '<div class="person-action-title">' + esc(a.ruleTitle) + "</div>" +
      '<div class="row-sub wrap-sub">' + esc(actionStatusLabel(a.status)) +
      " · Segnalata da " + esc(a.reporterName) + "<br>" + fmtDate(a.createdAt) +
      (a.note ? "<br>Nota: " + esc(a.note) : "") + "</div></div>" +
      (a.status === "duplicate" ? '<span class="points-pill duplicate">0 punti</span>' : pointsPill(a.points)) +
      "</div>" + actionAdminButtons(a) + "</article>").join("") + "</div>";
  }
  return html + "</section>";
}
function aggiungiAzioneView() {
  const target = userById(actionTargetId);
  let html = backButton("persone", "Persone");
  const isSelf = !!(target && S.me && target.id === S.me.id);
  const direct = !!(target && canDirectAddAction(S.me, target));
  html += screenHead("azioni", "Aggiungi azione", isSelf
    ? "Puoi segnalarla anche per te: deve approvarla l'altro rappresentante prima dei punti."
    : direct
      ? "Sei un rappresentante: l'azione viene aggiunta subito, senza aspettare l'altro rappresentante."
      : "Scegli cosa ha fatto. Un rappresentante approverà prima dei punti.");
  if (!target || target.status !== "approved" || target.role !== "student") {
    return html + '<section class="card"><div class="empty">Questa persona non è più disponibile. ' +
      'Torna in Persone e scegli un compagno.</div></section>';
  }
  const points = computePoints(S.users, S.actions);
  html += '<section class="card"><div class="row-item" style="padding:0;border:0">' +
    avatarHtml(target, "", true) +
    '<div class="row-main">' + nameTitle(target, true) +
    '<div class="row-sub">' + esc(roleLabel(target)) + "</div></div>" +
    pointsPill(points[target.id] || 0) + "</div></section>";
  if (S.me.silenced) {
    return html + '<section class="card"><div class="error-box" style="margin:0">' +
      "Sei silenziato: per ora non puoi aggiungere azioni. Parlane con un rappresentante.</div></section>";
  }
  if (!S.rules.length && !S.rulesLoaded && !isRepUser(S.me)) {
    return html + '<section class="card"><div class="empty">Sto caricando le regole…</div></section>';
  }
  if (!S.rules.length) {
    if (isRepUser(S.me)) {
      return html + '<section class="card"><p class="muted">Non ci sono ancora regole. ' +
        "Creo quelle di esempio, poi potrai cambiarle da Altro, poi Regole.</p>" +
        '<div class="actions-row"><button type="button" data-action="seed-rules">Crea le 4 regole di esempio</button></div></section>';
    }
    return html + '<section class="card"><div class="empty">Le regole non sono ancora pronte. ' +
      "Chiedi a un rappresentante di aggiungerle.</div></section>";
  }
  const positive = S.rules.filter((r) => r.points > 0).sort((a, b) => b.points - a.points);
  const negative = S.rules.filter((r) => r.points < 0).sort((a, b) => a.points - b.points);
  const choiceGroup = (title, cls, list) => !list.length ? "" :
    '<div class="choice-group"><p class="choice-group-title ' + cls + '">' + title + "</p>" +
    '<div class="choice-list">' + list.map((r) =>
      '<label class="choice-item"><input type="radio" name="ruleId" value="' + r.id + '" required>' +
      '<span class="c-title">' + esc(r.title) + "</span>" + pointsPill(r.points) + "</label>").join("") +
    "</div></div>";
  html += '<section class="card"><form data-form="report-action">' +
    '<input type="hidden" name="targetId" value="' + target.id + '">' +
    choiceGroup("Azioni positive", "pos", positive) +
    choiceGroup("Azioni negative", "neg", negative) +
    '<label for="action-note">Nota <span class="muted">(facoltativa)</span></label>' +
    '<textarea id="action-note" name="note" maxlength="240" placeholder="Esempio: ha aiutato Marco con i compiti"></textarea>' +
    '<div class="actions-row"><button type="submit">Invia</button>' +
    '<button type="button" class="secondary" data-action="nav" data-view="persone">Annulla</button></div>' +
    "</form></section>";
  return html;
}

function isIOSDevice(nav) {
  const n = nav || (typeof navigator !== "undefined" ? navigator : {});
  const ua = String(n.userAgent || "");
  return /iPhone|iPad|iPod/i.test(ua) ||
    (n.platform === "MacIntel" && Number(n.maxTouchPoints || 0) > 1);
}
function isIOSSafari(nav) {
  const n = nav || (typeof navigator !== "undefined" ? navigator : {});
  const ua = String(n.userAgent || "");
  return isIOSDevice(n) && /Safari/i.test(ua) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua);
}
function isStandaloneDisplay(win, nav) {
  const w = win || (typeof window !== "undefined" ? window : {});
  const n = nav || (typeof navigator !== "undefined" ? navigator : {});
  try {
    return !!(n.standalone ||
      (w.matchMedia && w.matchMedia("(display-mode: standalone)").matches));
  } catch (e) { return !!n.standalone; }
}
function shouldShowIOSInstall(win, nav) {
  return isIOSSafari(nav) && !isStandaloneDisplay(win, nav);
}
function iosInstallRow() {
  if (!shouldShowIOSInstall()) return "";
  return '<button type="button" class="menu-row" data-action="install-ios">' +
    '<span class="m-icon c-installa">' + ICONS.installa + "</span>" +
    '<span class="m-main"><span class="m-title">Installa su iPhone</span>' +
    '<span class="m-desc">Metti Classe 1B nella schermata Home, gratis da Safari.</span></span>' +
    '<span class="chev" aria-hidden="true">›</span></button>';
}
function iosInstallDialog() {
  const root = document.getElementById("modal-root");
  if (!root) return;
  root.innerHTML = '<div class="modal-overlay"><div class="modal-card" role="dialog" aria-modal="true" aria-label="Installa su iPhone">' +
    "<h2>Installa su iPhone</h2>" +
    "<p>È la stessa app, con lo stesso account e gli stessi punti. Non serve pagare nulla.</p>" +
    '<ol class="install-steps">' +
    "<li>Apri questa pagina in <strong>Safari</strong>.</li>" +
    "<li>Tocca <strong>Condividi</strong> in basso.</li>" +
    "<li>Scegli <strong>Aggiungi alla schermata Home</strong>.</li>" +
    "<li>Tocca <strong>Aggiungi</strong>: troverai Classe 1B tra le app.</li>" +
    "</ol>" +
    '<div class="modal-actions"><button type="button" data-modal="close">Ho capito</button></div>' +
    "</div></div>";
  const overlay = root.firstElementChild;
  const done = () => {
    document.removeEventListener("keydown", onKey);
    root.innerHTML = "";
  };
  const onKey = (e) => { if (e.key === "Escape") done(); };
  document.addEventListener("keydown", onKey);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay || e.target.closest('[data-modal="close"]')) done();
  });
  const close = overlay.querySelector('[data-modal="close"]');
  if (close) close.focus();
}
function altroView() {
  const pending = pendingCounts();
  const row = (view, title, desc, badge) =>
    '<button type="button" class="menu-row" data-action="nav" data-view="' + view + '">' +
    '<span class="m-icon c-' + view + '">' + ICONS[view] + "</span>" +
    '<span class="m-main"><span class="m-title">' + title + "</span>" +
    '<span class="m-desc">' + desc + "</span></span>" +
    (badge ? '<span class="m-badge">' + badge + "</span>" : "") +
    '<span class="chev" aria-hidden="true">›</span></button>';
  const tutorialRow =
    '<button type="button" class="menu-row" data-action="open-tutorial">' +
    '<span class="m-icon c-tutorial">' + ICONS.tutorial + "</span>" +
    '<span class="m-main"><span class="m-title">Rivedi il tutorial</span>' +
    '<span class="m-desc">Una breve guida per capire come funziona l\'app.</span></span>' +
    '<span class="chev" aria-hidden="true">›</span></button>';
  let html = screenHead("altro", "Altro", "Le altre sezioni, in breve.");
  const notificationRow = row("impostazioni-notifiche", "Notifiche",
    notificationsEnabled() ? "Attive: impostazioni, prova ed elenco notifiche." : "Tocca per attivarle e vedere l'elenco.",
    unreadCount() || "");
  if (S.me.role === "teacher") {
    html += '<div class="menu-list">' + notificationRow +
      row("richieste", "Domande e richieste",
        "Domande, idee e problemi con l'app: chiedi a Simone e ai rappresentanti") +
      iosInstallRow() +
      "</div>";
  } else {
    html += '<div class="menu-list">' + notificationRow +
      row("regolamento", "Regole", "Cosa vale punti positivi e cosa negativi.") +
      row("gruppi", "Gruppi", "I gruppi della classe e i loro punti.") +
      row("cronologia", "Cronologia", "Le azioni approvate, i punti e i doppioni senza punti.") +
      row("richieste", "Domande e richieste",
        "Domande, idee e problemi con l'app: chiedi a Simone e ai rappresentanti",
        pending.requests || "") +
      (isRepUser(S.me)
        ? row("gestione", "Gestione classe", "Account degli altri: approvazioni, azioni e account finti.",
            (pending.registrations + pending.actions) || "")
        : "") +
      row("app", "App",
        "Scarica l'app Android o installala su iPhone e iPad.",
        isNewerAppVersion(latestAppVersion) ? "Nuova" : "") +
      tutorialRow +
      "</div>";
  }
  html += '<p class="credit">Ideata e creata da Simone Rusticali</p>';
  return html;
}
function appDownloadsView() {
  if (!canSeeAppDownloads(S.me)) {
    return screenHead("app", "App", "Questa sezione è solo per gli studenti.") +
      '<section class="card"><div class="empty">Non disponibile per il professore.</div></section>';
  }
  const update = isNewerAppVersion(latestAppVersion);
  let html = screenHead("app", "App",
    "Scarica Classe 1B sul telefono. Versione attuale: " + APP_VERSION_LABEL + ".");
  if (update) {
    html += '<section class="card"><div class="warning-box" style="margin:0">' +
      "<strong>Nuova versione da aggiornare.</strong><br>" +
      "È uscita la v" + latestAppVersion + ". Tocca Aggiorna ora, oppure scarica di nuovo l'app Android." +
      '<div class="actions-row"><button type="button" data-action="update-app">Aggiorna ora</button></div>' +
      "</div></section>";
  }
  html += '<section class="card"><h2>Android</h2>' +
    '<p class="muted">Scarica il file dell\'app e installalo sul telefono. ' +
    "Dentro trovi sempre la versione aggiornata del sito, con lo stesso account e gli stessi punti.</p>" +
    '<div class="actions-row"><a class="button-link" href="' + ANDROID_APK_URL +
    '" download="classe-1b-punti.apk">Scarica per Android</a></div>' +
    '<p class="help">Se Android chiede il permesso per installare app scaricate, concedilo solo per questo file.</p></section>';
  html += '<section class="card"><h2>iPhone e iPad</h2>' +
    '<p class="muted">Su Apple non c\'è un file da scaricare: l\'app si installa gratis da Safari e resta nella schermata Home.</p>' +
    '<ol class="install-steps">' +
    "<li>Apri questa pagina in <strong>Safari</strong>.</li>" +
    "<li>Tocca <strong>Condividi</strong> in basso.</li>" +
    "<li>Scegli <strong>Aggiungi alla schermata Home</strong>.</li>" +
    "<li>Tocca <strong>Aggiungi</strong>.</li></ol>" +
    (shouldShowIOSInstall()
      ? '<div class="actions-row"><button type="button" data-action="install-ios">Installa su iPhone</button></div>'
      : "") +
    "</section>";
  html += '<section class="card"><h2>Aggiornamenti</h2>' +
    '<p class="muted">Quando esce una nuova versione, qui e in Altro compare l\'avviso ' +
    "<strong>Nuova versione da aggiornare</strong>. Chiudi e riapri l'app, oppure tocca Aggiorna ora.</p></section>";
  return html;
}
function rankRow(rank, mainHtml, pill) {
  return '<div class="row-item"><span class="rank-num ' +
    (rank === 1 ? "first" : rank === 2 ? "second" : rank === 3 ? "third" : "") + '">' + rank + "</span>" +
    mainHtml + pill + "</div>";
}
function classificheView() {
  const points = computePoints(S.users, S.actions);
  const groupRanking = rankGroups(S.groups, points);
  const studentRanking = rankStudents(S.users, points);
  let html = screenHead("classifiche", "Classifica",
    "I punti del gruppo sono la somma dei punti dei suoi membri.");
  html += '<section class="card"><h2>Gruppi</h2>';
  html += groupRanking.length ? '<div class="list">' + groupRanking.map((r, i) => {
    const leader = userById(r.group.leaderId);
    const members = (r.group.memberIds || []).map((id) => {
      const u = userById(id); return u ? fullName(u) : "";
    }).filter(Boolean).join(", ");
    return rankRow(i + 1,
      '<div class="row-main"><div class="row-title"><span class="name-text">' + esc(r.group.name) + "</span></div>" +
      '<div class="row-sub wrap-sub">' + esc(members || "Nessuna persona per ora") +
      (leader ? "<br>Rappresentante: " + esc(fullName(leader)) : "") + "</div></div>",
      pointsPill(r.points));
  }).join("") + "</div>" : '<div class="empty">Nessun gruppo creato per ora.</div>';
  html += '</section><section class="card"><h2>Persone</h2>';
  html += studentRanking.length ? '<div class="list">' + studentRanking.map((r, i) => {
    const g = groupOfUser(S.groups, r.user.id);
    return rankRow(i + 1,
      avatarHtml(r.user, "small-av", true) +
      '<div class="row-main">' + nameTitle(r.user, true) +
      '<div class="row-sub">' + esc(g ? g.name : "Senza gruppo") + "</div></div>",
      pointsPill(r.points));
  }).join("") + "</div>" : '<div class="empty">Nessuno studente approvato per ora.</div>';
  html += "</section>";
  return html;
}
function regolamentoView() {
  const positive = S.rules.filter((r) => r.points > 0).sort((a, b) => b.points - a.points);
  const negative = S.rules.filter((r) => r.points < 0).sort((a, b) => a.points - b.points);
  const pointsOptions = (selected) => {
    let options = "";
    for (let p = 15; p >= -15; p--) {
      if (p === 0) continue;
      options += '<option value="' + p + '"' + (p === selected ? " selected" : "") + ">" +
        fmtPoints(p) + " punti</option>";
    }
    return options;
  };
  const ruleRow = (r) => {
    const canEdit = isRepUser(S.me);
    const editKey = "edit-rule-" + r.id;
    const editOpen = canEdit && detailsOpenState.get(editKey) === true;
    const editPanelId = "edit-rule-panel-" + r.id;
    let row = '<div class="row-item rule-row"><div class="row-main">' +
      '<div class="row-title"><span class="name-text">' + esc(r.title) + "</span></div>" +
      (r.createdByName ? '<div class="row-sub">Aggiunta da ' + esc(r.createdByName) + "</div>" : "") + "</div>" +
      (canEdit
        ? '<button type="button" class="secondary small-btn rule-edit-btn" ' +
          'data-action="toggle-rule-edit" data-id="' + r.id + '" ' +
          'aria-expanded="' + (editOpen ? "true" : "false") + '" ' +
          'aria-controls="' + editPanelId + '">Modifica</button>'
        : "") +
      pointsPill(r.points) +
      (canEdit ? '<button type="button" class="danger small-btn rule-delete-btn" data-action="delete-rule" data-id="' + r.id + '">Elimina</button>' : "") +
      "</div>";
    if (canEdit) {
      row += '<div class="rule-edit-panel" id="' + editPanelId + '"' + (editOpen ? "" : " hidden") + ">" +
        '<form data-form="update-rule" data-id="' + r.id + '">' +
        "<h3>Modifica</h3>" +
        '<label for="edit-rule-title-' + r.id + '">Titolo breve della regola</label>' +
        '<input id="edit-rule-title-' + r.id + '" name="title" maxlength="90" value="' + esc(r.title) + '" required>' +
        '<label for="edit-rule-points-' + r.id + '">Quanto vale?</label>' +
        '<select id="edit-rule-points-' + r.id + '" name="points">' + pointsOptions(r.points) + "</select>" +
        '<p class="help">La modifica vale per le azioni future. Le azioni già approvate ' +
        "conservano i punti che avevano quando sono state approvate.</p>" +
        '<div class="actions-row"><button type="submit" class="small-btn">Salva</button>' +
        '<button type="button" class="secondary small-btn" data-action="cancel-rule-edit" data-id="' + r.id + '">Annulla</button></div>' +
        "</form></div>";
    }
    return row;
  };
  let html = screenHead("regolamento", "Regole",
    "Ogni regola vale da -15 a +15 punti, dopo l'approvazione di un rappresentante.");
  if (isRepUser(S.me)) html += ruleFormCard();
  if (!S.rules.length && isRepUser(S.me)) {
    html += '<section class="card"><p class="muted">Non ci sono ancora regole.</p>' +
      '<div class="actions-row"><button type="button" data-action="seed-rules">Crea le 4 regole di esempio</button></div></section>';
  }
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
  return '<details class="card disclosure" data-details-key="create-rule"><summary>Aggiungi una regola</summary>' +
    '<div class="disclosure-body">' +
    '<p class="muted small">Solo i rappresentanti possono farlo. Compare subito per tutti.</p>' +
    '<form data-form="create-rule"><label for="rule-title">Titolo breve della regola</label>' +
    '<input id="rule-title" name="title" maxlength="90" placeholder="Esempio: aiutare un compagno in un esercizio" required>' +
    '<label for="rule-points">Quanto vale?</label><select id="rule-points" name="points">' + options + "</select>" +
    '<div class="actions-row"><button type="submit">Aggiungi alle regole</button></div></form></div></details>';
}
function pendingActionsCard() {
  const pending = S.actions.filter((a) => a.status === "pending");
  const entries = groupPendingActions(S.actions);
  let html = '<section class="card"><h2>Azioni da approvare (' + pending.length + ")</h2>";
  if (!pending.length) {
    html += '<div class="empty">Nessuna azione in attesa. Tutto a posto.</div>';
  } else {
    html += '<div class="list">' + entries.map((entry) => {
      const actions = entry.actions;
      const first = actions[0];
      const alreadyApproved = approvedSameDayAction(first, S.actions);
      const warning = alreadyApproved
        ? '<div class="warning-box">Già approvata oggi alle ' +
          fmtTime(alreadyApproved.decidedAt || alreadyApproved.createdAt) +
          ". Controlla che non sia la stessa cosa segnalata di nuovo.</div>"
        : "";
      const ownReport = actions.some((a) => a.reporterId === S.me.id);
      const ownMessage = ownReport
        ? '<div class="warning-box">Deve approvarla un altro rappresentante: ' +
          (entry.isDuplicateGroup
            ? "hai segnalato tu una di queste azioni."
            : "hai segnalato tu questa azione.") + "</div>"
        : "";
      if (entry.isDuplicateGroup) {
        const ids = actions.map((a) => a.id).join(",");
        const approveAllLabel = actions.length === 2 ? "Approva entrambe" : "Approva tutte";
        return '<div class="duplicate-card">' +
          '<div class="section-title"><h3>Possibile doppione</h3>' + pointsPill(first.points) + "</div>" +
          '<div class="row-title wrap-title">' + esc(first.targetName) + " — " +
          esc(first.ruleTitle) + "</div>" +
          '<p class="muted small">Stessa persona e stessa regola, segnalata ' + actions.length +
          " volte oggi. Se è successa una volta sola approva una sola segnalazione; " +
          "se è successa più volte approvale tutte.</p>" +
          '<div class="duplicate-list">' + actions.map((a) =>
            '<div class="duplicate-report"><strong>' + esc(a.reporterName) + "</strong> · " +
            fmtTime(a.createdAt) +
            (a.note ? '<div class="row-sub wrap-sub">Nota: ' + esc(a.note) + "</div>" : "") +
            "</div>").join("") + "</div>" +
          warning + ownMessage +
          (ownReport ? "" :
            '<div class="inline-actions duplicate-actions">' +
            '<button type="button" class="small-btn" data-action="decide-action-group" data-ids="' + ids +
            '" data-decision="one">Approva una sola</button>' +
            '<button type="button" class="secondary small-btn" data-action="decide-action-group" data-ids="' + ids +
            '" data-decision="all">' + approveAllLabel + "</button>" +
            '<button type="button" class="danger small-btn" data-action="decide-action-group" data-ids="' + ids +
            '" data-decision="rejected">Rifiuta</button></div>') +
          "</div>";
      }
      const a = first;
      return '<div class="row-item manage-row"><div class="row-main">' +
        '<div class="row-title"><span class="name-text">' + esc(a.targetName) + " — " + esc(a.ruleTitle) + "</span></div>" +
        '<div class="row-sub wrap-sub">Segnalata da ' + esc(a.reporterName) + " · " + fmtDate(a.createdAt) +
        (a.note ? "<br>Nota: " + esc(a.note) : "") + "</div>" + warning + ownMessage + "</div>" +
        pointsPill(a.points) +
        '<div class="inline-actions" style="padding-left:0">' +
        (ownReport ? "" :
          '<button type="button" class="small-btn" data-action="decide-action" data-id="' + a.id + '" data-decision="approved">Approva</button>' +
          '<button type="button" class="danger small-btn" data-action="decide-action" data-id="' + a.id + '" data-decision="rejected">Rifiuta</button>') +
        "</div></div>";
    }).join("") + "</div>";
  }
  return html + "</section>";
}
function cronologiaView() {
  const students = approvedStudents();
  const ownPending = S.me.role === "student"
    ? S.actions.filter((a) => a.status === "pending" && a.reporterId === S.me.id)
        .sort((a, b) => b.createdAt - a.createdAt)
    : [];
  let list = dedupeActionsById(S.actions).filter((a) => a.status === "approved" || a.status === "duplicate");
  if (historyFilter) list = list.filter((a) => a.targetId === historyFilter);
  list = list.sort((a, b) => (b.decidedAt || b.createdAt) - (a.decidedAt || a.createdAt));
  let ownHtml = "";
  if (ownPending.length) {
    ownHtml = '<section class="card"><h2>Le tue segnalazioni in attesa</h2>' +
      '<p class="muted small">Se hai segnalato per sbaglio, puoi toglierle finché un rappresentante non le approva.</p>' +
      '<div class="list">' + ownPending.map((a) =>
        '<div class="row-item"><div class="row-main">' +
        '<div class="row-title"><span class="name-text">' + esc(a.targetName) + " — " + esc(a.ruleTitle) + "</span></div>" +
        '<div class="row-sub wrap-sub">In attesa di approvazione · ' + fmtDate(a.createdAt) +
        (a.note ? "<br>Nota: " + esc(a.note) : "") + "</div></div>" +
        pointsPill(a.points) + "</div>").join("") + "</div></section>";
  }
  return screenHead("cronologia", "Cronologia", "Le azioni approvate, i punti assegnati o tolti e i doppioni senza punti.") +
    ownHtml +
    '<section class="card"><label for="history-filter" style="margin-top:0">Mostra solo le azioni di</label>' +
    '<select id="history-filter" data-change="history-filter">' +
    '<option value="">Tutta la classe</option>' +
    students.map((u) => '<option value="' + u.id + '"' + (historyFilter === u.id ? " selected" : "") + ">" +
      esc(fullName(u)) + "</option>").join("") + "</select></section>" +
    '<section class="card">' +
    (list.length ? '<div class="list">' + list.map((a) => actionRow(a, true)).join("") + "</div>"
      : '<div class="empty">Nessuna azione approvata o doppione da mostrare.</div>') + "</section>";
}
function gruppiView() {
  const points = computePoints(S.users, S.actions);
  const ranking = rankGroups(S.groups, points);
  let html = screenHead("gruppi", "Gruppi",
    "I rappresentanti di classe creano i gruppi. Il rappresentante di ogni gruppo può cambiarne il nome.");
  if (isRepUser(S.me)) {
    html += '<details class="card disclosure" data-details-key="create-group"><summary>Crea un nuovo gruppo</summary>' +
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
    const members = (g.memberIds || []).map(userById).filter(Boolean).sort(comparePeopleBySurname);
    let card = '<section class="card"><div class="section-title"><h2>' + (i + 1) + "° — " + esc(g.name) + "</h2>" +
      pointsPill(r.points) + "</div>" +
      '<p class="muted small">Rappresentante del gruppo: <strong>' +
      (leader ? esc(fullName(leader)) : "non ancora nominato") + "</strong></p>";
    card += members.length ? '<div class="list">' + members.map((u) =>
      '<div class="row-item">' + avatarHtml(u, "small-av", true) +
      '<div class="row-main"><div class="row-title"><span class="name-text">' + esc(fullName(u)) + "</span>" +
      (g.leaderId === u.id ? '<span class="tag gold">Rappresentante</span>' : "") + "</div></div>" +
      pointsPill(points[u.id] || 0) + "</div>").join("") + "</div>"
      : '<div class="empty">Nessuna persona in questo gruppo per ora.</div>';
    if (canSeeGroupChat(S.me, g)) {
      const unread = unreadGroupMessages(g.id);
      card += '<div class="actions-row"><button type="button" data-action="open-group-chat" data-id="' +
        g.id + '">Chat del gruppo' + (unread ? " (" + unread + " nuovi)" : "") + "</button></div>";
    }
    if (g.leaderId === S.me.id) {
      card += '<hr class="sep"><form data-form="rename-group" data-id="' + g.id + '">' +
        '<label style="margin-top:0">Nuovo nome del tuo gruppo</label>' +
        '<input name="name" maxlength="60" value="' + esc(g.name) + '" required>' +
        '<div class="actions-row"><button type="submit" class="secondary">Cambia nome</button></div></form>';
    }
    if (isRepUser(S.me)) {
      const students = approvedStudents();
      card += '<hr class="sep"><details class="disclosure" data-details-key="manage-group-' + g.id +
        '" style="box-shadow:none;border:0;margin:0">' +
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
            '<span class="check-name">' + esc(fullName(u)) +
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
function groupChatSeenKey(groupId) {
  return "classe1b_chat_seen_" + (S.me ? S.me.id : "") + "_" + groupId;
}
function unreadGroupMessages(groupId) {
  try {
    const seen = Number(localStorage.getItem(groupChatSeenKey(groupId))) || 0;
    return (S.groupMessages || []).filter((m) => m.groupId === groupId &&
      m.authorId !== S.me.id && (m.createdAt || 0) > seen).length;
  } catch (e) { return 0; }
}
function markGroupChatSeen(groupId) {
  try { localStorage.setItem(groupChatSeenKey(groupId), String(Date.now())); } catch (e) {}
}
function groupChatView() {
  const group = (S.groups || []).find((g) => g.id === selectedGroupId);
  let html = backButton("gruppi", "Gruppi");
  if (!group || !canSeeGroupChat(S.me, group)) {
    return html + screenHead("gruppi", "Chat del gruppo", "Chat privata.") +
      '<section class="card"><div class="empty">Questa chat possono vederla solo i membri del gruppo.</div></section>';
  }
  markGroupChatSeen(group.id);
  const members = (group.memberIds || []).map(userById).filter(Boolean);
  const messages = visibleGroupMessages(S.me, S.groups, S.groupMessages || [])
    .filter((m) => m.groupId === group.id);
  html += screenHead("gruppi", group.name,
    "Chat privata: la vedono solo i " + members.length + " membri del gruppo.");
  html += '<section class="card chat-card"><div class="chat-members">' +
    members.map((u) => '<span class="chat-member">' + avatarHtml(u, "tiny-av", true) +
      esc(u.firstName) + (group.leaderId === u.id ? " · rappresentante" : "") + "</span>").join("") +
    "</div>";
  html += '<div class="chat-list" id="group-chat-list">';
  if (!messages.length) {
    html += '<div class="empty">Nessun messaggio per ora. Scrivi il primo.</div>';
  } else {
    html += messages.map((m) => {
      const mine = m.authorId === S.me.id;
      const author = userById(m.authorId);
      return '<div class="chat-row ' + (mine ? "mine" : "theirs") + '">' +
        (mine ? "" : avatarHtml(author || { firstName: m.authorName, lastName: "" }, "tiny-av", false)) +
        '<div class="chat-bubble">' +
        (mine ? "" : '<div class="chat-author">' + esc(m.authorName) + "</div>") +
        '<div class="chat-text">' + esc(m.text) + "</div>" +
        '<div class="chat-meta">' + fmtTime(m.createdAt) +
        (mine ? ' · <button type="button" class="chat-delete" data-action="delete-group-message" data-id="' +
          m.id + '">Elimina</button>' : "") +
        "</div></div></div>";
    }).join("");
  }
  html += "</div>";
  html += '<form data-form="send-group-message" data-id="' + group.id + '" class="chat-form">' +
    '<input name="text" maxlength="' + GROUP_MESSAGE_MAX + '" placeholder="Scrivi un messaggio" ' +
    'autocomplete="off" required aria-label="Messaggio per il gruppo">' +
    '<button type="submit" aria-label="Invia messaggio">Invia</button></form>';
  html += '<p class="help">Solo i membri del gruppo possono leggere e scrivere. ' +
    "Il professore e i rappresentanti fuori dal gruppo non vedono questa chat.</p></section>";
  return html;
}
function requestTypeLabel(type) { return REQUEST_TYPES[type] || "Richiesta"; }
function requestStatusLabel(status) { return REQUEST_STATUSES[status] || "In attesa"; }
function requestAuthorRoleLabel(request) {
  const author = userById(request.authorId);
  if (author) return roleLabel(author);
  return request.authorRole === "teacher" ? "Professore/Professoressa" : "Studente";
}
function requestReplyHtml(request) {
  if (!request.reply) return "";
  return '<div class="request-reply"><strong>Risposta' +
    (request.replyByName ? " di " + esc(request.replyByName) : "") + "</strong>" +
    '<div class="request-text">' + esc(request.reply) + "</div></div>";
}
function requestCard(request, forRep) {
  const author = userById(request.authorId);
  let html = '<article class="request-card">' +
    '<div class="request-head">' +
    (forRep ? avatarHtml(author || { firstName: request.authorName, lastName: "" }, "small-av", false) : "") +
    '<div class="row-main">' +
    (forRep
      ? '<div class="row-title"><span class="name-text">' + esc(request.authorName) + "</span></div>" +
        '<div class="row-sub wrap-sub">' + esc(requestAuthorRoleLabel(request)) + " · " +
        fmtDate(request.createdAt) + "</div>"
      : '<div class="row-sub wrap-sub">' + fmtDate(request.createdAt) + "</div>") +
    '</div>' +
    '<span class="tag blue">' + esc(requestTypeLabel(request.type)) + "</span>" +
    '<span class="tag request-status-' + esc(request.status) + '">' +
    esc(requestStatusLabel(request.status)) + "</span></div>" +
    '<div class="request-text">' + esc(request.text) + "</div>" +
    requestReplyHtml(request);
  if (forRep) {
    html += '<form data-form="reply-request" data-id="' + request.id + '">' +
      '<label for="reply-' + request.id + '">' +
      (request.reply ? "Aggiorna la risposta" : "Rispondi") + "</label>" +
      '<textarea id="reply-' + request.id + '" name="reply" maxlength="' + REQUEST_TEXT_MAX +
      '" placeholder="Scrivi la risposta per ' + esc(request.authorName) + '" required>' +
      esc(request.reply || "") + "</textarea>" +
      '<div class="actions-row"><button type="submit" class="small-btn">' +
      (request.reply ? "Aggiorna risposta" : "Invia risposta") + "</button></div></form>" +
      '<div class="inline-actions request-actions">' +
      (request.status === "pending"
        ? '<button type="button" class="secondary small-btn" data-action="request-status" data-id="' +
          request.id + '" data-status="read">Segna letta</button>'
        : "") +
      (request.status === "closed"
        ? '<button type="button" class="secondary small-btn" data-action="request-status" data-id="' +
          request.id + '" data-status="pending">Riapri</button>'
        : '<button type="button" class="secondary small-btn" data-action="request-status" data-id="' +
          request.id + '" data-status="closed">Chiudi</button>') +
      '<button type="button" class="danger small-btn" data-action="delete-request" data-id="' +
      request.id + '">Elimina</button></div>';
  }
  return html + "</article>";
}
function richiesteView() {
  const requests = S.requests || [];
  const own = sortRequests(requests.filter((r) => r.authorId === S.me.id), false);
  const rep = isRepUser(S.me);
  const inbox = rep ? visibleRequestsFor(S.me, requests) : [];
  const pending = pendingRequestCount(S.me, requests);
  let html = backButton("altro", "Altro");
  html += screenHead("richieste", "Domande e richieste",
    "Domande, idee e problemi con l'app: chiedi a Simone e ai rappresentanti. " +
    "Simone è il centro problemi dell'app e legge le richieste con i rappresentanti.");
  html += '<section class="card"><h2>Invia una domanda o una richiesta</h2>' +
    '<form data-form="create-request">' +
    '<div class="choice-list" role="radiogroup" aria-label="Tipo di messaggio">' +
    Object.keys(REQUEST_TYPES).map((type, index) =>
      '<label class="choice-item"><input type="radio" name="type" value="' + type + '"' +
      (index === 0 ? " checked" : "") + '><span class="c-title">' +
      esc(REQUEST_TYPES[type]) + "</span></label>").join("") +
    "</div>" +
    '<label for="request-text">Scrivi qui</label>' +
    '<textarea id="request-text" name="text" maxlength="' + REQUEST_TEXT_MAX +
    '" placeholder="Esempio: non riesco ad aggiungere un\'azione, oppure vorrei una nuova funzione" required></textarea>' +
    '<p class="help">Massimo ' + REQUEST_TEXT_MAX + ' caratteri. La vedono solo i rappresentanti di classe.</p>' +
    '<div class="actions-row"><button type="submit">Invia</button></div></form></section>';
  if (rep) {
    html += '<section class="card"><div class="section-title"><h2>Richieste in arrivo</h2>' +
      (pending ? '<span class="m-badge">' + pending + " in attesa</span>" : "") + "</div>" +
      '<p class="muted small">Prima quelle in attesa, poi le più recenti. Puoi rispondere, segnare letta, chiudere, riaprire o eliminare lo spam.</p>';
    html += inbox.length
      ? '<div class="request-list">' + inbox.map((r) => requestCard(r, true)).join("") + "</div>"
      : '<div class="empty">Nessuna domanda o richiesta per ora.</div>';
    html += "</section>";
  }
  html += '<section class="card"><h2>Le tue richieste</h2>';
  html += own.length
    ? '<div class="request-list">' + own.map((r) => requestCard(r, false)).join("") + "</div>"
    : '<div class="empty">Non hai ancora inviato domande o richieste.</div>';
  html += "</section>";
  return html;
}
function notificationListCard() {
  const list = S.notifications.filter((n) => notificationRelevant(n, S.me))
    .sort((a, b) => b.createdAt - a.createdAt).slice(0, 60);
  return '<section class="card"><h2>Ultime notifiche</h2>' +
    (list.length ? '<div class="list">' + list.map((n) => {
      const unread = !(n.readBy || []).includes(S.me.id);
      return '<div class="row-item"><div class="row-main"><div class="row-title wrap-title">' + esc(n.text) +
        (unread ? ' <span class="tag red">Nuova</span>' : "") + "</div>" +
        '<div class="row-sub">' + fmtDate(n.createdAt) + "</div></div></div>";
    }).join("") + "</div>" : '<div class="empty">Nessuna notifica per ora.</div>') + "</section>";
}
function impostazioniNotificheView() {
  return backButton("altro", "Altro") +
    screenHead("notifiche", "Notifiche", "Impostazioni ed elenco in un solo posto.") +
    notificationSettingsCard() + notificationListCard() +
    '<section class="card"><h2>Cosa ti arriva</h2>' +
    '<p class="muted">Nuove azioni e approvazioni, comunicazioni dei rappresentanti, richieste e messaggi nelle chat dei tuoi gruppi.</p>' +
    '<p class="help">Se chiudi completamente l\'app o il telefono la ferma per risparmiare batteria, la notifica può arrivare quando la riapri.</p></section>';
}
function notificheView() { return impostazioniNotificheView(); }
function accountControls(u) {
  const controls = [];
  if (isAdminUser(S.me) && u.role === "student" && !u.isAdmin && u.status === "approved") {
    controls.push('<button type="button" class="secondary small-btn" data-action="toggle-rep" data-id="' + u.id + '">' +
      (u.isClassRep ? "Togli rappresentante" : "Fai rappresentante") + "</button>");
  }
  if (canSilenceUser(S.me, u) && u.status === "approved") {
    controls.push('<button type="button" class="secondary small-btn" data-action="toggle-silence" data-id="' + u.id + '">' +
      (u.silenced ? "Riattiva" : "Silenzia") + "</button>");
  }
  if (canRenameUser(S.me, u)) {
    controls.push('<button type="button" class="secondary small-btn" data-action="rename-user" data-id="' + u.id + '">Correggi nome</button>');
  }
  if (canDeleteAccount(S.me, u)) {
    controls.push('<button type="button" class="danger small-btn" data-action="delete-account" data-id="' + u.id + '">Elimina account</button>');
  }
  return controls.length ? '<div class="inline-actions">' + controls.join("") + "</div>" : "";
}
function gestioneView() {
  const pendingUsers = S.users.filter((u) => u.status === "pending")
    .sort((a, b) => a.createdAt - b.createdAt);
  const accounts = S.users.slice().sort(comparePeopleBySurname);
  let html = screenHead("gestione", "Gestione classe",
    "Qui gestisci gli account degli altri: approvazioni e azioni. Solo l'amministratore elimina account.");
  html += '<section class="card"><h2>Registrazioni da approvare (' + pendingUsers.length + ")</h2>";
  if (!pendingUsers.length) {
    html += '<div class="empty">Nessuna registrazione in attesa.</div>';
  } else {
    html += '<div class="list">' + pendingUsers.map((u) => {
      const can = canApproveUser(S.me, u);
      const controls = [];
      if (can) {
        controls.push('<button type="button" class="small-btn" data-action="approve-user" data-id="' + u.id + '">Approva</button>');
        controls.push('<button type="button" class="danger small-btn" data-action="reject-user" data-id="' + u.id + '">Rifiuta</button>');
      }
      if (canDeleteAccount(S.me, u)) {
        controls.push('<button type="button" class="danger small-btn" data-action="delete-account" data-id="' + u.id + '">Elimina account</button>');
      }
      return '<div class="row-item manage-row">' + avatarHtml(u, "small-av", false) +
        '<div class="row-main">' + nameTitle(u, true) +
        '<div class="row-sub wrap-sub">' + esc(roleLabel(u)) + " · registrato il " + fmtDate(u.createdAt) +
        "</div></div>" +
        (controls.length ? '<div class="inline-actions">' + controls.join("") + "</div>" : "") +
        "</div>";
    }).join("") + "</div>";
  }
  html += "</section>";
  html += pendingActionsCard();
  html += '<section class="card"><h2>Account della classe</h2>' +
    '<p class="muted small">' + (isAdminUser(S.me)
      ? "Elimina un account solo se è finto o sbagliato: spariscono profilo, punti, azioni e notifiche di quella persona."
      : ACCOUNT_DELETE_ONLY_ADMIN_MESSAGE) + '</p>';
  html += '<div class="list">' + accounts.map((u) => {
    const status = u.status === "approved" ? roleLabel(u)
      : u.status === "pending" ? "In attesa di approvazione" : "Registrazione rifiutata";
    return '<div class="row-item manage-row">' + avatarHtml(u, "small-av", true) +
      '<div class="row-main">' + nameTitle(u, true) +
      '<div class="row-sub">' + esc(status) + (u.silenced ? " · silenziato" : "") + "</div></div>" +
      accountControls(u) + "</div>";
  }).join("") + "</div></section>";
  return html;
}
function profiloView() {
  const me = S.me;
  const photo = profilePhotoDraft !== null ? profilePhotoDraft : me.photo;
  const points = computePoints(S.users, S.actions);
  const g = groupOfUser(S.groups, me.id);
  return screenHead("profilo", "Il tuo account", "Foto, password e uscita.") +
    '<section class="card"><div class="photo-row" style="margin-top:0">' +
    avatarHtml(Object.assign({}, me, { photo }), "large", true) +
    '<div style="min-width:0"><div class="row-title"><span class="name-text" style="font-size:18px">' +
    esc(fullName(me)) + "</span>" + roleTags(me) + "</div>" +
    '<div class="row-sub wrap-sub">' + (me.role === "teacher"
      ? "Vedi classifica, regole e Domande e richieste."
      : (points[me.id] || 0) + " punti" + (g ? " · " + esc(g.name) : " · senza gruppo")) + "</div></div></div>" +
    '<div><label for="profile-photo-input">Cambia foto profilo</label>' +
    '<input id="profile-photo-input" type="file" accept="image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif,.heic,.heif"' +
    (photoProcessing ? " disabled" : "") + '>' +
    '<p class="help">' + esc(profilePhotoStatus || (photoProcessing
      ? "Sto preparando e salvando la foto..."
      : "Appena scegli la foto dal computer o dal telefono, viene salvata da sola.")) + "</p>" +
    (profilePhotoSaveFailed && profilePhotoDraft
      ? '<div class="actions-row"><button type="button" data-action="retry-photo-save">Riprova a salvare la foto</button></div>'
      : "") +
    (photo ? '<div class="actions-row"><button type="button" class="secondary" data-action="remove-photo">Togli foto</button></div>' : "") +
    "</div></section>" +
    '<section class="card"><h2>Cambia password</h2>' +
    '<form data-form="change-password">' +
    '<label for="new-password" style="margin-top:0">Nuova password</label>' +
    passwordFieldHtml({ id: "new-password", name: "newPassword", autocomplete: "new-password", minlength: 6 }) +
    '<p class="help">Almeno 6 caratteri. Non serve la password vecchia.</p>' +
    '<label for="new-password2">Ripeti la nuova password</label>' +
    passwordFieldHtml({ id: "new-password2", name: "newPassword2", autocomplete: "new-password", minlength: 6 }) +
    '<p class="help">Scrivi la nuova password due volte per conferma.</p>' +
    '<div class="actions-row"><button type="submit">Cambia password</button></div></form></section>' +
    '<section class="card"><h2>Suoni e notifiche</h2>' +
    '<div class="actions-row" style="margin-top:0"><button type="button" class="secondary" data-action="toggle-sound">' +
    (Sound.enabled ? "Disattiva suoni e vibrazioni" : "Attiva suoni e vibrazioni") + "</button>" +
    '<button type="button" data-action="nav" data-view="impostazioni-notifiche">Notifiche</button>' +
    "</div></section>" +
    '<section class="card"><h2>Uscita</h2>' +
    '<p class="muted">Se esci, per rientrare servono nome, cognome e password.</p>' +
    '<div class="actions-row"><button type="button" class="danger" data-action="logout">Esci dal tuo account</button></div></section>' +
    '<section class="card"><h2>Eliminazione account</h2>' +
    '<p class="muted">' + (me.isAdmin
      ? "Puoi eliminare gli account degli altri da Gestione classe. Il tuo account amministratore non si elimina da qui."
      : ACCOUNT_DELETE_ONLY_ADMIN_MESSAGE) + '</p></section>' +
    '<p class="credit">Ideata e creata da Simone Rusticali</p>';
}
/* ---------------- Tutorial primo ingresso ---------------- */
function tutorialKey(userId) {
  return "classe1b_tutorial_seen_" + String(userId || "");
}
function tutorialStorage() {
  try { return typeof localStorage !== "undefined" ? localStorage : null; }
  catch (e) { return null; }
}
function tutorialSeenFor(user, storage) {
  if (!user || !user.id) return true;
  if (tutorialSeenMemory.has(user.id)) return true;
  const box = storage || tutorialStorage();
  if (!box) return false;
  try { return box.getItem(tutorialKey(user.id)) === "1"; }
  catch (e) { return false; }
}
function markTutorialSeenFor(user, storage) {
  if (!user || !user.id) return;
  tutorialSeenMemory.add(user.id);
  const box = storage || tutorialStorage();
  if (!box) return;
  try { box.setItem(tutorialKey(user.id), "1"); } catch (e) {}
}
function tutMockHome() {
  return '<div class="tut-mock tut-mock-home" aria-hidden="true">' +
    '<div class="tut-phone-top"><span class="tut-brand">Classe 1B</span>' +
    '<span class="tut-avatar">Io</span></div>' +
    '<div class="tut-home-points"><span class="tut-count" data-tut-count="12">0</span>' +
    '<span class="tut-home-label">i tuoi punti</span></div>' +
    '<div class="tut-home-meta"><span class="tut-pill">3° in classe</span>' +
    '<span class="tut-pill soft">Gruppo Blu</span></div>' +
    '<div class="tut-progress"><span style="--w:72%"></span></div></div>';
}
function tutMockAction() {
  return '<div class="tut-mock" aria-hidden="true">' +
    '<div class="tut-person tut-step"><span class="tut-avatar">MR</span>' +
    '<span class="tut-person-main"><strong>Marco R.</strong><small>Compagno di classe</small></span>' +
    '<span class="tut-action-btn">+ Azione</span></div>' +
    '<div class="tut-rule tut-step"><span>Aiutare un compagno in un esercizio</span>' +
    '<span class="points-pill">+2</span></div>' +
    '<div class="tut-rule tut-step muted-rule"><span>Disturbare la lezione</span>' +
    '<span class="points-pill negative">-2</span></div></div>';
}
function tutMockApproval() {
  return '<div class="tut-mock" aria-hidden="true">' +
    '<div class="tut-approval tut-step">' +
    '<span class="tut-check"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.6 2.6L16 9.5"/></svg></span>' +
    '<span class="tut-person-main"><strong>Azione approvata</strong>' +
    '<small>Aiutare un compagno · +2 punti</small></span></div>' +
    '<div class="tut-warning tut-step">Possibile doppione: controlla prima di approvare.</div></div>';
}
function tutMockRanking() {
  const row = (rank, name, points, width, delay) =>
    '<div class="tut-rank tut-step" style="--d:' + delay + 'ms">' +
    '<span class="tut-rank-num">' + rank + '</span>' +
    '<span class="tut-rank-main"><span class="tut-rank-line"><strong>' + name + '</strong>' +
    '<span>' + points + ' punti</span></span>' +
    '<span class="tut-bar"><span style="--w:' + width + '%"></span></span></span></div>';
  return '<div class="tut-mock" aria-hidden="true">' +
    row(1, "Gruppo Blu", 48, 92, 60) +
    row(2, "Gruppo Verde", 41, 76, 170) +
    row(3, "Gruppo Arancio", 35, 62, 280) + "</div>";
}
function tutMockMenu(items) {
  return '<div class="tut-mock tut-mock-menu" aria-hidden="true">' +
    '<div class="tut-phone-top"><span class="tut-brand">Altro</span>' +
    '<span class="tut-avatar tut-avatar-pulse">Io</span></div>' +
    items.map((item, i) =>
      '<div class="tut-menu-row tut-step" style="--d:' + (i * 90) + 'ms">' +
      '<span class="tut-dot tut-dot-' + item[1] + '"></span><span>' + item[0] + "</span>" +
      '<span class="tut-menu-chev">›</span></div>').join("") + "</div>";
}
function tutMockRules() {
  return '<div class="tut-mock" aria-hidden="true">' +
    '<div class="tut-rule tut-step"><span>Aiutare un compagno in un esercizio</span>' +
    '<span class="points-pill">+2</span></div>' +
    '<div class="tut-rule tut-step"><span>Partecipare bene alla lezione</span>' +
    '<span class="points-pill">+1</span></div>' +
    '<div class="tut-rule tut-step muted-rule"><span>Disturbare la lezione</span>' +
    '<span class="points-pill negative">-2</span></div></div>';
}
function tutMockQueue() {
  return '<div class="tut-mock" aria-hidden="true">' +
    '<div class="tut-queue-row tut-step"><span class="tut-avatar">GC</span>' +
    '<span class="tut-person-main"><strong>Giulia C.</strong><small>Nuova registrazione</small></span>' +
    '<span class="tut-mini-btn">Approva</span></div>' +
    '<div class="tut-queue-row tut-step"><span class="tut-avatar">MR</span>' +
    '<span class="tut-person-main"><strong>Marco R.</strong><small>Azione da approvare · +2</small></span>' +
    '<span class="tut-mini-btn">Approva</span></div>' +
    '<div class="tut-warning tut-step">Le tue segnalazioni le approva un altro rappresentante.</div></div>';
}
function tutorialSlidesFor(user) {
  const first = user && user.firstName ? String(user.firstName) : "";
  if (user && user.role === "teacher") return [];
  const slides = [
    { tone: "blue", title: "Benvenuto in Classe 1B" + (first ? ", " + first : ""),
      text: "Qui vedi i tuoi punti e la tua posizione in classe. I punti salgono o scendono solo con azioni approvate.",
      mock: tutMockHome() },
    { tone: "teal", title: "Aggiungi un'azione",
      text: "Da Persone tocca + Azione a fianco di un compagno, oppure a fianco di te stesso, e scegli la regola giusta.",
      mock: tutMockAction() },
    { tone: "amber", title: "Prima l'approvazione",
      text: "Un rappresentante di classe approva prima che i punti contino. Se la stessa cosa viene segnalata due volte, l'app avvisa del possibile doppione.",
      mock: tutMockApproval() },
    { tone: "violet", title: "Classifica e gruppi",
      text: "In Classifica vedi compagni e gruppi. I punti del gruppo sono la somma dei punti di tutti i suoi membri.",
      mock: tutMockRanking() }
  ];
  if (isRepUser(user)) {
    slides.push({ tone: "slate", title: "Il tuo compito da rappresentante",
      text: "Approvi registrazioni e azioni, gestisci gruppi, regole e comunicazioni per gli studenti e rispondi in Domande e richieste. Non puoi approvare le tue segnalazioni: lo fa un altro rappresentante. Tocca la tua foto in alto a destra per il tuo account.",
      mock: tutMockQueue() });
  } else {
    slides.push({ tone: "cyan", title: "Tutto il resto è in Altro",
      text: "In Altro trovi Regole, Gruppi, Cronologia, Notifiche e Domande e richieste per problemi o idee. Tocca la tua foto in alto a destra per il tuo account.",
      mock: tutMockMenu([["Regole", "violet"], ["Gruppi", "pink"], ["Cronologia", "indigo"],
        ["Notifiche", "rose"], ["Domande e richieste", "cyan"]]) });
  }
  return slides;
}
function tutorialReducedMotion() {
  try {
    return typeof window !== "undefined" && window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) { return false; }
}
function animateTutorialCounter(root) {
  const el = root.querySelector("[data-tut-count]");
  if (!el) return;
  const target = Number(el.dataset.tutCount || 0);
  if (tutorialReducedMotion() || typeof requestAnimationFrame === "undefined") {
    el.textContent = String(target);
    return;
  }
  const start = performance.now();
  const duration = 850;
  const tick = (now) => {
    if (!tutorialState || !el.isConnected) return;
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = String(Math.round(target * eased));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function renderTutorial() {
  if (!tutorialState) return;
  const root = document.getElementById("modal-root");
  if (!root) return;
  const slides = tutorialState.slides;
  const index = tutorialState.index;
  const slide = slides[index];
  const last = index === slides.length - 1;
  const directionClass = tutorialState.direction < 0 ? "tut-from-left" : "tut-from-right";
  root.innerHTML =
    '<div class="tutorial-overlay" data-tutorial-overlay>' +
    '<section class="tutorial-card tut-' + slide.tone + '" role="dialog" aria-modal="true" ' +
    'aria-label="Tutorial Classe 1B, passo ' + (index + 1) + " di " + slides.length + '">' +
    '<button type="button" class="tutorial-close" data-tutorial="skip" aria-label="Chiudi il tutorial">×</button>' +
    '<div class="tutorial-slide ' + directionClass + '" key="' + index + '">' +
    '<p class="tutorial-kicker">Tutorial · ' + (index + 1) + " di " + slides.length + "</p>" +
    slide.mock +
    "<h2>" + esc(slide.title) + "</h2><p class=\"tutorial-text\">" + esc(slide.text) + "</p>" +
    "</div>" +
    '<div class="tutorial-dots" aria-hidden="true">' +
    slides.map((_, i) => '<span class="' + (i === index ? "active" : "") + '"></span>').join("") +
    "</div>" +
    '<div class="tutorial-actions">' +
    '<button type="button" class="ghost" data-tutorial="skip">Salta</button>' +
    '<button type="button" class="secondary" data-tutorial="back"' +
    (index === 0 ? " disabled" : "") + ">Indietro</button>" +
    '<button type="button" data-tutorial="next">' + (last ? "Inizia" : "Avanti") + "</button>" +
    "</div></section></div>";
  const overlay = root.firstElementChild;
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) { closeTutorial(true); return; }
    const btn = event.target.closest("[data-tutorial]");
    if (!btn || btn.disabled) return;
    const move = btn.dataset.tutorial;
    if (move === "skip") closeTutorial(true);
    else if (move === "back" && tutorialState.index > 0) {
      tutorialState.index -= 1;
      tutorialState.direction = -1;
      renderTutorial();
    } else if (move === "next") {
      if (tutorialState.index >= tutorialState.slides.length - 1) closeTutorial(true);
      else {
        tutorialState.index += 1;
        tutorialState.direction = 1;
        renderTutorial();
      }
    }
  });
  document.body.classList.add("tutorial-open");
  animateTutorialCounter(root);
  const next = root.querySelector('[data-tutorial="next"]');
  if (next) next.focus({ preventScroll: true });
}
function openTutorial(force) {
  if (!S || !S.me || S.me.status !== "approved") return false;
  if (tutorialState && tutorialState.userId === S.me.id) return true;
  if (!force && tutorialSeenFor(S.me)) return false;
  const root = document.getElementById("modal-root");
  if (!root || (root.innerHTML && !tutorialState)) return false;
  const slides = tutorialSlidesFor(S.me);
  if (!slides.length) return false;
  tutorialState = {
    userId: S.me.id,
    slides,
    index: 0,
    direction: 1
  };
  if (!tutorialKeyHandler) {
    tutorialKeyHandler = (event) => {
      if (!tutorialState) return;
      if (event.key === "Escape") closeTutorial(true);
      else if (event.key === "ArrowRight") {
        const next = document.querySelector('[data-tutorial="next"]');
        if (next) next.click();
      } else if (event.key === "ArrowLeft" && tutorialState.index > 0) {
        tutorialState.index -= 1;
        tutorialState.direction = -1;
        renderTutorial();
      }
    };
    document.addEventListener("keydown", tutorialKeyHandler);
  }
  renderTutorial();
  return true;
}
function closeTutorial(markSeen) {
  if (!tutorialState) return;
  const userId = tutorialState.userId;
  tutorialState = null;
  if (markSeen) markTutorialSeenFor({ id: userId });
  const root = document.getElementById("modal-root");
  if (root) root.innerHTML = "";
  document.body.classList.remove("tutorial-open");
}
function syncTutorialWithState() {
  if (!S || !S.me || S.me.status !== "approved") {
    if (tutorialState) closeTutorial(false);
    return;
  }
  if (tutorialState && tutorialState.userId !== S.me.id) closeTutorial(false);
  if (!tutorialState) openTutorial(false);
}

function confirmDialog({ title, message, confirmLabel, danger }) {
  return new Promise((resolve) => {
    const root = document.getElementById("modal-root");
    root.innerHTML = '<div class="modal-overlay"><div class="modal-card" role="alertdialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      "<h2>" + esc(title) + "</h2><p>" + esc(message) + "</p>" +
      '<div class="modal-actions">' +
      '<button type="button" class="secondary" data-modal="cancel">Annulla</button>' +
      '<button type="button" class="' + (danger ? "danger-solid" : "") + '" data-modal="confirm">' +
      esc(confirmLabel || "Conferma") + "</button></div></div></div>";
    const overlay = root.firstElementChild;
    const done = (value) => {
      document.removeEventListener("keydown", onKey);
      root.innerHTML = "";
      resolve(value);
    };
    const onKey = (e) => { if (e.key === "Escape") done(false); };
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) done(false);
      const btn = e.target.closest("[data-modal]");
      if (btn) done(btn.dataset.modal === "confirm");
    });
    const cancel = overlay.querySelector('[data-modal="cancel"]');
    if (cancel) cancel.focus();
  });
}
function renameDialog(user) {
  return new Promise((resolve) => {
    const root = document.getElementById("modal-root");
    root.innerHTML = '<div class="modal-overlay"><div class="modal-card" role="dialog" aria-modal="true" aria-label="Correggi nome">' +
      "<h2>Correggi nome</h2>" +
      "<p>Da ora dovrà accedere con il nome nuovo. La password resta la stessa.</p>" +
      '<form data-modal-form><label for="rename-first">Nome</label>' +
      '<input id="rename-first" name="firstName" value="' + esc(user.firstName) + '" required>' +
      '<label for="rename-last">Cognome</label>' +
      '<input id="rename-last" name="lastName" value="' + esc(user.lastName) + '" required>' +
      '<div class="modal-actions">' +
      '<button type="button" class="secondary" data-modal="cancel">Annulla</button>' +
      '<button type="submit">Salva nome</button></div></form></div></div>';
    const overlay = root.firstElementChild;
    const done = (value) => {
      document.removeEventListener("keydown", onKey);
      root.innerHTML = "";
      resolve(value);
    };
    const onKey = (e) => { if (e.key === "Escape") done(null); };
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay || e.target.closest('[data-modal="cancel"]')) done(null);
    });
    overlay.querySelector("[data-modal-form]").addEventListener("submit", (e) => {
      e.preventDefault();
      const data = new FormData(e.target);
      done({ firstName: data.get("firstName"), lastName: data.get("lastName") });
    });
    const first = overlay.querySelector("#rename-first");
    if (first) { first.focus(); first.select(); }
  });
}


/* ---------------- Foto profilo: ridimensiona e comprimi ---------------- */
const PHOTO_MAX_CHARS = 80000;
const PHOTO_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif", "bmp", "avif", "heic", "heif"];
function photoFileExtension(file) {
  const name = String((file && file.name) || "").toLowerCase();
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1) : "";
}
function isHeicPhoto(file) {
  const type = String((file && file.type) || "").toLowerCase();
  const ext = photoFileExtension(file);
  return type === "image/heic" || type === "image/heif" || ext === "heic" || ext === "heif";
}
function looksLikePhotoFile(file) {
  if (!file) return false;
  const type = String(file.type || "").toLowerCase();
  if (type.startsWith("image/")) return true;
  // Da PC alcuni browser danno type vuoto: in quel caso decide l'estensione.
  return PHOTO_EXTENSIONS.includes(photoFileExtension(file));
}
function loadPhotoImageFromSrc(src, revoke) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (revoke) { try { URL.revokeObjectURL(src); } catch (e) {} }
      if ((img.naturalWidth || img.width) && (img.naturalHeight || img.height)) resolve(img);
      else reject(new Error("decode"));
    };
    img.onerror = () => {
      if (revoke) { try { URL.revokeObjectURL(src); } catch (e) {} }
      reject(new Error("decode"));
    };
    img.src = src;
  });
}
function loadPhotoImageObjectUrl(file) {
  return loadPhotoImageFromSrc(URL.createObjectURL(file), true);
}
function loadPhotoImageDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => loadPhotoImageFromSrc(String(reader.result || ""), false).then(resolve, reject);
    reader.onerror = () => reject(new Error("decode"));
    reader.readAsDataURL(file);
  });
}
// Ogni metodo in cascata: se uno fallisce (opzioni createImageBitmap non
// supportate, objectURL non decodificato, ecc.) si prova il successivo e
// solo alla fine si dichiara errore.
function photoDecodeAttempts(file) {
  const attempts = [];
  if (typeof createImageBitmap === "function") {
    attempts.push(() => createImageBitmap(file, { imageOrientation: "from-image" }));
    attempts.push(() => createImageBitmap(file));
  }
  attempts.push(() => loadPhotoImageObjectUrl(file));
  attempts.push(() => loadPhotoImageDataUrl(file));
  return attempts;
}
function isValidPhotoDataUrl(result) {
  return typeof result === "string" &&
    result.startsWith("data:image/jpeg;base64,") &&
    result.length > 100 && result.length < PHOTO_MAX_CHARS;
}
function encodePhotoCanvas(source, width, height) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  const attempts = [
    [384, 0.78], [320, 0.72], [256, 0.68], [224, 0.62], [192, 0.58],
    [160, 0.52], [128, 0.46], [112, 0.42], [96, 0.38], [80, 0.34],
    [64, 0.3], [56, 0.28], [48, 0.26]
  ];
  for (const [size, quality] of attempts) {
    try {
      const scale = Math.min(1, size / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      const result = canvas.toDataURL("image/jpeg", quality);
      // toDataURL puo' dare "data:," vuoto o enorme: valido solo se e'
      // un JPEG vero sotto il limite, altrimenti si riprova piu' piccolo.
      if (isValidPhotoDataUrl(result)) return result;
    } catch (e) { /* prova dimensione successiva */ }
  }
  return "";
}
async function processPhotoFile(file) {
  if (!file) return "";
  if (!looksLikePhotoFile(file)) {
    throw new Error("Scegli un file immagine: JPG, PNG o WebP vanno benissimo.");
  }
  for (const attempt of photoDecodeAttempts(file)) {
    let source = null;
    try {
      source = await attempt();
      const width = source.width || source.naturalWidth || 0;
      const height = source.height || source.naturalHeight || 0;
      if (!width || !height) continue;
      const result = encodePhotoCanvas(source, width, height);
      if (isValidPhotoDataUrl(result)) return result;
    } catch (e) { /* metodo successivo */ }
    finally {
      if (source && typeof source.close === "function") { try { source.close(); } catch (e) {} }
    }
  }
  if (isHeicPhoto(file)) {
    throw new Error("Questa foto è in formato HEIC e il browser non la legge: salvala come JPG o PNG e riprova.");
  }
  throw new Error("Non riesco a leggere questa immagine. Prova a salvarla come JPG o PNG e riprova.");
}
function photoWait(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }
// Salvataggio con retry automatico e verifica: successo solo se la foto
// letta indietro corrisponde a quella scelta.
async function savePhotoWithRetry(photo, updateFn, verifyFn, delayFn) {
  const wait = delayFn || photoWait;
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await updateFn(photo);
      if (!verifyFn || await verifyFn(photo)) return true;
      lastError = new Error("La foto non risulta salvata. Riprovo...");
    } catch (e) { lastError = e; }
    if (attempt < 3) await wait(attempt === 1 ? 400 : 900);
  }
  throw lastError || new Error("Foto non salvata.");
}
function flushQueuedPhotoRender() {
  if (photoRenderQueued && !photoPickerOpen && !photoProcessing) render();
}
function markPhotoPicker(input) {
  input.addEventListener("click", () => { photoPickerOpen = true; });
  input.addEventListener("cancel", () => {
    photoPickerOpen = false;
    flushQueuedPhotoRender();
  });
}
function bindAuthPhoto() {
  const input = document.getElementById("reg-photo");
  if (!input || input.dataset.photoBound === "1") return;
  input.dataset.photoBound = "1";
  markPhotoPicker(input);
  input.addEventListener("change", (event) => {
    event.stopPropagation();
    const file = input.files && input.files[0];
    try { input.value = ""; } catch (e) {}
    photoPickerOpen = false;
    if (!file || photoProcessing) { flushQueuedPhotoRender(); return; }
    const token = ++photoSelectionToken;
    photoProcessing = true;
    pendingPhotoStatus = "Sto preparando la foto...";
    const statusEl = document.getElementById("reg-photo-status");
    if (statusEl) statusEl.textContent = pendingPhotoStatus;
    input.disabled = true;
    pendingPhotoPromise = (async () => {
      try {
        const result = await processPhotoFile(file);
        if (token !== photoSelectionToken) return pendingPhoto;
        pendingPhoto = result;
        pendingPhotoStatus = "Foto scelta: la vedrai nel tuo profilo appena l'account viene approvato.";
        const preview = document.getElementById("reg-photo-preview");
        if (preview) preview.innerHTML = avatarHtml({ firstName: "?", lastName: "", photo: pendingPhoto }, "large", false);
        const status = document.getElementById("reg-photo-status");
        if (status) status.textContent = pendingPhotoStatus;
        showToast("Foto pronta", "La foto è stata scelta e resta salvata per la registrazione.");
        Sound.success();
        return pendingPhoto;
      } catch (e) {
        if (token === photoSelectionToken) {
          // Non perdere una foto valida gia' scelta se la nuova fallisce.
          pendingPhotoStatus = pendingPhoto
            ? "Questa foto non va, ma resta quella scelta prima."
            : "Foto non valida: scegline un'altra in JPG o PNG.";
          const status = document.getElementById("reg-photo-status");
          if (status) status.textContent = pendingPhotoStatus;
          showToast("Foto non valida", e.message);
          Sound.error();
        }
        throw e;
      } finally {
        if (token === photoSelectionToken) {
          photoProcessing = false;
          pendingPhotoPromise = null;
        }
        const current = document.getElementById("reg-photo");
        if (current) current.disabled = false;
        flushQueuedPhotoRender();
      }
    })();
    // L'errore e' gia' mostrato: evita unhandled rejection se nessuno aspetta.
    pendingPhotoPromise.catch(() => {});
  });
}
async function saveProfilePhotoDraft() {
  const photo = profilePhotoDraft;
  if (photo === null) return;
  profilePhotoStatus = "Sto salvando la foto...";
  await savePhotoWithRetry(photo,
    (value) => store.updatePhoto(value),
    store.verifyPhoto ? (value) => store.verifyPhoto(value) : null);
  profilePhotoSaveFailed = false;
  profilePhotoStatus = "Foto profilo salvata.";
  // draft resta finche' lo snapshot non conferma la stessa foto (render lo pulisce)
}
function bindProfilePhoto() {
  const input = document.getElementById("profile-photo-input");
  if (!input || input.dataset.photoBound === "1") return;
  input.dataset.photoBound = "1";
  markPhotoPicker(input);
  input.addEventListener("change", async (event) => {
    event.stopPropagation();
    const file = input.files && input.files[0];
    try { input.value = ""; } catch (e) {}
    photoPickerOpen = false;
    if (!file || photoProcessing) { flushQueuedPhotoRender(); return; }
    const token = ++photoSelectionToken;
    photoProcessing = true;
    profilePhotoSaveFailed = false;
    profilePhotoStatus = "Sto preparando e salvando la foto...";
    input.disabled = true;
    try {
      const result = await processPhotoFile(file);
      if (token !== photoSelectionToken) return;
      profilePhotoDraft = result;
      render(true);
      await saveProfilePhotoDraft();
      if (token !== photoSelectionToken) return;
      showToast("Fatto", "Foto profilo salvata.");
      Sound.success();
    } catch (e) {
      if (token !== photoSelectionToken) return;
      if (profilePhotoDraft) {
        // Anteprima resta: si puo' riprovare a salvare senza riselezionare.
        profilePhotoSaveFailed = true;
        profilePhotoStatus = "La foto è pronta ma non si è salvata: premi Riprova a salvare la foto.";
      } else {
        profilePhotoStatus = "";
      }
      showToast("Foto non salvata", friendlyError(e));
      Sound.error();
    } finally {
      if (token === photoSelectionToken) photoProcessing = false;
      render(true);
      flushQueuedPhotoRender();
    }
  });
}

/* ---------------- Toast e notifiche ---------------- */
// Un solo pop-up alla volta: il nuovo sostituisce subito il precedente,
// senza pila e senza coda. Le notifiche vere restano in Notifiche.
let toastTimer = null;
let toastLeaveTimer = null;
function hideToast() {
  if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
  if (toastLeaveTimer) { clearTimeout(toastLeaveTimer); toastLeaveTimer = null; }
  const box = document.getElementById("toasts");
  if (box) box.replaceChildren();
}
function showToast(title, text) {
  const box = document.getElementById("toasts");
  if (!box) return;
  hideToast();
  const el = document.createElement("div");
  el.className = "toast";
  el.setAttribute("role", "status");
  el.title = "Tocca per chiudere";
  el.innerHTML = "<strong>" + esc(title) + "</strong>" +
    '<span class="toast-text">' + esc(text) + "</span>";
  el.addEventListener("click", hideToast);
  box.appendChild(el);
  toastTimer = setTimeout(() => {
    el.classList.add("leaving");
    toastLeaveTimer = setTimeout(hideToast, 200);
  }, 3500);
}
function checkNewNotifications() {
  if (!S || !S.me) { seenNotificationIds = null; seenGroupMessageIds = null; lastMeId = null; return; }
  if (lastMeId !== S.me.id) {
    lastMeId = S.me.id;
    seenNotificationIds = new Set(S.notifications.map((n) => n.id));
    seenGroupMessageIds = new Set((S.groupMessages || []).map((m) => m.id));
    syncPushToken();
    return;
  }
  if (!seenGroupMessageIds) seenGroupMessageIds = new Set();
  const freshMessages = [];
  (S.groupMessages || []).forEach((m) => {
    if (seenGroupMessageIds.has(m.id)) return;
    seenGroupMessageIds.add(m.id);
    if (m.authorId !== S.me.id) freshMessages.push(m);
  });
  if (freshMessages.length) {
    Sound.notify();
    const latestMessage = freshMessages[freshMessages.length - 1];
    if (!(currentView === "chat-gruppo" && selectedGroupId === latestMessage.groupId)) {
      const group = (S.groups || []).find((g) => g.id === latestMessage.groupId);
      showToast(group ? group.name : "Chat del gruppo",
        latestMessage.authorName + ": " + latestMessage.text);
      sendDeviceNotification(group ? group.name : "Chat del gruppo",
        latestMessage.authorName + ": " + latestMessage.text);
    }
  }
  if (!seenNotificationIds) seenNotificationIds = new Set();
  const fresh = [];
  S.notifications.forEach((n) => {
    if (seenNotificationIds.has(n.id)) return;
    seenNotificationIds.add(n.id);
    if (notificationRelevant(n, S.me) && !(n.readBy || []).includes(S.me.id)) {
      fresh.push(n);
    }
  });
  if (!fresh.length) return;
  // Anche se arrivano insieme, un solo pop-up e un solo suono:
  // l'elenco completo resta nella sezione Notifiche.
  const latest = fresh[fresh.length - 1];
  const text = fresh.length === 1
    ? latest.text
    : fresh.length + " nuove notifiche. Le trovi in Altro, poi Notifiche.";
  showToast("Classe 1B", text);
  Sound.notify();
  sendDeviceNotification("Classe 1B", text);
}

/* ---------------- Eventi ---------------- */
const busyClickKeys = new Set();
async function run(action, successText) {
  try {
    const result = await action();
    if (successText) { showToast("Fatto", successText); Sound.success(); }
    return result;
  } catch (e) {
    showToast("Attenzione", friendlyError(e));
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
    const instantActions = ["nav", "add-action", "open-tutorial", "install-ios", "auth-tab", "toggle-sound", "toggle-notifications", "test-notification",
      "toggle-rule-edit", "cancel-rule-edit", "toggle-password", "update-app", "open-group-chat", "edit-action", "open-person", "view-photo", "close-photo"];
    const busyKey = action + "|" + (id || "") + "|" + (btn.dataset.decision || "") + "|" + (btn.dataset.status || "");
    if (!instantActions.includes(action)) {
      if (busyClickKeys.has(busyKey) || btn.disabled) return;
      busyClickKeys.add(busyKey);
      btn.disabled = true;
    }
    try {
      if (action === "toggle-password") {
        const input = document.getElementById(btn.dataset.target || "");
        if (input) {
          const start = typeof input.selectionStart === "number" ? input.selectionStart : null;
          const end = typeof input.selectionEnd === "number" ? input.selectionEnd : null;
          togglePasswordVisibility(input, btn);
          input.focus({ preventScroll: true });
          if (start !== null && input.setSelectionRange) {
            try { input.setSelectionRange(start, end === null ? start : end); } catch (e) {}
          }
        }
      }
      else if (action === "nav") {
        currentView = btn.dataset.view;
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      else if (action === "add-action") {
        actionTargetId = id;
        currentView = "aggiungi-azione";
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      else if (action === "open-tutorial") {
        openTutorial(true);
      }
      else if (action === "install-ios") {
        iosInstallDialog();
      }
      else if (action === "open-group-chat") {
        selectedGroupId = id;
        currentView = "chat-gruppo";
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      else if (action === "view-photo") {
        if (S.me.role !== "teacher") { photoViewerUserId = id; render(true); }
      }
      else if (action === "close-photo") {
        photoViewerUserId = "";
        render(true);
      }
      else if (action === "open-person") {
        selectedPersonId = id;
        currentView = "profilo-persona";
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      else if (action === "edit-action") {
        selectedActionId = id;
        actionEditReturnView = "profilo-persona";
        currentView = "modifica-azione";
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      else if (action === "delete-group-message") {
        await run(() => store.deleteGroupMessage(id), "Messaggio eliminato.");
        render();
      }
      else if (action === "update-app") {
        window.location.reload();
      }
      else if (action === "seed-rules") {
        seedingRulesFor = "";
        await run(() => store.ensureDefaultRules(), "Regole di esempio pronte.");
        render();
      }
      else if (action === "auth-tab") { authTab = btn.dataset.tab; authError = ""; render(); }
      else if (action === "logout") {
        const ok = await confirmDialog({
          title: "Uscire dall'account?",
          message: "Sei sicuro davvero di voler uscire? Per rientrare servono nome, cognome e password.",
          confirmLabel: "Sì, esci", danger: true
        });
        if (!ok) return;
        profilePhotoDraft = null; authTab = "login"; authError = ""; currentView = "home";
        peopleFilter = ""; actionTargetId = "";
        await run(() => store.logout());
      }
      else if (action === "approve-user") {
        await run(() => store.setUserStatus(id, "approved"), "Account approvato.");
      }
      else if (action === "reject-user") {
        const target = userById(id);
        const ok = await confirmDialog({
          title: "Rifiutare la registrazione?",
          message: "Vuoi rifiutare la registrazione di " + (target ? fullName(target) : "questa persona") + "? Non potrà entrare nell'app.",
          confirmLabel: "Sì, rifiuta", danger: true
        });
        if (ok) await run(() => store.setUserStatus(id, "rejected"), "Registrazione rifiutata.");
      }
      else if (action === "delete-account") {
        const target = userById(id);
        if (!target) return;
        const ok = await confirmDialog({
          title: "Eliminare questo account?",
          message: "Vuoi eliminare per sempre l'account di " + fullName(target) +
            "? Spariscono profilo, punti, azioni e notifiche di questa persona. " +
            "Se il nome era di un vero studente, potrà registrarsi di nuovo.",
          confirmLabel: "Sì, elimina account", danger: true
        });
        if (ok) await run(() => store.deleteAccount(id), "Account di " + fullName(target) + " eliminato.");
      }
      else if (action === "decide-action") {
        if (btn.dataset.decision === "rejected") {
          const ok = await confirmDialog({
            title: "Rifiutare l'azione?",
            message: "Vuoi rifiutare questa azione? I punti non verranno assegnati.",
            confirmLabel: "Sì, rifiuta", danger: true
          });
          if (!ok) return;
        }
        await run(() => store.decideAction(id, btn.dataset.decision),
          btn.dataset.decision === "approved" ? "Azione approvata, punti aggiornati per tutti." : "Azione rifiutata.");
      }
      else if (action === "decide-action-group") {
        const ids = (btn.dataset.ids || "").split(",").filter(Boolean);
        const decision = btn.dataset.decision;
        if (decision === "rejected") {
          const ok = await confirmDialog({
            title: "Rifiutare queste azioni?",
            message: "Vuoi rifiutare tutte queste segnalazioni? I punti non verranno assegnati.",
            confirmLabel: "Sì, rifiuta", danger: true
          });
          if (!ok) return;
        }
        await run(() => store.decideActionGroup(ids, decision),
          decision === "one" ? "Approvata una sola: le altre sono segnate come doppioni."
            : decision === "all" ? "Azioni approvate, punti aggiornati per tutti."
            : "Azioni rifiutate.");
      }
      else if (action === "request-status") {
        const status = btn.dataset.status;
        await run(() => store.setRequestStatus(id, status),
          status === "read" ? "Richiesta segnata come letta."
            : status === "closed" ? "Richiesta chiusa."
            : "Richiesta riaperta.");
      }
      else if (action === "delete-request") {
        const ok = await confirmDialog({
          title: "Eliminare la richiesta?",
          message: "Vuoi eliminare per sempre questa domanda o richiesta? Usalo per lo spam o per i messaggi sbagliati.",
          confirmLabel: "Sì, elimina",
          danger: true
        });
        if (ok) await run(() => store.deleteRequest(id), "Richiesta eliminata.");
      }
      else if (action === "delete-announcement") {
        const announcement = (S.announcements || []).find((a) => a.id === id);
        const ok = await confirmDialog({
          title: "Eliminare la comunicazione?",
          message: "Vuoi eliminare per sempre questa comunicazione?" +
            (announcement ? " \u00ab" + announcement.text.slice(0, 140) + "\u00bb" : ""),
          confirmLabel: "Sì, elimina", danger: true
        });
        if (ok) await run(() => store.deleteAnnouncement(id), "Comunicazione eliminata.");
      }
      else if (action === "delete-action") {
        const targetAction = S.actions.find((a) => a.id === id);
        if (!targetAction) return;
        const ok = await confirmDialog({
          title: "Eliminare questa azione?",
          message: "Vuoi eliminare per sempre l'azione di " + targetAction.targetName +
            ": " + targetAction.ruleTitle + " (" + fmtPoints(targetAction.points) + " punti)?" +
            (targetAction.status === "approved"
              ? " Era già approvata: i punti si tolgono subito dalla classifica e dai gruppi."
              : " Non è ancora approvata: nessun punto verrà assegnato."),
          confirmLabel: "Sì, elimina azione", danger: true
        });
        if (ok) {
          await run(() => store.deleteAction(id),
            targetAction.status === "approved"
              ? "Azione eliminata: punti rimossi dalla classifica."
              : "Segnalazione eliminata.");
          if (currentView === "modifica-azione") currentView = actionEditReturnView;
          render();
        }
      }
      else if (action === "toggle-rule-edit") {
        const editKey = "edit-rule-" + id;
        const nextOpen = detailsOpenState.get(editKey) !== true;
        detailsOpenState.set(editKey, nextOpen);
        render();
        if (!nextOpen) {
          const editButton = Array.from(document.querySelectorAll('[data-action="toggle-rule-edit"]'))
            .find((el) => el.dataset.id === id);
          if (editButton) editButton.focus({ preventScroll: true });
        }
      }
      else if (action === "cancel-rule-edit") {
        clearFormDraft("update-rule", id, "edit-rule-" + id);
        render();
        const editButton = Array.from(document.querySelectorAll('[data-action="toggle-rule-edit"]'))
          .find((el) => el.dataset.id === id);
        if (editButton) editButton.focus({ preventScroll: true });
      }
      else if (action === "delete-rule") {
        const ok = await confirmDialog({
          title: "Eliminare la regola?",
          message: "Vuoi eliminare questa regola dal regolamento? Le azioni già approvate restano.",
          confirmLabel: "Sì, elimina", danger: true
        });
        if (ok) await run(() => store.deleteRule(id), "Regola eliminata.");
      }
      else if (action === "toggle-silence") {
        const target = userById(id);
        if (!target) return;
        const ok = await confirmDialog({
          title: target.silenced ? "Riattivare questa persona?" : "Silenziare questa persona?",
          message: target.silenced
            ? fullName(target) + " potrà di nuovo aggiungere azioni."
            : fullName(target) + " non potrà più aggiungere azioni finché non lo riattivi.",
          confirmLabel: target.silenced ? "Sì, riattiva" : "Sì, silenzia",
          danger: !target.silenced
        });
        if (ok) await run(() => store.toggleSilence(id),
          target.silenced ? "Persona riattivata." : "Persona silenziata.");
      }
      else if (action === "toggle-rep") {
        const target = userById(id);
        if (!target) return;
        const ok = await confirmDialog({
          title: target.isClassRep ? "Togliere il rappresentante?" : "Nominare rappresentante?",
          message: target.isClassRep
            ? "Sei sicuro di togliere " + fullName(target) + " da rappresentante di classe?"
            : "Sei sicuro di mettere " + fullName(target) + " come rappresentante di classe? Avrà gli stessi poteri tuoi, tranne nominare altri rappresentanti ed eliminare account: quelle due cose le fai solo tu.",
          confirmLabel: target.isClassRep ? "Sì, togli" : "Sì, nomina",
          danger: !!target.isClassRep
        });
        if (ok) await run(() => store.toggleClassRep(id),
          target.isClassRep ? "Rappresentante tolto." : "Rappresentante nominato.");
      }
      else if (action === "rename-user") {
        const target = userById(id);
        if (!target) return;
        const values = await renameDialog(target);
        if (!values) return;
        await run(() => store.renameUser(id, values.firstName, values.lastName),
          "Nome corretto. Ora deve accedere con il nome nuovo.");
      }
      else if (action === "delete-group") {
        const ok = await confirmDialog({
          title: "Eliminare il gruppo?",
          message: "Vuoi eliminare questo gruppo? I punti delle persone restano.",
          confirmLabel: "Sì, elimina", danger: true
        });
        if (ok) await run(() => store.deleteGroup(id), "Gruppo eliminato.");
      }
      else if (action === "retry-photo-save") {
        if (!profilePhotoDraft || photoProcessing) return;
        photoProcessing = true;
        render(true);
        try {
          await saveProfilePhotoDraft();
          showToast("Fatto", "Foto profilo salvata.");
          Sound.success();
        } catch (e) {
          profilePhotoSaveFailed = true;
          profilePhotoStatus = "La foto è pronta ma non si è salvata: premi Riprova a salvare la foto.";
          showToast("Foto non salvata", friendlyError(e));
          Sound.error();
        } finally {
          photoProcessing = false;
          render(true);
          flushQueuedPhotoRender();
        }
      }
      else if (action === "remove-photo") {
        const ok = await confirmDialog({
          title: "Togliere la foto?",
          message: "Vuoi togliere la tua foto profilo? Si vedranno le tue iniziali.",
          confirmLabel: "Sì, togli foto", danger: true
        });
        if (!ok) return;
        profilePhotoDraft = "";
        profilePhotoSaveFailed = false;
        profilePhotoStatus = "";
        await run(() => savePhotoWithRetry("",
          (value) => store.updatePhoto(value),
          store.verifyPhoto ? (value) => store.verifyPhoto(value) : null), "Foto rimossa.");
      }
      else if (action === "toggle-sound") {
        Sound.enabled = !Sound.enabled;
        try { localStorage.setItem(SOUND_KEY, Sound.enabled ? "1" : "0"); } catch (e) {}
        if (Sound.enabled) Sound.success();
        render();
      }
      else if (action === "toggle-notifications") {
        if (notificationsEnabled()) {
          setNotificationsEnabled(false);
          await syncPushToken();
          showToast("Notifiche", "Notifiche disattivate. Le vedrai comunque dentro l'app.");
          render(true);
        } else {
          const bridge = androidNotificationBridge();
          if (bridge && typeof bridge.requestNotificationPermission === "function") {
            bridge.requestNotificationPermission();
          } else if (typeof Notification === "undefined") {
            showToast("Notifiche", "Qui le notifiche del telefono non sono supportate. Su Android scarica l'app aggiornata; su iPhone installala nella schermata Home da Safari.");
          } else if (Notification.permission === "denied") {
            showToast("Notifiche", "Il telefono le ha bloccate: consentile nelle impostazioni del telefono o del browser, poi riprova.");
          } else {
            const permission = await Notification.requestPermission();
            if (permission === "granted") {
              setNotificationsEnabled(true);
              await syncPushToken();
              await sendDeviceNotification("Classe 1B", "Notifiche attive. Le riceverai anche fuori dall'app.", true);
              showToast("Notifiche", "Notifiche attive.");
            } else {
              setNotificationsEnabled(false);
              showToast("Notifiche", "Notifiche non attivate. Le vedrai comunque qui nell'app.");
            }
            render(true);
          }
        }
      }
      else if (action === "test-notification") {
        const sent = await sendDeviceNotification("Classe 1B", "Prova riuscita: le notifiche funzionano.", true);
        showToast("Notifiche", sent ? "Notifica di prova mandata." : "Non sono riuscito a mandarla: controlla il permesso del telefono.");
      }
    } catch (e) { /* messaggio già mostrato */ }
    finally {
      busyClickKeys.delete(busyKey);
      if (btn.isConnected) btn.disabled = false;
    }
  });

  const rememberField = (event) => {
    const el = event.target;
    if (!el || !el.closest) return;
    const form = el.closest("[data-form]");
    if (!form || !el.name || el.type === "file" || isPasswordField(el)) return;
    clearedFormKeys.delete(formKeyOf(form));
    formDrafts.set(fieldKeyOf(form, el), {
      key: fieldKeyOf(form, el), form: form.dataset.form,
      formId: form.dataset.id || "", name: el.name,
      value: el.value, checked: !!el.checked, type: el.type || ""
    });
  };
  document.addEventListener("input", (event) => {
    rememberField(event);
    if (event.target && event.target.id === "people-search") {
      peopleFilter = event.target.value;
      render();
    }
  });

  document.addEventListener("change", async (event) => {
    rememberField(event);
    const el = event.target;
    if (el.dataset && el.dataset.change === "history-filter") {
      historyFilter = el.value;
      render();
    }
  });

  // Apertura/chiusura delle sezioni: ricordata subito, cosi' un render
  // da snapshot non chiude mai il form che si sta usando.
  document.addEventListener("toggle", (event) => {
    const el = event.target;
    if (!el || el.tagName !== "DETAILS") return;
    const all = Array.from(document.querySelectorAll("details"));
    detailsOpenState.set(detailsKeyOf(el, all.indexOf(el)), !!el.open);
  }, true);

  document.addEventListener("submit", async (event) => {
    const form = event.target.closest("[data-form]");
    if (!form) return;
    event.preventDefault();
    if (form.dataset.submitting === "1") return;
    form.dataset.submitting = "1";
    const submitButtons = Array.from(form.querySelectorAll('button[type="submit"], input[type="submit"]'));
    submitButtons.forEach((b) => { b.disabled = true; });
    Sound.ensure();
    const data = new FormData(form);
    hidePasswordFields(form);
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
        if (pendingPhotoPromise) {
          showToast("Foto", "Aspetta, sto preparando la foto...");
          try { await pendingPhotoPromise; }
          catch (e) {
            if (!pendingPhoto) throw new Error("La foto scelta non va: scegline un'altra in JPG o PNG, oppure registrati senza foto.");
          }
        }
        await store.register({
          firstName: data.get("firstName"), lastName: data.get("lastName"),
          password: data.get("password"), role: data.get("role"), photo: pendingPhoto
        });
        pendingPhoto = "";
        pendingPhotoStatus = "";
        currentView = "home";
        render();
        Sound.success();
      } else if (kind === "create-rule") {
        await run(() => store.createRule(data.get("title"), parseInt(data.get("points"), 10)),
          "Regola aggiunta al regolamento di tutti.");
        clearFormDraft("create-rule", "", "create-rule");
        render();
      } else if (kind === "update-rule") {
        await run(() => store.updateRule(form.dataset.id, data.get("title"),
          parseInt(data.get("points"), 10)),
          "Regola modificata per le azioni future.");
        clearFormDraft("update-rule", form.dataset.id, "edit-rule-" + form.dataset.id);
        render();
      } else if (kind === "create-announcement") {
        await run(() => store.createAnnouncement(data.get("text")),
          "Comunicazione pubblicata per gli studenti.");
        clearFormDraft("create-announcement", "", "create-announcement");
        render();
      } else if (kind === "update-announcement") {
        await run(() => store.updateAnnouncement(form.dataset.id, data.get("text")),
          "Comunicazione modificata.");
        clearFormDraft("update-announcement", form.dataset.id,
          "edit-announcement-" + form.dataset.id);
        render();
      } else if (kind === "update-action") {
        await run(() => store.updateAction(form.dataset.id, data.get("ruleId"), data.get("note")),
          "Azione modificata.");
        clearFormDraft("update-action", form.dataset.id, "edit-action-" + form.dataset.id);
        if (currentView === "modifica-azione") currentView = actionEditReturnView;
        render();
      } else if (kind === "report-action") {
        const target = userById(data.get("targetId"));
        const direct = canDirectAddAction(S.me, target);
        const selfReport = !!(target && S.me && target.id === S.me.id);
        await run(() => store.reportAction(data.get("targetId"), data.get("ruleId"), data.get("note")),
          direct ? "Azione aggiunta subito."
            : selfReport ? "Azione inviata: deve approvarla l'altro rappresentante."
            : "Azione inviata: un rappresentante deve approvarla.");
        clearFormDraft("report-action", "", "");
        currentView = "persone";
        render();
      } else if (kind === "send-group-message") {
        await run(() => store.sendGroupMessage(form.dataset.id, data.get("text")), "Messaggio inviato.");
        clearFormDraft("send-group-message", form.dataset.id, "");
        form.reset();
        Sound.success();
        render();
      } else if (kind === "create-request") {
        await run(() => store.createRequest(data.get("type"), data.get("text")),
          "Richiesta inviata ai rappresentanti di classe.");
        clearFormDraft("create-request", "", "");
        render();
      } else if (kind === "reply-request") {
        await run(() => store.replyToRequest(form.dataset.id, data.get("reply")),
          "Risposta inviata.");
        clearFormDraft("reply-request", form.dataset.id, "");
        render();
      } else if (kind === "create-group") {
        await run(() => store.createGroup(data.get("name")), "Gruppo creato. Ora assegna le persone.");
        clearFormDraft("create-group", "", "create-group");
        render();
      } else if (kind === "rename-group") {
        await run(() => store.updateGroup(form.dataset.id, { name: data.get("name") }), "Nome del gruppo cambiato.");
        clearFormDraft("rename-group", form.dataset.id, "");
        render();
      } else if (kind === "manage-group") {
        const memberIds = data.getAll("member");
        await run(() => store.updateGroup(form.dataset.id, {
          name: data.get("name"), memberIds, leaderId: data.get("leaderId") || ""
        }), "Gruppo salvato.");
        clearFormDraft("manage-group", form.dataset.id, "manage-group-" + form.dataset.id);
        render();
      } else if (kind === "change-password") {
        validateNewPassword(data.get("newPassword"), data.get("newPassword2"));
        await run(() => store.changePassword(data.get("newPassword")),
          PASSWORD_CHANGED_MESSAGE);
        clearFormDraft("change-password", "", "");
        form.reset();
        hidePasswordFields(form);
        render();
      }
    } catch (e) {
      if (kind === "login" || kind === "register") {
        authError = friendlyError(e);
        render();
      } else {
        showToast("Attenzione", friendlyError(e));
      }
      Sound.error();
    } finally {
      delete form.dataset.submitting;
      submitButtons.forEach((b) => { if (b.isConnected) b.disabled = false; });
    }
  });
}

/* ---------------- Avvio ---------------- */
function registerServiceWorker() {
  try {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    if (window.location.protocol !== "https:") return;
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
    });
  } catch (e) {}
}
async function checkAppVersion() {
  try {
    if (typeof fetch === "undefined") return;
    const response = await fetch("version.json?t=" + Date.now(), { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    const latest = Number(data && data.version) || APP_VERSION;
    if (latest !== latestAppVersion) {
      latestAppVersion = latest;
      if (S && canSeeAppDownloads(S.me) && isNewerAppVersion(latest) &&
          updateNoticeShownFor !== latest) {
        updateNoticeShownFor = latest;
        showToast("App", "Nuova versione da aggiornare: apri Altro, poi App.");
      }
      if (S && S.me) render();
    }
  } catch (e) {}
}
function initApp() {
  installZoomLock();
  registerServiceWorker();
  try { Sound.enabled = localStorage.getItem(SOUND_KEY) !== "0"; } catch (e) {}
  const config = (typeof window !== "undefined" && window.APP_CONFIG && window.APP_CONFIG.firebaseConfig) || {};
  const configReady = !!(config.apiKey && config.projectId);
  const firebaseReady = !!(configReady &&
    typeof firebase !== "undefined" && firebase.initializeApp);
  if (configReady && !firebaseReady) {
    document.getElementById("app").innerHTML =
      '<section class="card center-card center"><h1>Connessione non riuscita</h1>' +
      '<p class="muted">Non riesco a caricare l\'app. Controlla internet e riprova.</p>' +
      '<div class="actions-row" style="justify-content:center">' +
      '<button type="button" onclick="location.reload()">Riprova</button></div></section>';
    return;
  }
  store = firebaseReady ? new FirebaseStore(config) : new LocalStore(window.localStorage);
  bindEvents();
  store.onState((state) => {
    S = state;
    checkNewNotifications();
    render();
  });
  checkAppVersion();
  setInterval(checkAppVersion, 300000);
  setInterval(() => { if (store && S && S.me) store.heartbeat(); }, 20000);
  setInterval(() => {
    if (S && S.me && S.me.status === "approved" && currentView === "persone") render();
  }, 30000);
  window.addEventListener("focus", () => {
    // Se la cartella foto viene chiusa senza scegliere, il change non
    // arriva: dopo un attimo sblocca i render rimandati.
    setTimeout(() => {
      if (photoPickerOpen && !photoProcessing) {
        photoPickerOpen = false;
        flushQueuedPhotoRender();
      }
    }, 800);
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && store && S && S.me) { store.heartbeat(); checkAppVersion(); }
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
    isRepUser, canDeleteAccount, canCleanupOwnPendingRegistration,
    ACCOUNT_DELETE_ONLY_ADMIN_MESSAGE, installZoomLock, isInteractiveZoomTarget,
    canSilenceUser, canRenameUser,
    canManageClassContent, canDeleteAction, actionDeletedNotification,
    ANNOUNCEMENT_TEXT_MAX, cleanAnnouncementText, canSeeAnnouncements,
    canWriteAnnouncements, sortAnnouncements, announcementNotificationText,
    canSeeOnlineStatus, comparePeopleBySurname, sortPeopleForViewer,
    presenceLastSeen, isUserOnline,
    APP_VERSION, canDirectAddAction, actionInitialStatus, canModifyAction,
    canSeeAppDownloads, isNewerAppVersion,
    GROUP_MESSAGE_MAX, isGroupMember, canSeeGroupChat, cleanGroupMessageText,
    visibleGroupMessages,
    captureFormState, restoreFormState, clearFormDraft, formDrafts, detailsOpenState,
    friendlyError, registrationError, validateNewPassword, isPasswordField,
    passwordFieldHtml, togglePasswordVisibility, hidePasswordFields,
    PASSWORD_MIN_LENGTH, PASSWORD_CHANGED_MESSAGE, RECENT_LOGIN_PASSWORD_MESSAGE,
    notificationRelevant, operationError, showToast, hideToast,
    localDayKey, sameLocalDay, fmtTime, canDecideAction, duplicateActionKey,
    groupPendingActions, approvedSameDayAction, hasPendingIdenticalReport,
    dedupeActionsById, PENDING_REPORT_MESSAGE,
    REQUEST_TYPES, REQUEST_STATUSES, REQUEST_TEXT_MAX,
    cleanRequestText, validateRequestInput, sortRequests,
    visibleRequestsFor, pendingRequestCount,
    tutorialKey, tutorialSeenFor, markTutorialSeenFor, tutorialSlidesFor,
    openTutorial, closeTutorial, syncTutorialWithState,
    isIOSDevice, isIOSSafari, isStandaloneDisplay, shouldShowIOSInstall,
    processPhotoFile, looksLikePhotoFile, isHeicPhoto, photoFileExtension, PHOTO_MAX_CHARS,
    isValidPhotoDataUrl, encodePhotoCanvas, savePhotoWithRetry, photoDecodeAttempts,
    LocalStore, FirebaseStore, emptyDemoData, ADMIN_SLUG, DEFAULT_RULES
  };
}
