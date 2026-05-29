import { useSelector } from 'react-redux';

export default function PathBreadcrumb() {
  const { selectedPath } = useSelector((s) => s.tree);

  if (!selectedPath || selectedPath.length === 0) return null;

  return (
    <div className="glass rounded-xl px-4 py-3 border border-cyan-900/40">
      <p className="text-xs text-slate-500 font-medium mb-2 uppercase tracking-widest">Your Path</p>
      <div className="flex items-center flex-wrap gap-2">
        {selectedPath.map((node, idx) => (
          <div key={node._id} className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-400/10 border border-cyan-400/30">
              <span className="text-sm">{node.icon || '📌'}</span>
              <span className="text-cyan-400 text-sm font-semibold">{node.label}</span>
            </div>
            {idx < selectedPath.length - 1 && (
              <svg className="w-4 h-4 text-slate-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            )}
          </div>
        ))}
        {selectedPath.length > 0 && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/50 border border-dashed border-slate-600">
            <span className="text-slate-500 text-xs">next step...</span>
          </div>
        )}
      </div>
    </div>
  );
}
