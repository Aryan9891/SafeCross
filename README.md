# SafeCross

**Road Safety Innovation Challenge and Hackathon 2027 — Theme 2: Protecting Two-Wheeler Riders and Pedestrians**

> **Scope Notice:** SafeCross screens pedestrian crossing infrastructure gaps from static OpenStreetMap snapshots. It **does NOT predict crashes** and does not measure traffic volume or pedestrian counts. **Flagged = candidate gap to verify**, because a crossing may exist on the ground but be unmapped in OpenStreetMap.

---

## 1. Theme and Problem

Pedestrians and two-wheeler riders are among the most exposed road users on Indian arterial roads and highways, especially where schools, hospitals, bus stops, markets, colleges, and places of worship sit directly beside high-speed corridors without safe, designated crossings.

Municipal and highway engineers often lack a fast, transparent, zero-cost way to screen long corridors and rank which pedestrian-gathering sites appear to lack nearby crossing infrastructure before sending survey teams to the field.

---

## 2. Solution Overview

SafeCross is a deterministic, open-data screening tool (no AI model, no API key; runs from saved snapshots; map tiles need internet) that:

1. Identifies pedestrian generators (`school`, `hospital`, `clinic`, `bus_stop`, `marketplace`, `college`, `university`, `place_of_worship`) within **50 m** of at-grade fast roads (`trunk`, `primary`, `secondary`, or any road with `maxspeed >= 50`), ignoring elevated/underground ways (`bridge`, `tunnel`, `layer > 0`, or `"flyover"` in the road name) and merging near-duplicate same-type generators within **30 m**.
2. Checks whether a mapped crossing, traffic signal, footbridge, or underpass exists within **100 m** (see exact rule below).
3. Ranks candidate gaps into a field-survey work list with transparent priority scores, data-confidence indicators, and one-click CSV, GeoJSON, and printable PDF survey-sheet exports.

---

## 3. How It Works

### Exact Crossing Rule (including 100 m Straight-Line Fallback)
1. **Road eligibility:** A road way is eligible if it is at-grade (not `bridge`, `tunnel`, `layer > 0`, or `"flyover"` in `name`), not a `motorway`/`motorway_link` (pedestrians not permitted), and its `highway` tag is `trunk`, `trunk_link`, `primary`, `primary_link`, `secondary`, or `secondary_link`, or its parsed `maxspeed >= 50` km/h. (Speeds of 40–45 km/h on `residential`, `tertiary`, or `unclassified` roads are excluded.)
2. **Generator deduplication & proximity:** Near-duplicate generators of the same type within `30 m` are merged (keeping the named one). A generator is eligible if its perpendicular distance to an eligible at-grade road polyline is `<= 50 m`.
3. **Primary crossing check (along-road):** For every mapped crossing (`highway=crossing`, `highway=traffic_signals`, `crossing=*`, `footway=crossing`, or pedestrian `bridge`/`tunnel`), snap it to the same matched road way. If it lies within `30 m` of that way and `<= 100 m` along the way from the generator's snapped point, the site is marked **unflagged** (`Crossing mapped <=100m`).
4. **100 m straight-line fallback:** Because OpenStreetMap frequently splits Indian dual-carriageway arterials and junctions into separate way IDs, if step 3 finds no crossing `<= 100 m` along the matched way, SafeCross also checks direct straight-line (haversine) distance from the generator to any crossing in the snapshot. If `<= 100 m`, the site is marked **unflagged**.
5. **Candidate gap:** If neither check finds a crossing `<= 100 m`, the site is **flagged** as a *candidate gap to verify*.

### Speed Proxy & Priority Scoring (100 Points Max)
When `maxspeed` is missing in OSM, road class is used as a labelled proxy (`trunk=80`, `trunk_link=60`, `primary=60`, `primary_link=50`, `secondary=50`, `secondary_link=40` km/h). Every site explicitly displays `OSM tag` vs `class proxy`.

| Component | Max Points | Rule |
|---|---:|---|
| Road class / speed | 40 | `trunk` or `>=70 km/h`: 40 · `primary` or `50–69 km/h`: 32 · `secondary` or `40–49 km/h`: 24 |
| Generator type | 30 | `school`: 30 · `hospital`: 26 · `clinic`: 24 · `bus_stop`/`marketplace`: 22 · `college`/`university`: 18 · `place_of_worship`: 16 |
| No mapped crossing ≤100 m | 20 | 20 if flagged, 0 if crossing mapped |
| Data confidence | 10 | Explicit `maxspeed` tag (+5) · named generator (+3) · `lanes` tag (+2) |

*Note: `sidewalk` tags are excluded from the score because 96–100% of fast-road segments in our Indian snapshots lack them; missing-tag rates are reported directly as a data-quality limitation.*

Priority labels: **HIGH** (`>= 75`, flagged), **MEDIUM** (`55–74`, flagged), **LOW** (`< 55` or unflagged).

---

## 4. Setup and Run

```bash
npm install
npm test          # Runs 13 unit tests (edge cases, hand-made fixtures, sanity logic test, fallback, exports)
npm run build     # Builds the static Next.js app (out/)
npm run dev       # Starts local dev server at http://localhost:3000
```

Additional reproducible scripts (run against saved snapshots in `data/`, no live Overpass needed):
```bash
npm run summarize # Prints per-area road, generator, missing-tag, and sanity-test counts
npm run recovery  # Runs automated nearest-crossing removal logic test (NOT real-world accuracy)
npm run sample    # Generates validation/sample.csv with fixed seed 20261223
npm run evaluate  # Computes precision (with Wilson 95% CI) and failure breakdown from validation/sample.csv
```

---

## 5. Data or Components

All app views and tests run from static Overpass API snapshots saved in `data/`:

| Area | Kind | BBox `[S, W, N, E]` | Eligible (≤50 m) | Flagged | Unflagged |
|---|---|---|---:|---:|---:|
| **Ghaziabad (Urban)** | Urban | `28.625, 77.330, 28.695, 77.465` | 40 | 35 | 5 |
| **Rural NH-9 (Dasna–Hapur)** | Rural | `28.665, 77.520, 28.745, 77.790` | 7 | 6 | 1 |
| **Rural NH-58 (Muradnagar–Modinagar)** | Rural | `28.765, 77.485, 28.855, 77.600` | 13 | 12 | 1 |
| **Bhubaneswar (Urban)** | Urban | `20.245, 85.800, 20.315, 85.865` | 29 | 26 | 3 |

### Data & Library Credits
- **Code License:** MIT License ([LICENSE](LICENSE)).
- **Map & Infrastructure Data:** `© OpenStreetMap contributors` (ODbL), fetched via Overpass API.
- **Basemap Tiles:** OpenStreetMap Standard Tile Layer (`tile.openstreetmap.org`), attributed per OSM Tile Usage Policy.
- **Libraries:** Next.js, React, TypeScript, Leaflet, Node.js built-in test runner.

---

## 6. Results (with Failures)

> **Real-world accuracy was not measured yet.** (`RESULTS TO COME` — 68 sites were labelled by an AI browser agent on Google satellite view in `validation/agent_labels.csv`, and a blind 15-site random human review in `validation/review.csv`, seed `20261225`, is pending before publishing precision figures. An earlier commit message called the agent file `manual_labels`; the file was produced by an AI browser agent, then moved to `validation/agent_labels.csv` and discarded as unvalidated.)

- **Automated crossing-removal recovery test (`npm run recovery`):**
  8 of 10 covered sites became flagged after removing their nearest crossing; the other 2 still had a second mapped crossing within 100 m, which is expected behaviour. Logic test on the engine's own data; real-world accuracy was not measured.
  - **Ghaziabad:** `60.0% (3/5)`, Wilson 95% CI `23.1%–88.2%` (`meenamal temple`, `thakurdwara temple` had a 2nd mapped crossing ≤100 m)
  - **Rural NH-9:** `100.0% (1/1)`, Wilson 95% CI `20.7%–100.0%`
  - **Rural NH-58:** `100.0% (1/1)`, Wilson 95% CI `20.7%–100.0%`
  - **Bhubaneswar:** `100.0% (3/3)`, Wilson 95% CI `43.8%–100.0%`
  - **Overall:** `80.0% (8/10)`, Wilson 95% CI `49.0%–94.3%`
- **AI-assisted pass status:** The blinded AI-assisted pass (`validation/ai_labels.csv` from `validation/blind.csv`) found **no usable open imagery** (`MAPILLARY_TOKEN` was not set; Wikimedia Commons returned no conclusive hits), so **all 68 AI labels** were marked `unclear` and produced **no accuracy figures**.
- **Validation plan:** Labels will come from the author's manual checks in `validation/manual_labels.csv` (`satellite`, `street-level`, or `field`), not a full ground survey.
- **Pre-labelling engine freeze (23 Dec, before any labels were recorded):** Excluded `motorway`/`motorway_link` ways (pedestrians not permitted) and elevated/underground ways (`bridge`, `tunnel`, `layer > 0`, or `"flyover"` in name), raised minor-road `maxspeed` threshold to `>= 50 km/h`, and merged same-type duplicate generators within `30 m` (keeping named).
- **Methodology notes:**
  - Any site without clear imagery is marked `unclear` rather than guessed.
  - The unflagged OSM sample is small and cannot support a reliable false-negative rate.
  - Official road-death and crossing-cost references: *TO VERIFY — awaiting confirmed official MoRTH and PWD/NHAI sources.*

---

## 7. Demo and Pitch Links

- **GitHub Repository:** https://github.com/Aryan9891/SafeCross
- **Live Static Web App:** https://safecross-three.vercel.app
- **Demo Video / Pitch Deck / Idea PDF:** *To be added on 25 December*

---

## 8. Team

- **Aryan Sachin** — Solo contributor, B.Tech CSE, 3rd year, BIT Mesra, Off-Campus Deoghar.
