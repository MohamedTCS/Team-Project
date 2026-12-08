function getRecordedByName(recordedBy) {
  return typeof recordedBy?.fullName === "string" && recordedBy.fullName.trim()
    ? recordedBy.fullName
    : null;
}

function getLatestMatchingNoteAction(actions, note) {
  return actions
    .filter(
      (action) =>
        action.action === "advisor_note_updated" &&
        action.note === note &&
        action.recordedBy
    )
    .sort(
      (left, right) =>
        new Date(right.recordedAt || 0).getTime() -
        new Date(left.recordedAt || 0).getTime()
    )[0];
}

export function getAdvisorAlertNotes(alert = {}) {
  const actions = Array.isArray(alert.actions) ? alert.actions : [];
  const noteText =
    typeof alert.advisorNotes === "string" ? alert.advisorNotes.trim() : "";
  const matchingNoteAction = noteText
    ? getLatestMatchingNoteAction(actions, noteText)
    : null;
  const note = noteText
    ? {
        text: noteText,
        author: getRecordedByName(matchingNoteAction?.recordedBy),
        date: matchingNoteAction?.recordedAt || null,
      }
    : null;
  const comments = actions
    .filter(
      (action) =>
        typeof action.note === "string" &&
        action.note.trim() !== "" &&
        action.recordedBy &&
        action.action !== "advisor_note_updated"
    )
    .map((action) => ({
      action: action.action,
      text: action.note.trim(),
      author: getRecordedByName(action.recordedBy),
      date: action.recordedAt || null,
    }));

  return {
    note,
    comments,
    isEmpty: !note && comments.length === 0,
  };
}
