export const isAiSuggested = node => node?.origin === 'search' || node?.origin === 'expansion';

export function storedNextSteps(node, children) {
  if (!node) return [];
  return children.filter(child => child?._id && String(child.parentId) === String(node._id));
}

export function branchViewState(node, loaded, status, children) {
  if (!node) return 'empty';
  if (status?.loading) return 'loading';
  if (status?.error) return 'error';
  if (!loaded) return 'unloaded';
  if (children.length) return 'available';
  if (status?.generating) return 'generating';
  if (status?.canGenerate) return 'suggestible';
  return 'terminal';
}
