import { PASSING_SCORE } from "../models/Grade.js";

const DEFAULT_THRESHOLDS = Object.freeze({
  minGpa: 2.0,
  minAverageScore: 60,
  minAttendanceRate: 75,
  passingScore: PASSING_SCORE,
});

function parseEnvNumber(rawValue, name, defaultValue, { min, max }) {
  if (rawValue === undefined || String(rawValue).trim() === "") {
    return defaultValue;
  }

  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    const error = new Error(
      `Invalid ${name} configuration: must be a number between ${min} and ${max}.`
    );
    error.statusCode = 500;
    throw error;
  }

  return parsed;
}

/**
 * Returns validated project-demo risk thresholds (not official university policies).
 */
export function getRiskThresholds(env = process.env) {
  return Object.freeze({
    minGpa: parseEnvNumber(
      env.RISK_MIN_GPA,
      "RISK_MIN_GPA",
      DEFAULT_THRESHOLDS.minGpa,
      { min: 0, max: 4 }
    ),
    minAverageScore: parseEnvNumber(
      env.RISK_MIN_AVERAGE_SCORE,
      "RISK_MIN_AVERAGE_SCORE",
      DEFAULT_THRESHOLDS.minAverageScore,
      { min: 0, max: 100 }
    ),
    minAttendanceRate: parseEnvNumber(
      env.RISK_MIN_ATTENDANCE_RATE,
      "RISK_MIN_ATTENDANCE_RATE",
      DEFAULT_THRESHOLDS.minAttendanceRate,
      { min: 0, max: 100 }
    ),
    passingScore: DEFAULT_THRESHOLDS.passingScore,
  });
}
