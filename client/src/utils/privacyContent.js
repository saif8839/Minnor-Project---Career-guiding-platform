export const PRIVACY_LAST_UPDATED = 'December 23, 2026';

// Keep this notice plain-language and explanatory. It must not claim legal
// compliance, guaranteed accuracy or finalized consent/age-assurance flows.
export const PRIVACY_SECTIONS = [
  {
    id: 'what-we-collect',
    title: 'What we collect and why',
    paragraphs: [
      'PathFinder uses a small set of data to run the career explorer and mentor directory.',
    ],
    items: [
      'Account details: your name, email address, a hashed password, role and mentor approval status. We use these to sign you in, keep your account secure and show the right options.',
      'Saved reports: the path you selected, generated guidance and any Hindi translations you request. Signed-in reports stay linked to your account; guest reports are linked to a one-time capability link instead of an account.',
      'Guest reports: a hashed capability token and an expiry timestamp. We do not store the raw guest link token in the database.',
      'Search terms and AI inputs: the text, selected pathway nodes and skills you submit when you ask for AI suggestions, a report or a translation.',
      'Mentor profiles: if you submit a mentor profile, the name, field, bio and video link or upload metadata you provide. New mentor uploads are reviewed before they appear publicly.',
      'Operational logs: sanitized failure details such as a provider error code or HTTP status. Logs do not contain provider keys or raw provider response bodies.',
    ],
  },
  {
    id: 'ai-processing',
    title: 'How AI requests are processed',
    paragraphs: [
      'When you choose an AI action (search with AI, discover options, generate or expand a path, create a summary, translate a report or discover careers from skills), the app sends the relevant text and selected path details to the configured AI provider. That provider may be Groq or Gemini depending on the server configuration. Provider credentials stay on the server and are never sent to your browser or shown in errors.',
      'Stored labels, descriptions, tags and your search text are treated as untrusted data and are kept separate from the system instructions. Requests have bounded lengths, strict output schemas and validation. Prompt-injection resistance reduces risk but cannot guarantee that every model response is safe or accurate.',
      'Do not enter home addresses, phone numbers, passwords, government or school ID numbers, financial details, health information or other sensitive personal data in any search box or AI field. AI suggestions are unverified exploration aids, not guarantees of admission, eligibility, licensing or employment.',
      'Repeated identical AI requests may use a short-lived server-side cache. Cache hits do not call the AI provider or count against the provider-call usage quota.',
    ],
  },
  {
    id: 'storage-and-retention',
    title: 'Storage and retention',
    paragraphs: [
      'Data is stored in the app database. Retention is configurable by the operator:',
    ],
    items: [
      'Guest reports: expire after 30 days by default (GUEST_REPORT_TTL_DAYS). Expired guest reports and their embedded translations can be physically removed by the scheduled purge command; they are not kept accessible through an old link.',
      'Signed-in reports: kept until you delete the report or delete your account.',
      'Legacy guest reports without an expiry timestamp: removed by the retention purge after the same default retention period.',
      'Sessions: refresh sessions use a bounded lifetime and absolute expiry, and are revoked on logout or account deletion.',
      'AI usage counters: kept only for the configured quota window plus one extra window so counters cannot reset early.',
      'AI response cache: bounded in memory and short-lived by design, not a permanent record.',
    ],
  },
  {
    id: 'cookies-and-browser-storage',
    title: 'Essential cookies and browser storage',
    paragraphs: [
      'We use one essential HttpOnly refresh-session cookie (pf_refresh) to keep you signed in. It is scoped to the API and protected by SameSite and CSRF checks. Access tokens are kept in memory and are not stored in localStorage.',
      'Your browser may also keep the last report ID in localStorage and a guest report capability token in sessionStorage so a refresh can reopen the report. Anyone with a guest report link can open or delete that guest report until it expires.',
      'PathFinder does not use advertising or third-party analytics/tracking cookies or pixels, and we do not sell personal data.',
    ],
  },
  {
    id: 'deleting-your-data',
    title: 'Deleting reports and accounts',
    paragraphs: [
      'You can delete a saved report from the report page if you are its signed-in owner or you hold a valid, unexpired guest link. Deleting a report removes the report and its embedded translations from the database.',
      'You can delete your account from Account & data. Account deletion requires your current password and typing DELETE to confirm. It revokes all sessions, removes your account, your owned reports and translations, your linked mentor profile and your quota counters. Shared career-map nodes and legacy public mentor profiles not linked to your account are not personal account data and remain in place. Deletion cannot be undone.',
      'Guest reports are removed when they expire or when someone with the valid guest link deletes them. If a guest link is lost, the report is no longer accessible from the browser and will expire on its retention schedule.',
    ],
  },
  {
    id: 'younger-users',
    title: 'Younger users',
    paragraphs: [
      'If you are under 18, or under the age of majority where you live, use PathFinder with a parent, guardian or teacher. Avoid entering personal contact details, school ID numbers, addresses, phone numbers, passwords or other sensitive information. Ask a parent or guardian before creating an account or uploading a mentor profile. Mentor video uploads are reviewed before publication.',
    ],
  },
  {
    id: 'notice-status',
    title: 'Status of this notice',
    paragraphs: [
      'This is a plain-language project notice, not a legal-compliance certification. Formal consent wording, age-assurance decisions and legal review for wider public use are still open and this notice will be updated when they are finalized. AI output is not guaranteed to be accurate; confirm institutions, exams, fees, eligibility and deadlines with official sources.',
    ],
  },
];

export const PRIVACY_TEXT = [
  'PathFinder privacy notice',
  ...PRIVACY_SECTIONS.flatMap(section => [section.title, ...(section.paragraphs ?? []), ...(section.items ?? [])]),
].join(' ');
