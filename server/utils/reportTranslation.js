const LIST_FIELDS = ['milestones', 'institutions', 'entranceExams', 'eligibility', 'qualifications', 'verificationNotes'];
const SKILL_FIELDS = ['technicalSkills', 'transferableSkills', 'learningPriorities'];

// Flatten every translatable string with a stable path. The model translates
// text only; the server rebuilds the structure so it can never add or drop facts.
function collectReportStrings(report) {
  const entries = [];
  const add = (path, value) => {
    if (typeof value === 'string') entries.push({ id: String(entries.length), path, value });
  };
  for (const field of SKILL_FIELDS) {
    (report.essentialSkills?.[field] ?? []).forEach((value, index) => add(['essentialSkills', field, index], value));
  }
  (report.roadmap ?? []).forEach((step, index) => {
    add(['roadmap', index, 'title'], step.title);
    add(['roadmap', index, 'stage'], step.stage);
    for (const field of LIST_FIELDS) {
      (step[field] ?? []).forEach((value, position) => add(['roadmap', index, field, position], value));
    }
  });
  add(['careerSummary', 'overview'], report.careerSummary?.overview);
  (report.careerSummary?.nextActions ?? []).forEach((value, index) => add(['careerSummary', 'nextActions', index], value));
  (report.careerSummary?.alternativeDirections ?? [])
    .forEach((value, index) => add(['careerSummary', 'alternativeDirections', index], value));
  add(['estimatedTimeline'], report.estimatedTimeline);
  return entries;
}

function setAtPath(target, path, value) {
  let cursor = target;
  for (let index = 0; index < path.length - 1; index++) cursor = cursor[path[index]];
  cursor[path.at(-1)] = value;
}

function rebuildReport(report, entries, translations) {
  const rebuilt = JSON.parse(JSON.stringify(report));
  for (const entry of entries) {
    const translated = translations.get(entry.id);
    if (translated !== undefined) setAtPath(rebuilt, entry.path, translated);
  }
  return rebuilt;
}

module.exports = { collectReportStrings, rebuildReport };
