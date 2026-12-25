// Decide whether the explorer should automatically load stored direct children
// for the active branch. Graph expansion manages non-root graph branches
// explicitly, while List view always needs the active branch's stored options.
// Shared-path restoration must finish first so the active branch is the last
// restored node, not a transient root. The caller still dispatches through
// `fetchChildren`, whose condition reuses cached children and deduplicates
// in-flight requests. AI generation is never triggered here.
export function shouldAutoLoadBranch({
  view, branchId, graphChildren, branches,
  pathRestorePending = false, restoreError = false,
}) {
  if (!branchId) return false;
  if (!(view === 'list' || branchId === 'root')) return false;
  if (pathRestorePending || restoreError) return false;
  if (Object.hasOwn(graphChildren ?? {}, branchId)) return false;
  if (branches?.[branchId]?.loading) return false;
  // A failed branch keeps its sanitized error and explicit Retry action rather
  // than being retried automatically on every view or state change.
  if (branches?.[branchId]?.error) return false;
  return true;
}
