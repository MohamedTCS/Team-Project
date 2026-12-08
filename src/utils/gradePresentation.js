const GRADE_COLORS = Object.freeze({
  A: { className: "grade-indicator--a", color: "#22C55E" },
  B: { className: "grade-indicator--b", color: "#3B82F6" },
  C: { className: "grade-indicator--c", color: "#EAB308" },
  D: { className: "grade-indicator--d", color: "#F97316" },
  F: { className: "grade-indicator--f", color: "#EF4444" },
});

export function getGradePresentation(grade) {
  const letter = String(grade || "")
    .trim()
    .toUpperCase()
    .match(/^([A-F])(?:[+-])?$/)?.[1];
  return letter ? GRADE_COLORS[letter] : null;
}

export function getLetterGradeForScore(score) {
  if (
    (typeof score !== "number" && typeof score !== "string") ||
    (typeof score === "string" && score.trim() === "")
  ) {
    return null;
  }
  const numericScore = Number(score);
  if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 100) {
    return null;
  }
  if (numericScore >= 90) return "A";
  if (numericScore >= 85) return "A-";
  if (numericScore >= 80) return "B+";
  if (numericScore >= 75) return "B";
  if (numericScore >= 70) return "B-";
  if (numericScore >= 65) return "C+";
  if (numericScore >= 60) return "C";
  if (numericScore >= 55) return "C-";
  if (numericScore >= 50) return "D";
  return "F";
}
