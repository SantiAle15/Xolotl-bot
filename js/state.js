/**
 * state.js — Estado en memoria + persistencia en localStorage.
 *
 * Local-first: todo cambio se guarda al instante en el bucket de la
 * cuenta activa (ver storage.js). La sincronización con Firebase vive en
 * sync.js y usa merge.js; este módulo nunca habla con la red.
 *
 * Completado: `completados` ({id: {YYYY-MM-DD: epoch}}) es la verdad.
 * `task.completed`, `habit.completedDates` y `habit.streak` se derivan.
 * Los cambios de completado que aún no subieron viven en `pending`.
 */

import * as storage from "./storage.js";
import { localISODate, deriveCompletion, mergeAll, applyPending, sameManaged } from "./merge.js";

let bucketId = storage.LOCAL;
let username = "";
let tasks = [];
let habits = [];
let reminders = [];
let completados = {};
let eliminados = {};
let pending = [];
let pet = null;
let lastSync = null;
let listeners = new Set();

const nowISO = () => new Date().toISOString();

export function todayISO() { return localISODate(); }

// ═══ LECTURA ═══
export function getBucketId() { return bucketId; }
export function getUsername() { return username; }
export function setUsername(name) { username = String(name || "").trim(); saveLocal(); }
export function getTasks() { return [...tasks]; }
export function getHabits() { return [...habits]; }
export function getReminders() { return [...reminders]; }
export function getPet() { return pet; }
export function getLastSync() { return lastSync; }
export function hasPending() { return pending.length > 0; }
export function itemCount() { return tasks.length + habits.length + reminders.length; }

// ═══ GENERADORES DE ESTILO ALEATORIO ═══
function generateRandomColorHSL(type) {
  let hue, saturation, lightness;
  if (type === 'task') {
    hue = Math.floor(Math.random() * 41) + 100;
    saturation = Math.floor(Math.random() * 30) + 60;
    lightness = Math.floor(Math.random() * 20) + 40;
  } else if (type === 'habit') {
    hue = Math.floor(Math.random() * 21) + 40;
    saturation = Math.floor(Math.random() * 30) + 70;
    lightness = Math.floor(Math.random() * 15) + 50;
  } else if (type === 'reminder') {
    hue = Math.floor(Math.random() * 31) + 200;
    saturation = Math.floor(Math.random() * 30) + 60;
    lightness = Math.floor(Math.random() * 20) + 45;
  } else {
    hue = Math.floor(Math.random() * 360);
    saturation = 70;
    lightness = 50;
  }
  return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}

function generateRandomFold() { return 0; }  // dobleces desactivados (se veían artificiales)
function generateRandomWrinkles() {
  // 0 = sin arrugas (poco común); 1..6 = tipos de arruga
  return Math.random() < 0.15 ? 0 : (Math.floor(Math.random() * 6) + 1);
}
function generateRandomPosition() {
  return {
    x: Math.floor(Math.random() * 60) + 10,
    y: Math.floor(Math.random() * 50) + 25
  };
}
function generateRandomRotation() { return Math.floor(Math.random() * 17) - 8; }

// ═══ NORMALIZADORES ═══
// `...x` primero: se conservan campos desconocidos (los escriba quien los escriba).
function looks(x, type) {
  return {
    colorHSL: x.colorHSL || generateRandomColorHSL(type),
    foldType: x.foldType !== undefined ? x.foldType : generateRandomFold(),
    wrinklePattern: x.wrinklePattern !== undefined ? x.wrinklePattern : generateRandomWrinkles(),
    positionX: x.positionX !== undefined ? x.positionX : generateRandomPosition().x,
    positionY: x.positionY !== undefined ? x.positionY : generateRandomPosition().y,
    rotation: x.rotation !== undefined ? x.rotation : generateRandomRotation(),
  };
}

function normalizeTask(t) {
  const out = {
    ...t,
    id: t.id || crypto.randomUUID(),
    title: String(t.title || "").trim(),
    description: String(t.description || ""),
    date: t.date || todayISO(),
    timeStart: t.timeStart || "",
    timeEnd: t.timeEnd || "",
    category: t.category || "personal",
    recurrence: t.recurrence || "none",
    completed: Boolean(t.completed),
    isNew: Boolean(t.isNew),
    createdAt: t.createdAt || nowISO(),
    ...looks(t, "task"),
  };
  if (!out.updatedAt) delete out.updatedAt;
  return out;
}

function normalizeHabit(h) {
  const out = {
    ...h,
    id: h.id || crypto.randomUUID(),
    title: String(h.title || "").trim(),
    description: String(h.description || ""),
    startDate: h.startDate || todayISO(),
    timeStart: h.timeStart || "",
    timeEnd: h.timeEnd || "",
    category: h.category || "personal",
    recurrence: h.recurrence || "daily",
    completedDates: Array.isArray(h.completedDates) ? h.completedDates : [],
    streak: Number(h.streak) || 0,
    isNew: Boolean(h.isNew),
    createdAt: h.createdAt || nowISO(),
    ...looks(h, "habit"),
  };
  if (!out.updatedAt) delete out.updatedAt;
  return out;
}

function normalizeReminder(r) {
  const out = {
    ...r,
    id: r.id || crypto.randomUUID(),
    title: String(r.title || "").trim(),
    description: String(r.description || ""),
    expiryDate: r.expiryDate || "",
    isNew: Boolean(r.isNew),
    createdAt: r.createdAt || nowISO(),
    ...looks(r, "reminder"),
  };
  if (!out.updatedAt) delete out.updatedAt;
  return out;
}

function rederive() {
  deriveCompletion(tasks, habits, completados, todayISO());
}

// ═══ LIMPIEZA AUTOMÁTICA ═══
// Tareas y recordatorios COMPLETADOS se borran solos a la semana, para que
// la vista "TODO" no se sature. Los hábitos no (su historial es su racha).
// Se borran como cualquier borrado (con lápida), así no reviven al sincronizar.
const DIAS_PARA_BORRAR = 7;

function purgeOldCompletedSilent() {
  const limite = new Date();
  limite.setDate(limite.getDate() - DIAS_PARA_BORRAR);
  const limiteISO = localISODate(limite);
  const limiteMs = limite.getTime();
  const viejos = [];
  for (const t of tasks) {
    if (!t.completed) continue;
    const dias = Object.keys(completados[t.id] || {}).sort();
    const ultimo = dias[dias.length - 1];
    if (ultimo && ultimo < limiteISO) viejos.push(t.id);
  }
  for (const r of reminders) {
    if (r.completed && r.completedAt && Date.parse(r.completedAt) < limiteMs) viejos.push(r.id);
  }
  if (!viejos.length) return 0;
  const set = new Set(viejos);
  tasks = tasks.filter((t) => !set.has(t.id));
  reminders = reminders.filter((r) => !set.has(r.id));
  viejos.forEach(markDeleted);
  return viejos.length;
}

/** Devuelve cuántos borró. Avisa a la vista si hubo cambios. */
export function purgeOldCompleted() {
  const n = purgeOldCompletedSilent();
  if (n) emit();
  return n;
}

// ═══ PERSISTENCIA LOCAL ═══
function bucketData() {
  return {
    v: 1,
    username,
    tasks, habits, reminders,
    completados, eliminados, pending,
    pet, lastSync,
  };
}

let saveQueued = false;
/** Guarda en el próximo microtask (agrupa ráfagas, p. ej. la física). */
export function saveLocal() {
  if (saveQueued) return;
  saveQueued = true;
  queueMicrotask(() => {
    saveQueued = false;
    storage.saveBucket(bucketId, bucketData());
  });
}

function setAll(data) {
  username = data?.username || "";
  tasks = (data?.tasks || []).map(normalizeTask);
  habits = (data?.habits || []).map(normalizeHabit);
  reminders = (data?.reminders || []).map(normalizeReminder);
  completados = data?.completados || {};
  eliminados = data?.eliminados || {};
  pending = Array.isArray(data?.pending) ? data.pending : [];
  pet = data?.pet || null;
  lastSync = data?.lastSync || null;
  rederive();
}

/** Arranque: lee el bucket de la última cuenta usada. Síncrono, sin red. */
export function loadInitial() {
  bucketId = storage.getLastUid();
  setAll(storage.loadBucket(bucketId));
  if (purgeOldCompletedSilent()) saveLocal();
}

/** Cambia de cuenta (entrar/salir). No borra nada: solo cambia de bucket. */
export function switchBucket(uid) {
  const next = uid || storage.LOCAL;
  if (next === bucketId) return false;
  storage.saveBucket(bucketId, bucketData());
  bucketId = next;
  storage.setLastUid(next);
  setAll(storage.loadBucket(next));
  emit();
  return true;
}

// ═══ PUENTE CON sync.js ═══
export function snapshot() {
  return JSON.parse(JSON.stringify({ tasks, habits, reminders, eliminados, pending }));
}

/**
 * Aplica lo que hay en el servidor sobre lo local.
 * consumedPending: cuántas operaciones de `pending` ya incluye `root`
 * (las de una transacción recién confirmada). Las demás se conservan.
 * Devuelve true si lo local tiene algo que el servidor aún no.
 */
export function applyServer(root, consumedPending = 0) {
  pending = pending.slice(consumedPending);
  const before = JSON.stringify([tasks, habits, reminders]);

  const merged = mergeAll(root, { tasks, habits, reminders, eliminados, pending });
  tasks = merged.tareas.map(normalizeTask);
  habits = merged.habitos.map(normalizeHabit);
  reminders = merged.recordatorios.map(normalizeReminder);
  eliminados = merged.eliminados;
  // completados locales = servidor + lo pendiente
  completados = merged.completados;
  rederive();
  purgeOldCompletedSilent();   // las lápidas se suben en la próxima sincronización

  if (JSON.stringify([tasks, habits, reminders]) !== before) emit();
  else saveLocal();

  const mine = { tareas: tasks, habitos: habits, recordatorios: reminders, completados, eliminados };
  return pending.length > 0 || !sameManaged(mine, root);
}

export function setPet(p) { pet = p || null; saveLocal(); }
export function setLastSync(iso) { lastSync = iso; saveLocal(); }

/** Contenido del bucket local, para ofrecer subirlo a una cuenta. */
export function readLocalBucket() {
  return storage.loadBucket(storage.LOCAL);
}

/** Sube a la cuenta activa los elementos del bucket local y lo vacía. */
export function importFromLocalBucket() {
  const data = readLocalBucket();
  if (!data) return 0;
  const stamp = nowISO();
  const known = new Set([...tasks, ...habits, ...reminders].map((i) => i.id));
  let n = 0;
  const take = (list, target, norm) => {
    for (const it of list || []) {
      if (known.has(it.id)) continue;
      target.push(norm({ ...it, updatedAt: it.updatedAt || stamp }));
      n++;
    }
  };
  take(data.tasks, tasks, normalizeTask);
  take(data.habits, habits, normalizeHabit);
  take(data.reminders, reminders, normalizeReminder);

  for (const [id, dates] of Object.entries(data.completados || {})) {
    for (const [date, at] of Object.entries(dates || {})) {
      pending.push({ op: "add", id, date, at });
    }
  }
  applyPending(completados, pending);
  rederive();
  storage.saveBucket(storage.LOCAL, { v: 1 });
  emit();
  return n;
}

// ═══ MUTACIONES ═══
function touch(patch) { return { ...patch, updatedAt: nowISO() }; }

export function addTask(taskData) { const t = normalizeTask(touch(taskData)); tasks.push(t); rederive(); emit(); return t; }
export function addHabit(habitData) { const h = normalizeHabit(touch(habitData)); habits.push(h); rederive(); emit(); return h; }
export function addReminder(reminderData) { const r = normalizeReminder(touch(reminderData)); reminders.push(r); emit(); return r; }

function updateIn(list, norm, id, patch) {
  const i = list.findIndex((x) => x.id === id);
  if (i === -1) return null;
  list[i] = norm(touch({ ...list[i], ...patch }));
  rederive();
  emit();
  return list[i];
}

export function updateTask(id, patch) { return updateIn(tasks, normalizeTask, id, patch); }
export function updateHabit(id, patch) { return updateIn(habits, normalizeHabit, id, patch); }
export function updateReminder(id, patch) { return updateIn(reminders, normalizeReminder, id, patch); }

function markDeleted(id) {
  eliminados[id] = Date.now();
  delete completados[id];
  pending = pending.filter((op) => op.id !== id);
}

export function removeTask(id) { tasks = tasks.filter((t) => t.id !== id); markDeleted(id); emit(); }
export function removeHabit(id) { habits = habits.filter((h) => h.id !== id); markDeleted(id); emit(); }
export function removeReminder(id) { reminders = reminders.filter((r) => r.id !== id); markDeleted(id); emit(); }

function addCompletion(id, date) {
  const op = { op: "add", id, date, at: Date.now() };
  pending.push(op);
  applyPending(completados, [op]);
}

function removeCompletion(id, date) {
  const op = { op: "remove", id, date };
  pending.push(op);
  applyPending(completados, [op]);
}

/** Completar = agregar llave. Descompletar = borrar TODAS sus llaves. */
export function toggleTask(id) {
  const t = tasks.find((x) => x.id === id);
  if (!t) return null;
  const dates = Object.keys(completados[id] || {});
  if (dates.length) dates.forEach((d) => removeCompletion(id, d));
  else addCompletion(id, todayISO());
  rederive();
  emit();
  return t;
}

/** Marca o desmarca el hábito en un día (el del explorador; hoy por defecto). */
export function toggleHabitToday(id, day) {
  const h = habits.find((x) => x.id === id);
  if (!h) return null;
  const target = day || todayISO();
  if (completados[id]?.[target]) removeCompletion(id, target);
  else addCompletion(id, target);
  rederive();
  emit();
  return h;
}

export function getItemsForDate(dateStr) {
  const dayTasks = tasks.filter((t) => t.date === dateStr);
  const dayHabits = habits.filter((h) => {
    if (!h.startDate) return false;
    const startDate = new Date(h.startDate);
    const currentDate = new Date(dateStr);
    if (h.recurrence === "daily") return currentDate >= startDate;
    if (h.recurrence === "weekly") return currentDate >= startDate && currentDate.getDay() === startDate.getDay();
    if (h.recurrence === "monthly") return currentDate >= startDate && currentDate.getDate() === startDate.getDate();
    return h.startDate === dateStr;
  });
  return { tasks: dayTasks, habits: dayHabits };
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ═══ ACTUALIZACIÓN SILENCIOSA (para el motor de física) ═══
// Muta el item SIN emitir evento: si emitiera, tasks.js re-renderizaría
// todos los stickers en cada frame de física y destruiría los cuerpos.
// byUser = lo arrastró la persona → cuenta como edición (updatedAt).
// El empujón al cambiar de pestaña NO cuenta: si contara, una pestaña
// con datos viejos ganaría todas las fusiones.
export function updatePositionSilent(type, id, patch, byUser = false) {
  let list;
  if (type === "task") list = tasks;
  else if (type === "habit") list = habits;
  else if (type === "reminder") list = reminders;
  else return;

  const item = list.find((x) => x.id === id);
  if (!item) return;
  Object.assign(item, byUser ? touch(patch) : patch);
  saveLocal();
}

function emit() {
  saveLocal();
  listeners.forEach((fn) => fn({ tasks, habits, reminders, username }));
}
