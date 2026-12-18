import type { BsDate } from "@netsh/miti";

export function isSameBsDate(left: BsDate, right: BsDate): boolean {
  return (
    left.year === right.year &&
    left.month === right.month &&
    left.day === right.day
  );
}
