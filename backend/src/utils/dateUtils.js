const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parse a date input, validate that it is a real calendar date,
 * normalize it to UTC midnight, and optionally reject future dates.
 */
export function parseAndNormalizeUtcDate(
  rawDate,
  { rejectFuture = true } = {}
) {
  if (
    rawDate === undefined ||
    rawDate === null ||
    rawDate === "" ||
    typeof rawDate === "boolean" ||
    typeof rawDate === "number"
  ) {
    return { error: "A valid session date is required." };
  }

  let normalized;

  if (rawDate instanceof Date) {
    if (Number.isNaN(rawDate.getTime())) {
      return { error: "Invalid session date." };
    }
    normalized = new Date(
      Date.UTC(
        rawDate.getUTCFullYear(),
        rawDate.getUTCMonth(),
        rawDate.getUTCDate()
      )
    );
  } else if (typeof rawDate === "string") {
    const trimmed = rawDate.trim();
    const dateOnlyMatch = DATE_ONLY_REGEX.exec(trimmed);

    if (dateOnlyMatch) {
      const year = Number(dateOnlyMatch[1]);
      const month = Number(dateOnlyMatch[2]);
      const day = Number(dateOnlyMatch[3]);
      const candidate = new Date(Date.UTC(year, month - 1, day));

      if (
        candidate.getUTCFullYear() !== year ||
        candidate.getUTCMonth() !== month - 1 ||
        candidate.getUTCDate() !== day
      ) {
        return { error: "Invalid calendar date." };
      }

      normalized = candidate;
    } else {
      const parsed = new Date(trimmed);
      if (Number.isNaN(parsed.getTime())) {
        return { error: "Invalid session date." };
      }
      normalized = new Date(
        Date.UTC(
          parsed.getUTCFullYear(),
          parsed.getUTCMonth(),
          parsed.getUTCDate()
        )
      );
    }
  } else {
    return { error: "Invalid session date." };
  }

  if (rejectFuture) {
    const now = new Date();
    const todayUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    if (normalized.getTime() > todayUtc.getTime()) {
      return { error: "Session date cannot be in the future." };
    }
  }

  return { date: normalized };
}
