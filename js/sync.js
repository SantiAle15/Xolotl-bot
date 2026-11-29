/**
 * sync.js — Sincronización en segundo plano con Firebase.
 *
 * La app NUNCA espera a este módulo. Arranca con lo que hay en
 * localStorage; esto corre después y, si algo falla, la app sigue en
 * modo local y se reintenta sola.
 *
 *   start()  → carga Firebase → ¿hay sesión?
 *                 no → modo local
 *                 sí → bucket de esa cuenta → (oferta de subir lo local)
 *                      → copia de seguridad → transacción → tiempo real
 */

import * as api from "./api.js";
import * as state from "./state.js";
import * as storage from "./storage.js";
import { mergeAll, sameManaged } from "./merge.js";

const UPLOAD_DEBOUNCE_MS = 800;
const RETRY_MS = [5000, 15000, 30000, 60000];
const MAX_FOLLOWUPS = 3;   // freno por si una fusión nunca "cuadra"

let user = null;            // { uid, username }
let loadFailed = false;
let connected = false;
let inFlight = false;
let again = false;
let followups = 0;
let uploadTimer = null;
let retryTimer = null;
let retryIdx = 0;
let sessionSeq = 0;
let sessionReady = false;   // no se escribe nada hasta tener la copia de seguridad
let lastError = "";
let unsubs = [];
let unsubAuth = null;

const statusListeners = new Set();
const petListeners = new Set();
const deviceListeners = new Set();
const rootListeners = new Set();
let askImport = null;

// ── Estado público ──────────────────────────────────────────

/**
 * mode: "connecting" | "local" | "offline" | "syncing" | "online"
 */
export function getStatus() {
  let mode;
  if (!api.isLoaded()) mode = loadFailed ? "offline" : "connecting";
  else if (!user) mode = "local";
  else if (!connected) mode = "offline";
  else if (inFlight) mode = "syncing";
  else mode = "online";
  return { mode, user, lastSync: state.getLastSync(), error: lastError, pending: state.hasPending() };
}

function notify() {
  const s = getStatus();
  statusListeners.forEach((fn) => fn(s));
}

export function onStatus(fn) { statusListeners.add(fn); fn(getStatus()); return () => statusListeners.delete(fn); }
export function onPet(fn) { petListeners.add(fn); return () => petListeners.delete(fn); }
export function onDevice(fn) { deviceListeners.add(fn); return () => deviceListeners.delete(fn); }
/** Todo users/{uid} cada vez que cambia (para ramas que no maneja este módulo). */
export function onRoot(fn) { rootListeners.add(fn); return () => rootListeners.delete(fn); }

/** app.js registra aquí el diálogo «¿subir tus datos locales?». */
export function setImportPrompt(fn) { askImport = fn; }

// ── Arranque ────────────────────────────────────────────────

export function start() {
  window.addEventListener("online", () => { retryIdx = 0; boot(); });
  boot();
}

async function boot() {
  clearTimeout(retryTimer);
  if (api.isLoaded()) { if (user) scheduleUpload(0); return; }
  loadFailed = false;
  notify();
  try {
    await api.load();
  } catch (e) {
    loadFailed = true;
    lastError = e.message || "No se pudo cargar Firebase";
    notify();
    scheduleRetry();
    return;
  }
  lastError = "";
  retryIdx = 0;
  if (!unsubAuth) unsubAuth = api.onUserChange(handleUser);
  notify();
}

function scheduleRetry() {
  clearTimeout(retryTimer);
  const ms = RETRY_MS[Math.min(retryIdx++, RETRY_MS.length - 1)];
  retryTimer = setTimeout(boot, ms);
}

// ── Sesión ──────────────────────────────────────────────────

async function handleUser(fbUser) {
  const seq = ++sessionSeq;
  sessionReady = false;
  stopListeners();

  if (!fbUser) {
    user = null;
    state.switchBucket(storage.LOCAL);
    notify();
    return;
  }

  user = { uid: fbUser.uid, username: api.usernameOf(fbUser) };
  state.switchBucket(user.uid);
  state.setUsername(user.username);
  notify();

  // Los listeners van primero: `.info/connected` decide si se ve "sin conexión"
  startListeners();

  await offerImport(user.uid);
  if (seq !== sessionSeq) return;

  await backupOnce(user.uid);
  if (seq !== sessionSeq) return;

  sessionReady = true;
  await upload();
}

/** Usaste la app sin cuenta y ahora entras: se pregunta, nunca se sube solo. */
async function offerImport(uid) {
  const local = state.readLocalBucket();
  const ids = [...(local?.tasks || []), ...(local?.habits || []), ...(local?.reminders || [])]
    .map((i) => i.id).filter(Boolean);
  if (!ids.length || !askImport) return;

  const decided = new Set(storage.getImportDecided(uid));
  if (ids.every((id) => decided.has(id))) return;

  const answer = await askImport(ids.length);
  if (answer === "upload") state.importFromLocalBucket();
  else if (answer === "clean") storage.setImportDecided(uid, ids);
  // cerrar sin elegir: no se decide nada, se volverá a preguntar
}

/** Copia del servidor ANTES de la primera fusión de esta cuenta en este navegador. */
async function backupOnce(uid) {
  if (storage.hasBackup(uid)) return;
  try {
    const root = await api.getRoot(uid);
    storage.saveBackup(uid, root);
  } catch (e) {
    console.warn("[sync] No se pudo hacer la copia de seguridad", e);
  }
}

// ── Tiempo real ─────────────────────────────────────────────

function startListeners() {
  if (!user) return;
  const uid = user.uid;

  unsubs.push(api.subscribeConnected((ok) => {
    const was = connected;
    connected = ok;
    notify();
    if (ok && !was && state.hasPending()) scheduleUpload(0);
  }));

  unsubs.push(api.subscribeRoot(uid, (root, err) => {
    if (err) { lastError = err.message; notify(); return; }
    rootListeners.forEach((fn) => { try { fn(root); } catch (e) { console.warn("[sync] onRoot", e); } });
    if (inFlight) { again = true; return; }   // se fusiona al terminar la subida
    const needsUpload = state.applyServer(root, 0);
    state.setLastSync(new Date().toISOString());
    notify();
    if (needsUpload) scheduleUpload(UPLOAD_DEBOUNCE_MS);
  }));

  unsubs.push(api.subscribeStatus(uid, (pet, err) => {
    if (err || !pet) return;
    state.setPet(pet);
    petListeners.forEach((fn) => fn(pet));
  }));

  unsubs.push(api.subscribeDeviceOnline(uid, (online) => {
    deviceListeners.forEach((fn) => fn(online));
  }));
}

function stopListeners() {
  unsubs.forEach((u) => { try { u(); } catch { /* noop */ } });
  unsubs = [];
  connected = false;
}

// ── Subida ──────────────────────────────────────────────────

/** Lo llaman tasks.js y physics.js tras cada cambio. Guarda local ya; sube después. */
export function requestSync() {
  state.saveLocal();
  followups = 0;
  if (user && api.isLoaded()) scheduleUpload(UPLOAD_DEBOUNCE_MS);
}

export async function syncNow() {
  followups = 0;
  if (!api.isLoaded()) return boot();
  if (user) return upload();
}

function scheduleUpload(ms) {
  clearTimeout(uploadTimer);
  uploadTimer = setTimeout(upload, ms);
}

async function upload() {
  clearTimeout(uploadTimer);
  if (!user || !api.isLoaded() || !sessionReady) return;
  if (inFlight) { again = true; return; }

  inFlight = true;
  notify();
  const uid = user.uid;
  const snap = state.snapshot();
  const consumed = snap.pending.length;

  try {
    const result = await api.transactRoot(uid, (current) => {
      const merged = mergeAll(current, snap);
      // Nada que cambiar → abortar (no escribe). Con `current` null no se
      // aborta: puede ser caché vacía, y Firebase la corrige y repite.
      if (current && sameManaged(merged, current)) return undefined;
      return JSON.parse(JSON.stringify({ ...(current || {}), ...merged }));
    });

    if (!user || user.uid !== uid) return;   // cambió la sesión en medio
    const needsMore = state.applyServer(result.snapshot.val(), consumed);
    state.setLastSync(new Date().toISOString());
    lastError = "";
    uploadRetryIdx = 0;
    if (needsMore || again) {
      again = false;
      if (followups++ < MAX_FOLLOWUPS) scheduleUpload(UPLOAD_DEBOUNCE_MS);
      else console.warn("[sync] La fusión sigue sin cuadrar; se reintentará con el próximo cambio.");
    } else {
      followups = 0;
    }
  } catch (e) {
    lastError = e.message || "Error al sincronizar";
    console.warn("[sync]", e);
    scheduleUploadRetry();
  } finally {
    inFlight = false;
    notify();
  }
}

let uploadRetryIdx = 0;
function scheduleUploadRetry() {
  const ms = RETRY_MS[Math.min(uploadRetryIdx++, RETRY_MS.length - 1)];
  scheduleUpload(ms);
}
