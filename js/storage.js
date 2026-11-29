/**
 * storage.js — localStorage separado por cuenta.
 *
 *   gebebot:data:<uid>   datos de cada cuenta
 *   gebebot:data:local   datos de cuando no hay sesión
 *   gebebot:lastUid      qué bucket se pinta al abrir
 *   gebebot:backup:<uid> copia del servidor antes de la primera fusión
 *   gebebot:importDecided:<uid>  ids locales ya ofrecidos para subir
 *
 * Todas las lecturas/escrituras van en try/catch: en modo privado o con
 * el almacenamiento lleno, la app sigue funcionando (solo no recuerda).
 */

const PREFIX = "gebebot:";
export const LOCAL = "local";

function read(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch (e) {
    console.warn("[storage] No se pudo guardar", key, e);
    return false;
  }
}

export function getLastUid() {
  const v = read("lastUid");
  return typeof v === "string" && v ? v : LOCAL;
}

export function setLastUid(uid) {
  write("lastUid", uid || LOCAL);
}

export function loadBucket(uid) {
  return read(`data:${uid}`);
}

export function saveBucket(uid, data) {
  return write(`data:${uid}`, data);
}

export function hasBackup(uid) {
  return read(`backup:${uid}`) !== null;
}

export function saveBackup(uid, root) {
  if (hasBackup(uid)) return;
  write(`backup:${uid}`, { at: new Date().toISOString(), data: root ?? null });
}

export function getImportDecided(uid) {
  const v = read(`importDecided:${uid}`);
  return Array.isArray(v) ? v : [];
}

export function setImportDecided(uid, ids) {
  write(`importDecided:${uid}`, ids);
}
