/**
 * api.js — Firebase, cargado SIN bloquear el arranque.
 *
 *            ┌──────────────┐
 *            │   Firebase   │  ← lo lee el GEBE-BOT (ESP32)
 *            └──────┬───────┘
 *        ┌──────────┼──────────┐
 *        ▼          ▼          ▼
 *     Web app   GEBE-BOT   Asistente
 *
 * Antes se importaba Firebase con `import` estático: si gstatic.com
 * tardaba o fallaba, el navegador no ejecutaba NADA de la app. Ahora se
 * carga con import() dinámico y un tiempo límite; la app ya está pintada
 * con los datos locales mientras tanto.
 *
 * Rutas (sin cambios para el ESP32): users/{uid}/tareas, habitos,
 * recordatorios, pet, commands, device. Nuevas: completados, eliminados.
 */

import { firebaseConfig, EMAIL_DOMAIN } from "./config.js";

const FIREBASE_VERSION = "10.12.2";
const CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
const LOAD_TIMEOUT_MS = 8000;

let fb = null;        // { auth, db, A (módulo auth), D (módulo database) }
let loading = null;

function withTimeout(promise, ms, message) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); }
    );
  });
}

export function isLoaded() { return fb !== null; }

/** Carga Firebase una sola vez. Si falla, se puede volver a intentar. */
export function load() {
  if (fb) return Promise.resolve(fb);
  if (!loading) {
    const modules = Promise.all([
      import(`${CDN}/firebase-app.js`),
      import(`${CDN}/firebase-auth.js`),
      import(`${CDN}/firebase-database.js`),
    ]);
    loading = withTimeout(modules, LOAD_TIMEOUT_MS, "Firebase tardó demasiado en cargar")
      .then(async ([appM, A, D]) => {
        const app = appM.getApps().length ? appM.getApp() : appM.initializeApp(firebaseConfig);
        const auth = A.getAuth(app);
        // Sesión persistente de verdad: sobrevive a cerrar pestaña y navegador
        await A.setPersistence(auth, A.browserLocalPersistence);
        const db = D.getDatabase(app);
        fb = { auth, db, A, D };
        return fb;
      })
      .catch((e) => {
        loading = null;
        throw e;
      });
  }
  return loading;
}

// ═══════════════════════════════════════════════════════════
//  SESIÓN
// ═══════════════════════════════════════════════════════════

/** Avisa cada vez que cambia la sesión (y una vez al saber si hay). */
export function onUserChange(callback) {
  if (!fb) return () => {};
  return fb.A.onAuthStateChanged(fb.auth, callback);
}

export function currentUser() {
  return fb?.auth.currentUser || null;
}

// "santi@gebebot.app" → "santi"
export function usernameOf(user) {
  return String(user?.email || "").split("@")[0];
}

// "santi" → "santi@gebebot.app"
function toEmail(usuario) {
  return `${String(usuario).trim().toLowerCase()}@${EMAIL_DOMAIN}`;
}

async function ready() {
  try {
    return await load();
  } catch (e) {
    const err = new Error("No se pudo conectar con Firebase. Revisa tu conexión.");
    err.cause = e;
    throw err;
  }
}

export async function registerAccount(usuario, password) {
  const { auth, db, A, D } = await ready();
  try {
    const cred = await A.createUserWithEmailAndPassword(auth, toEmail(usuario), password);
    // update(), no set(): la primera sincronización puede estar escribiendo
    // tareas al mismo tiempo y set() las borraría.
    await D.update(D.ref(db, `users/${cred.user.uid}`), {
      perfil: { usuario, creado: D.serverTimestamp() },
      pet: { hambre: 100, felicidad: 100, salud: 100, alive: true, edad: 0 },
    });
    return { ok: true, usuario };
  } catch (e) {
    throw mapFirebaseError(e);
  }
}

export async function loginAccount(usuario, password) {
  const { auth, A } = await ready();
  try {
    await A.signInWithEmailAndPassword(auth, toEmail(usuario), password);
    return { ok: true, usuario };
  } catch (e) {
    throw mapFirebaseError(e);
  }
}

export async function logoutAccount() {
  if (!fb) return;
  await fb.A.signOut(fb.auth);
}

// Traduce los códigos de Firebase a mensajes en español
function mapFirebaseError(e) {
  const code = e?.code || "";
  const map = {
    "auth/email-already-in-use": "Ese usuario ya existe",
    "auth/invalid-email": "Nombre de usuario inválido",
    "auth/weak-password": "La contraseña debe tener 6+ caracteres",
    "auth/user-not-found": "Usuario o contraseña incorrectos",
    "auth/wrong-password": "Usuario o contraseña incorrectos",
    "auth/invalid-credential": "Usuario o contraseña incorrectos",
    "auth/too-many-requests": "Demasiados intentos. Espera un momento.",
    "auth/network-request-failed": "Sin conexión a internet",
  };
  const err = new Error(map[code] || e?.message || "Error de autenticación");
  err.code = code;
  return err;
}

// ═══════════════════════════════════════════════════════════
//  DATOS
// ═══════════════════════════════════════════════════════════

export async function getRoot(uid) {
  const { db, D } = await ready();
  const snap = await D.get(D.ref(db, `users/${uid}`));
  return snap.val();
}

/**
 * Transacción sobre users/{uid}: Firebase entrega lo que hay AHORA en el
 * servidor, `update` devuelve el nuevo valor y, si alguien (otro
 * dispositivo o el ESP32) escribió en medio, Firebase repite solo.
 * Así nunca se pisa un cambio ajeno con una lista vieja.
 */
export async function transactRoot(uid, update) {
  const { db, D } = await ready();
  return D.runTransaction(D.ref(db, `users/${uid}`), update, { applyLocally: false });
}

/** Escribe una rama propia de la app (collage, horario) sin tocar lo demás. */
export async function saveBranch(uid, name, value) {
  const { db, D } = await ready();
  await D.set(D.ref(db, `users/${uid}/${name}`), value ?? null);
}

/** Tiempo real de toda la cuenta. Devuelve la función para desuscribirse. */
export function subscribeRoot(uid, callback) {
  if (!fb) return () => {};
  const { db, D } = fb;
  return D.onValue(
    D.ref(db, `users/${uid}`),
    (snap) => callback(snap.val(), null),
    (err) => callback(null, err)
  );
}

/** ¿Hay conexión con el servidor de Firebase ahora mismo? */
export function subscribeConnected(callback) {
  if (!fb) return () => {};
  const { db, D } = fb;
  return D.onValue(D.ref(db, ".info/connected"), (snap) => callback(snap.val() === true));
}

/** Tiempo real de la mascota. */
export function subscribeStatus(uid, callback) {
  if (!fb) return () => {};
  const { db, D } = fb;
  return D.onValue(
    D.ref(db, `users/${uid}/pet`),
    (snap) => { const pet = snap.val(); if (pet) callback(pet, null); },
    (err) => callback(null, err)
  );
}

/** ¿El GEBE-BOT está encendido? (reporta cada minuto) */
export function subscribeDeviceOnline(uid, callback) {
  if (!fb) return () => {};
  const { db, D } = fb;
  return D.onValue(D.ref(db, `users/${uid}/device/lastSeen`), (snap) => {
    const last = snap.val();
    callback(last ? (Date.now() - Number(last) < 120000) : false);
  });
}

// ═══════════════════════════════════════════════════════════
//  COMANDOS PARA EL GEBE-BOT
//  Se encolan en Firebase; el ESP32 los lee, ejecuta y borra.
//  Sin sesión no hay a quién mandarlos: se omiten sin error.
// ═══════════════════════════════════════════════════════════
export async function postCommand(body) {
  const user = currentUser();
  if (!fb || !user) return { ok: false, skipped: true };
  const { db, D } = fb;
  await D.push(D.ref(db, `users/${user.uid}/commands`), { ...body, ts: Date.now() });
  return { ok: true };
}

export function notifyTaskComplete() {
  return postCommand({ type: "TAREA_COMPLETADA" });
}
export function notifyHabitComplete() {
  return postCommand({ type: "HABITO_COMPLETADO" });
}
