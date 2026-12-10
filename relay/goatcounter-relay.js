/* Miami Bikes Rentals: stats relay for the client portal (/admin/).
 *
 * GoatCounter's API does not send CORS headers, so a browser on www.miamibikesrentals.com is not
 * allowed to read it. This Cloudflare Worker sits in between: it passes the portal's read-only
 * request to GoatCounter and adds the header that lets the portal read the answer.
 *
 * It stores no key. The portal still sends its own read-only key, and the relay only forwards
 * GET requests for /api/v0/stats/* on the miamibikesrentals GoatCounter site, and only answers
 * pages on miamibikesrentals.com. Free on Cloudflare's Workers free plan.
 */
const GOATCOUNTER = "https://miamibikesrentals.goatcounter.com";
const ALLOWED_ORIGINS = ["https://www.miamibikesrentals.com", "https://miamibikesrentals.com"];

export default {
  async fetch(request) {
    const origin = request.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET") return new Response("Only GET is allowed", { status: 405, headers: cors });

    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/v0/stats/")) return new Response("Not found", { status: 404, headers: cors });

    const upstream = await fetch(GOATCOUNTER + url.pathname + url.search, {
      headers: { Authorization: request.headers.get("Authorization") || "", "Content-Type": "application/json" },
    });
    const headers = new Headers(cors);
    headers.set("Content-Type", upstream.headers.get("Content-Type") || "application/json");
    headers.set("Cache-Control", "no-store");
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
