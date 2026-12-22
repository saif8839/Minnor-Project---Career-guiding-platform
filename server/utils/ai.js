const { requestAI, AIRequestError } = require('./aiRequest');
const { resolveProvider, generateStructured } = require('./aiProvider');
const { collectReportStrings } = require('./reportTranslation');

function logAIFailure({ provider, operation, error, durationMs }) {
  const code = error instanceof AIRequestError ? error.code : 'AI_UNAVAILABLE';
  const status = Number.isFinite(error?.providerStatus) ? error.providerStatus : null;
  const attempts = Number.isFinite(error?.attempts) ? error.attempts : 1;
  const safeProvider = provider === 'gemini' || provider === 'groq' ? provider : 'unknown';
  const safeOperation = ['search', 'expansion', 'summary', 'skillDiscovery', 'translation'].includes(operation) ? operation : 'unknown';
  // Only classification and timing are logged: never prompts, credentials or raw provider bodies.
  console.warn('[ai] request failed', JSON.stringify({
    event: 'ai_failure',
    provider: safeProvider,
    operation: safeOperation,
    code,
    providerStatus: status,
    attempts,
    durationMs: Math.max(0, Math.round(durationMs)),
  }));
}

/**
 * Call the explicitly configured provider with timeout and bounded retry safeguards.
 * There is no automatic fallback between providers.
 */
async function callAIWithRetry(prompt, kind) {
  const env = process.env;
  const started = Date.now();
  let provider = 'unknown';
  try {
    provider = resolveProvider(env);
    return await requestAI(
      signal => generateStructured({ prompt, kind, signal, env }),
    );
  } catch (error) {
    logAIFailure({ provider, operation: kind, error, durationMs: Date.now() - started });
    throw error;
  }
}

/**
 * Generate a list of nodes based on a search query.
 */
async function generateSearchNodes(query) {
  const prompt = `You are a career counseling assistant. A user has searched for "${query}". 
Generate 3 to 5 nodes related to this search query that could be starting points or direct answers for their career path.
The category must be one of: 'class', 'stream', 'subject', 'branch', 'job', 'skill'.`;

  return callAIWithRetry(prompt, 'search');
}

/**
 * Generate a list of child nodes based on a parent node.
 */
async function generateChildNodes(parentNode, allowedCategories, existingChildren = []) {
  const existing = Array.isArray(existingChildren) ? existingChildren : [];
  const existingOptions = existing.length
    ? `\nExisting child options already shown for this node (do not repeat or closely duplicate them):\n${
      existing.map(child => `- [${String(child.category || '').toUpperCase()}] ${child.label}`).join('\n')
    }\n`
    : '';
  const prompt = `You are a career counseling assistant. A user is looking at the following career node:
Label: ${parentNode.label}
Category: ${parentNode.category}
Description: ${parentNode.description}

Generate 3 to 5 logical next steps or child options (nodes) for a student exploring this path.
For example, if the parent is a 'stream' like 'Science', the children could be 'subjects' or 'branches' or specific 'jobs'.
If the parent is a 'job', the children could be 'skills' required or related specialized 'jobs'.
Use only these next-step categories: ${allowedCategories.join(', ')}. Do not repeat the parent.${existingOptions}
Propose genuinely different, relevant options that complement any existing child options.`;

  return callAIWithRetry(prompt, 'expansion');
}

/**
 * Generate a three-section career report for an ordered, stored path.
 */
async function generatePathSummary(nodes) {
  const pathString = nodes.map(n => `[${n.category.toUpperCase()}] ${n.label} - ${n.description || 'No stored description'}`).join('\n -> ');
  const prompt = `You are a careful career guidance assistant. A student selected this exact stored career path:
${pathString}

Return one JSON report with these three sections plus a timeline.

1. "essentialSkills"
- "technicalSkills": technical skills relevant to this path.
- "transferableSkills": relevant transferable skills (communication, analysis, teamwork, planning).
- "learningPriorities": the most useful learning priorities for this path.

2. "roadmap"
Ordered educational and practical milestones from the first step to career entry. Each item must include:
- "title" and "stage" (foundation, education, practical experience, career entry).
- "milestones": ordered actions for that stage.
- "institutions": institution or programme TYPES (e.g., "Public university", "Community college", "Technical institute") unless a specific institution is reliably known. Never invent institution names.
- "entranceExams": exam names only if reliably known; otherwise say what the student must verify with official admissions sources.
- "eligibility" and "qualifications": only when reliably known; otherwise explicitly say they must be verified.
- "verificationNotes": specific details the student must confirm with official sources.
Do not fabricate institutions, admission cutoffs, fees, rankings, salaries, or official requirements.

3. "careerSummary"
- "overview": a concise explanation of the selected pathway.
- "nextActions": practical actions the student can take now.
- "alternativeDirections": relevant alternative directions.

Also return "estimatedTimeline": a realistic time estimate for the path.

Keep the report within these limits: 3-6 items for each essentialSkills list, 3-6 roadmap items, 1-4 milestones per roadmap item, 0-4 items for each other roadmap list, 3-5 careerSummary nextActions and 0-5 alternativeDirections. Keep each skill or list item under 300 characters, each roadmap title under 200, each stage under 100, the overview under 4000 and the timeline under 500.

If the path ends in a skill under a job, treat that skill as a specialization of the selected career. Focus on the career and how the skill deepens it; do not describe the final skill as a separate job.

These are exploratory suggestions, not guarantees of admission, employment, salary or outcomes. Use plain text only, never HTML.`;
  return callAIWithRetry(prompt, 'summary');
}

/**
 * Rank stored careers and propose new career ideas for a selected skill set.
 */
async function generateSkillCareers(selectedSkills, candidateJobs) {
  const skills = selectedSkills.map(skill => `- ${skill.label}`).join('\n');
  const candidates = candidateJobs.map(job => [
    `- id: ${job._id}`,
    `  title: ${job.label}`,
    `  description: ${job.description || 'No stored description'}`,
    `  stored skills: ${(job.skills ?? []).map(skill => skill.label).join(', ') || 'None'}`,
  ].join('\n')).join('\n');
  const prompt = `You are helping a student discover careers that fit skills they selected from different branches of a career tree.

Selected skills:
${skills}

Stored job candidates (consider these for storedMatches):
${candidates}

Return JSON with two lists.

1. "storedMatches": up to 5 stored jobs from the candidate list that are most relevant. Use the exact candidate id in "jobId" and give 1-3 "reasons" based on skill fit and gaps. Never claim a stored relationship that is not supported by the candidate data.

2. "newCareers": up to 3 career titles that are NOT already in the candidate list. For each provide:
- "title" and "summary".
- "matchingSkills": only labels from the selected skills list above.
- "additionalSkills": skills worth exploring, clearly ideas rather than confirmed professional requirements.
- "reasons": 1-3 reasons for the suggestion.

Rules:
- Skill overlap is relevance only. Never claim a professional qualification, certification, licence, admission or guaranteed eligibility.
- For regulated professions (for example medicine, law, engineering licensure, teaching, accounting or nursing), never imply that skills or a degree alone qualify someone. State that licensing, registration or certification must be verified with the relevant authority.
- Treat "additionalSkills" as ideas to explore, never as confirmed professional requirements.
- Do not invent salaries, rankings, institution requirements or official cut-offs.
- New career ideas are unverified suggestions, not stored records.
- Use plain text only, never HTML.`;
  return callAIWithRetry(prompt, 'skillDiscovery');
}

/**
 * Translate an existing validated report without adding or removing facts.
 * Only the strings are sent back; the server rebuilds the original structure.
 */
async function generateReportTranslation(report, language) {
  const target = language === 'hi' ? 'Hindi in Devanagari script' : language;
  const entries = collectReportStrings(report);
  const strings = entries.map(entry => `[${entry.id}] (${entry.path.join('.')}): ${entry.value}`).join('\n');
  const prompt = `Translate all ${entries.length} numbered strings from one career report into ${target} for a student.

Return JSON with exactly ${entries.length} strings, in the same order as the numbered list:
{ "translations": ["<translation 0>", "<translation 1>", ...] }

Do not stop after the skills section. Continue through every roadmap item, the career summary and the timeline.
Do not add, remove, merge, split or reorder entries.

Strings to translate:
${strings}

Rules:
- Keep terminology consistent across the whole report.
- Translate naturally and clearly for students, and keep each translation concise.
- Preserve official institution names, exam acronyms, degrees, qualifications, technical terms, numbers and units exactly.
- Do not add explanations, facts, skills, steps, institutions, exams or alternative directions.
- Do not claim professional qualifications, licences or guaranteed eligibility. For regulated professions, licensing or registration must be verified with the relevant authority.
- Use plain text only, never HTML.`;
  return callAIWithRetry(prompt, 'translation');
}

module.exports = {
  generateSearchNodes,
  generateChildNodes,
  generatePathSummary,
  generateSkillCareers,
  generateReportTranslation,
};
