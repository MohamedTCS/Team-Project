import assert from "node:assert/strict";
import test from "node:test";
import { getAdvisorAlertNotes } from "./alertDetailNotes.js";

test("returns a clear empty note state when no advisor notes or comments exist", () => {
  assert.deepEqual(getAdvisorAlertNotes({}), {
    note: null,
    comments: [],
    isEmpty: true,
  });
});

test("does not invent author or date for a legacy advisor note", () => {
  assert.deepEqual(
    getAdvisorAlertNotes({ advisorNotes: "Discussed tutoring options." }),
    {
      note: {
        text: "Discussed tutoring options.",
        author: null,
        date: null,
      },
      comments: [],
      isEmpty: false,
    }
  );
});

test("includes advisor comment authors and dates when the action records them", () => {
  assert.deepEqual(
    getAdvisorAlertNotes({
      advisorNotes: "Follow up next week.",
      actions: [
        {
          action: "status_in_review",
          note: "Student contacted by advisor.",
          recordedBy: { fullName: "Advisor One" },
          recordedAt: "2026-12-01T10:00:00.000Z",
        },
        {
          action: "risk_updated",
          note: "Risk reassessed.",
          recordedAt: "2026-12-02T10:00:00.000Z",
        },
      ],
    }),
    {
      note: {
        text: "Follow up next week.",
        author: null,
        date: null,
      },
      comments: [
        {
          action: "status_in_review",
          text: "Student contacted by advisor.",
          author: "Advisor One",
          date: "2026-12-01T10:00:00.000Z",
        },
      ],
      isEmpty: false,
    }
  );
});

test("uses note author and date only when an explicit note action links them", () => {
  assert.deepEqual(
    getAdvisorAlertNotes({
      advisorNotes: "Follow up next week.",
      actions: [
        {
          action: "advisor_note_updated",
          note: "Follow up next week.",
          recordedBy: { fullName: "Advisor One" },
          recordedAt: "2026-12-03T10:00:00.000Z",
        },
      ],
    }),
    {
      note: {
        text: "Follow up next week.",
        author: "Advisor One",
        date: "2026-12-03T10:00:00.000Z",
      },
      comments: [],
      isEmpty: false,
    }
  );
});
