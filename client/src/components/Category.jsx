import {
  BookOpen,
  Briefcase,
  GraduationCap,
  MapPin,
  School,
  Waves,
  Zap,
} from 'lucide-react';
import Badge from './ui/Badge';
import { categoryLabel } from '../utils/categoryLabel';

const CATEGORY_ICONS = {
  class: School,
  stream: Waves,
  subject: BookOpen,
  branch: GraduationCap,
  job: Briefcase,
  skill: Zap,
};

const CATEGORY_VARIANTS = {
  class: 'info',
  stream: 'accent',
  subject: 'success',
  branch: 'warning',
  job: 'coral',
  skill: 'success',
};

export function CategoryIcon({ node, className = 'h-5 w-5', emojiClassName = 'text-xl' }) {
  if (node?.icon) {
    return (
      <span aria-hidden="true" className={`leading-none ${emojiClassName}`}>
        {node.icon}
      </span>
    );
  }

  const Icon = CATEGORY_ICONS[node?.category] ?? MapPin;
  return <Icon className={className} aria-hidden="true" />;
}

export function CategoryBadge({ category, className = '' }) {
  if (!category) return null;
  return (
    <Badge variant={CATEGORY_VARIANTS[category] ?? 'neutral'} className={className}>
      {categoryLabel(category)}
    </Badge>
  );
}
