/* Miami Bikes Rentals — client portal: Instagram, content plan and requests.
   Loaded before admin.js. admin.js calls STUDIO.update(summary) after every data load.

   Instagram: optional. Add &ig=TOKEN to the portal link (a long-lived Instagram token with
   only the "basic" and "insights" read permissions). It stays in this browser and is sent
   only to graph.instagram.com. Without it, the Instagram panel explains how to connect. */
(() => {
  "use strict";

  const SITE = window.SITE || {};
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const slug = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const es = () => document.documentElement.lang === "es";
  const L = (en, sp) => (es() ? sp : en);
  const fmt = (n) => Number(n || 0).toLocaleString("en-US");
  const locale = () => (es() ? "es-US" : "en-US");
  const SITE_URL = "https://www.miamibikesrentals.com/";
  const IG_API = "https://graph.instagram.com/v23.0";
  const IG_STORE = "mbr-ig-token";
  const LOG_STORE = "mbr-requests";

  let SUM = null; // latest numbers from the dashboard
  let DEMO = false;
  let IG = null; // loaded Instagram data
  let IG_ERR = "";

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
      .catch(() => window.prompt(L("Copy this:", "Copia esto:"), text));

  // ---------- Tabs ----------
  const VIEWS = ["stats", "studio", "ask"];
  const show = (v, redraw) => {
    if (!VIEWS.includes(v)) v = "stats";
    VIEWS.forEach((k) => {
      $(`#view-${k}`).hidden = k !== v;
    });
    document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.view === v));
    try { sessionStorage.setItem("mbr-admin-view", v); } catch (e) {}
    if (v === "stats" && redraw) window.dispatchEvent(new Event("resize")); // redraw the chart at its real width
  };
  $("#tabs").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) show(b.dataset.view, true);
  });

  // ---------- Instagram ----------
  const igToken = () => {
    const h = new URLSearchParams(location.hash.slice(1)).get("ig");
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(IG_STORE) || "null"); } catch (e) {}
    if (h && (!saved || saved.from !== h)) {
      saved = { token: h.trim(), from: h, at: Date.now() };
      try { localStorage.setItem(IG_STORE, JSON.stringify(saved)); } catch (e) {}
    }
    return saved;
  };
  const igGet = async (path, params, token) => {
    const q = new URLSearchParams({ ...params, access_token: token });
    const res = await fetch(`${IG_API}${path}?${q}`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error((body.error && body.error.message) || `Instagram ${res.status}`), { code: body.error && body.error.code });
    return body;
  };
  const breakdown = (res) => {
    const r = (((res.data || [])[0] || {}).total_value || {}).breakdowns;
    return ((r && r[0] && r[0].results) || [])
      .map((x) => ({ name: (x.dimension_values || []).join(", "), count: x.value }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  };
  const loadInstagram = async () => {
    if (DEMO) return (IG = demoInstagram());
    const saved = igToken();
    if (!saved) return (IG = null);
    let token = saved.token;
    // Instagram tokens last 60 days; renew quietly once a week so the connection does not lapse.
    if (Date.now() - saved.at > 7 * 864e5) {
      try {
        const r = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(token)}`).then((x) => x.json());
        if (r.access_token) {
          token = r.access_token;
          localStorage.setItem(IG_STORE, JSON.stringify({ token, from: saved.from, at: Date.now() }));
        }
      } catch (e) {}
    }
    const me = await igGet("/me", { fields: "username,followers_count,media_count" }, token);
    const media = await igGet("/me/media", { fields: "id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count", limit: 12 }, token);
    const posts = await Promise.all(
      (media.data || []).map(async (m) => {
        const p = { ...m, reach: null, saved: null, shares: null };
        try {
          const ins = await igGet(`/${m.id}/insights`, { metric: "reach,saved,shares" }, token);
          (ins.data || []).forEach((d) => (p[d.name] = (d.values && d.values[0] && d.values[0].value) ?? (d.total_value && d.total_value.value) ?? null));
        } catch (e) {}
        return p;
      })
    );
    const demo = (by) =>
      igGet("/me/insights", { metric: "follower_demographics", period: "lifetime", metric_type: "total_value", breakdown: by }, token).then(breakdown).catch(() => []);
    const [cities, countries] = await Promise.all([demo("city"), demo("country")]);
    IG = { me, posts, cities, countries };
  };
  const demoInstagram = () => {
    const caps = [
      ["Sunset ride on the Scrambler", "REELS", 4200, 310, 41, 58, 2],
      ["Which one would you take out this weekend?", "CAROUSEL_ALBUM", 2900, 214, 37, 22, 5],
      ["Handing the keys to our riders from São Paulo", "REELS", 3600, 268, 29, 44, 8],
      ["Nightster, washed and ready", "IMAGE", 1500, 121, 9, 6, 11],
      ["Honda NT1100: all-day comfort", "REELS", 2400, 187, 18, 25, 14],
      ["Two-up ride, zero stress", "IMAGE", 1200, 96, 7, 4, 18],
    ];
    const now = Date.now();
    return {
      me: { username: "miamibikesrentals", followers_count: 3480, media_count: 212 },
      posts: caps.map(([caption, media_product_type, reach, like_count, saved, shares, ago], i) => ({
        id: i, caption, media_product_type, media_type: media_product_type === "REELS" ? "VIDEO" : media_product_type,
        reach, like_count, saved, shares, comments_count: Math.round(like_count / 14),
        timestamp: new Date(new Date(now - ago * 864e5).setHours(18 + (i % 3), 0, 0, 0)).toISOString(), permalink: "#",
      })),
      cities: [["Miami, Florida", 910], ["Miami Beach, Florida", 340], ["Fort Lauderdale, Florida", 260], ["New York, New York", 190], ["São Paulo, Brazil", 150], ["Bogotá, Colombia", 120]].map(([name, count]) => ({ name, count })),
      countries: [["US", 2310], ["BR", 290], ["CO", 210], ["CA", 160], ["DE", 110]].map(([name, count]) => ({ name, count })),
    };
  };

  const regionName = (code) => {
    try { return new Intl.DisplayNames([locale()], { type: "region" }).of(code) || code; } catch (e) { return code; }
  };
  const barList = (rows) => {
    if (!rows.length) return `<p class="empty">${L("Instagram shows this once the account has 100 followers.", "Instagram muestra esto cuando la cuenta tiene 100 seguidores.")}</p>`;
    const max = Math.max(...rows.map((r) => r.count), 1);
    return `<ul class="bars alt">${rows
      .map((r) => `<li><span class="name">${esc(r.name)}</span><span class="val">${fmt(r.count)}</span><span class="track"><span class="fill" style="width:${((r.count / max) * 100).toFixed(1)}%"></span></span></li>`)
      .join("")}</ul>`;
  };
  const postKind = (p) => (p.media_product_type === "REELS" ? "Reel" : p.media_type === "CAROUSEL_ALBUM" || p.media_product_type === "CAROUSEL_ALBUM" ? L("Carousel", "Carrusel") : p.media_type === "VIDEO" ? "Video" : L("Photo", "Foto"));
  const score = (p) => (p.reach || 0) + 20 * ((p.saved || 0) + (p.shares || 0)) + 2 * (p.like_count || 0);

  const renderInstagram = () => {
    const el = $("#ig-panel");
    if (IG_ERR) {
      el.innerHTML = `<p class="load-error">${L("Instagram did not answer: ", "Instagram no respondió: ")}${esc(IG_ERR)}. ${L("The connection may have expired — ask Sebas for a new link.", "La conexión pudo haber vencido: pídele a Sebas un enlace nuevo.")}</p>`;
      return;
    }
    if (!IG) {
      el.innerHTML = `<div class="connect">
        <div>
          <h3>${L("Instagram is not connected yet", "Instagram todavía no está conectado")}</h3>
          <p class="muted">${L(
            "Once connected, this panel shows your followers, the cities they live in, and which posts and reels reached the most people — next to the website clicks they produced.",
            "Cuando se conecte, este panel muestra tus seguidores, las ciudades donde viven y qué publicaciones y reels llegaron a más gente, junto a los clics que produjeron en la página."
          )}</p>
          <p class="muted">${L(
            "Sebas connects it once (about 15 minutes). The account must be a Business or Creator account, which is free to switch to in Instagram settings.",
            "Sebas lo conecta una sola vez (unos 15 minutos). La cuenta debe ser de Empresa o Creador; el cambio es gratis en la configuración de Instagram."
          )}</p>
        </div>
        <a class="btn btn-ghost btn-sm" href="#demo&lang=${es() ? "es" : "en"}" target="_blank" rel="noopener">${L("See an example", "Ver un ejemplo")}</a>
      </div>`;
      return;
    }
    const posts = IG.posts.slice().sort((a, b) => score(b) - score(a));
    const best = posts[0];
    const when = (p) => new Date(p.timestamp).toLocaleDateString(locale(), { weekday: "long", hour: "numeric" });
    el.innerHTML = `
      <div class="ig-head">
        <div class="kpi"><p>@${esc(IG.me.username)}</p><strong>${fmt(IG.me.followers_count)}</strong><small>${L("Followers", "Seguidores")}</small></div>
        <div class="kpi"><p>${L("Posts", "Publicaciones")}</p><strong>${fmt(IG.me.media_count)}</strong><small>${L("In total", "En total")}</small></div>
        <div class="kpi"><p>${L("Best recent post", "Mejor publicación reciente")}</p><strong>${best ? fmt(best.reach) : "—"}</strong><small>${best ? `${L("people reached", "personas alcanzadas")} · ${esc(when(best))}` : ""}</small></div>
      </div>
      <h3 class="sub">${L("Recent posts, best first", "Publicaciones recientes, la mejor primero")}</h3>
      <div class="table-wrap"><table class="links posts">
        <thead><tr><th>${L("Post", "Publicación")}</th><th>${L("Type", "Tipo")}</th><th>${L("Published", "Publicado")}</th><th class="num">${L("Reached", "Alcance")}</th><th class="num">${L("Likes", "Me gusta")}</th><th class="num">${L("Saved", "Guardados")}</th><th class="num">${L("Shared", "Compartidos")}</th></tr></thead>
        <tbody>${posts
          .map(
            (p) => `<tr>
            <td class="what">${p.permalink && p.permalink !== "#" ? `<a href="${esc(p.permalink)}" target="_blank" rel="noopener">` : "<span>"}${esc((p.caption || L("(no caption)", "(sin texto)")).slice(0, 70))}${p.permalink && p.permalink !== "#" ? "</a>" : "</span>"}</td>
            <td><span class="badge">${esc(postKind(p))}</span></td>
            <td class="where">${esc(when(p))}</td>
            <td class="num">${p.reach == null ? "—" : fmt(p.reach)}</td><td class="num">${fmt(p.like_count)}</td>
            <td class="num">${p.saved == null ? "—" : fmt(p.saved)}</td><td class="num">${p.shares == null ? "—" : fmt(p.shares)}</td>
          </tr>`
          )
          .join("")}</tbody></table></div>
      <div class="grid-2 ig-geo">
        <div><h3 class="sub">${L("Cities your followers live in", "Ciudades donde viven tus seguidores")}</h3>${barList(IG.cities)}</div>
        <div><h3 class="sub">${L("Countries", "Países")}</h3>${barList(IG.countries.map((c) => ({ ...c, name: regionName(c.name) })))}</div>
      </div>`;
  };

  // ---------- Content ideas ----------
  const bikeData = (name) => (SITE.bikes || []).find((b) => b.name === name) || {};
  const bikeLink = (name, campaign) => {
    const page = name ? `rent-${slug(name)}-miami.html` : "";
    return `${SITE_URL}${page}?utm_source=instagram&utm_campaign=${campaign}`;
  };
  const WEEKDAYS = () => [0, 1, 2, 3, 4, 5, 6].map((d) => new Date(2024, 0, 7 + d).toLocaleDateString(locale(), { weekday: "long" }));

  const ideas = () => {
    const s = SUM || {};
    const all = (SITE.bikes || []).map((b) => b.name);
    const booked = s.byBike || [];
    const top = (booked[0] && booked[0].name) || all[0] || "";
    const counts = Object.fromEntries(booked.map((b) => [b.name, b.count]));
    const low = all.filter((n) => n !== top).sort((a, b) => (counts[a] || 0) - (counts[b] || 0))[0] || "";
    const abroad = (s.countries || []).filter((c) => !/^united states|^estados unidos|unknown|desconocido/i.test(c.name))[0];
    const igCity = IG && IG.cities && IG.cities[0] && IG.cities[0].name.split(",")[0];
    const bestPost = IG && IG.posts.slice().sort((a, b) => score(b) - score(a))[0];
    const lowBike = bikeData(low);
    const lowWhy = (es() && lowBike.es && (lowBike.es.bestFor || lowBike.es.who)) || lowBike.bestFor || lowBike.who || "";
    const out = [];

    if (top)
      out.push({
        format: "Reel · 15–20 s",
        title: L(`Show off the ${top}`, `Luce la ${top}`),
        why: booked.length
          ? L(`It is the bike people click to book the most (${fmt(counts[top])} clicks in this period).`, `Es la moto que más gente toca para reservar (${fmt(counts[top])} clics en este periodo).`)
          : L("It is your headline bike.", "Es tu moto principal."),
        shots: [
          L("Close-up: key turns, engine starts. Keep the real sound.", "De cerca: gira la llave y arranca el motor. Deja el sonido real."),
          L("Slow walk around the bike, low angle, 4 seconds.", "Camina despacio alrededor de la moto, desde abajo, 4 segundos."),
          L("One riding clip by the water at sunset.", "Un clip rodando junto al agua al atardecer."),
          L("Last frame: text “Rent it today — link in bio”.", "Último cuadro: texto «Réntala hoy — enlace en la bio»."),
        ],
        caption: L(`The ${top} is ready for you in Miami. Pick your dates — link in bio. 🏍️`, `La ${top} te espera en Miami. Elige tus fechas — enlace en la bio. 🏍️`),
        link: bikeLink(top, `reel-${slug(top)}`),
      });
    if (low)
      out.push({
        format: L("Carousel · 4 photos", "Carrusel · 4 fotos"),
        title: L(`3 reasons to ride the ${low}`, `3 razones para rodar la ${low}`),
        why: L("It gets the fewest booking clicks, so it needs the push.", "Es la que menos clics de reserva recibe; necesita el empujón."),
        shots: [
          L("Photo 1: the whole bike, clean background, big title.", "Foto 1: la moto completa, fondo limpio, título grande."),
          L("Photos 2–4: one reason each (seat, luggage, how it rides). Few words, big letters.", "Fotos 2–4: una razón en cada una (asiento, equipaje, cómo se maneja). Pocas palabras, letra grande."),
          lowWhy ? L(`Use what the website already says: “${lowWhy}”`, `Usa lo que ya dice la página: «${lowWhy}»`) : L("End with the price per day if you want to show it.", "Termina con el precio por día si lo quieres mostrar."),
        ],
        caption: L(`Not everyone knows the ${low}. Here is why riders love it. Link in bio.`, `No todos conocen la ${low}. Por esto les encanta a los que la ruedan. Enlace en la bio.`),
        link: bikeLink(low, `carousel-${slug(low)}`),
      });
    if (abroad)
      out.push({
        format: "Reel · 20 s",
        title: L(`Visiting Miami from ${abroad.name}?`, `¿Vienes a Miami desde ${abroad.name}?`),
        why: L(`${abroad.name} is your top country outside the US (${fmt(abroad.count)} visitors).`, `${abroad.name} es tu país principal fuera de EE. UU. (${fmt(abroad.count)} visitantes).`),
        shots: [
          L("You on camera, bike behind you. Say the country in the first 2 seconds.", "Tú en cámara con la moto detrás. Nombra el país en los primeros 2 segundos."),
          L("Answer the 3 questions tourists always ask you (license, deposit, how to book).", "Responde las 3 preguntas que siempre te hacen los turistas (licencia, depósito, cómo reservar)."),
          L("Put each answer as text on screen. Many people watch without sound.", "Pon cada respuesta en texto en pantalla. Mucha gente mira sin sonido."),
        ],
        caption: L(`Coming to Miami from ${abroad.name}? Renting a motorcycle is easier than you think. Link in bio.`, `¿Vienes a Miami desde ${abroad.name}? Rentar una moto es más fácil de lo que piensas. Enlace en la bio.`),
        link: bikeLink("", `visit-${slug(abroad.name)}`),
      });
    out.push({
      format: L("Story · poll", "Historia · encuesta"),
      title: L("“Which bike are you?”", "«¿Qué moto eres tú?»"),
      why: L("Stories with a poll get replies, and the quiz on the site turns them into bookings.", "Las historias con encuesta reciben respuestas, y el quiz de la página las convierte en reservas."),
      shots: [
        L("Photo of two bikes side by side.", "Foto de dos motos, una al lado de la otra."),
        L("Add the poll sticker with both names.", "Agrega la encuesta con los dos nombres."),
        L("Next story: “Take the 20-second quiz” with the link sticker.", "Siguiente historia: «Haz el quiz de 20 segundos» con el sticker de enlace."),
      ],
      caption: L("Take the quiz and find your bike.", "Haz el quiz y encuentra tu moto."),
      link: `${SITE_URL}?utm_source=instagram&utm_campaign=story-quiz#quiz`,
    });
    out.push({
      format: "Reel · 15 s",
      title: L("Handing over the keys", "La entrega de llaves"),
      why: bestPost && /key|llave|rider|cliente/i.test(bestPost.caption || "")
        ? L("Your best recent post was about a customer. Do it again.", "Tu mejor publicación reciente fue sobre un cliente. Repítelo.")
        : L("Real customers build trust faster than any photo of the bike alone.", "Los clientes reales generan más confianza que cualquier foto de la moto sola."),
      shots: [
        L("Ask the customer first if you can film them.", "Primero pregúntale al cliente si lo puedes grabar."),
        L("Film the handshake, the helmet going on, the first start.", "Graba el saludo, cuando se pone el casco y el primer arranque."),
        L("Text on screen: where they are visiting from.", "Texto en pantalla: de dónde viene."),
      ],
      caption: L("Another happy rider on the road. Who is next? Link in bio.", "Otro rider feliz en la calle. ¿Quién sigue? Enlace en la bio."),
      link: bikeLink("", "reel-customer"),
    });
    out.push({
      format: L("Story · 3 clips", "Historia · 3 clips"),
      title: L("Getting a bike ready", "Preparando una moto"),
      why: igCity
        ? L(`Most of your followers are in ${igCity}: show them the care behind each rental.`, `La mayoría de tus seguidores está en ${igCity}: muéstrales el cuidado detrás de cada renta.`)
        : L("People worry about the condition of a rental. Show them.", "A la gente le preocupa el estado de una moto rentada. Muéstraselo."),
      shots: [
        L("Clip 1: washing. Clip 2: checking tires and chain. Clip 3: bike shining, ready.", "Clip 1: lavado. Clip 2: revisando llantas y cadena. Clip 3: la moto brillando, lista."),
        L("Add the text “Ready for this weekend”.", "Agrega el texto «Lista para este fin de semana»."),
      ],
      caption: L("Every bike is checked and cleaned before every ride.", "Cada moto se revisa y se limpia antes de cada salida."),
      link: bikeLink("", "story-prep"),
    });
    return out;
  };

  const schedule = (list) => {
    const s = SUM || {};
    const wd = s.weekdays || [];
    const days = WEEKDAYS();
    const busiest = wd.some((v) => v > 0) ? wd.indexOf(Math.max(...wd)) : 6; // default: Saturday
    const d = (offset) => days[(busiest + 7 + offset) % 7];
    const pick = (i) => (list[i] ? list[i].title : "");
    const eve = L("6–8 pm", "6–8 pm");
    return {
      note: wd.some((v) => v > 0)
        ? L(`Your website is busiest on ${days[busiest]}s, so the main reel goes out the evening before.`, `Tu página tiene más visitas los ${days[busiest]}; por eso el reel principal sale la tarde anterior.`)
        : L("No visit data yet, so this plan assumes weekends are busiest.", "Aún no hay datos de visitas; este plan asume que el fin de semana es lo más fuerte."),
      rows: [
        [d(-4), eve, L("Story", "Historia"), pick(3)],
        [d(-3), eve, list[1] ? list[1].format.split(" · ")[0] : "Post", pick(1)],
        [d(-1), eve, "Reel", pick(0)],
        [d(0), L("Morning", "Por la mañana"), L("Story", "Historia"), L("What is available today + link", "Qué hay disponible hoy + enlace")],
        [d(1), L("During the day", "Durante el día"), L("Story", "Historia"), L("Customers riding (repost their stories)", "Clientes rodando (comparte sus historias)")],
      ],
    };
  };

  const VIDEO_TIPS = () => [
    L("Hold the phone upright (vertical). Wipe the lens first.", "Sostén el teléfono en vertical. Limpia el lente primero."),
    L("The first 2 seconds decide everything: start with movement or the engine sound.", "Los primeros 2 segundos lo deciden todo: empieza con movimiento o con el sonido del motor."),
    L("Keep it 15 to 25 seconds. Three or four short clips beat one long one.", "Que dure de 15 a 25 segundos. Tres o cuatro clips cortos valen más que uno largo."),
    L("Film early morning or the hour before sunset. Midday sun looks harsh.", "Graba temprano o en la hora antes del atardecer. El sol de mediodía se ve duro."),
    L("Add words on screen: many people watch with the sound off.", "Pon texto en pantalla: mucha gente mira sin sonido."),
    L("Always end with what to do: “Link in bio”.", "Termina siempre diciendo qué hacer: «Enlace en la bio»."),
    L("Edit inside Instagram itself. No extra app needed.", "Edita dentro del mismo Instagram. No hace falta otra app."),
    L("Use the link shown with each idea. Then the Campaigns panel tells you which post brought visitors.", "Usa el enlace que aparece con cada idea. Así el panel de Campañas te dice qué publicación trajo visitas."),
  ];

  const renderStudio = () => {
    renderInstagram();
    const list = ideas();
    $("#ideas").innerHTML = list
      .map(
        (i, k) => `<article class="idea">
        <header><span class="badge booking">${esc(i.format)}</span><h3>${esc(i.title)}</h3></header>
        <p class="why">${L("Why", "Por qué")}: ${esc(i.why)}</p>
        <ol>${i.shots.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>
        <p class="cap">“${esc(i.caption)}”</p>
        <div class="idea-actions">
          <button class="btn btn-ghost btn-sm" type="button" data-copy="cap" data-i="${k}">${L("Copy text", "Copiar texto")}</button>
          <button class="btn btn-ghost btn-sm" type="button" data-copy="link" data-i="${k}">${L("Copy tracked link", "Copiar enlace medible")}</button>
          <button class="btn btn-ghost btn-sm" type="button" data-copy="ask" data-i="${k}">${L("Ask Sebas for help", "Pedir ayuda a Sebas")}</button>
        </div>
      </article>`
      )
      .join("");
    $("#ideas").onclick = (e) => {
      const b = e.target.closest("button[data-copy]");
      if (!b) return;
      const i = list[Number(b.dataset.i)];
      if (b.dataset.copy === "cap") copy(i.caption, L("Text copied.", "Texto copiado."));
      else if (b.dataset.copy === "link") copy(i.link, L("Link copied — put it in your bio or story.", "Enlace copiado: ponlo en tu bio o en la historia."));
      else {
        show("ask");
        setType("content");
        $("#ask-text").value = L(`I want to make this one: “${i.title}”. I need help with: `, `Quiero hacer esta: «${i.title}». Necesito ayuda con: `);
        $("#ask-text").focus();
      }
    };
    const plan = schedule(list);
    $("#plan").innerHTML = `<p class="muted plan-note">${esc(plan.note)} ${L("Treat the hours as a starting point and keep what works.", "Toma las horas como punto de partida y quédate con lo que funcione.")}</p>
      <div class="table-wrap"><table class="links"><thead><tr><th>${L("Day", "Día")}</th><th>${L("Time", "Hora")}</th><th>${L("Format", "Formato")}</th><th>${L("What to post", "Qué publicar")}</th></tr></thead>
      <tbody>${plan.rows.map((r) => `<tr><td class="what day">${esc(r[0])}</td><td class="where">${esc(r[1])}</td><td><span class="badge">${esc(r[2])}</span></td><td>${esc(r[3])}</td></tr>`).join("")}</tbody></table></div>`;
    $("#video-tips").innerHTML = `<ol class="tips">${VIDEO_TIPS().map((t) => `<li>${esc(t)}</li>`).join("")}</ol>`;
  };

  // ---------- Requests to Sebas ----------
  const TYPES = () => ({
    change: L("Change on the website", "Cambio en la página"),
    content: L("Content idea / help", "Idea o ayuda con contenido"),
    question: L("Question", "Pregunta"),
    problem: L("Something is broken", "Algo no funciona"),
  });
  let TYPE = "change";
  const setType = (t) => {
    TYPE = t;
    document.querySelectorAll("#ask-type button").forEach((b) => b.classList.toggle("on", b.dataset.type === t));
  };
  const message = () => {
    const text = $("#ask-text").value.trim();
    const date = new Date().toLocaleDateString(locale(), { year: "numeric", month: "long", day: "numeric" });
    const s = SUM;
    return [
      `📋 ${L("Request", "Pedido")} — Miami Bikes Rentals`,
      `${L("Type", "Tipo")}: ${TYPES()[TYPE]}`,
      `${L("Date", "Fecha")}: ${date}`,
      "",
      text,
      "",
      s && !DEMO ? `(${L("Last", "Últimos")} ${s.days} ${L("days", "días")}: ${fmt(s.visitors)} ${L("visitors", "visitantes")}, ${fmt(s.bookings)} ${L("booking clicks", "clics de reserva")})` : "",
      L("— For Claude Code: work in the MiamiBikesRental repo and show Sebas before publishing.", "— Para Claude Code: trabajar en el repo MiamiBikesRental y mostrarle a Sebas antes de publicar."),
    ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
  };
  const log = () => { try { return JSON.parse(localStorage.getItem(LOG_STORE) || "[]"); } catch (e) { return []; } };
  const remember = () => {
    const list = [{ type: TYPE, text: $("#ask-text").value.trim(), at: Date.now() }, ...log()].slice(0, 20);
    try { localStorage.setItem(LOG_STORE, JSON.stringify(list)); } catch (e) {}
    renderLog();
  };
  const renderLog = () => {
    const list = log();
    $("#ask-log").innerHTML = list.length
      ? `<ul class="log">${list
          .map((r) => `<li><span class="badge">${esc(TYPES()[r.type] || r.type)}</span><span>${esc(r.text)}</span><small>${new Date(r.at).toLocaleDateString(locale(), { month: "short", day: "numeric" })}</small></li>`)
          .join("")}</ul>`
      : `<p class="empty">${L("Nothing sent from this device yet.", "Todavía no has enviado nada desde este dispositivo.")}</p>`;
  };
  const answers = () => {
    const s = SUM || {};
    const bikes = s.byBike || [];
    const src = s.sources || [];
    const total = src.reduce((a, r) => a + r.count, 0);
    const ig = src.filter((r) => /instagram/i.test(r.name)).reduce((a, r) => a + r.count, 0);
    const list = ideas();
    const none = L("There is not enough data yet. Check again in a few days.", "Todavía no hay datos suficientes. Vuelve a mirar en unos días.");
    return [
      [L("What should I post this week?", "¿Qué publico esta semana?"),
        list[0] ? L(`Start with: “${list[0].title}” (${list[0].format}). ${list[0].why} The full plan is in the Instagram & content tab.`, `Empieza con: «${list[0].title}» (${list[0].format}). ${list[0].why} El plan completo está en la pestaña Instagram y contenido.`) : none],
      [L("Which bike should I promote?", "¿Qué moto debo promocionar?"),
        bikes.length
          ? L(`${bikes[0].name} gets the most booking clicks (${fmt(bikes[0].count)}). Feature it to sell more of what already works${bikes.length > 1 ? `, and give ${bikes[bikes.length - 1].name} a push: it gets the fewest (${fmt(bikes[bikes.length - 1].count)})` : ""}.`,
              `La ${bikes[0].name} recibe más clics de reserva (${fmt(bikes[0].count)}). Muéstrala para vender más de lo que ya funciona${bikes.length > 1 ? `, y dale un empujón a la ${bikes[bikes.length - 1].name}: es la que menos recibe (${fmt(bikes[bikes.length - 1].count)})` : ""}.`)
          : none],
      [L("Where do my visitors come from?", "¿De dónde viene mi gente?"),
        (s.countries || []).length
          ? L(`Top countries: ${s.countries.slice(0, 3).map((c) => `${c.name} (${fmt(c.count)})`).join(", ")}. They arrive mostly from: ${src.slice(0, 3).map((r) => r.name).join(", ")}.`,
              `Países principales: ${s.countries.slice(0, 3).map((c) => `${c.name} (${fmt(c.count)})`).join(", ")}. Llegan sobre todo desde: ${src.slice(0, 3).map((r) => r.name).join(", ")}.`)
          : none],
      [L("Is Instagram working?", "¿Está funcionando Instagram?"),
        total
          ? L(`Instagram sent ${fmt(ig)} of ${fmt(total)} visits with a known source (${Math.round((ig / total) * 100)}%). Use the tracked links so every post is counted.`,
              `Instagram trajo ${fmt(ig)} de ${fmt(total)} visitas con origen conocido (${Math.round((ig / total) * 100)}%). Usa los enlaces medibles para que cada publicación cuente.`)
          : none],
    ];
  };
  const renderAsk = () => {
    $("#ask-type").innerHTML = Object.entries(TYPES()).map(([k, v]) => `<button type="button" data-type="${k}" class="${k === TYPE ? "on" : ""}">${esc(v)}</button>`).join("");
    const qa = answers();
    $("#quick").innerHTML = qa.map(([q], i) => `<button type="button" data-q="${i}">${esc(q)}</button>`).join("");
    $("#quick").onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const [q, a] = qa[Number(b.dataset.q)];
      $("#quick-answer").innerHTML = `<p class="bubble q">${esc(q)}</p><p class="bubble a">${esc(a)}</p>`;
    };
    renderLog();
  };
  $("#ask-type").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setType(b.dataset.type); });
  const ready = () => {
    if ($("#ask-text").value.trim()) return true;
    toast(L("Write your message first.", "Primero escribe tu mensaje."));
    $("#ask-text").focus();
    return false;
  };
  $("#ask-wa").addEventListener("click", () => {
    if (!ready()) return;
    const num = String((SITE.requests || {}).whatsapp || "").replace(/\D/g, "");
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(message())}`, "_blank", "noopener");
    remember();
  });
  $("#ask-copy").addEventListener("click", () => {
    if (!ready()) return;
    copy(message(), L("Message copied — paste it to Sebas.", "Mensaje copiado: pégaselo a Sebas."));
    remember();
  });

  // ---------- Public ----------
  window.STUDIO = {
    update: async (summary, demo) => {
      SUM = summary;
      DEMO = !!demo;
      $("#tabs").hidden = false;
      let v = "stats";
      try { v = sessionStorage.getItem("mbr-admin-view") || "stats"; } catch (e) {}
      show(v);
      renderStudio();
      renderAsk();
      if (IG && !DEMO === !IG.demo) return;
      IG_ERR = "";
      try {
        await loadInstagram();
        if (IG) IG.demo = DEMO;
      } catch (err) {
        IG = null;
        IG_ERR = err.message === "Failed to fetch" ? L("no connection", "sin conexión") : err.message;
      }
      renderStudio();
      renderAsk();
    },
    igToken: () => { const t = igToken(); return t ? t.from : ""; },
    clear: () => { IG = null; try { localStorage.removeItem(IG_STORE); } catch (e) {} },
  };
})();
