export const REPORT_TABS = [
  { id: 'summary', label: 'Summary' },
  { id: 'skills', label: 'Skills' },
  { id: 'roadmap', label: 'Roadmap & Institutes' },
];

// Roving-tab keyboard model: arrows wrap, Home/End jump to the edges.
export function nextReportTab(current, key) {
  const index = REPORT_TABS.findIndex(tab => tab.id === current);
  if (index === -1) return null;
  if (key === 'ArrowRight') return REPORT_TABS[(index + 1) % REPORT_TABS.length].id;
  if (key === 'ArrowLeft') return REPORT_TABS[(index - 1 + REPORT_TABS.length) % REPORT_TABS.length].id;
  if (key === 'Home') return REPORT_TABS[0].id;
  if (key === 'End') return REPORT_TABS.at(-1).id;
  return null;
}
