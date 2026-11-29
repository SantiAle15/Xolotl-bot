/**
 * extras.js — Guarda el PIZARRÓN (collage) y el HORARIO escolar.
 *
 * Igual que lo demás: primero en este navegador (al instante, sin red) y,
 * si hay sesión, también en Firebase:
 *     users/{uid}/collage   y   users/{uid}/horario
 * Son ramas aparte: el ESP32 no las lee y las transacciones de sync.js
 * las conservan tal cual.
 */

import * as api from "./api.js";
import * as storage from "./storage.js";
import * as sync from "./sync.js";
import { loadCollage, getCollageData, setCollageSyncHandler } from "./collage.js";
import { loadSchedule, getScheduleData, setScheduleSyncHandler } from "./schedule.js";

const SAVE_DEBOUNCE_MS = 900;
const EMPTY_COLLAGE = { elements: [], view: { x: 0, y: 0, scale: 1 } };

const parts = {
  collage: { get: getCollageData, load: (v) => loadCollage(v || EMPTY_COLLAGE), timer: null, dirty: false, server: undefined },
  horario: { get: getScheduleData, load: (v) => loadSchedule(Array.isArray(v) ? v : []), timer: null, dirty: false, server: undefined },
};

let uid = null;           // cuenta activa (null = sin cuenta)
let firstRoot = true;     // primer dato del servidor en esta sesión

const localKey = (who) => `extras:${who || storage.LOCAL}`;
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function readLocal(who) {
  try { return JSON.parse(localStorage.getItem("gebebot:" + localKey(who))) || {}; }
  catch { return {}; }
}

function writeLocal() {
  const data = { collage: parts.collage.get(), horario: parts.horario.get() };
  try { localStorage.setItem("gebebot:" + localKey(uid), JSON.stringify(data)); }
  catch (e) { console.warn("[extras] No cupo en el navegador (¿imágenes muy grandes?)", e); }
}

function loadFromLocal() {
  const data = readLocal(uid);
  parts.collage.load(data.collage);
  parts.horario.load(data.horario);
}

// ── Subida ──────────────────────────────────────────────────
async function upload(name) {
  const p = parts[name];
  clearTimeout(p.timer);
  if (!uid || !api.isLoaded()) return;
  const who = uid;
  const value = JSON.parse(JSON.stringify(p.get() ?? null));
  try {
    await api.saveBranch(who, name, value);
    if (who !== uid) return;
    p.server = value;
    if (same(value, p.get())) p.dirty = false;
  } catch (e) {
    console.warn(`[extras] No se pudo subir ${name}; se reintenta`, e);
    p.timer = setTimeout(() => upload(name), 15000);
  }
}

function changed(name) {
  const p = parts[name];
  p.dirty = true;
  writeLocal();
  clearTimeout(p.timer);
  p.timer = setTimeout(() => upload(name), SAVE_DEBOUNCE_MS);
}

// ── Lo que llega del servidor ───────────────────────────────
function onRoot(root) {
  for (const name of Object.keys(parts)) {
    const p = parts[name];
    const remote = root?.[name] ?? null;
    if (firstRoot) {
      // Al entrar: manda el servidor si tiene algo; si no, se sube lo de aquí
      p.server = remote;
      if (remote !== null) { p.dirty = false; p.load(remote); }
      else if (!same(p.get(), name === "collage" ? EMPTY_COLLAGE : [])) upload(name);
      continue;
    }
    if (same(remote, p.server)) continue;   // no cambió (o es nuestro eco)
    p.server = remote;
    // Otro dispositivo lo cambió: se aplica si aquí no hay cambios sin subir
    if (!p.dirty && !same(remote, p.get())) p.load(remote);
  }
  if (firstRoot) writeLocal();
  firstRoot = false;
}

function onStatus(s) {
  // Mientras Firebase arranca aún no se sabe la cuenta: se sigue con la última
  if (!s.user && s.mode !== "local") return;
  const next = s.user?.uid || null;
  if (next === uid) return;
  Object.values(parts).forEach((p) => { clearTimeout(p.timer); p.dirty = false; p.server = undefined; });
  uid = next;
  firstRoot = true;
  loadFromLocal();
}

export function initExtras() {
  setCollageSyncHandler(() => changed("collage"));
  setScheduleSyncHandler(() => changed("horario"));
  uid = storage.getLastUid() === storage.LOCAL ? null : storage.getLastUid();
  loadFromLocal();
  sync.onRoot(onRoot);
  sync.onStatus(onStatus);
}
