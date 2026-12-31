import { adToBs } from "@netsh/miti";
import { expect, it, vi } from "vitest";
import { checkHolidays, findNotice } from "./check-holidays.mjs";

vi.mock("node:fs", () => ({
  existsSync: () => true,
  readFileSync: () => '{"verified":false,"holidays":[]}',
}));

const html = `
  <a href="/menu">Public Holidays for 2085</a>
  <a href="/en/page/2083">Public Holidays for 2083</a><small>2082-12-05</small>
  <a href="/en/page/2084">
    <strong class="text-center">Government and Public Holidays in 2084</strong><br>
  </a>
  <small>2083-12-03</small>`;
const chaitra = { year: 2083, month: 12, day: 15 };
const fetchPage = async () => new Response(html);

// Baisakh 1, 2084 falls on April 14, 2027.
it.each([
  [3, 23, 0],
  [3, 24, 1],
  [4, 13, 1],
  [4, 14, 0],
])("checks only in the 21 days before New Year (2027-%i-%i)", async (month, day, calls) => {
  const request = vi.fn(fetchPage);
  const api = vi.fn().mockReturnValue("existing issue");
  await checkHolidays(adToBs({ year: 2027, month, day }), request, api);
  expect(request).toHaveBeenCalledTimes(calls);
  expect(api).toHaveBeenCalledTimes(calls);
});

it.each(["Public Holidays for 2084", "२०८४ सालको सार्वजनिक बिदा", "सार्वजनिक विदा २०८४"])(
  "ignores unrelated dated links before %s",
  (title) => {
    const listing = `
      <a href="/budget">Budget 2084</a><small>2083-12-01</small>
      <a href="/holidays">${title}</a><small>2083-12-02</small>`;
    expect(findNotice(listing, 2084)).toEqual({
      url: "https://moha.gov.np/holidays",
      date: "2083-12-02",
    });
  },
);

it("ignores navigation and prior years, and fails visibly on missing listings", () => {
  expect(findNotice(html, 2085)).toBeUndefined();
  expect(() => findNotice("<h1>Unavailable</h1>", 2084)).toThrow(/page format/);
});

it("opens an update issue even when the year generator has created a skeleton", async () => {
  const api = vi.fn().mockReturnValue("");
  await checkHolidays(chaitra, fetchPage, api);
  expect(api).toHaveBeenCalledTimes(2);
  const post = api.mock.calls[1].join(" ");
  expect(post).toContain("https://moha.gov.np/en/page/2084");
  expect(post).toContain("data/holidays/2084.json");
  expect(post).toContain("<!-- moha-holidays-2084 -->");
});

it("skips previously reported years including closed issues", async () => {
  const api = vi.fn().mockReturnValue("existing issue");
  await checkHolidays(chaitra, fetchPage, api);
  expect(api).toHaveBeenCalledTimes(1);
  expect(api.mock.calls[0][0]).toContain("state=all");
  expect(api.mock.calls[0].at(-1)).toContain("<!-- moha-holidays-2084 -->");
});

it("checks the last 21 days even when next year's calendar is unavailable", async () => {
  const request = vi.fn(fetchPage);
  const api = vi.fn();
  for (const day of [9, 10, 30]) {
    await checkHolidays({ year: 2090, month: 12, day }, request, api);
  }
  expect(request).toHaveBeenCalledTimes(2);
  expect(api).not.toHaveBeenCalled();
});
