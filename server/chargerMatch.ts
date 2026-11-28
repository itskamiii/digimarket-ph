// Fuzzy charger/model matching for the staff-only charger lookup tool (api/staff/chargers.ts).
// Pure functions, no I/O — kept separate from the route handler so the ranking logic has
// one home instead of being duplicated between a server render and client-side JS.

export type Charger = {
  id: string;
  name: string;
  battery: string;
  models: string[];
  note?: string;
  quantity_on_hand?: number;
};

export type ChargerResult = {
  id: string;
  name: string;
  battery: string;
  note?: string;
  quantityOnHand?: number;
  matchedModels: string[];
  rank: 1 | 2 | 3; // 1 = exact, 2 = prefix, 3 = contains — lower is better
};

// Marketing brand/series words stripped before matching, so "Exilim Z500", "EXZ500" and
// "ex-z500" all line up with the model list's own "EX-Z500", and "Fujifilm FinePix X100"
// ranks as an exact match for "x100" rather than losing to "X100S"/"X100LE" on a technicality.
// Deliberately does NOT include model-code abbreviations (DMC, VPC, EX, ILCE, NEX, SLT,
// NP) — those are meaningful parts of a model number, not vanity branding, and stripping
// them would cause false collisions between otherwise-unrelated model lines.
const BRAND_STOPWORDS = ["casio", "exilim", "sony", "alpha", "fujifilm", "finepix", "panasonic", "lumix", "sanyo", "xacti", "nikon", "coolpix"];

function stripBrandWords(raw: string): string {
  let s = raw.toLowerCase();
  for (const word of BRAND_STOPWORDS) {
    s = s.replace(new RegExp(`\\b${word}\\b`, "g"), " ");
  }
  return s;
}

// Collapses to one case/space/dash-insensitive string for whole-string exact/prefix/
// contains checks (e.g. "VPC-C4" -> "vpcc4").
function normalize(raw: string): string {
  return stripBrandWords(raw).replace(/[^a-z0-9]/g, "");
}

// Splits into individual model-code tokens (e.g. "DMC-FX7" -> ["dmc","fx7"]) so a query
// like "fx7" can match the FX7 token exactly even though the full string is "dmcfx7".
function tokenize(raw: string): string[] {
  return stripBrandWords(raw)
    .split(/[^a-z0-9]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function rankAgainst(query: string, candidate: string): 1 | 2 | 3 | null {
  const q = normalize(query);
  if (!q) return null;
  const full = normalize(candidate);
  const tokens = tokenize(candidate);
  if (full === q || tokens.includes(q)) return 1;
  if (full.startsWith(q) || tokens.some((t) => t.startsWith(q))) return 2;
  if (full.includes(q)) return 3;
  return null;
}

// "AA"/"2AA" are shorthand for the 2xAA charger, which has no specific camera models on
// file yet (see data/chargers.json) — so it can only ever be found by this alias, not by
// the normal model-matching path.
const AA_ALIASES = new Set(["aa", "2aa"]);
const AA_CHARGER_ID = "aa-charger";

const MAX_RESULTS = 8;

export function searchChargers(chargers: Charger[], rawQuery: string): ChargerResult[] {
  const q = normalize(rawQuery);
  if (!q) return [];

  const results: ChargerResult[] = [];

  for (const charger of chargers) {
    let best: 1 | 2 | 3 | null = null;
    const matched: { name: string; rank: 1 | 2 | 3; index: number }[] = [];

    charger.models.forEach((model, index) => {
      const rank = rankAgainst(rawQuery, model);
      if (rank !== null) {
        matched.push({ name: model, rank, index });
        if (best === null || rank < best) best = rank;
      }
    });

    // Also match directly on the charger's own name (e.g. typing "BC-31L").
    const nameRank = rankAgainst(rawQuery, charger.name);
    if (nameRank !== null && (best === null || nameRank < best)) best = nameRank;

    if (AA_ALIASES.has(q) && charger.id === AA_CHARGER_ID) best = 1;

    if (best !== null) {
      matched.sort((a, b) => a.rank - b.rank || a.index - b.index);
      results.push({
        id: charger.id,
        name: charger.name,
        battery: charger.battery,
        note: charger.note,
        quantityOnHand: charger.quantity_on_hand,
        matchedModels: matched.map((m) => m.name),
        rank: best,
      });
    }
  }

  results.sort((a, b) => a.rank - b.rank);
  return results.slice(0, MAX_RESULTS);
}
