# @netsh/miti-core

[![npm version](https://img.shields.io/npm/v/@netsh/miti-core.svg)](https://www.npmjs.com/package/@netsh/miti-core)

Nepali calendar metadata for [`@netsh/miti`](https://www.npmjs.com/package/@netsh/miti): public holidays, festival records, panchang overrides, tithi lookup and per-day metadata. Bikram Sambat to Gregorian conversion comes from `@netsh/miti`. Tithi astronomy uses `astronomy-engine`.

> **Status:** the astronomical tithi calculator is implemented with
> `astronomy-engine`, and `data/panchang/2083.json` is generated (365 days,
> `verified: false`). Tithi is the Moon-Sun elongation at Kathmandu sunrise
> (udaya tithi), validated against DrikPanchang reference dates, with
> `data/overrides/tithi.json` for manual boundary-day corrections. The 2083 BS
> holiday file is still an empty placeholder awaiting curation against the
> Nepal Rajpatra notice, so nothing in this package is official holiday truth
> yet.

## Installation

```bash
pnpm add @netsh/miti-core
```

```bash
npm install @netsh/miti-core
```

Requires Node.js 22.14 or later.

## Quick start

```ts
import {
  getDayMetadata,
  getHolidaysForBsYear,
  getTithiForBsDate,
} from "@netsh/miti-core";

const holidays = getHolidaysForBsYear(2083);
// [] until data/holidays/2083.json is curated. A missing year is normal.

const day = getDayMetadata({ year: 2083, month: 9, day: 1 });
// {
//   festivals: [], holidays: [], isHoliday: false,
//   source: "miti-core", verified: true,
//   tithi: { tithi: "Saptami", paksha: "shukla", tithiNumber: 7, tithiNe: "सप्तमी" }
// }

const tithi = getTithiForBsDate({ year: 2083, month: 9, day: 1 });
// { tithi: "Saptami", paksha: "shukla", tithiNumber: 7, tithiNe: "सप्तमी" }
```

## API

### Day metadata

- `getDayMetadata(bsDate: BsDate, deps?: DayMetadataDeps): DayMetadata`
  aggregates holidays, festivals and tithi for one BS day.
  - `isHoliday` is true when a public holiday record (or a festival with
    category `publicHoliday`) falls on the day.
  - `source` is always `"miti-core"`.
  - `verified` is true only when every contributing holiday and festival
    record is verified (vacuously true with no records).
  - A missing tithi is a normal state: a calculator error with code
    `TITHI_CALCULATION_NOT_IMPLEMENTED` is swallowed, any other error
    propagates.
- `DayMetadata` is
  `{ tithi?: TithiInfo; festivals: readonly FestivalRecord[]; holidays: readonly HolidayRecord[]; isHoliday: boolean; source: string; verified: boolean }`.
- `defaultDayMetadataDeps` and `emptyFestivalLoader` provide the bundled
  defaults; inject `DayMetadataDeps` to supply your own loaders or calculator.

### Holidays

- `getHolidaysForBsYear(bsYear: number, loader?: HolidayLoader): readonly HolidayRecord[]`
  returns curated holidays. A missing year returns an empty readonly array;
  malformed data throws `MitiCoreError`.
- `parseHolidayYearData(input: unknown): HolidayDataParseResult` validates
  raw JSON and returns either `{ ok: true, value }` or `{ ok: false, error }`
  with a JSON path on the error.
- `isHolidayYearData(value: unknown): value is HolidayYearData` is the
  verifying type guard behind the parser.
- `bundledHolidayLoader` resolves `data/holidays/<bsYear>.json` through the
  package's import map.
- `HolidayLoader` is `(bsYear) => { kind: "missing" } | { kind: "available", data: unknown }`.

### Tithi and panchang

- `getTithiForBsDate(bsDate: BsDate, options?: TithiLookupOptions): TithiInfo`
  returns a curated override when `data/panchang/<bsYear>.json` has a record
  for the date; otherwise it delegates to the injected `TithiCalculator`.
- `TithiCalculator` is the astronomical-calculation seam:
  `{ calculate(bsDate: BsDate): TithiInfo }`. The bundled
  `astronomicalTithiCalculator` first consults `data/overrides/tithi.json`,
  then computes the udaya tithi at Kathmandu sunrise.
- `kathmanduSunrise(adDate: AdDate): Date` returns the sunrise instant for
  Kathmandu (`27.7172°N, 85.3240°E`, 1400 m) as an explicit UTC `Date`;
  `lunarElongation(instant)` is the Moon minus Sun ecliptic longitude in
  degrees; `tithiNumberFromElongation(elongation)` maps a 12° sector to tithi
  number 1-30.
- `TITHI_NAMES` is the 30-entry table with English and Nepali labels and
  paksha; `tithiInfoForNumber(n)` and `tithiInfoAt(instant)` return
  `TithiInfo` for a number or an instant.
- `parseTithiOverrides`, `getTithiOverride` and `resolveTithi` validate and
  apply the manual override map; `bundledTithiOverrides` is the default data.
- `parsePanchangYearData` and `isPanchangYearData` validate the override files;
  `bundledPanchangLoader` and `defaultTithiLookupOptions` are the defaults.

Tithi conventions:

- The tithi of a day is the udaya tithi, the one prevailing at sunrise. The
  index is `floor(elongation / 12) + 1`, 1-15 for Shukla Paksha and 16-30 for
  Krishna Paksha.
- Sunrise is computed by `astronomy-engine` for the upper limb of the Sun with
  standard atmospheric refraction and horizon dip for 1400 m elevation. All
  time math anchors to explicit UTC instants derived from Kathmandu local
  midnight (UTC+5:45), never the host device timezone.
- Ayanamsa does not affect tithi. The elongation is a difference of Moon and
  Sun longitudes, so any ayanamsa shifts both equally and cancels.
- The computation is validated against 48 DrikPanchang Kathmandu reference
  dates spread across BS 2083, including days where a tithi begins or ends
  within minutes of sunrise and days with a skipped (kshaya) tithi. Sunrise
  agrees with DrikPanchang within one minute (they round to whole minutes).
- Boundary days are where panchang publishers can differ, by minutes. When a
  notice disagrees with the computed value, pin it in
  `data/overrides/tithi.json` with a reason instead of changing the formula.

### Errors

`MitiCoreError` extends `Error` with `code` and an optional JSON `path`:

- `INVALID_BS_DATE` when the input BS date is not supported by `@netsh/miti`.
- `INVALID_HOLIDAY_DATA` when a holiday file fails validation.
- `INVALID_PANCHANG_DATA` when a panchang file fails validation.
- `TITHI_CALCULATION_NOT_IMPLEMENTED` when an injected `TithiCalculator`
  cannot compute a tithi. `getDayMetadata` treats it as a missing tithi.

## Data files

```text
data/
├── holidays/
│   ├── README.md        # schema + curation rules
│   └── 2083.json        # empty placeholder, verified: false
├── overrides/
│   └── tithi.json       # manual tithi corrections keyed by BS date
└── panchang/
    └── 2083.json        # 365 generated records, verified: false
```

`data/holidays/<bsYear>.json`:

```json
{
  "version": 1,
  "bsYear": 2083,
  "source": "Government of Nepal / Ministry of Home Affairs - Nepal Rajpatra (pending curation)",
  "generatedAt": "2026-12-16",
  "verified": false,
  "holidays": []
}
```

Each holiday entry is
`{ bsDate, nameEn, nameNe, category: "publicHoliday", description?, verified }`.
`data/panchang/<bsYear>.json` carries `version`, `bsYear`, `source`,
`generatedAt`, `verified` and `records` shaped like `PanchangRecord`
(`bsDate`, `tithi`, `paksha`, optional `nakshatra`, `yoga`, `karana`, `rashi`,
`sunrise`, `sunset`, `suvaSait`).

Every BS date is validated by round-tripping through `@netsh/miti`'s
`safeBsToAd`. Date arithmetic outside that library is limited to explicit UTC
instants for Kathmandu sunrise and sunset.

## Curation rules

Full detail lives in [`data/holidays/README.md`](./data/holidays/README.md).

1. Official Government of Nepal / Ministry of Home Affairs notice in the
   Nepal Rajpatra is the primary source.
2. NepalHRM and Pradhan & Associates scope notes are cross-checks (national,
   Kathmandu Valley, hill and Tarai, women, community, floating Eid dates).
3. Community datasets (`S4NKALP/nepali-calendar-api`,
   `casualsnek/npEventsAPI`, `the-value-crew/nepali-calendar-api`) are for
   cross-checking or historical backfill only. Never legal holiday truth.
4. Never fabricate dates or names. An empty file with `verified: false` is the
   correct state while curation is pending.

## Data sources and maintenance schedule

Official public holiday source:
[`https://moha.gov.np/en/page/holidays`](https://moha.gov.np/en/page/holidays)
(Ministry of Home Affairs holiday notices). Curated yearly JSON files in
`data/holidays/<bsYear>.json` mirror those notices for `@netsh/miti-core`, and
the `miti` app caches them locally in SQLite (`expo-sqlite`).

| Layer | Update when |
| --- | --- |
| Annual holidays (`data/holidays/<bsYear>.json`) | Check [`https://moha.gov.np/en/page/holidays`](https://moha.gov.np/en/page/holidays) around Falgun before each new Bikram Sambat year starts, and apply mid-year government amendments when notices are issued. |
| Tithi and festival metadata (`@netsh/miti-core`) | Recompute or regenerate after changes to astronomy calculation logic, override tables (`data/panchang/<bsYear>.json`, `data/overrides/tithi.json`), or yearly calendar data. |
| Core Bikram Sambat and Gregorian conversion (`@netsh/miti`) | Only when expanding the supported BS year range or fixing conversion rules. |
| App and widget runtime (`miti`, `MitiWidget`) | When changing calendar sync, App Group snapshot keys (`miti_widget_snapshot_v1`), or widget UI layout. |
| Optional cloud sync and rates (`Supabase`, external market feeds) | When schema, auth flows, or rate adapters change. |

## Generating year data

`scripts/generate-year.mjs` writes one BS year of panchang JSON, creates a
holiday file skeleton, and regenerates `src/bundled-files.ts`, the import map
for bundled data.

```bash
pnpm build
node scripts/generate-year.mjs 2084          # new year
node scripts/generate-year.mjs 2083 --force  # regenerate
```

`.github/workflows/generate-year.yml` runs daily at 06:30 NPT and generates
the next year on Chaitra 1. It can also run on demand through
`workflow_dispatch` with a BS year input. The result is committed after
`pnpm verify` passes.

Holiday entries are not generated. The MoHA notice at
[`https://moha.gov.np/en/page/holidays`](https://moha.gov.np/en/page/holidays)
is the source, and curation stays a human step, with `verified: true` only
after checking against it. The panchang generator covers tithi, paksha,
tithi labels and sunrise and sunset. Nakshatra, yoga and karana need a
verified ayanamsa and are not generated yet.

## Development

```bash
pnpm install
pnpm verify
```

`pnpm verify` runs `tsc --noEmit`, `vitest run` and `tsdown`.

## License

MIT
