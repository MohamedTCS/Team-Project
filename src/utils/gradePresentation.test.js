import assert from "node:assert/strict";
import test from "node:test";
import {
  getGradePresentation,
  getLetterGradeForScore,
} from "./gradePresentation.js";

test("maps letter grades, including plus/minus grades, to consistent colors", () => {
  assert.equal(getGradePresentation("F").className, "grade-indicator--f");
  assert.equal(getGradePresentation("D").className, "grade-indicator--d");
  assert.equal(getGradePresentation("C+").className, "grade-indicator--c");
  assert.equal(getGradePresentation("B-").className, "grade-indicator--b");
  assert.equal(getGradePresentation("A-").className, "grade-indicator--a");
  assert.equal(getGradePresentation("Pending"), null);
});

test("derives chart letter grades using the backend grading scale", () => {
  assert.equal(getLetterGradeForScore(49.9), "F");
  assert.equal(getLetterGradeForScore(50), "D");
  assert.equal(getLetterGradeForScore(60), "C");
  assert.equal(getLetterGradeForScore(75), "B");
  assert.equal(getLetterGradeForScore(90), "A");
  assert.equal(getLetterGradeForScore(101), null);
});
