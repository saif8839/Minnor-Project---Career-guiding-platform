import { useDispatch, useSelector } from 'react-redux';
import { Check, Plus } from 'lucide-react';
import Button from './ui/Button';
import { MAX_SELECTED_SKILLS, toggleSkill } from '../store/slices/skillSetSlice';

export default function SkillSelectButton({ node, className = '' }) {
  const dispatch = useDispatch();
  const selected = useSelector(state => state.skillSet.selected.some(skill => skill._id === String(node?._id)));
  const full = useSelector(state => state.skillSet.selected.length >= MAX_SELECTED_SKILLS);
  if (node?.category !== 'skill') return null;
  return (
    <Button variant={selected ? 'secondary' : 'ghost'} size="sm" className={className}
      aria-pressed={selected} disabled={!selected && full}
      title={!selected && full ? `You can compare up to ${MAX_SELECTED_SKILLS} skills.` : undefined}
      onClick={() => dispatch(toggleSkill(node))}>
      {selected ? <Check size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
      {selected ? 'In skill set' : 'Add to skill set'}
    </Button>
  );
}
