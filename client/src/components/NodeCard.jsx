import { useDispatch, useSelector } from 'react-redux';
import { addToPath, fetchChildren } from '../store/slices/treeSlice';

const categoryColor = {
  class: 'chip-purple',
  stream: 'chip-cyan',
  subject: 'chip-green',
  branch: 'chip-amber',
  job: 'chip-cyan',
  skill: 'chip-green',
};

export default function NodeCard({ node }) {
  const dispatch = useDispatch();
  const { selectedPath } = useSelector((s) => s.tree);
  const isSelected = selectedPath.some((n) => n._id === node._id);

  const handleChoose = () => {
    dispatch(addToPath(node));
    dispatch(fetchChildren(node._id));
  };

  return (
    <div
      className={`card p-5 flex flex-col gap-3 cursor-pointer transition-all duration-300 ${
        isSelected ? 'active' : ''
      }`}
      onClick={handleChoose}
      id={`node-card-${node._id}`}
    >
      {/* Icon + category */}
      <div className="flex items-start justify-between">
        <div className="w-12 h-12 rounded-xl bg-cyan-400/10 flex items-center justify-center text-2xl flex-shrink-0">
          {node.icon || '📌'}
        </div>
        <span className={`chip ${categoryColor[node.category] || 'chip-cyan'} text-[10px]`}>
          {node.category}
        </span>
      </div>

      {/* Title */}
      <div>
        <h3 className={`font-semibold text-base leading-tight transition-colors ${
          isSelected ? 'text-cyan-400' : 'text-white'
        }`}>
          {node.label}
        </h3>
        {node.description && (
          <p className="text-slate-400 text-xs mt-1.5 line-clamp-2 leading-relaxed">
            {node.description}
          </p>
        )}
      </div>

      {/* Tags */}
      {node.tags && node.tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {node.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
              {tag}
            </span>
          ))}
        </div>
      )}

      {/* Action */}
      <button
        onClick={(e) => { e.stopPropagation(); handleChoose(); }}
        className={`mt-auto w-full py-2 rounded-lg text-sm font-semibold transition-all duration-200 ${
          isSelected
            ? 'bg-cyan-400 text-[#0A0E1A] shadow-lg shadow-cyan-400/30'
            : 'bg-cyan-400/10 text-cyan-400 border border-cyan-400/30 hover:bg-cyan-400/20'
        }`}
        id={`choose-btn-${node._id}`}
      >
        {isSelected ? '✓ Selected' : 'Choose This →'}
      </button>
    </div>
  );
}
