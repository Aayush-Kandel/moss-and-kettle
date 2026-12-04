# Moss & Kettle — Design & Engineering Blueprint

## 1. Identity
- **Title:** Moss & Kettle *(Moonlit Forest Apothecary)*
- **Package ID:** `com.mossandkettle.game`
- **Core Fantasy:** Tend a vertical Moonlit World-Tree clearing where woodland critters forage glowing moss, simmer copper rain-kettles, infuse starlight teas, and serve wandering Night Travelers.

## 2. Visual System (Distinctive Storybook Apothecary)
- **Color Tokens:**
  - `--bg-canopy-deep`: `#0C1713` (deep nocturnal pine canvas)
  - `--surface-bark`: `#16251F` (mossy cedar sheet surface)
  - `--surface-bark-raised`: `#1F332B` (interactive cards & controls)
  - `--border-lichen`: `#2F4B3E` (subtle botanical hairlines)
  - `--ink-parchment`: `#F5ECD9` (warm lantern-lit text; >12:1 contrast)
  - `--ink-lichen`: `#A8C2B3` (secondary calm botanical text; >7:1 contrast)
  - `--accent-amber`: `#F2A949` (paper-lantern honey primary action)
  - `--accent-dew`: `#6CD4A0` (Moon-Drops & growth highlights)
  - `--accent-plum`: `#C4A5E8` (Starlight Seeds & Celestial Relics)
- **Typography (Locally Bundled via `@fontsource`, 100% Offline-Safe):**
  - Headings: `Fraunces` (expressive botanical indie serif)
  - UI & Numbers: `Nunito` with `font-variant-numeric: tabular-nums`
- **Portrait One-Handed Layout:**
```text
+------------------------------------------+
| [Moon-Drops] [Seeds] [Charms]   [Audio⚙] |  <- Top HUD (safe-area padded)
| [Tonight: Misty Rain • Harmony 2.4x]     |
+------------------------------------------+
|         *   Canopy Sky-Lanterns   *      |
|    (Tier 4) Lantern Pavilion & Travelers |  <- PixiJS v8 Interactive
|    (Tier 3) Starlight Infusion Loft      |     World-Tree Diorama
|    (Tier 2) Copper Rain-Kettle Deck      |     (Vertical 1-thumb pan +
|    (Tier 1) Dewmoss Roots & Fern Stream  |      drifting motes & critters)
|              [20m Surge] [Release Ready!]|
+------------------------------------------+
|  === Drag / Tap to Peek Diorama ===      |
|  [Buy: x1 | x10 | x25 | Next]            |  <- Bottom Thumb Drawer
|  Scrollable Action Cards (48dp+ targets) |
+------------------------------------------+
|  [Brew]  [Menu]  [Critters] [Book] [Sky] |  <- 5-Tab Bottom Bar
+------------------------------------------+
```

## 3. Compulsion & Economy Architecture
- **4-Stage Pipeline (8 Stations):**
  - Stage 1 Forage: `Dewmoss Basin` (`10`), `Whispering Fern Glade` (`120`)
  - Stage 2 Simmer: `Copper Rain-Kettle` (`1.4K`), `Toadstool Cauldron` (`18K`)
  - Stage 3 Infuse: `Starlight Infusion Bench` (`240K`), `Moon-Honey Alembic` (`3.6M`)
  - Stage 4 Serve: `Briarwick Tea Counter` (`55M`), `Lantern Dispatch Perch` (`900M`)
- **Milestone Jumps:** `25, 50, 75, 100, 150, 200...` levels grant `2x`–`3x` multipliers and evolve station diorama visuals.
- **Smart-Play Multipliers (No Soft-Locks):**
  - *Harmonic Flow:* Base production always flows (`1.0x`), while balancing active pipeline stages multiplies total output up to `2.5x` (`5.0x` via Constellation perks).
  - *Weather Menu Pairing:* Matching your House Tea to tonight's shifting weather grants `1.75x`–`3.5x` counter & traveler tip surges.
  - *Critter Trait Matching:* Placing critters with matching affinities (`Forage`, `Simmer`, `Infuse`, `Serve`) boosts stations `1.6x`–`2.2x`.
- **Active Hooks ("On the High"):** Drifting Moon-Motes & Golden Fireflies build up to `5x` Fever Rush; petting critters pops hearts + burst; Night Travelers drop tips & illustrated Postcards.
- **Check-In Hooks ("On the Low"):** Upgradeable Moon-Reservoir offline storage (`2h` → `24h`), Welcome-Back Tea Log with optional 2x harvest, and 6-hour Cozy Market refreshes.
- **Two-Tier Prestige:**
  - *Tier 1 (Sky-Lantern Release, ~30–45m first reset):* `floor((runAndBanked / 2.5e6)^0.48) - priorSeeds` Starlight Seeds + Constellation Skill Tree.
  - *Tier 2 (Seasonal Biome Cycle):* Rotate across 4 seasons (`Autumn Amber`, `Frost-Fern Solstice`, `Cherry-Moon Spring`, `Starlight Summer`) for compounding Celestial Relics (`1.35x^n`).
