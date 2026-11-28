// Charger-compatibility data for the private staff lookup tool (/staff/chargers) — see
// the README's "Staff charger lookup tool" section for the field format and how to add
// a model. Plain TS module (not .json) specifically so there's zero ambiguity about
// whether a bundler/runtime supports JSON-module imports — this is just a normal import,
// guaranteed to work everywhere.
import type { Charger } from "../server/chargerMatch.js";

export const chargers: Charger[] = [
  {
    id: "casio-bc-31l",
    name: "Casio BC-31L",
    battery: "NP-40 / NP-40DBA",
    models: [
      "Casio Exilim EX-FC100", "EX-FC150", "EX-FC160", "EX-P505", "EX-P600", "EX-P700",
      "EX-Z12", "EX-Z30", "EX-Z40", "EX-Z50", "EX-Z55", "EX-Z57", "EX-Z90", "EX-Z100",
      "EX-Z200", "EX-Z300", "EX-Z400", "EX-Z450", "EX-Z500", "EX-Z600", "EX-Z650",
      "EX-Z700", "EX-Z750", "EX-Z850", "EX-Z1000", "EX-Z1050", "EX-Z1080", "EX-Z1200",
    ],
    note: "Named on the listing: EX-Z650, Z700, Z750, Z850. The rest use the same NP-40 battery.",
  },
  {
    id: "sony-bc-vw1",
    name: "Sony BC-VW1",
    battery: "NP-FW50 (W series)",
    models: ["Sony Alpha SLT-A33", "SLT-A37", "ILCE-A5000", "ILCE-A5100", "ILCE-A6000", "ILCE-A6300", "ILCE-A6500", "Sony NEX-5", "NEX-7"],
    note: "For Alpha / NEX cameras. Not for pocket Cybershots.",
  },
  {
    id: "sanyo-var-l20n",
    name: "Sanyo VAR-L20N",
    battery: "DB-L20",
    models: ["Sanyo Xacti VPC-C1", "VPC-C4", "VPC-C5", "VPC-C6", "VPC-C40"],
    note: "The listing says 'and more', so other Xacti models may also fit.",
  },
  {
    id: "fujifilm-bc-65s",
    name: "Fujifilm BC-65S",
    battery: "NP-40 / NP-95 / NP-120",
    models: ["Fujifilm FinePix X100", "X100S", "X100LE", "X70"],
    note: "NP-40 and NP-120 camera lists are not confirmed. NOT for NP-50 cameras (F600EXR, F200EXR etc.), which use the BC-50B.",
  },
  {
    id: "panasonic-de-991a",
    name: "Panasonic DE-991A",
    battery: "CGA-S004",
    models: ["Panasonic Lumix DMC-FX2", "DMC-FX7"],
    note: "Same family as DE-991, DE-991B, DE-992, DE-992A.",
  },
  {
    id: "panasonic-de-a91a",
    name: "Panasonic DE-A91A",
    battery: "DMW-BCK7 / NCA-YN101G",
    models: [
      "Panasonic Lumix DMC-FH2", "DMC-FH4", "DMC-FH5", "DMC-FH6", "DMC-FH7", "DMC-FH8",
      "DMC-FH24", "DMC-FH25", "DMC-FH27", "DMC-FP5", "DMC-FP7", "DMC-FS16", "DMC-FS18",
      "DMC-FS22", "DMC-FS28", "DMC-FS35", "DMC-FS37", "DMC-FS40", "DMC-FS45", "DMC-FT20",
      "DMC-FT25", "DMC-FX77", "DMC-FX78", "DMC-FX80", "DMC-FX90", "DMC-S1", "DMC-S2",
      "DMC-S3", "DMC-S5", "DMC-SZ1", "DMC-SZ5", "DMC-SZ7", "DMC-TS20", "DMC-TS25", "DMC-TS30",
    ],
    note: "The exact 'DE-A91A' model number is not confirmed online; the DE-A91 family pairs with this battery. Not for the SZ10 (it uses DMW-BCL7).",
  },
  {
    id: "aa-charger",
    name: "AA Battery Charger (charges 2 x AA)",
    battery: "2 x AA rechargeable (NiMH)",
    quantity_on_hand: 4,
    models: [],
    note: "For cameras that run on 2 x AA batteries. Add AA camera models to this list as we confirm them.",
  },
];
