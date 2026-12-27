# Miami Bikes Rentals

Static website for **www.miamibikesrentals.com** — plain HTML/CSS/JS, no build step, no monthly fees.

## Editing content
Almost everything lives in **`js/site-data.js`**: bikes, Riders Share links, gallery, reviews, the quiz
recommendations ("who", "bestFor"), comparison facts, "How it works", "What's included" and the FAQ.
Each text has its Spanish version next to it (`es`). Fixed interface text in Spanish is in `js/i18n.js`.

| Setting in `js/site-data.js` | What it does |
|---|---|
| `published.how` / `published.faq` | `false` = hidden from the public, visible only at `/?preview=1`. Set to `true` to publish. |
| `whatsapp` | Number with country code, digits only. Empty = no WhatsApp button. |
| `rating.count` | Total Riders Share reviews, shown as "5.0 · 45 reviews". Empty = no count. |
| `delivery` | Extra line under "What's included". Empty = hidden. |
| `riders` | Customer photos for the Rider Wall. Empty = section hidden. |
| bike `photos` / `video` | Extra pictures and an mp4 for that bike's page. |

**Bike pages**: each bike has its own page, `rent-<bike-name>-miami.html`, drawn from its entry in
`js/site-data.js`. Adding a bike means copying one of those files, changing the title, description and
`data-bike` to the new bike, and adding the page to `sitemap.xml`.

**3D bikes**: the bikes in "Our Bikes" are the real photos, prepared as studio shots. Each bike needs three files in
`assets/bikes3d/`, named after its page: `<bike-name>.webp` (1500 px wide, transparent, with its floor shadow),
`<bike-name>-sm.webp` (the same at 800 px) and `<bike-name>-depth.webp` (grey picture of the same shape: light = close,
dark = far). Without them the card shows the bike's normal photo. `js/bike3d.js` does the turning; visitors with
"reduce motion" on see a still picture.

**Full 360 turn**: put the frames of a walk-around video in `assets/spin/<bike-name>/` as `01.jpg`, `02.jpg`… and add
`spin: { path: "assets/spin/<bike-name>/", frames: 36 }` to that bike in `js/site-data.js`.

**Language**: English by default; Spanish for Spanish-language browsers, the menu toggle, or `?lang=es`.

## Click tracking & the client portal
Every link and button click on the site is recorded as an event named
`<kind>/<page>/<section>/<name>`, for example:

| Event | Meaning |
|---|---|
| `booking/home/bikes/honda-nt1100` | "Rent this bike" on the Honda card |
| `booking/home/contact/honda-nt1100` | Honda link in the Contact section |
| `riders-share/home/reviews/see-all-reviews` | Riders Share profile button |
| `internal/home/nav/reviews` | "Reviews" in the top menu |
| `action/home/quiz/result-honda-nt1100` | The quiz recommended the Honda |
| `booking/honda-nt1100/hero/rent-top` | "See price & dates" on the Honda page |
| `action/home/gallery/photo-<label>` | Opened a gallery photo |

Each click also carries the visitor's **traffic source** (Instagram, google.com, a `utm_source`, or "direct"),
so the portal can show which sources lead to which clicks. Override a name with `data-track="..."`, or skip
an element with `data-track="off"`.

### Client portal — `www.miamibikesrentals.com/admin/`
A private dashboard showing visitors, clicks per day, booking clicks per bike, clicks by part of the site,
every link clicked (select one to see where those clicks came from), traffic sources, campaigns,
locations, devices, plus a tracked-link builder for Instagram/ads/flyers. Preview it with sample data
at `/admin/#demo`. It is not linked from the site and is hidden from search engines.

**One-time setup (GoatCounter — free, no cookie banner needed)**
1. Sign up at https://www.goatcounter.com/signup and pick a code, e.g. `miamibikesrentals`.
2. In `js/site-data.js` set `analytics: { goatcounter: "miamibikesrentals", ga4: "" }` and push.
3. In GoatCounter go to **Settings → API → New API key**, tick only **Read statistics**, and copy the key.
4. Your client's portal link is
   `https://www.miamibikesrentals.com/admin/#key=PASTE_KEY_HERE`
   (or open `/admin/`, paste the key, then use **Copy portal link**). Add `&lang=es` to the end to open it in Spanish;
   the dashboard also has an Español / English button.
   Opening the link signs them in. They can bookmark it or add it to their phone's home screen. The key sits after `#`, so it is
   never sent to any server, but anyone holding the link can view the stats. To revoke access, delete the key in
   GoatCounter and send a new link.

**Client portal relay (needed for the portal to load real numbers)**
GoatCounter's API does not allow web pages on other sites to read it (no CORS), so the portal reads
through a free Cloudflare Worker:
1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Create Worker**, name it `mbr-stats`, **Deploy**.
2. **Edit code**, replace everything with `relay/goatcounter-relay.js`, **Deploy**.
3. Copy the worker address (like `https://mbr-stats.NAME.workers.dev`) into `statsRelay` in
   `js/site-data.js` and push. The relay stores no key; the portal link's key is still what signs in.

**Google Analytics 4 (optional, in addition)**: put the `G-XXXXXXX` ID in `ga4`. Clicks arrive as
`booking_click` / `site_click` events with `link_label`, `link_url`, `traffic_source` and `campaign`
parameters. The portal reads GoatCounter only.

## Images to add
Put these files in place (names must match, or edit the paths in `js/site-data.js`):

| File | Used for |
|---|---|
| `assets/images/logo.jpg` / `logo-icon.png` | Logo (hero + contact) / round icon (nav, footer) |
| `assets/images/bmw-r1300gs.jpg` (`-2`, `-3`) | BMW R 1300 GS photos |
| `assets/images/bmw-r-ninet-scrambler.jpg` | Bike card |
| `assets/images/honda-nt1100.jpg` | Bike card |
| `assets/images/harley-nightster.jpg` | Bike card |
| `assets/images/bmw-f800gs.jpg` | Bike card |
| Extra gallery photos/videos | Add anywhere under `assets/` and list them in `gallery` in `js/site-data.js` |

## Publishing free on GitHub Pages with your domain
1. Repo **Settings → Pages** → Source: *Deploy from a branch*, pick the `claude/serene-davinci-cdsjlo` branch (or `main` if you rename it), folder `/ (root)`.
2. The `CNAME` file already contains `www.miamibikesrentals.com` (the bare `miamibikesrentals.com` will redirect to it).
3. At your domain registrar, set DNS:
   - `A` records for `@` → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - `CNAME` for `www` → `sebastianpereirarueda-lab.github.io`
   - Remove any old Base44 records.
4. Back in Settings → Pages, tick **Enforce HTTPS** once the certificate is issued.

Netlify, Vercel or Cloudflare Pages also work: just point them at this folder.

## Preview locally
Open `index.html` in a browser, or run `python3 -m http.server` and visit http://localhost:8000.

## Dashboard: Instagram, content plan and requests

The client portal (`/admin/`) has two more tabs, built in `admin/studio.js`:

- **Instagram & content** – content ideas, a posting schedule and filming tips generated from the
  site's own numbers (most and least booked bike, top visitor country, busiest weekday). Each idea
  carries a tracked link, so the Campaigns panel shows which post brought visitors.
- **Ask Sebas** – the owner writes a request and sends it by WhatsApp (or copies it). Set
  `requests: { whatsapp: "1305..." }` in `js/site-data.js` to send straight to one number; left
  empty, WhatsApp asks which contact to send to.

Instagram numbers are optional. Add `&ig=TOKEN` to the portal link, where TOKEN is a long-lived
Instagram token (Instagram API with Instagram Login, permissions `instagram_business_basic` and
`instagram_business_manage_insights`, both read-only). The account must be Business or Creator.
The token stays in the owner's browser and is renewed weekly; it expires after 60 days unused.
