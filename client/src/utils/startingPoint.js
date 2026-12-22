import { categoryLabel } from './categoryLabel.js';

export function startingPointContext(item) {
  if (!item) return '';
  if (item.parent) return `${item.parent.label} · ${categoryLabel(item.parent.category)}`;
  return item.parentId ? 'Parent unavailable' : 'Top level';
}
