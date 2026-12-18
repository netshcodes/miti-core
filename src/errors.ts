export type MitiCoreErrorCode =
  | "INVALID_BS_DATE"
  | "INVALID_HOLIDAY_DATA"
  | "INVALID_PANCHANG_DATA"
  | "TITHI_CALCULATION_NOT_IMPLEMENTED";

/**
 * Typed error for the metadata layer. `path` points at the offending JSON
 * location (for example `$.holidays[0].bsDate.month`) when the failure came
 * from validating a data file.
 */
export class MitiCoreError extends Error {
  readonly code: MitiCoreErrorCode;
  readonly path: string | undefined;

  constructor(code: MitiCoreErrorCode, message: string, path?: string) {
    super(message);
    this.name = "MitiCoreError";
    this.code = code;
    this.path = path;
  }
}
