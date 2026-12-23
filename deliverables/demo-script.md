# SafeCross — 2-Minute Demo Video Script (Target: ~110 s, Max: 120 s)

> **Recording rules:** Continuous Windows recording from the running repo (`out/`), visible cursor, burned-in captions in a dedicated bottom strip that covers nothing, and 1 TTS request per line (transcribed and verified before assembly). No numbers in results until 24 Dec validation is complete.

## Part 1 — The Problem on a Real Flagged Site (0:00 – 0:20)
1. `Across Indian cities and highways, schools, hospitals, and bus stops sit right beside fast roads.`
2. `Here is a real flagged hospital on a busy arterial road with no mapped pedestrian crossing within one hundred meters.`
3. `Municipal and highway engineers need a fast, zero-cost way to find these gaps before sending survey teams.`

## Part 2 — SafeCross Working from the Repo (0:20 – 1:30)
4. `SafeCross runs locally from saved OpenStreetMap snapshots, with no AI model and no API key required.`
5. `It screens four areas: Ghaziabad urban, Rural NH-9, Rural NH-58, and Bhubaneswar urban.`
6. `Notice the data-quality bar: it reports how many roads lack maxspeed and sidewalk tags instead of hiding missing data.`
7. `Clicking a site pans the survey map and shows the road class, speed source, and distance to the nearest crossing.`
8. `In the Assumptions panel, SafeCross shows its exact scoring weights, the one-hundred-meter fallback rule, and its limits.`
9. `Flagged means a candidate gap to verify, because a crossing may exist on the ground without being mapped.`
10. `Engineers can mark sites checked on ground, and export the ranked work list as CSV, GeoJSON, or a printable PDF sheet.`

## Part 3 — Safety Impact & Next Steps (1:30 – 2:00)
11. `SafeCross does not predict crashes; it turns open map data into an actionable field-verification list.`
12. `Municipal, PWD, or NHAI teams can deploy it as a static site for free and measure impact in a ground pilot.`
13. `Validation results from our frozen sample will be published in the repository after manual imagery and field checks.`
