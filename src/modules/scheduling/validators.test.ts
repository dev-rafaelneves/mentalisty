import { describe, expect, it } from "vitest";
import {
  DEFAULT_TIMEZONE,
  expandRecurrenceDateKeys,
  formatDateKeyInTz,
  formatTimeInTz,
  getMonthCalendarGrid,
  getWeekStartMonday,
  parseLocalDateTimeToUtc,
  rangesOverlap,
} from "./date-utils";
import { createSessionSchema } from "./validators";

describe("Phase 2 scheduling date utilities & validators", () => {
  it("converts local America/Sao_Paulo date+time to UTC and back without drift", () => {
    const utc = parseLocalDateTimeToUtc("2026-12-22", "14:30");
    expect(utc.toISOString()).toBe("2026-12-22T17:30:00.000Z");
    expect(formatDateKeyInTz(utc, DEFAULT_TIMEZONE)).toBe("2026-12-22");
    expect(formatTimeInTz(utc, DEFAULT_TIMEZONE)).toBe("14:30");
  });

  it("expands weekly and biweekly recurrences by occurrencesCount and endsOn", () => {
    const weekly = expandRecurrenceDateKeys({
      startDateKey: "2026-12-01",
      frequency: "WEEKLY",
      occurrencesCount: 4,
    });
    expect(weekly).toEqual([
      "2026-12-01",
      "2026-12-08",
      "2026-12-15",
      "2026-12-22",
    ]);

    const biweekly = expandRecurrenceDateKeys({
      startDateKey: "2026-12-01",
      frequency: "BIWEEKLY",
      endsOn: "2027-01-10",
    });
    expect(biweekly).toEqual(["2026-12-01", "2026-12-15", "2026-12-29"]);
  });

  it("computes Monday-based week start and month calendar grids", () => {
    // 2026-12-22 is Tuesday -> Monday is 2026-12-21
    expect(getWeekStartMonday("2026-12-22")).toBe("2026-12-21");
    // 2026-12-27 is Sunday -> Monday is 2026-12-21
    expect(getWeekStartMonday("2026-12-27")).toBe("2026-12-21");

    const grid = getMonthCalendarGrid("2026-12-22");
    expect(grid.year).toBe(2026);
    expect(grid.monthIndex).toBe(11);
    expect(grid.days.length % 7).toBe(0);
    expect(grid.days.some((d) => d.dateKey === "2026-12-31" && d.inCurrentMonth)).toBe(
      true,
    );
  });

  it("detects overlapping time intervals accurately (back-to-back sessions do not overlap)", () => {
    const s1Start = parseLocalDateTimeToUtc("2026-12-22", "10:00");
    const s1End = parseLocalDateTimeToUtc("2026-12-22", "10:50");
    const s2Start = parseLocalDateTimeToUtc("2026-12-22", "10:50");
    const s2End = parseLocalDateTimeToUtc("2026-12-22", "11:40");
    const s3Start = parseLocalDateTimeToUtc("2026-12-22", "10:30");
    const s3End = parseLocalDateTimeToUtc("2026-12-22", "11:20");

    expect(rangesOverlap(s1Start, s1End, s2Start, s2End)).toBe(false);
    expect(rangesOverlap(s1Start, s1End, s3Start, s3End)).toBe(true);
  });

  it("validates recurrence bounds in createSessionSchema", () => {
    const missingEnd = createSessionSchema.safeParse({
      patientId: "11111111-1111-4111-8111-111111111111",
      date: "2026-12-22",
      startTime: "14:00",
      durationMin: 50,
      modality: "ONLINE",
      priceBrl: "180,00",
      recurrence: "WEEKLY",
    });
    expect(missingEnd.success).toBe(false);

    const validSeries = createSessionSchema.safeParse({
      patientId: "11111111-1111-4111-8111-111111111111",
      date: "2026-12-22",
      startTime: "14:00",
      durationMin: 50,
      modality: "ONLINE",
      priceBrl: "180,00",
      recurrence: "WEEKLY",
      occurrencesCount: 6,
    });
    expect(validSeries.success).toBe(true);
  });
});
