/* Client portal: reads visit and click statistics from the GoatCounter API and draws the dashboard.
 *
 * Sign-in uses a GoatCounter API key with only the "Read statistics" permission. The portal link
 * admin/#key=<key> signs in directly and can be bookmarked; the key stays in the URL fragment, which is
 * never sent to a server.
 * admin/#demo shows sample data. Add &lang=es (or &lang=en) to any of these to set the language.
 * Click events are named <kind>/<page>/<section>/<name> by js/common.js.
 */
(function () {
  const SITE = window.SITE || {};
  const CODE = (SITE.analytics || {}).goatcounter || "";
  // GoatCounter's API does not allow calls from other websites (no CORS), so the browser blocks a
  // direct call. The portal reads through a small relay (relay/goatcounter-relay.js) when one is set.
  const RELAY = ((SITE.analytics || {}).statsRelay || "").replace(/\/+$/, "");
  const API_BASE = RELAY || `https://${CODE}.goatcounter.com`;
  const KEY_STORE = "mbr-admin-key";
  const $ = (s) => document.querySelector(s);
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const slug = (s) =>
    String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  // ---------- Language ----------
  // English or Spanish: "&lang=es" in the address, else the last choice, else the browser's language.
  // T("English text") returns the Spanish from ES below when the dashboard is in Spanish.
  const ES = {
    // sign-in
    "CLIENT": "PORTAL DEL", "PORTAL": "CLIENTE",
    "Website traffic and click analytics. Open the portal link you were sent, or paste your access key.": "Visitas y clics de su sitio web. Abra el enlace que le enviaron, o pegue su clave de acceso.",
    "Access key": "Clave de acceso", "Paste access key": "Pegue la clave de acceso",
    "Keep me signed in on this device": "Mantener la sesión en este dispositivo",
    "Open dashboard": "Abrir el panel", "Preview with sample data": "Ver con datos de muestra", "Back to website": "Volver al sitio web",
    "That access key was not accepted. Ask for a new portal link.": "Esa clave de acceso no fue aceptada. Pida un enlace nuevo.",
    "Tracking is not switched on yet: add the GoatCounter code to js/site-data.js (see README). You can still preview with sample data.": "El conteo todavía no está activado. Puede ver el panel con datos de muestra.",
    // header
    "Analytics": "Estadísticas", "Copy portal link": "Copiar enlace del panel", "Sign out": "Cerrar sesión", "Exit preview": "Salir de la muestra",
    "Showing": "Mostrando", "sample data": "datos de muestra",
    "— this is what the dashboard looks like once tracking is live.": "— así se ve el panel cuando el conteo está activo.",
    "Sign in for real data": "Entrar para ver datos reales",
    "CLICKS &": "CLICS Y", "TRAFFIC": "VISITAS",
    "Today": "Hoy", "7 days": "7 días", "30 days": "30 días", "90 days": "90 días", "12 months": "12 meses",
    // summary
    "Visitors": "Visitantes", "People who visited the site": "Personas que visitaron el sitio",
    "Clicks": "Clics", "per visitor": "por visitante",
    "Booking clicks": "Clics de reserva", "Sent to a bike on Riders Share": "Fueron a una moto en Riders Share",
    "Booking rate": "Tasa de reserva", "Visitors who clicked to book": "Visitantes que hicieron clic para reservar",
    // panels
    "Visitors & clicks per day": "Visitantes y clics por día",
    "How many people visited the site, and how many clicks they made.": "Cuántas personas visitaron el sitio y cuántos clics hicieron.",
    "Bookings by bike": "Reservas por moto", "Clicks on a bike's Riders Share booking page.": "Clics hacia la página de reserva de cada moto en Riders Share.",
    "Clicks by part of the site": "Clics por parte del sitio", "Which section of which page people clicked in.": "En qué sección de qué página hicieron clic.",
    "Every link & button clicked": "Cada enlace y botón presionado",
    "Select a row to see where those clicks came from (Instagram, Google, direct…).": "Toque una fila para ver de dónde vinieron esos clics (Instagram, Google, directo…).",
    "What was clicked": "Qué presionaron", "Type": "Tipo", "Where on the site": "En qué parte del sitio",
    "Where visitors come from": "De dónde vienen los visitantes", "The website, app or link that sent each visitor.": "El sitio, la app o el enlace que trajo a cada visitante.",
    "Campaigns": "Campañas", "Visits from tracked links (made with the link builder below).": "Visitas desde enlaces con seguimiento (creados con el generador de abajo).",
    "Pages visited": "Páginas visitadas", "Visitor locations": "Países de los visitantes", "Devices": "Dispositivos",
    "Where these clicks came from": "De dónde vinieron estos clics", "Loading…": "Cargando…",
    "Could not load sources:": "No se pudieron cargar las fuentes:",
    "No data for this period yet.": "Todavía no hay datos en este período.",
    "No booking clicks in this period yet.": "Todavía no hay clics de reserva en este período.",
    "No clicks in this period yet.": "Todavía no hay clics en este período.",
    "No campaign visits yet. Share a link from the link builder to start.": "Todavía no hay visitas de campañas. Comparta un enlace del generador para empezar.",
    "Direct (typed the address, bookmarks, apps)": "Directo (escribieron la dirección, favoritos, apps)",
    "(none)": "(ninguna)", "Unknown": "Desconocido", "All": "Todos",
    "Could not reach the analytics service. Check your connection and refresh.": "No se pudo conectar con el servicio de estadísticas. Revise su conexión y actualice la página.",
    "Too many requests — wait a minute and refresh.": "Demasiadas solicitudes — espere un minuto y actualice la página.",
    "The analytics service answered": "El servicio de estadísticas respondió",
    // link builder
    "Tracked link builder": "Generador de enlaces con seguimiento",
    "Use these links in Instagram bios, posts, ads or messages. Every visit and click they bring shows up above under that source and campaign.": "Use estos enlaces en la bio de Instagram, publicaciones, anuncios o mensajes. Cada visita y clic que traigan aparece arriba bajo esa fuente y campaña.",
    "Where will you post it?": "¿Dónde lo va a publicar?", "Google Business profile": "Perfil de Google Business", "Email": "Correo",
    "Flyer / QR code": "Volante / código QR", "Other…": "Otro…", "Source name": "Nombre de la fuente", "e.g. partner-hotel": "ej. hotel-aliado",
    "Campaign name": "Nombre de la campaña", "(optional)": "(opcional)", "e.g. bio-link, summer-promo": "ej. enlace-bio, promo-verano",
    "Page": "Página", "Home page": "Página de inicio", "Home — Our Bikes": "Inicio — Motos", "Home — Find Your Bike quiz": "Inicio — Test Encuentra tu moto",
    "Copy link": "Copiar enlace", "Tracked link copied.": "Enlace copiado.",
    "Portal link copied — anyone with it can view these stats.": "Enlace copiado — cualquiera que lo tenga puede ver estas estadísticas.",
    "Copy this:": "Copie esto:",
    "Counts are unique per visitor session: the same person clicking the same link twice in one visit counts once. No cookies are used and no personal data is stored. Data by GoatCounter.": "Cada persona cuenta una vez por visita: si presiona el mismo enlace dos veces en una visita, cuenta como una. No se usan cookies ni se guardan datos personales. Datos de GoatCounter.",
    // kinds
    "Bike booking": "Reserva de moto", "Riders Share profile": "Perfil de Riders Share", "WhatsApp chat": "Chat de WhatsApp",
    "Other website": "Otro sitio web", "Site link": "Enlace del sitio", "Button": "Botón", "Other": "Otro",
    // sections and pages
    "Top menu": "Menú de arriba", "Top banner": "Portada", "Our Bikes": "Motos", "Gallery": "Galería", "Reviews": "Reseñas",
    "Find Your Bike quiz": "Test Encuentra tu moto", "Compare table": "Tabla comparativa", "How it works": "Cómo funciona", "FAQ": "Preguntas frecuentes",
    "Rider wall": "Muro de riders", "Who it's for": "Para quién es", "Other bikes": "Otras motos", "Booking bar (phone)": "Barra de reserva (teléfono)",
    "WhatsApp button": "Botón de WhatsApp", "Contact": "Contacto", "Footer": "Pie de página", "Home": "Inicio", "page": "página",
    // things clicked
    "Quiz recommended": "El test recomendó", "Quiz → rent": "Test → rentar", "Quiz → details": "Test → detalles",
    "photos & details": "fotos y detalles", "photo": "foto", "title": "título", "head": "tabla comparativa",
    "See price & dates": "Ver precio y fechas", "Switched to Spanish": "Cambió a español", "Switched to English": "Cambió a inglés",
    "Opened photo": "Abrió la foto",
    "View our bikes": "Ver las motos", "Our bikes": "Motos", "Rent now": "Rentar ya", "Find your bike": "Encuentra tu moto",
    "See all reviews": "Ver todas las reseñas", "Contact us": "Contáctanos", "Show more reviews": "Ver más reseñas", "Compare": "Comparar",
    "Rating badge": "Insignia de calificación", "All bikes": "Todas las motos", "Start over": "Empezar de nuevo", "Back": "Atrás", "Chat": "Chat",
    "Logo": "Logo", "Q1 getting back into it": "Test: estoy retomando", "Q1 i ride regularly": "Test: ruedo con frecuencia", "Q1 very experienced": "Test: mucha experiencia",
    "Q2 riding solo": "Test: voy solo", "Q2 bringing a passenger": "Test: llevo acompañante",
    "Q3 cruising the city in style": "Test: pasear por la ciudad", "Q3 long days on the road": "Test: días largos de carretera", "Q3 a bit of everything": "Test: un poco de todo",
    // devices (names from GoatCounter)
    "Instagram & content": "Instagram y contenido", "Ask Sebas": "Pídele a Sebas", "Clicks & traffic": "Clics y tráfico",
    "INSTAGRAM &": "INSTAGRAM Y", "CONTENT": "CONTENIDO", "ASK": "PÍDELE A", "SEBAS": "SEBAS",
    "What to post, when to post it and how to film it, based on your own numbers.": "Qué publicar, cuándo publicarlo y cómo grabarlo, según tus propios números.",
    "Your Instagram": "Tu Instagram", "Followers, where they live and which posts worked best.": "Seguidores, dónde viven y qué publicaciones funcionaron mejor.",
    "Content ideas for this week": "Ideas de contenido para esta semana",
    "Each idea comes from what visitors did on your website. Change the date range on the first tab to refresh them.": "Cada idea sale de lo que hicieron los visitantes en tu página. Cambia el periodo en la primera pestaña para actualizarlas.",
    "Posting schedule": "Calendario de publicaciones", "How to film a good video": "Cómo grabar un buen video",
    "Send a change, an idea or a question. Sebas receives it and passes it to Claude Code, the assistant that edits the website.": "Manda un cambio, una idea o una pregunta. Sebas lo recibe y se lo pasa a Claude Code, el asistente que edita la página.",
    "Send a request": "Enviar un pedido", "Write it the way you would say it. No technical words needed.": "Escríbelo como lo dirías hablando. No hacen falta palabras técnicas.",
    "e.g. Change the main photo to the new one of the Scrambler": "ej. Cambia la foto principal por la nueva de la Scrambler",
    "Send by WhatsApp": "Enviar por WhatsApp", "Copy message": "Copiar mensaje", "Sent from this device": "Enviados desde este dispositivo",
    "Quick answers": "Respuestas rápidas", "Tap a question. The answer comes from your numbers on the first tab.": "Toca una pregunta. La respuesta sale de tus números de la primera pestaña.",
    "Some panels could not load:": "Algunos paneles no cargaron:",
    "Phones": "Teléfonos", "Large phones, small tablets": "Teléfonos grandes, tabletas pequeñas", "Tablets and small laptops": "Tabletas y laptops pequeñas",
    "Tablets": "Tabletas", "Computer screens": "Computadoras", "Computer monitors": "Computadoras", "Computer monitors larger than HD": "Computadoras (pantalla grande)", "(unknown)": "(desconocido)",
  };
  const hashParams = () => new URLSearchParams(location.hash.slice(1));
  const savedLang = (() => { try { return localStorage.getItem("mbr-admin-lang"); } catch (e) { return null; } })();
  const hashLang = hashParams().get("lang");
  const LANG = ["en", "es"].includes(hashLang) ? hashLang : savedLang || (/^es\b/i.test(navigator.language || "") ? "es" : "en");
  const LOCALE = LANG === "es" ? "es-US" : "en-US";
  const T = (en) => (LANG === "es" && ES[en]) || en;
  document.documentElement.lang = LANG;
  if (LANG === "es") {
    // Static page text: translate each piece of text, placeholder and label found in the dictionary.
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.nodeValue.replace(/\s+/g, " ").trim();
      if (text && ES[text] && !n.parentElement.closest("script")) n.nodeValue = n.nodeValue.replace(/^(\s*)[\s\S]*?(\s*)$/, `$1${ES[text]}$2`);
    }
    document.querySelectorAll("[placeholder]").forEach((el) => (el.placeholder = T(el.placeholder)));
    document.querySelectorAll("#b-page option").forEach((o) => (o.textContent = o.textContent.replace(/^(.+) page$/, "Página de $1")));
    document.title = "Portal del cliente | Miami Bikes Rentals";
  }
  const setLang = (l) => {
    try { localStorage.setItem("mbr-admin-lang", l); } catch (e) {}
    const h = hashParams();
    if (h.has("lang")) {
      h.set("lang", l);
      history.replaceState(null, "", `${location.pathname}#${h.toString().replace(/^demo=/, "demo")}`);
    }
    location.reload();
  };
  document.querySelectorAll(".lang-btn").forEach((b) => {
    b.textContent = LANG === "es" ? "English" : "Español";
    b.addEventListener("click", () => setLang(LANG === "es" ? "en" : "es"));
  });

  const fmt = (n) => Number(n || 0).toLocaleString("en-US");
  const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(a / b < 0.1 ? 1 : 0)}%` : "—");

  const storage = {
    get: () => { try { return localStorage.getItem(KEY_STORE) || sessionStorage.getItem(KEY_STORE); } catch (e) { return null; } },
    set: (k, keep) => { try { (keep ? localStorage : sessionStorage).setItem(KEY_STORE, k); } catch (e) {} },
    clear: () => { try { localStorage.removeItem(KEY_STORE); sessionStorage.removeItem(KEY_STORE); } catch (e) {} },
  };

  const toast = (msg) => {
    const t = $("#toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => (t.hidden = true), 2600);
  };
  const copy = (text, msg) =>
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject())
      .then(() => toast(msg))
      .catch(() => window.prompt(T("Copy this:"), text));

  // ---------- Friendly names ----------
  const BIKES = Object.fromEntries((SITE.bikes || []).map((b) => [slug(b.name), b.name]));
  const KINDS = {
    booking: "Bike booking",
    "riders-share": "Riders Share profile",
    whatsapp: "WhatsApp chat",
    outbound: "Other website",
    internal: "Site link",
    action: "Button",
    other: "Other",
  };
  const SECTIONS = {
    nav: "Top menu", hero: "Top banner", bikes: "Our Bikes", gallery: "Gallery", reviews: "Reviews",
    quiz: "Find Your Bike quiz", compare: "Compare table", how: "How it works", faq: "FAQ", riders: "Rider wall",
    who: "Who it's for", "other-bikes": "Other bikes", "sticky-bar": "Booking bar (phone)", whatsapp: "WhatsApp button",
    contact: "Contact", footer: "Footer", page: "Page",
  };
  const pageName = (p) => (p === "home" ? T("Home") : BIKES[p] ? (LANG === "es" ? `Página de ${BIKES[p]}` : `${BIKES[p]} page`) : words(p));
  const kindName = (k) => T(KINDS[k]);
  const words = (s) => String(s).replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  const sectionName = (s) => (SECTIONS[s] ? T(SECTIONS[s]) : words(s));
  const clickName = (name) => {
    if (BIKES[name]) return BIKES[name];
    const m = name.match(/^(result-rent|result-details|result)-(.+)$/) || name.match(/^(.+)-(details|photo|title|head)$/);
    if (m && BIKES[m[2]]) return `${T(m[1] === "result" ? "Quiz recommended" : m[1] === "result-rent" ? "Quiz → rent" : "Quiz → details")}: ${BIKES[m[2]]}`;
    if (m && BIKES[m[1]]) return `${BIKES[m[1]]} — ${T(m[2] === "details" ? "photos & details" : m[2])}`;
    if (name === "rent-top" || name === "rent-sticky") return T("See price & dates");
    if (/^language-/.test(name)) return T(name.endsWith("es") ? "Switched to Spanish" : "Switched to English");
    if (name.startsWith("photo-")) return `${T("Opened photo")}: ${words(name.slice(6))}`;
    return T(words(name));
  };
  const parseEvent = (h) => {
    const p = h.path.split("/");
    if (p.length >= 4 && KINDS[p[0]]) {
      return { kind: p[0], page: p[1], section: p[2], name: p.slice(3).join("/") };
    }
    return { kind: "other", page: "", section: "", name: h.path };
  };

  // ---------- API ----------
  let KEY = null;
  let DEMO = false;
  // GoatCounter limits how fast its API can be called, so requests go out one at a time with a short
  // gap, and a "too many requests" answer is retried a few times before the portal gives up.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let queue = Promise.resolve();
  const api = (path, params = {}) => {
    if (DEMO) return Demo.api(path, params);
    const run = async () => {
      const q = new URLSearchParams(params).toString();
      for (let attempt = 0; ; attempt++) {
        const res = await fetch(`${API_BASE}/api/v0${path}${q ? "?" + q : ""}`, {
          headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
        });
        if (res.status === 401 || res.status === 403) throw Object.assign(new Error("auth"), { auth: true });
        if (res.status === 429 && attempt < 4) {
          const wait = Number(res.headers.get("Retry-After")) || 0;
          await sleep(Math.min(Math.max(wait * 1000, 1000 * (attempt + 1)), 8000));
          continue;
        }
        if (res.status === 429) throw new Error(T("Too many requests — wait a minute and refresh."));
        if (!res.ok) throw new Error(`${T("The analytics service answered")} ${res.status}.`);
        await sleep(350);
        return res.json();
      }
    };
    const result = queue.then(run);
    queue = result.catch(() => {});
    return result;
  };

  // ---------- Date range ----------
  let DAYS = 30;
  try { DAYS = Number(localStorage.getItem("mbr-admin-days")) || 30; } catch (e) {}
  const range = () => {
    const end = new Date();
    end.setMinutes(0, 0, 0);
    end.setHours(end.getHours() + 1);
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (DAYS - 1));
    return { start, end, params: { start: start.toISOString().replace(".000", ""), end: end.toISOString().replace(".000", "") } };
  };
  const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const dayLabel = (key, opts = { month: "short", day: "numeric" }) =>
    new Date(key + "T12:00:00").toLocaleDateString(LOCALE, opts);

  // ---------- Rendering helpers ----------
  const bars = (el, rows, opts = {}) => {
    if (!rows.length) {
      el.innerHTML = `<p class="empty">${esc(T(opts.empty || "No data for this period yet."))}</p>`;
      return;
    }
    const max = Math.max(...rows.map((r) => r.count), 1);
    const total = opts.total || rows.reduce((a, r) => a + r.count, 0);
    el.innerHTML = `<ul class="bars${opts.alt ? " alt" : ""}">${rows
      .map(
        (r) => `<li title="${esc(r.title || r.name)}">
          <span class="name">${esc(r.name)}</span>
          <span class="val">${fmt(r.count)}<small>${pct(r.count, total)}</small></span>
          <span class="track"><span class="fill" style="width:${((r.count / max) * 100).toFixed(1)}%"></span></span>
        </li>`
      )
      .join("")}</ul>`;
  };
  const statRows = (stats, fallback) =>
    (stats || []).map((s) => ({ name: T(s.name || fallback), count: s.count })).filter((r) => r.count > 0);

  // Line chart: two series on one count axis, crosshair + tooltip on hover.
  const lineChart = (el, days, series) => {
    const w = el.clientWidth || 600, h = el.clientHeight || 260;
    const pad = { l: 36, r: 8, t: 10, b: 26 };
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    const max = Math.max(4, ...series.flatMap((s) => s.values));
    const step = Math.pow(10, Math.floor(Math.log10(max / 4)));
    const tick = [1, 2, 5, 10].map((m) => m * step).find((t) => max / t <= 5) || step * 10;
    const top = Math.ceil(max / tick) * tick;
    const x = (i) => pad.l + (days.length === 1 ? iw / 2 : (i / (days.length - 1)) * iw);
    const y = (v) => pad.t + ih - (v / top) * ih;
    let grid = "";
    for (let v = 0; v <= top; v += tick) {
      grid += `<line class="gridline" x1="${pad.l}" x2="${w - pad.r}" y1="${y(v)}" y2="${y(v)}"/>
        <text class="axis" x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
    }
    const every = Math.max(1, Math.ceil(days.length / Math.max(2, Math.floor(iw / 70))));
    const xl = days
      .map((d, i) => (i % every === 0 ? `<text class="axis" x="${x(i)}" y="${h - 6}" text-anchor="middle">${esc(dayLabel(d))}</text>` : ""))
      .join("");
    const paths = series
      .map((s) => {
        const d = s.values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
        const area = `${d} L${x(s.values.length - 1).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z`;
        return `<path class="area" d="${area}" fill="${s.color}"/><path class="line" d="${d}" stroke="${s.color}"/>`;
      })
      .join("");
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Visitors and clicks per day">${grid}${xl}${paths}
      <g class="hover" visibility="hidden"><line class="cross" y1="${pad.t}" y2="${pad.t + ih}"/>
      ${series.map((s) => `<circle class="dot" r="4.5" fill="${s.color}"/>`).join("")}</g>
      <rect x="${pad.l}" y="0" width="${iw}" height="${h}" fill="transparent"/></svg>`;
    const svg = el.querySelector("svg"), g = svg.querySelector(".hover"), tip = $("#tooltip");
    const move = (e) => {
      const r = svg.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * w;
      const i = Math.max(0, Math.min(days.length - 1, Math.round(((px - pad.l) / iw) * (days.length - 1))));
      g.setAttribute("visibility", "visible");
      g.querySelector("line").setAttribute("x1", x(i));
      g.querySelector("line").setAttribute("x2", x(i));
      g.querySelectorAll("circle").forEach((c, k) => {
        c.setAttribute("cx", x(i));
        c.setAttribute("cy", y(series[k].values[i]));
      });
      tip.innerHTML = `<b>${esc(dayLabel(days[i], { weekday: "short", month: "short", day: "numeric" }))}</b>${series
        .map((s) => `<div><i style="background:${s.color}"></i>${esc(s.name)}<span>${fmt(s.values[i])}</span></div>`)
        .join("")}`;
      tip.hidden = false;
      const left = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
      tip.style.left = `${left}px`;
      tip.style.top = `${e.clientY - tip.offsetHeight - 12}px`;
    };
    const leave = () => {
      g.setAttribute("visibility", "hidden");
      tip.hidden = true;
    };
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerleave", leave);
  };

  // ---------- Dashboard ----------
  let STATE = null;
  let FILTER = "all";

  const load = async () => {
    const { start, end, params } = range();
    $("#range-label").textContent =
      DAYS === 1
        ? `${T("Today")}, ${dayLabel(dayKey(start), { weekday: "long", month: "long", day: "numeric" })}`
        : `${dayLabel(dayKey(start), { month: "long", day: "numeric", year: "numeric" })} – ${dayLabel(dayKey(new Date()), { month: "long", day: "numeric", year: "numeric" })}`;
    document.querySelectorAll("#range button").forEach((b) => b.classList.toggle("on", Number(b.dataset.days) === DAYS));
    $("#app").classList.add("loading");
    $("#load-error").hidden = true;
    try {
      // Each panel loads on its own: one that fails stays empty and is named, the rest still show.
      const failed = [];
      const soft = (path, p, empty) =>
        api(path, p).catch((err) => {
          if (err.auth) throw err;
          failed.push(`${path.replace("/stats/", "")} (${err.message.replace(/\D+/g, "") || err.message})`);
          return empty;
        });
      const [total, hits, refs, campaigns, locations, sizes] = await Promise.all([
        soft("/stats/total", params, null),
        soft("/stats/hits", { ...params, limit: 200 }, { hits: [] }),
        soft("/stats/toprefs", { ...params, limit: 10 }, { stats: [] }),
        soft("/stats/campaigns", { ...params, limit: 10 }, { stats: [] }),
        soft("/stats/locations", { ...params, limit: 8 }, { stats: [] }),
        soft("/stats/sizes", { ...params, limit: 6 }, { stats: [] }),
      ]);
      if (failed.length) {
        $("#load-error").textContent = `${T("Some panels could not load:")} ${failed.join(", ")}`;
        $("#load-error").hidden = false;
      }
      STATE = { params, start, end, total, hits: hits.hits || [], refs, campaigns, locations, sizes };
      render();
    } catch (err) {
      if (err.auth) return signOut(T("That access key was not accepted. Ask for a new portal link."));
      $("#load-error").textContent =
        err.message === "Failed to fetch" ? T("Could not reach the analytics service. Check your connection and refresh.") : err.message;
      $("#load-error").hidden = false;
    } finally {
      $("#app").classList.remove("loading");
    }
  };

  const render = () => {
    const { hits, total, start } = STATE;
    const events = hits.filter((h) => h.event).map((h) => ({ ...h, ...parseEvent(h) }));
    const pages = hits.filter((h) => !h.event);
    const clicks = events.reduce((a, h) => a + h.count, 0);
    const bookings = events.filter((h) => h.kind === "booking").reduce((a, h) => a + h.count, 0);
    const visitors =
      total && typeof total.total === "number" ? Math.max(0, total.total - (total.total_events || 0)) : pages.reduce((a, h) => a + h.count, 0);

    $("#kpis").innerHTML = [
      [T("Visitors"), fmt(visitors), T("People who visited the site")],
      [T("Clicks"), fmt(clicks), `${visitors ? (clicks / visitors).toFixed(1) : "0"} ${T("per visitor")}`],
      [T("Booking clicks"), fmt(bookings), T("Sent to a bike on Riders Share")],
      [T("Booking rate"), pct(bookings, visitors), T("Visitors who clicked to book")],
    ]
      .map(([k, v, s]) => `<div class="kpi"><p>${k}</p><strong>${v}</strong><small>${s}</small></div>`)
      .join("");

    // Daily trend
    const days = [];
    for (let d = new Date(start); days.length < DAYS; d.setDate(d.getDate() + 1)) days.push(dayKey(d));
    const perDay = (list) => {
      const m = Object.fromEntries(days.map((d) => [d, 0]));
      list.forEach((h) => (h.stats || []).forEach((s) => { if (s.day in m) m[s.day] += s.daily || 0; }));
      return days.map((d) => m[d]);
    };
    lineChart($("#trend"), days, [
      { name: T("Visitors"), color: "#4a8cf0", values: perDay(pages) },
      { name: T("Clicks"), color: "#f0600a", values: perDay(events) },
    ]);

    // Bookings by bike
    const group = (list, keyFn) => {
      const m = new Map();
      list.forEach((h) => { const k = keyFn(h); m.set(k, (m.get(k) || 0) + h.count); });
      return [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
    };
    // A booking click belongs to a bike whether it came from a card, the quiz or that bike's own page.
    const bikeOf = (h) => BIKES[h.name] || BIKES[h.name.replace(/^result-rent-/, "")] || BIKES[h.page] || clickName(h.name);
    bars($("#by-bike"), group(events.filter((h) => h.kind === "booking"), bikeOf), {
      empty: "No booking clicks in this period yet.",
    });
    bars(
      $("#by-section"),
      group(events.filter((h) => h.kind !== "other"), (h) => `${pageName(h.page)} › ${sectionName(h.section)}`).slice(0, 10),
      { empty: "No clicks in this period yet." }
    );

    // Filter chips + table
    const kinds = ["all", ...Object.keys(KINDS).filter((k) => events.some((h) => h.kind === k))];
    if (!kinds.includes(FILTER)) FILTER = "all";
    $("#kind-filter").innerHTML = kinds
      .map((k) => `<button type="button" data-kind="${k}" class="${k === FILTER ? "on" : ""}">${k === "all" ? T("All") : kindName(k)}</button>`)
      .join("");
    renderTable(events);

    bars($("#sources"), statRows(STATE.refs.stats, "Direct (typed the address, bookmarks, apps)"), { alt: true });
    bars($("#campaigns"), statRows(STATE.campaigns.stats, "(none)"), {
      alt: true,
      empty: "No campaign visits yet. Share a link from the link builder to start.",
    });
    bars($("#pages"), pages.map((h) => ({ name: h.title || h.path, title: h.path, count: h.count })).slice(0, 8), { alt: true });
    bars($("#locations"), statRows(STATE.locations.stats, "Unknown"), { alt: true });
    bars($("#devices"), statRows(STATE.sizes.stats, "Unknown"), { alt: true });

    // Numbers the Instagram & content and Ask Sebas tabs build on.
    const weekdays = [0, 0, 0, 0, 0, 0, 0];
    perDay(pages).forEach((v, i) => (weekdays[new Date(days[i] + "T12:00:00").getDay()] += v));
    if (window.STUDIO)
      window.STUDIO.update(
        {
          days: DAYS, visitors, clicks, bookings, weekdays,
          byBike: group(events.filter((h) => h.kind === "booking"), bikeOf).filter((b) => Object.values(BIKES).includes(b.name)),
          countries: statRows(STATE.locations.stats, "Unknown"),
          sources: statRows(STATE.refs.stats, "Direct (typed the address, bookmarks, apps)"),
        },
        DEMO
      );
  };

  const renderTable = (events) => {
    const rows = events.filter((h) => FILTER === "all" || h.kind === FILTER).sort((a, b) => b.count - a.count);
    const max = Math.max(1, ...rows.map((r) => r.count));
    $("#links-body").innerHTML = rows.length
      ? rows
          .map(
            (h) => `<tr class="row" tabindex="0" data-id="${esc(h.path_id)}" aria-expanded="false">
          <td class="what">${esc(h.kind === "other" ? h.path : clickName(h.name))}<small>${esc(h.title || "")}</small></td>
          <td><span class="badge ${esc(h.kind)}">${esc(kindName(h.kind))}</span></td>
          <td class="where">${h.kind === "other" ? "—" : `${esc(pageName(h.page))} › ${esc(sectionName(h.section))}`}</td>
          <td class="num"><div class="count"><span class="mini"><i style="width:${((h.count / max) * 100).toFixed(1)}%"></i></span>${fmt(h.count)}</div></td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="4" class="empty">${T("No clicks in this period yet.")}</td></tr>`;
  };

  const toggleDetail = async (tr) => {
    const open = tr.nextElementSibling && tr.nextElementSibling.classList.contains("detail");
    document.querySelectorAll("#links-body tr.detail").forEach((d) => d.remove());
    document.querySelectorAll("#links-body tr.row").forEach((r) => { r.classList.remove("open"); r.setAttribute("aria-expanded", "false"); });
    if (open) return;
    tr.classList.add("open");
    tr.setAttribute("aria-expanded", "true");
    const detail = document.createElement("tr");
    detail.className = "detail";
    detail.innerHTML = `<td colspan="4"><h3>${T("Where these clicks came from")}</h3><div><p class="empty">${T("Loading…")}</p></div></td>`;
    tr.after(detail);
    try {
      const res = await api(`/stats/hits/${encodeURIComponent(tr.dataset.id)}`, { ...STATE.params, limit: 10 });
      bars(detail.querySelector("div"), statRows(res.refs, "Direct (typed the address, bookmarks, apps)"), { alt: true });
    } catch (e) {
      detail.querySelector("div").innerHTML = `<p class="empty">${T("Could not load sources:")} ${esc(e.message)}</p>`;
    }
  };

  // ---------- Link builder ----------
  const buildLink = () => {
    const src = $("#b-source").value === "other" ? slug($("#b-other").value) || "other" : $("#b-source").value;
    const camp = slug($("#b-campaign").value);
    const page = $("#b-page").value;
    const hash = page.startsWith("#") ? page : "";
    const path = hash ? "" : page;
    const q = new URLSearchParams({ utm_source: src });
    if (camp) q.set("utm_campaign", camp);
    $("#b-other-wrap").hidden = $("#b-source").value !== "other";
    $("#b-url").textContent = `https://www.miamibikesrentals.com/${path}?${q}${hash}`;
  };

  // ---------- Sign in / out ----------
  const showApp = () => {
    $("#login").hidden = true;
    $("#app").hidden = false;
    $("#demo-banner").hidden = !DEMO;
    $("#share-btn").hidden = DEMO;
    $("#signout-btn").textContent = T(DEMO ? "Exit preview" : "Sign out");
    buildLink();
    load();
  };
  const showLogin = (msg) => {
    $("#app").hidden = true;
    $("#login").hidden = false;
    $("#login-error").textContent = msg || "";
    $("#login-error").hidden = !msg;
    if (!CODE) {
      $("#login-error").textContent = T(
        "Tracking is not switched on yet: add the GoatCounter code to js/site-data.js (see README). You can still preview with sample data."
      );
      $("#login-error").hidden = false;
    }
  };
  const signOut = (msg) => {
    KEY = null;
    DEMO = false;
    storage.clear();
    if (window.STUDIO) window.STUDIO.clear();
    $("#tabs").hidden = true;
    history.replaceState(null, "", location.pathname);
    showLogin(msg);
  };

  const route = () => {
    const hash = hashParams();
    if (hash.has("demo")) {
      DEMO = true;
      return showApp();
    }
    DEMO = false;
    if (hash.get("key")) {
      KEY = hash.get("key").trim();
      storage.set(KEY, true);
      // The key stays in the address so a bookmark or home-screen icon of this page always signs in,
      // even after the browser clears its saved data.
    } else {
      KEY = storage.get();
    }
    if (KEY && CODE) showApp();
    else showLogin();
  };

  $("#login-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!CODE) return;
    KEY = $("#key").value.trim();
    storage.set(KEY, $("#remember").checked);
    $("#key").value = "";
    if ($("#remember").checked) history.replaceState(null, "", `${location.pathname}#key=${encodeURIComponent(KEY)}`);
    showApp();
  });
  $("#signout-btn").addEventListener("click", () => signOut());
  $("#demo-exit").addEventListener("click", (e) => { e.preventDefault(); signOut(); });
  $("#share-btn").addEventListener("click", () =>
    copy(`${location.origin}${location.pathname}#key=${encodeURIComponent(KEY)}&lang=${LANG}${window.STUDIO && window.STUDIO.igToken() ? "&ig=" + encodeURIComponent(window.STUDIO.igToken()) : ""}`, T("Portal link copied — anyone with it can view these stats."))
  );
  $("#range").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    DAYS = Number(b.dataset.days);
    try { localStorage.setItem("mbr-admin-days", DAYS); } catch (err) {}
    load();
  });
  $("#kind-filter").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !STATE) return;
    FILTER = b.dataset.kind;
    render();
  });
  $("#links-body").addEventListener("click", (e) => { const tr = e.target.closest("tr.row"); if (tr) toggleDetail(tr); });
  $("#links-body").addEventListener("keydown", (e) => {
    const tr = e.target.closest("tr.row");
    if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggleDetail(tr); }
  });
  $("#builder-form").addEventListener("input", buildLink);
  $("#b-copy").addEventListener("click", () => copy($("#b-url").textContent, T("Tracked link copied.")));
  let resizeT;
  window.addEventListener("resize", () => { clearTimeout(resizeT); resizeT = setTimeout(() => STATE && render(), 150); });
  window.addEventListener("hashchange", route);

  // ---------- Sample data (admin/#demo) ----------
  const Demo = (() => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const bikes = Object.keys(BIKES).length ? Object.keys(BIKES) : ["bmw-r-ninet-scrambler", "honda-nt1100"];
    const defs = [
      ...bikes.map((b, i) => [`booking/home/bikes/${b}`, 9 - i * 1.6, "https://www.riders-share.com/…"]),
      ...bikes.map((b, i) => [`booking/home/contact/${b}`, 3 - i * 0.5, "https://www.riders-share.com/…"]),
      ["riders-share/home/reviews/see-all-reviews", 4, SITE.ridersShareProfile],
      ["riders-share/home/contact/contact-us", 3.5, SITE.contactUrl],
      ["internal/home/hero/view-our-bikes", 11, "https://www.miamibikesrentals.com/#bikes"],
      ["internal/home/nav/our-bikes", 6, "https://www.miamibikesrentals.com/#bikes"],
      ["action/home/quiz/result-honda-nt1100", 4, "Quiz recommended Honda NT1100"],
      ["booking/home/quiz/result-rent-honda-nt1100", 2, "https://www.riders-share.com/…"],
      ["internal/home/bikes/harley-davidson-nightster-details", 5, "https://www.miamibikesrentals.com/rent-harley-davidson-nightster-miami.html"],
      ["booking/harley-davidson-nightster/hero/rent-top", 3, "https://www.riders-share.com/…"],
      ["action/home/nav/language-es", 3, "Español"],
      ["internal/home/nav/rent-now", 5, "https://www.miamibikesrentals.com/#bikes"],
      ["action/home/gallery/photo-sunset-ride", 4, "Open gallery photo"],
      ["action/home/reviews/show-more-reviews", 3, "Show more reviews"],
    ];
    const sources = [["instagram", 38], ["google.com", 24], ["", 19], ["facebook.com", 8], ["riders-share.com", 6], ["tiktok", 5]];
    const statsFor = (base, p) => {
      const out = [];
      const s = new Date(p.start), e = new Date(p.end);
      for (let d = new Date(s); d < e; d.setDate(d.getDate() + 1)) {
        const wk = [0, 6].includes(d.getDay()) ? 1.5 : 1;
        out.push({ day: dayKey(d), daily: Math.max(0, Math.round(base * wk * (0.5 + rand()))) });
      }
      return out;
    };
    const list = (rows) => ({ stats: rows.map(([name, count]) => ({ name, count: Math.round(count) })), more: false });
    return {
      api: async (path, p) => {
        await new Promise((r) => setTimeout(r, 150));
        seed = 7 + DAYS;
        const n = DAYS / 30;
        if (path === "/stats/hits") {
          const hits = [
            ["/", 52, "Miami Bikes Rentals | Premium Motorcycle Rentals in Miami", false],
            ...defs.map(([path, base, title]) => [path, Math.max(0.15, base * 0.3), title, true]),
          ].map(([path, base, title, event], i) => {
            const stats = statsFor(base, p);
            return { path_id: i + 1, path, title, event, count: stats.reduce((a, s) => a + s.daily, 0), stats };
          });
          return { hits: hits.sort((a, b) => b.count - a.count), total: hits.length, more: false };
        }
        if (path === "/stats/total") {
          const hits = await Demo.api("/stats/hits", p);
          const t = hits.hits.reduce((a, h) => a + h.count, 0);
          const ev = hits.hits.filter((h) => h.event).reduce((a, h) => a + h.count, 0);
          return { total: t, total_events: ev, stats: [] };
        }
        if (path === "/stats/toprefs") return list(sources.map(([s, c]) => [s, c * 20 * n]));
        if (path === "/stats/campaigns") return list([["bio-link", 120 * n], ["summer-promo", 45 * n], ["flyer-qr", 18 * n]]);
        if (path === "/stats/locations") return list([["United States", 610 * n], ["Brazil", 64 * n], ["Canada", 52 * n], ["Germany", 31 * n], ["Colombia", 27 * n]]);
        if (path === "/stats/sizes") return list([["Phones", 690 * n], ["Computer screens", 170 * n], ["Tablets", 28 * n]]);
        if (path.startsWith("/stats/hits/")) {
          const id = Number(path.split("/").pop());
          return { refs: sources.map(([s, c]) => ({ name: s, count: Math.max(1, Math.round((c / 10) * n * (0.4 + ((id * 37 + c) % 10) / 8))) })).sort((a, b) => b.count - a.count), more: false };
        }
        return { stats: [] };
      },
    };
  })();

  route();
})();
