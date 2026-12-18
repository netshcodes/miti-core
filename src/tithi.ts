import { bsToAd, type AdDate, type BsDate } from "@netsh/miti";
import { Body, MoonPhase, Observer, SearchRiseSet } from "astronomy-engine";

import type { TithiInfo } from "./types.js";

export interface KathmanduObserver {
  readonly latitude: number;
  readonly longitude: number;
  readonly elevationMeters: number;
}

export const KATHMANDU_OBSERVER: KathmanduObserver = {
  latitude: 27.7172,
  longitude: 85.324,
  elevationMeters: 1400,
};

const NEPAL_UTC_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;
const TITHI_SPAN_DEGREES = 12;

export type Paksha = "shukla" | "krishna";

export interface TithiName {
  readonly number: number;
  readonly paksha: Paksha;
  readonly pakshaNe: string;
  readonly nameEn: string;
  readonly nameNe: string;
}

const TITHI_NAME_ROWS: readonly (readonly [string, string])[] = [
  ["Pratipada", "प्रतिपदा"],
  ["Dwitiya", "द्वितीया"],
  ["Tritiya", "तृतीया"],
  ["Chaturthi", "चतुर्थी"],
  ["Panchami", "पञ्चमी"],
  ["Shashthi", "षष्ठी"],
  ["Saptami", "सप्तमी"],
  ["Ashtami", "अष्टमी"],
  ["Navami", "नवमी"],
  ["Dashami", "दशमी"],
  ["Ekadashi", "एकादशी"],
  ["Dwadashi", "द्वादशी"],
  ["Trayodashi", "त्रयोदशी"],
  ["Chaturdashi", "चतुर्दशी"],
  ["Purnima", "पूर्णिमा"],
  ["Pratipada", "प्रतिपदा"],
  ["Dwitiya", "द्वितीया"],
  ["Tritiya", "तृतीया"],
  ["Chaturthi", "चतुर्थी"],
  ["Panchami", "पञ्चमी"],
  ["Shashthi", "षष्ठी"],
  ["Saptami", "सप्तमी"],
  ["Ashtami", "अष्टमी"],
  ["Navami", "नवमी"],
  ["Dashami", "दशमी"],
  ["Ekadashi", "एकादशी"],
  ["Dwadashi", "द्वादशी"],
  ["Trayodashi", "त्रयोदशी"],
  ["Chaturdashi", "चतुर्दशी"],
  ["Amavasya", "औंसी"],
];

export const TITHI_NAMES: readonly TithiName[] = TITHI_NAME_ROWS.map(
  ([nameEn, nameNe], index): TithiName => {
    const number = index + 1;
    const paksha: Paksha = number <= 15 ? "shukla" : "krishna";
    return {
      number,
      paksha,
      pakshaNe: paksha === "shukla" ? "शुक्ल" : "कृष्ण",
      nameEn,
      nameNe,
    };
  },
);

/**
 * Returns the Kathmandu sunrise instant for a Gregorian date. The search
 * starts at Kathmandu local midnight expressed as an explicit UTC instant, so
 * the result never depends on the host device timezone.
 */
export function kathmanduSunrise(adDate: AdDate): Date {
  return searchSunEvent(adDate, 1);
}

/** Returns the Kathmandu sunset instant for a Gregorian date, same anchoring as sunrise. */
export function kathmanduSunset(adDate: AdDate): Date {
  return searchSunEvent(adDate, -1);
}

function searchSunEvent(adDate: AdDate, direction: 1 | -1): Date {
  const observer = new Observer(
    KATHMANDU_OBSERVER.latitude,
    KATHMANDU_OBSERVER.longitude,
    KATHMANDU_OBSERVER.elevationMeters,
  );
  const localMidnight =
    Date.UTC(adDate.year, adDate.month - 1, adDate.day) - NEPAL_UTC_OFFSET_MS;
  const event = SearchRiseSet(
    Body.Sun,
    observer,
    direction,
    new Date(localMidnight),
    1,
  );
  if (event === null) {
    const label = direction === 1 ? "sunrise" : "sunset";
    throw new Error(
      `Kathmandu ${label} not found for ${adDate.year}-${adDate.month}-${adDate.day}`,
    );
  }
  return event.date;
}

/** Moon minus Sun ecliptic longitude in degrees, normalized to [0, 360). */
export function lunarElongation(instant: Date): number {
  return MoonPhase(instant);
}

/** Maps an elongation in degrees to a tithi number from 1 to 30. */
export function tithiNumberFromElongation(elongation: number): number {
  const index = Math.floor(elongation / TITHI_SPAN_DEGREES) + 1;
  return Math.min(index, 30);
}

/** Tithi number at an explicit instant, 1 to 30. */
export function tithiNumberAt(instant: Date): number {
  return tithiNumberFromElongation(MoonPhase(instant));
}

/** Full tithi metadata for a tithi number from 1 to 30. */
export function tithiInfoForNumber(number: number): TithiInfo {
  const name = TITHI_NAMES[number - 1];
  if (name === undefined) {
    throw new RangeError(`tithi number out of range: ${number}`);
  }
  return {
    tithi: name.nameEn,
    paksha: name.paksha,
    tithiNumber: name.number,
    tithiNe: name.nameNe,
  };
}

/** Tithi metadata at an explicit instant. */
export function tithiInfoAt(instant: Date): TithiInfo {
  return tithiInfoForNumber(tithiNumberAt(instant));
}

/** Tithi metadata for a BS date at Kathmandu sunrise. */
export function astronomicalTithiForBsDate(bsDate: BsDate): TithiInfo {
  return tithiInfoAt(kathmanduSunrise(bsToAd(bsDate)));
}
