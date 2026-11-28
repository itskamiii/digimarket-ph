// Private, staff-only charger lookup tool. Deliberately NOT part of the React app (see
// README's "Staff charger lookup tool" section for why) — this is a self-contained,
// server-rendered page + JSON endpoint, gated by a shared passcode, reachable only via
// an unlinked route (/staff/chargers — see vercel.json's rewrites). Never linked from
// navigation, the footer, or any sitemap.
import { chargers as CHARGERS } from "../../data/chargers.js";
import { searchChargers } from "../../server/chargerMatch.js";
import { getClientIp } from "../../server/rateLimit.js";
import {
  allowStaffLoginAttempt,
  clearSessionCookieHeader,
  createSessionCookieValue,
  isAuthenticated,
  sessionCookieHeader,
  verifyPasscode,
} from "../../server/staffAuth.js";

const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

// Applied to every response this route returns, success or failure, HTML or JSON — this
// data must never be indexed, cached by a shared/browser cache, or served stale.
const BASE_HEADERS: Record<string, string> = {
  "X-Robots-Tag": "noindex",
  "Cache-Control": "no-store",
};

function page(bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Charger Lookup — Staff</title>
<style>
  :root {
    --black:#000000; --cream:#FFFBEF; --gold:#E8DCA8; --input-yellow:#FCE9A0;
    --gray:#6B6657; --border:#E3DCC4;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-width: 320px; font-family: Arial, Helvetica, sans-serif;
    background: var(--cream); color: var(--black);
  }
  .wrap { max-width: 640px; margin: 0 auto; padding: 20px 16px 48px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .sub { color: var(--gray); font-size: 13px; margin: 0 0 20px; }
  input[type="text"], input[type="password"] {
    width: 100%; font-size: 18px; padding: 14px 16px; border: 2px solid var(--border);
    border-radius: 10px; background: var(--input-yellow); color: var(--black);
    font-family: inherit;
  }
  input[type="text"]:focus, input[type="password"]:focus { outline: 3px solid var(--black); outline-offset: 1px; }
  button, .btn {
    font-size: 16px; font-weight: bold; padding: 14px 20px; border-radius: 10px;
    border: 2px solid var(--black); background: var(--black); color: var(--cream);
    cursor: pointer; font-family: inherit; min-height: 48px;
  }
  button.secondary { background: var(--cream); color: var(--black); }
  .error { color: #8a1f1f; background: #f7dede; border: 2px solid #8a1f1f; border-radius: 10px; padding: 12px 14px; margin: 12px 0; font-size: 14px; }
  .card {
    border: 2px solid var(--border); background: #fff; border-radius: 14px;
    padding: 16px; margin-top: 14px;
  }
  .card .charger-name { font-size: 17px; font-weight: bold; margin: 0 0 6px; }
  .card .battery { display: inline-block; background: var(--gold); border-radius: 999px; padding: 3px 10px; font-size: 12px; font-weight: bold; margin-bottom: 8px; }
  .card .models { font-size: 14px; margin: 8px 0 0; color: var(--black); }
  .card .note { font-size: 13px; color: var(--gray); margin-top: 8px; }
  .card .stock { font-size: 13px; font-weight: bold; margin-top: 8px; }
  .empty-state { text-align: center; color: var(--gray); padding: 32px 12px; font-size: 15px; }
  .empty-state strong { display: block; color: var(--black); font-size: 16px; margin-bottom: 6px; }
  .topbar { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
  footer { margin-top: 32px; font-size: 12px; color: var(--gray); border-top: 1px solid var(--border); padding-top: 14px; }
  form.inline { display: inline; }
</style>
</head>
<body>
<div class="wrap">
${bodyHtml}
</div>
</body>
</html>`;
}

function loginPage(showError: boolean): string {
  return page(`
    <h1>DiGi MARKET — Charger Lookup</h1>
    <p class="sub">Staff only.</p>
    ${showError ? `<div class="error">Wrong passcode, or too many attempts — wait a bit and try again.</div>` : ""}
    <form method="post" action="/staff/chargers">
      <input type="hidden" name="action" value="login">
      <label for="passcode" style="display:block;font-weight:bold;margin-bottom:6px;">Passcode</label>
      <input type="password" id="passcode" name="passcode" autofocus autocomplete="off" required>
      <div style="margin-top:14px;"><button type="submit">Log in</button></div>
    </form>
  `);
}

function toolPage(): string {
  return page(`
    <div class="topbar">
      <div>
        <h1>Charger Lookup</h1>
        <p class="sub">Type a camera model below.</p>
      </div>
      <form method="post" action="/staff/chargers" class="inline">
        <input type="hidden" name="action" value="logout">
        <button type="submit" class="secondary" style="font-size:13px;padding:8px 14px;min-height:auto;">Log out</button>
      </form>
    </div>
    <input type="text" id="q" placeholder="e.g. EX-Z500, A6000, FX7…" autofocus autocomplete="off">
    <div id="results"></div>
    <footer>Compatibility is from online listings. Confirm the battery model before relying on it.</footer>
    <script>
    (function () {
      var input = document.getElementById('q');
      var results = document.getElementById('results');
      var controller = null;

      function escapeHtml(s) {
        return s.replace(/[&<>"']/g, function (c) {
          return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
      }

      function renderEmpty(message) {
        results.innerHTML = '<div class="empty-state"><strong>' + escapeHtml(message) + '</strong></div>';
      }

      function renderResults(list) {
        if (list.length === 0) {
          results.innerHTML = '<div class="empty-state"><strong>No charger on record for this camera</strong>Check the camera\\'s battery model, it may need a new charger.</div>';
          return;
        }
        results.innerHTML = list.map(function (r) {
          var stock = typeof r.quantityOnHand === 'number' ? '<div class="stock">' + r.quantityOnHand + ' on hand</div>' : '';
          var models = r.matchedModels.length > 0
            ? '<div class="models">Matches: ' + r.matchedModels.map(escapeHtml).join(', ') + '</div>'
            : '';
          var note = r.note ? '<div class="note">' + escapeHtml(r.note) + '</div>' : '';
          return '<div class="card">' +
            '<p class="charger-name">' + escapeHtml(r.name) + '</p>' +
            '<span class="battery">' + escapeHtml(r.battery) + '</span>' +
            models + stock + note +
            '</div>';
        }).join('');
      }

      function runSearch(q) {
        if (controller) controller.abort();
        controller = new AbortController();
        fetch('/staff/chargers/data?q=' + encodeURIComponent(q), { signal: controller.signal, credentials: 'same-origin' })
          .then(function (res) {
            if (res.status === 401) { window.location.reload(); return null; }
            return res.json();
          })
          .then(function (data) {
            if (data) renderResults(data.results);
          })
          .catch(function (err) { if (err.name !== 'AbortError') console.error(err); });
      }

      input.addEventListener('input', function () {
        var q = input.value.trim();
        if (q.length === 0) { renderEmpty('Start typing a camera model…'); return; }
        runSearch(q);
      });

      renderEmpty('Start typing a camera model…');
    })();
    </script>
  `);
}

function unauthorizedJson() {
  return Response.json({ error: "unauthorized" }, { status: 401, headers: BASE_HEADERS });
}

// This file is Vercel's catch-all convention (api/staff/[...slug].ts) so one function
// serves both /api/staff/chargers (the page) and /api/staff/chargers/data (the JSON
// endpoint) — vercel.json rewrites the clean public paths (/staff/chargers and
// /staff/chargers/data) onto these 1:1, so pathname here always matches one of exactly
// two known values. Anything else 404s rather than falling through to either handler.
export async function GET(request: Request) {
  // TEMPORARY: surface the real error instead of a blank 500 while we're debugging a
  // deploy issue. Remove this try/catch once the route is confirmed working.
  try {
    const url = new URL(request.url);
    const authed = isAuthenticated(request);

    if (url.pathname === "/api/staff/chargers/data") {
      if (!authed) return unauthorizedJson();
      const q = url.searchParams.get("q");
      if (q !== null) {
        return Response.json({ results: searchChargers(CHARGERS, q) }, { headers: BASE_HEADERS });
      }
      // No ?q= at all — the literal "raw data" dump (still gated behind auth).
      return Response.json({ chargers: CHARGERS }, { headers: BASE_HEADERS });
    }

    if (url.pathname !== "/api/staff/chargers") {
      // TEMPORARY debug: show the actual pathname Vercel is giving us, so the real
      // routing match can be fixed instead of guessed at a second time.
      return Response.json({ debug: true, actualPathname: url.pathname, fullUrl: request.url }, { status: 404, headers: BASE_HEADERS });
    }

    const html = authed ? toolPage() : loginPage(url.searchParams.get("error") === "1");
    return new Response(html, {
      headers: { ...BASE_HEADERS, "Content-Type": "text/html; charset=utf-8" },
    });
  } catch (err) {
    return Response.json(
      { debug: true, message: err instanceof Error ? err.message : String(err), stack: err instanceof Error ? err.stack : undefined },
      { status: 500, headers: BASE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/staff/chargers") {
    return new Response("not found", { status: 404, headers: BASE_HEADERS });
  }

  const form = await request.formData();
  const action = String(form.get("action") ?? "");

  if (action === "logout") {
    return new Response(null, {
      status: 303,
      headers: { ...BASE_HEADERS, Location: "/staff/chargers", "Set-Cookie": clearSessionCookieHeader() },
    });
  }

  if (action === "login") {
    const ip = getClientIp(request);
    const allowed = await allowStaffLoginAttempt(ip);
    const passcode = String(form.get("passcode") ?? "");
    const ok = allowed && passcode.length > 0 && verifyPasscode(passcode);

    if (!ok) {
      return new Response(null, {
        status: 303,
        headers: { ...BASE_HEADERS, Location: "/staff/chargers?error=1" },
      });
    }

    return new Response(null, {
      status: 303,
      headers: {
        ...BASE_HEADERS,
        Location: "/staff/chargers",
        "Set-Cookie": sessionCookieHeader(createSessionCookieValue(), SESSION_MAX_AGE_SECONDS),
      },
    });
  }

  return new Response("bad request", { status: 400, headers: BASE_HEADERS });
}
