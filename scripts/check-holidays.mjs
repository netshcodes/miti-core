import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { bsToAd, todayInNst } from "@netsh/miti";

const listing = "https://moha.gov.np/en/page/holidays";

export function findNotice(html, year) {
  // The navigation repeats the links. Only listing entries have a publication date.
  const entries = /<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>((?:(?!<\/a>)[\s\S])*)<\/a>\s*<small>\s*([0-9०-९-]+)\s*<\/small>/gi;
  let recognized = false;
  for (const [, href, content, date] of html.matchAll(entries)) {
    const title = content.replace(/<[^>]*>/g, " ").replace(/[०-९]/g, digit => digit.charCodeAt(0) - 0x966);
    const match = title.match(/\b(20\d{2})\b/);
    if (!match) continue;
    recognized = true;
    if (Number(match[1]) !== year) continue;

    const url = new URL(href, listing);
    if (url.origin !== new URL(listing).origin || url.username || url.password) {
      throw new Error("Unexpected MoHA notice URL");
    }
    return { url: url.href, date };
  }
  if (!recognized) throw new Error("No dated annual notices found. Check the MoHA page format.");
}

function github(...args) {
  return execFileSync("gh", ["api", ...args], { encoding: "utf8" });
}

function dayNumber(bsDate) {
  const { year, month, day } = bsToAd(bsDate);
  return Date.UTC(year, month - 1, day) / 86400000;
}

export async function checkHolidays(today, fetchPage = fetch, api = github) {
  const year = today.year + 1;
  const daysLeft = dayNumber({ year, month: 1, day: 1 }) - dayNumber(today);
  if (daysLeft > 21) return "Outside the three weeks before Nepali New Year. Skipping.";

  const file = `data/holidays/${year}.json`;
  if (existsSync(file) && JSON.parse(readFileSync(file, "utf8")).verified === true) {
    return `${year} BS holidays already verified.`;
  }

  const response = await fetchPage(listing, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`MoHA returned HTTP ${response.status}`);
  const notice = findNotice(await response.text(), year);
  if (!notice) return `No notice yet for ${year} BS.`;

  const issues = "repos/{owner}/{repo}/issues";
  const marker = `<!-- moha-holidays-${year} -->`;
  const existing = api(
    `${issues}?state=all&creator=github-actions%5Bbot%5D&per_page=100`,
    "--paginate", "--jq",
    `.[] | select(.pull_request == null and ((.body // "") | contains("${marker}"))) | .html_url`,
  );
  if (existing.trim()) return `Already reported at ${existing.trim()}`;

  const body = [
    `MoHA listed the [${year} BS holiday notice](<${notice.url}>) on ${notice.date} BS. [All notices](${listing})`,
    "",
    `- [ ] Review the official notice and update \`${file}\`.`,
    "- [ ] Check dates and regional or community restrictions against the notice.",
    "- [ ] Mark the file verified after review and run \`pnpm verify\`.",
    "",
    marker,
  ].join("\n");
  return api(issues, "-f", `title=Update public holidays for ${year} BS`, "-f", `body=${body}`, "--jq", ".html_url");
}

if (import.meta.main) console.log(await checkHolidays(todayInNst()));
