/**
 * auth.js — Entrar, crear cuenta y salir.
 *
 * La sesión la guarda Firebase (browserLocalPersistence, ver api.js).
 * Aquí no se guarda nada: sync.js escucha los cambios de sesión y cambia
 * de bucket local. Entrar o salir nunca bloquea la app.
 */

import * as api from "./api.js";

function sanitizeUsername(raw) {
  const user = String(raw || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
  if (user.length < 2) {
    throw new Error("El usuario debe tener al menos 2 letras o números (sin espacios).");
  }
  return user;
}

function validateCredentials(usuario, password) {
  const user = sanitizeUsername(usuario);
  if (!password || password.length < 4) {
    throw new Error("La contraseña debe tener al menos 4 caracteres.");
  }
  return user;
}

export async function login(usuario, password) {
  const user = validateCredentials(usuario, password);
  await api.loginAccount(user, password);
  return user;
}

export async function register(usuario, password) {
  const user = validateCredentials(usuario, password);
  await api.registerAccount(user, password);
  return user;
}

export async function logout() {
  await api.logoutAccount();
}
