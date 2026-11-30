/**
 * app.js — Arranque local-first.
 *
 *  1. Lee localStorage y pinta. Sin red, sin login, sin espera.
 *  2. sync.start() corre en segundo plano: carga Firebase, recupera la
 *     sesión guardada y sincroniza. Si falla, la app sigue en modo local.
 *  3. El login vive en la pestaña «Cuenta».
 */

import * as auth from "./auth.js";
import * as state from "./state.js";
import * as sync from "./sync.js";
import { initTasks, setSyncHandler, renderStickers, setViewDate, getViewDate } from "./tasks.js";
import { initCollage, refreshCollage } from "./collage.js";
import { initSchedule } from "./schedule.js";
import { initExtras } from "./extras.js";
import * as physics from "./physics.js";
import { initCalendar, refreshCalendar } from "./calendar.js";

const $ = (sel) => document.querySelector(sel);

// ═══════════════════════════════════════════════════════════
//  ESTADO VISIBLE DE CONEXIÓN
// ═══════════════════════════════════════════════════════════

const SYNC_PIXEL = { connecting: "syncing", syncing: "syncing", online: "ok", offline: "error", local: "idle" };

function formatWhen(iso) {
  if (!iso) return "Nunca";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Nunca";
  return d.toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
}

function connectionText(s) {
  const pet = state.getPet();
  switch (s.mode) {
    case "connecting": return "Conectando con la nube…";
    case "syncing":    return "Sincronizando…";
    case "online":     return `Sincronizado · GEBE-BOT ${pet?.alive === false ? "💀" : "activo"}`;
    case "offline":    return s.user ? "Sin conexión · tus cambios se guardan aquí" : "Sin conexión con la nube";
    default:           return "Modo local · entra en Cuenta para sincronizar";
  }
}

function renderStatus(s) {
  // Panel GEBE-BOT
  const conn = $("#connection-status");
  if (conn) {
    conn.dataset.state = s.mode === "online" ? "connected" : (s.mode === "offline" ? "disconnected" : s.mode);
    conn.textContent = connectionText(s);
  }
  const pixel = $("#sync-indicator");
  if (pixel) pixel.dataset.state = SYNC_PIXEL[s.mode] || "idle";
  const name = $("#display-username");
  if (name) name.textContent = s.user?.username || "sin cuenta";

  renderAccount(s);
}

function updateStats(data) {
  if (!data) return;
  const bars = {
    hunger: data.hunger ?? data.hambre ?? 0,
    happiness: data.happiness ?? data.felicidad ?? 0,
    health: data.health ?? data.salud ?? 0,
  };
  for (const [key, val] of Object.entries(bars)) {
    const bar = document.getElementById(`bar-${key}`);
    const label = document.getElementById(`val-${key}`);
    const pct = Math.max(0, Math.min(100, Number(val)));
    if (bar) bar.style.setProperty("--pct", String(pct));   // la barra se desliza (transform)
    if (label) label.textContent = String(Math.round(pct));
  }
}

// ═══════════════════════════════════════════════════════════
//  PESTAÑA CUENTA
// ═══════════════════════════════════════════════════════════

const ACCOUNT_STATUS = {
  connecting: "Conectando…",
  syncing:    "Sincronizando…",
  online:     "Conectado",
  offline:    "Sin conexión",
  local:      "Modo local",
};

function renderAccount(s) {
  const signedIn = !!s.user;
  const status = $("#account-status");
  if (status) {
    status.dataset.state = s.mode;
    status.textContent = ACCOUNT_STATUS[s.mode] || "Modo local";
  }
  $("#account-user").textContent = signedIn ? s.user.username : "—";
  $("#account-last-sync").textContent = signedIn ? formatWhen(s.lastSync) : "—";

  const detail = $("#account-detail");
  if (detail) {
    let text = "";
    if (s.mode === "offline" && signedIn) text = "Tus cambios se guardan en este navegador y se subirán al reconectar.";
    else if (s.mode === "offline") text = "No se pudo conectar con Firebase. Se reintenta solo.";
    detail.textContent = text;
    detail.classList.toggle("hidden", !text);
  }

  $("#account-local-notice")?.classList.toggle("hidden", signedIn);
  $("#account-signed-out")?.classList.toggle("hidden", signedIn);
  $("#account-signed-in")?.classList.toggle("hidden", !signedIn);
}

function getAuthMode() {
  return document.getElementById("auth-mode")?.value || "login";
}

function setAuthMode(mode) {
  const input = document.getElementById("auth-mode");
  if (input) input.value = mode;

  document.querySelectorAll(".auth-tab").forEach((tab) => {
    const active = tab.dataset.mode === mode;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
  });

  const label = document.getElementById("auth-submit-label");
  if (label) label.textContent = mode === "register" ? "Crear cuenta" : "Entrar";

  document.getElementById("login-error")?.classList.add("hidden");
}

function showAuthError(message) {
  const errorEl = $("#login-error");
  if (!errorEl) return;
  errorEl.textContent = message;
  errorEl.classList.remove("hidden");
}

function initAccount() {
  document.querySelectorAll(".auth-tab").forEach((tab) => {
    tab.addEventListener("click", (e) => {
      e.preventDefault();
      setAuthMode(tab.dataset.mode || "login");
    });
  });

  $("#login-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    $("#login-error")?.classList.add("hidden");
    const userInput = $("#username");
    const passInput = $("#password");
    const submitBtn = $("#auth-submit");

    try {
      submitBtn.disabled = true;
      if (getAuthMode() === "register") await auth.register(userInput.value, passInput.value);
      else await auth.login(userInput.value, passInput.value);
      // sync.js recibe el cambio de sesión y hace el resto
      passInput.value = "";
    } catch (err) {
      showAuthError(err.message || "Error de autenticación");
    } finally {
      submitBtn.disabled = false;
    }
  });

  $("#btn-logout")?.addEventListener("click", async () => {
    try { await auth.logout(); } catch (err) { showAuthError(err.message); }
  });

  $("#btn-sync-now")?.addEventListener("click", () => sync.syncNow());
}

/** Diálogo «¿subir lo local a tu cuenta?». Resuelve "upload" | "clean" | null. */
function askImport(count) {
  const modal = document.getElementById("modal-import");
  if (!modal) return Promise.resolve(null);
  $("#import-count").textContent = String(count);
  $("#import-noun").textContent = count === 1 ? "elemento" : "elementos";
  return new Promise((resolve) => {
    modal.returnValue = "";
    modal.addEventListener("close", () => {
      const v = modal.returnValue;
      resolve(v === "upload" || v === "clean" ? v : null);
    }, { once: true });
    modal.showModal();
  });
}

// ═══════════════════════════════════════════════════════════
//  PESTAÑAS
// ═══════════════════════════════════════════════════════════

const TAB_ORDER = ["tasks", "habits", "reminders", "collage", "calendar", "gebebot", "account"];

const TAB_COLORS = {
  tasks: "#4CAF50",
  habits: "#FFC107",
  reminders: "#2196F3",
  collage: "#7b2fff",
  calendar: "#f44336",
  gebebot: "#FF9800",
  account: "#12101a",
};

// Solo estas 3 pestañas tienen stickers arrastrables
const STICKER_CONTAINERS = {
  tasks: "sticker-container-tasks",
  habits: "sticker-container-habits",
  reminders: "sticker-container-reminders",
};

let currentTab = "tasks";

function hexToRgba(hex, alpha) {
  if (!hex) return `rgba(155, 243, 0, ${alpha})`;   // respaldo si falta el color
  const h = hex.replace("#", "");
  const bigint = parseInt(h, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Pinta las flechas con el color de la pestaña a la que llevarían
function updateArrowColors(target) {
  const idx = TAB_ORDER.indexOf(target);
  const nextTab = TAB_ORDER[(idx + 1) % TAB_ORDER.length];
  const prevTab = TAB_ORDER[(idx - 1 + TAB_ORDER.length) % TAB_ORDER.length];
  const root = document.documentElement.style;
  root.setProperty("--arrow-prev-color", hexToRgba(TAB_COLORS[prevTab], 0.55));
  root.setProperty("--arrow-prev-color-solid", TAB_COLORS[prevTab]);
  root.setProperty("--arrow-next-color", hexToRgba(TAB_COLORS[nextTab], 0.55));
  root.setProperty("--arrow-next-color-solid", TAB_COLORS[nextTab]);
}

function updateDots(target) {
  document.querySelectorAll(".tab-dot").forEach((dot) => {
    const active = dot.dataset.tab === target;
    dot.classList.toggle("active", active);
    dot.setAttribute("aria-selected", active ? "true" : "false");
  });
}

// ═══════════════════════════════════════════════════════════
//  CAMBIO DE PESTAÑA · a prueba de toques rápidos
//  Cada panel tiene UNA posición (data-pos): center | left | right | parked.
//  El movimiento lo hace una transición CSS de `transform`, que al cambiar
//  de destino a mitad de camino retoma desde donde va (no reinicia).
//  Nunca hay estado "a medias": el último toque siempre gana.
// ═══════════════════════════════════════════════════════════
const PANEL_SAFETY_MS = 700;   // por si transitionend no llega (pestaña oculta, etc.)

let lastTravelDir = -1;   // -1: el último panel entró moviéndose a la izquierda

function panelOf(tab) { return document.getElementById(`panel-${tab}`); }

function setPanelPos(panel, pos, { instant = false } = {}) {
  if (instant) panel.classList.add("no-transition");
  panel.dataset.pos = pos;
  panel.classList.toggle("active", pos === "center");
  if (instant) {
    void panel.offsetWidth;            // aplica la posición sin animar
    panel.classList.remove("no-transition");
  }
}

// Un panel que terminó de salir se estaciona (invisible, sin coste de pintado)
function parkIfDone(panel) {
  if (panel.dataset.pos === "left" || panel.dataset.pos === "right") {
    setPanelPos(panel, "parked", { instant: true });
  }
}

function onPanelArrived(tab) {
  if (tab !== currentTab) return;     // otro toque ya cambió el destino
  const cid = STICKER_CONTAINERS[tab];
  if (cid) physics.activateBoard(cid);
  else physics.deactivateAll();
  // El pizarrón se redibuja ya visible (así mide bien el lienzo)
  if (tab === "collage") refreshCollage();
  if (!prefersReducedMotion() && cid) physics.settleBoard(cid, lastTravelDir, 1);
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function switchTab(target, directionHint) {
  if (!target || target === currentTab) return;
  const fromPanel = panelOf(currentTab);
  const toPanel = panelOf(target);
  if (!fromPanel || !toPanel) return;

  const fromIdx = TAB_ORDER.indexOf(currentTab);
  const toIdx = TAB_ORDER.indexOf(target);
  const direction = directionHint || (toIdx > fromIdx ? "next" : "prev");
  const enterSide = direction === "next" ? "right" : "left";
  const exitSide = direction === "next" ? "left" : "right";
  lastTravelDir = direction === "next" ? -1 : 1;

  // La hoja que se va se lleva sus stickers quietos encima: física congelada
  physics.deactivateAll();
  if (target === "calendar") refreshCalendar();   // pintado antes de que entre

  // Un tercer panel que seguía saliendo de un toque anterior: se va ya,
  // para que nunca se vean dos paneles además del que llega
  document.querySelectorAll(".tab-panel").forEach((p) => {
    if (p !== fromPanel && p !== toPanel) parkIfDone(p);
  });

  // Si el destino está estacionado, se coloca en su lado de entrada sin animar.
  // Si venía saliendo (toque de ida y vuelta), regresa desde donde va.
  if (toPanel.dataset.pos !== "left" && toPanel.dataset.pos !== "right") {
    setPanelPos(toPanel, enterSide, { instant: true });
  }
  setPanelPos(toPanel, "center");
  setPanelPos(fromPanel, exitSide);

  currentTab = target;
  updateArrowColors(target);
  updateDots(target);

  const seq = (toPanel._arriveSeq = (toPanel._arriveSeq || 0) + 1);
  clearTimeout(toPanel._safety);
  toPanel._safety = setTimeout(() => { if (seq === toPanel._arriveSeq) onPanelArrived(target); }, PANEL_SAFETY_MS);
  clearTimeout(fromPanel._safety);
  fromPanel._safety = setTimeout(() => parkIfDone(fromPanel), PANEL_SAFETY_MS);
}

function initPanels() {
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    const tab = panel.id.replace("panel-", "");
    setPanelPos(panel, tab === currentTab ? "center" : "parked", { instant: true });
    panel.addEventListener("transitionend", (e) => {
      if (e.target !== panel) return;
      // Normal: se mueve con transform. Movimiento reducido: solo se funde.
      if (e.propertyName !== (prefersReducedMotion() ? "opacity" : "transform")) return;
      if (panel.dataset.pos === "center") {
        clearTimeout(panel._safety);
        onPanelArrived(tab);
      } else {
        clearTimeout(panel._safety);
        parkIfDone(panel);
      }
    });
  });
}

function initTabs() {
  initPanels();
  updateArrowColors(currentTab);
  updateDots(currentTab);

  document.getElementById("tab-arrow-prev")?.addEventListener("click", () => {
    const idx = TAB_ORDER.indexOf(currentTab);
    const prevTab = TAB_ORDER[(idx - 1 + TAB_ORDER.length) % TAB_ORDER.length];
    switchTab(prevTab, "prev");
  });

  document.getElementById("tab-arrow-next")?.addEventListener("click", () => {
    const idx = TAB_ORDER.indexOf(currentTab);
    const nextTab = TAB_ORDER[(idx + 1) % TAB_ORDER.length];
    switchTab(nextTab, "next");
  });

  document.querySelectorAll(".tab-dot").forEach((dot) => {
    dot.addEventListener("click", () => switchTab(dot.dataset.tab));
  });
}

function initDashboardActions() {
  $("#btn-sync")?.addEventListener("click", () => sync.syncNow());
}

function renderAllStickers() {
  renderStickers("task");
  renderStickers("habit");
  renderStickers("reminder");
}

// ═══════════════════════════════════════════════════════════
//  MANCHAS DE TINTA AL INTERACTUAR
// ═══════════════════════════════════════════════════════════
const localISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function initDayPicker() {
  document.querySelectorAll(".day-explorer").forEach((exp) => {
    const type = exp.dataset.type;
    const label = exp.querySelector(".day-exp-label");
    const prev = exp.querySelector(".day-exp-prev");
    const next = exp.querySelector(".day-exp-next");
    const allBtn = exp.querySelector(".day-exp-all");

    if (type === "reminder") { exp.style.display = "none"; return; }

    const todayISO = () => state.todayISO();
    function fmt(dateStr) {
      if (!dateStr) return "TODO";
      const d = new Date(dateStr + "T00:00:00");
      const today = new Date(); today.setHours(0,0,0,0);
      const diff = Math.round((d - today) / 86400000);
      if (diff === 0) return "HOY";
      if (diff === 1) return "MAÑANA";
      if (diff === -1) return "AYER";
      return d.toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short" });
    }
    function shift(days) {
      let cur = getViewDate(type) || todayISO();
      const d = new Date(cur + "T00:00:00");
      d.setDate(d.getDate() + days);
      const iso = localISO(d);
      setViewDate(type, iso);
      label.textContent = fmt(iso);
    }

    if (prev) prev.onclick = () => shift(-1);
    if (next) next.onclick = () => shift(1);
    if (allBtn) allBtn.onclick = () => { setViewDate(type, null); label.textContent = "TODO"; };
    if (label) label.textContent = "TODO";
  });
}

const INK_COLORS = ["#9bf300", "#ff2d94", "#00e5ff", "#ff6b00", "#7b2fff"];

function inkSplatAt(x, y, color) {
  const c = color || INK_COLORS[Math.floor(Math.random() * INK_COLORS.length)];

  const splat = document.createElement("div");
  splat.className = "ink-splat";
  splat.style.left = `${x}px`;
  splat.style.top = `${y}px`;
  splat.style.background = c;
  splat.style.setProperty("--spin", `${Math.random() * 360}deg`);
  const size = 70 + Math.random() * 70;
  splat.style.width = `${size}px`;
  splat.style.height = `${size}px`;
  document.body.appendChild(splat);
  setTimeout(() => splat.remove(), 700);

  const drops = 4 + Math.floor(Math.random() * 4);
  for (let i = 0; i < drops; i++) {
    const d = document.createElement("div");
    d.className = "ink-drop";
    const r = 4 + Math.random() * 8;
    const ang = Math.random() * Math.PI * 2;
    const dist = 30 + Math.random() * 55;
    d.style.left = `${x}px`;
    d.style.top = `${y}px`;
    d.style.width = `${r}px`;
    d.style.height = `${r}px`;
    d.style.background = c;
    d.style.setProperty("--dx", `${Math.cos(ang) * dist}px`);
    d.style.setProperty("--dy", `${Math.sin(ang) * dist}px`);
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 820);
  }
}

function initInkSplats() {
  const COLOR_BY = [
    [".btn-primary, .tab-tasks, #btn-add-task", "#9bf300"],
    [".btn-danger, .tab-calendar", "#ff2d94"],
    [".tab-reminders, #btn-add-reminder", "#00e5ff"],
    [".tab-habits, #btn-add-habit", "#ff6b00"],
    [".tab-gebebot", "#7b2fff"],
  ];

  document.addEventListener("pointerdown", (e) => {
    const el = e.target.closest(
      "button, .btn, .tab, .tab-dot, .tab-arrow, .cal-day:not(.empty), .auth-tab"
    );
    if (!el || el.disabled) return;

    let color = null;
    for (const [sel, c] of COLOR_BY) {
      if (el.matches(sel)) { color = c; break; }
    }
    inkSplatAt(e.clientX, e.clientY, color);
  }, { passive: true });
}

// ═══════════════════════════════════════════════════════════
//  APP INSTALABLE (PWA)
//  Chrome / Edge / Android avisan con `beforeinstallprompt`: entonces se
//  muestra el botón "Instalar app" en la pestaña Cuenta. En iPhone/iPad no
//  existe ese aviso: se explica cómo hacerlo desde "Compartir".
// ═══════════════════════════════════════════════════════════
function isInstalled() {
  return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
}

function initInstall() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch((e) => console.warn("[pwa] Sin service worker", e));
    });
  }

  const box = $("#install-box");
  const btn = $("#btn-install");
  const hint = $("#install-hint");
  if (!box || !btn || isInstalled()) return;

  let deferred = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();          // sin mini-barra automática: se usa nuestro botón
    deferred = e;
    btn.classList.remove("hidden");
    hint.textContent = "";
    box.classList.remove("hidden");
  });
  btn.addEventListener("click", async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice.catch(() => null);
    deferred = null;
    box.classList.add("hidden");
  });
  window.addEventListener("appinstalled", () => box.classList.add("hidden"));

  // iPhone / iPad (Safari): no hay botón posible, solo instrucciones
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) {
    btn.classList.add("hidden");
    hint.textContent = "Para instalarla: toca Compartir (el cuadro con la flecha) y luego «Agregar a inicio».";
    box.classList.remove("hidden");
  }
}

// ═══════════════════════════════════════════════════════════
//  ARRANQUE
// ═══════════════════════════════════════════════════════════

function bootstrap() {
  // 1. Datos locales: síncrono, antes de cualquier red
  state.loadInitial();

  initTabs();
  initTasks();
  initCalendar();
  initDashboardActions();
  initAccount();
  // Manchas de tinta al tocar: desactivadas (se veían raras). La función
  // sigue en este archivo por si algún día se quiere recuperar.
  // initInkSplats();
  initInstall();
  initDayPicker();
  initCollage();
  initSchedule();

  setSyncHandler(sync.requestSync);
  physics.setSyncCallback(sync.requestSync);

  // 2. Pintar ya
  renderAllStickers();
  updateStats(state.getPet());
  requestAnimationFrame(() => physics.activateBoard(STICKER_CONTAINERS[currentTab]));

  // 3. Firebase en segundo plano (nunca se espera)
  sync.onStatus(renderStatus);
  sync.onPet(updateStats);
  sync.setImportPrompt(askImport);
  initExtras();       // pizarrón y horario: local ya, cuenta cuando haya
  sync.start();

  // 4. Fondos de las otras pestañas: cuando la página ya cargó y el navegador
  //    está libre (el del panel visible ya viene en el primer pintado)
  const loadOtherBackgrounds = () => document.getElementById("screen-dashboard")?.classList.add("bg-ready");
  const whenIdle = () => (window.requestIdleCallback
    ? requestIdleCallback(loadOtherBackgrounds, { timeout: 2000 })
    : setTimeout(loadOtherBackgrounds, 200));
  if (document.readyState === "complete") whenIdle();
  else window.addEventListener("load", whenIdle, { once: true });
}

document.addEventListener("DOMContentLoaded", bootstrap);
