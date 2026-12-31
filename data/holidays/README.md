# Holiday data curation

`data/holidays/<bsYear>.json` holds the curated public holiday list for one
Bikram Sambat year. One file per BS year; a missing year is a normal state and
`getHolidaysForBsYear` returns an empty array for it.

## Schema (version 1)

```json
{
  "version": 1,
  "bsYear": 2083,
  "source": "Government of Nepal / Ministry of Home Affairs - Nepal Rajpatra",
  "generatedAt": "2026-12-16",
  "verified": true,
  "holidays": [
    {
      "bsDate": { "year": 2083, "month": 1, "day": 1 },
      "nameEn": "Nepali New Year",
      "nameNe": "नयाँ वर्ष",
      "category": "publicHoliday",
      "description": "Optional English note.",
      "verified": true
    }
  ]
}
```

| Field | Type | Rules |
| --- | --- | --- |
| `version` | `1` | Must be `1`. |
| `bsYear` | integer | Must match the file name and every `bsDate.year`. |
| `source` | string | Non-empty. Name the authority or dataset the records came from. |
| `generatedAt` | string | ISO 8601 date (`YYYY-MM-DD`) the file was curated. |
| `verified` | boolean | `true` only when the whole file was checked against the primary source. |
| `holidays` | array | May be empty while curation is pending. |
| `holidays[].bsDate` | object | `{ year, month (1-12), day }`. Every date must be a valid BS date supported by `@netsh/miti` (`bsToAd` must succeed), its `year` must equal the file `bsYear`, and each BS date may appear at most once per file. |
| `holidays[].nameEn` | string | Non-empty English name. |
| `holidays[].nameNe` | string | Non-empty Nepali name in Devanagari. |
| `holidays[].category` | `"publicHoliday"` | Holiday files only carry government public holidays. Festivals and suva sait live in the festival layer. |
| `holidays[].description` | string | Optional; omit rather than storing an empty string. |
| `holidays[].verified` | boolean | `true` only when a human checked the record against the primary source. |

`getHolidaysForBsYear` validates files at runtime. Malformed data throws a
`MitiCoreError` with code `INVALID_HOLIDAY_DATA` and a JSON path (for example
`$.holidays[0].bsDate.month`); missing years return `[]`.

## Curation rules

1. **Official notice is primary.** Curate from the Government of Nepal,
   Ministry of Home Affairs (MoHA) holiday notice published in the Nepal
   Rajpatra (for 2083 BS: *Nepal Rajpatra, Khanda 75, Sankhya 67, Bhag 5*,
   `2082-11-18 BS`). Record the notice in `source`.
2. **Cross-check commercial summaries.** Compare against NepalHRM and
   Pradhan & Associates scope notes (national, Kathmandu Valley, hill/Tarai,
   women, community and floating Eid dates). Note disagreements in
   `description` instead of silently choosing one.
3. **Community datasets are backfill only.** `S4NKALP/nepali-calendar-api`,
   `casualsnek/npEventsAPI` and `the-value-crew/nepali-calendar-api` may be
   used to cross-check or backfill historical years. They are never legal
   holiday truth and never justify `verified: true` on their own.
4. **Never fabricate.** An empty `holidays` array with `verified: false`
   records is correct while curation is pending. Do not guess dates or names.
5. **Mid-year amendments.** Government notices can add or remove holidays
   after publication; update the file and bump `generatedAt` rather than
   creating a second file for the same year.
6. **Dates stay BS-native.** Store `bsDate` exactly as published. All BS/AD
   conversion goes through `@netsh/miti`; no timezone or `Date` math belongs
   in this package or its data.
