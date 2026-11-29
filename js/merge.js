/**
 * merge.js — Fusión local ↔ servidor. Funciones puras, sin DOM ni red.
 *
 * REGLAS
 *  - Elementos (tareas, hábitos, recordatorios): por id. Gana el updatedAt
 *    más reciente. Si a cualquiera de los dos le falta la fecha, gana el
 *    servidor. Si las fechas son iguales gana lo local (es la misma versión;
 *    lo local solo puede diferir en la posición tras un empujón).
 *  - Completado: la verdad es users/{uid}/completados/{id}/{YYYY-MM-DD}.
 *    Es solo-agregar, así que dos escritores nunca chocan. El `completed`
 *    de cada tarea y el `completedDates` de cada hábito son COPIAS
 *    DERIVADAS que se recalculan aquí y se escriben de vuelta para que el
 *    ESP32 las lea.
 *  - Borrados: users/{uid}/eliminados/{id} = epoch. Un borrado gana si es
 *    posterior a la última edición del elemento. Las listas que lee el
 *    ESP32 nunca contienen elementos borrados.
 *  - Compatibilidad con el firmware actual (antes de actualizarlo):
 *      tarea con completed:true y sin entrada en completados → se importa
 *      hábito con completedToday:true → se importa como completado hoy
 */

const ELIMINADOS_TTL_MS = 60 * 24 * 60 * 60 * 1000; // 60 días

// ── Utilidades ──────────────────────────────────────────────

export function localISODate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseLocalDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** ISO → ms. Compara por valor, no por texto ("…00Z" vs "…00.000Z"). */
export function isoToMs(iso) {
  if (!iso) return null;
  const n = Date.parse(iso);
  return Number.isFinite(n) ? n : null;
}

/** Epoch en segundos (ESP32) o milisegundos (web) → ms. */
function epochToMs(v) {
  if (typeof v === "number") return v < 1e12 ? v * 1000 : v;
  return isoToMs(v) ?? 0;
}

/** Firebase devuelve arrays como array u objeto {0:…,1:…} si hay huecos. */
export function toList(v) {
  if (!v) return [];
  const arr = Array.isArray(v) ? v : Object.values(v);
  return arr.filter((x) => x && typeof x === "object");
}

function hasKeys(obj) {
  return !!obj && typeof obj === "object" && Object.keys(obj).length > 0;
}

function clone(v) {
  return v == null ? v : JSON.parse(JSON.stringify(v));
}

// ── Completados ─────────────────────────────────────────────

function cloneCompletados(v) {
  const out = {};
  if (!v || typeof v !== "object") return out;
  for (const [id, dates] of Object.entries(v)) {
    if (hasKeys(dates)) out[id] = { ...dates };
  }
  return out;
}

/** Aplica las operaciones locales pendientes sobre un mapa de completados. */
export function applyPending(completados, pending) {
  for (const op of pending || []) {
    if (!op || !op.id || !op.date) continue;
    if (op.op === "add") {
      (completados[op.id] ||= {})[op.date] = op.at || Date.now();
    } else if (op.op === "remove") {
      if (completados[op.id]) {
        delete completados[op.id][op.date];
        if (!hasKeys(completados[op.id])) delete completados[op.id];
      }
    }
  }
  return completados;
}

/** Firmware viejo: escribe el campo dentro del item en vez de en completados. */
function importLegacy(completados, serverTasks, serverHabits, today, now) {
  for (const t of serverTasks) {
    if (t.id && t.completed === true && !hasKeys(completados[t.id])) {
      // La versión de agosto guardaba cuándo se completó: se respeta ese día
      const when = t.completedAt && !isNaN(Date.parse(t.completedAt))
        ? localISODate(new Date(t.completedAt)) : today;
      completados[t.id] = { [when]: now };
    }
  }
  for (const h of serverHabits) {
    if (!h.id) continue;
    // Historial de la versión de agosto (completedDates) que aún no está en
    // completados: se importa una vez. Si ya hay llaves, completados manda.
    if (!hasKeys(completados[h.id]) && Array.isArray(h.completedDates)) {
      for (const d of h.completedDates) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(d)) (completados[h.id] ||= {})[d] = now;
      }
    }
    if (h.completedToday === true) {
      (completados[h.id] ||= {})[today] ??= now;
    }
  }
}

function computeStreak(dateSet, today) {
  let d = parseLocalDate(today);
  if (!dateSet.has(today)) d.setDate(d.getDate() - 1);
  let n = 0;
  while (dateSet.has(localISODate(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/** Recalcula las copias derivadas a partir de completados. */
export function deriveCompletion(tasks, habits, completados, today) {
  for (const t of tasks) {
    t.completed = hasKeys(completados[t.id]);
  }
  for (const h of habits) {
    const dates = Object.keys(completados[h.id] || {}).sort();
    const set = new Set(dates);
    h.completedDates = dates;
    h.streak = computeStreak(set, today);
    h.completed = set.has(today);   // lo que lee el ESP32: ¿hecho hoy?
    delete h.completedToday;        // campo del firmware viejo, ya consumido
  }
}

// ── Elementos ───────────────────────────────────────────────

function choose(serverItem, localItem) {
  const s = isoToMs(serverItem.updatedAt);
  const l = isoToMs(localItem.updatedAt);
  if (s === null || l === null) return serverItem;   // sin fecha → servidor
  return l >= s ? localItem : serverItem;
}

function isDeleted(item, eliminados) {
  const d = eliminados[item.id];
  if (d == null) return false;
  const u = isoToMs(item.updatedAt);
  return u === null || epochToMs(d) >= u;
}

function mergeList(serverItems, localItems, eliminados) {
  const localById = new Map(localItems.filter((i) => i.id).map((i) => [i.id, i]));
  const seen = new Set();
  const out = [];

  // Orden del servidor primero (el firmware viejo escribe por índice)
  for (const s of serverItems) {
    if (!s.id) { out.push(s); continue; }
    seen.add(s.id);
    const l = localById.get(s.id);
    const pick = l ? choose(s, l) : s;
    if (!isDeleted(pick, eliminados)) out.push(pick);
  }
  for (const l of localItems) {
    if (!l.id || seen.has(l.id)) continue;
    if (!isDeleted(l, eliminados)) out.push(l);
  }
  return out;
}

function mergeEliminados(a, b, now) {
  const out = {};
  for (const src of [a, b]) {
    for (const [id, v] of Object.entries(src || {})) {
      const ms = epochToMs(v);
      if (now - ms > ELIMINADOS_TTL_MS) continue;
      if (!(id in out) || ms > out[id]) out[id] = ms;
    }
  }
  return out;
}

/**
 * server: users/{uid} tal como viene de Firebase (o null)
 * local:  { tasks, habits, reminders, eliminados, pending }
 * Devuelve las cinco ramas que la web administra, ya fusionadas.
 */
export function mergeAll(server, local, today = localISODate(), now = Date.now()) {
  server = server || {};
  const sTasks = toList(server.tareas);
  const sHabits = toList(server.habitos);
  const sReminders = toList(server.recordatorios);

  const eliminados = mergeEliminados(server.eliminados, local.eliminados, now);

  const completados = cloneCompletados(server.completados);
  importLegacy(completados, sTasks, sHabits, today, now);
  applyPending(completados, local.pending);

  const tareas = mergeList(sTasks, local.tasks || [], eliminados).map(clone);
  const habitos = mergeList(sHabits, local.habits || [], eliminados).map(clone);
  const recordatorios = mergeList(sReminders, local.reminders || [], eliminados).map(clone);

  // Un elemento borrado no conserva su historial de completado
  const alive = new Set([...tareas, ...habitos].map((i) => i.id));
  for (const id of Object.keys(completados)) {
    if (id in eliminados && !alive.has(id)) delete completados[id];
  }

  deriveCompletion(tareas, habitos, completados, today);

  return { tareas, habitos, recordatorios, completados, eliminados };
}

// ── Comparación ─────────────────────────────────────────────

/** Forma canónica: llaves ordenadas, sin null/undefined ni vacíos (como Firebase). */
function canon(v) {
  if (v === null || v === undefined) return undefined;
  if (typeof v === "number" && !Number.isFinite(v)) return undefined;
  if (Array.isArray(v)) {
    const arr = v.map(canon).filter((x) => x !== undefined);
    return arr.length ? arr : undefined;
  }
  if (typeof v === "object") {
    const out = {};
    for (const k of Object.keys(v).sort()) {
      const c = canon(v[k]);
      if (c !== undefined) out[k] = c;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return v;
}

const MANAGED = ["tareas", "habitos", "recordatorios", "completados", "eliminados"];

export function managedPart(root) {
  const out = {};
  for (const k of MANAGED) {
    let v = root ? root[k] : undefined;
    if (k === "tareas" || k === "habitos" || k === "recordatorios") v = toList(v);
    out[k] = v;
  }
  return out;
}

export function sameManaged(a, b) {
  return JSON.stringify(canon(managedPart(a)) ?? null) ===
         JSON.stringify(canon(managedPart(b)) ?? null);
}
