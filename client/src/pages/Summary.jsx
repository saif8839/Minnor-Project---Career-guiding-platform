import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { clearSummary } from '../store/slices/summarySlice';
import { resetTree } from '../store/slices/treeSlice';
import SummaryTimeline from '../components/SummaryTimeline';

export default function Summary() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { data, loading } = useSelector((s) => s.summary);
  const { selectedPath } = useSelector((s) => s.tree);

  const handleReset = () => {
    dispatch(clearSummary());
    dispatch(resetTree());
    navigate('/');
  };

  return (
    <div className="min-h-screen pt-24 pb-16 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="mb-10">
          <div className="flex items-center gap-3 mb-2">
            <button
              onClick={() => navigate('/tree')}
              className="text-slate-500 hover:text-cyan-400 transition-colors text-sm flex items-center gap-1.5"
            >
              ← Back to Tree
            </button>
          </div>
          <h1 className="font-mono text-2xl sm:text-3xl font-bold text-white mb-2">
            Your Career <span className="text-cyan-400">Path Summary</span>
          </h1>
          <p className="text-slate-400 text-sm">
            Based on your selections, here is your personalised career roadmap.
          </p>
        </div>

        {/* No data yet */}
        {!data && !loading && (
          <div className="card p-10 text-center border-dashed border-cyan-900/60">
            <div className="text-5xl mb-4 animate-float">📋</div>
            <h3 className="text-white font-bold text-lg mb-2">No Summary Yet</h3>
            <p className="text-slate-400 text-sm mb-6">
              Go back to the Career Tree and select at least 2 nodes, then click "Summarise My Path".
            </p>
            <button onClick={() => navigate('/tree')} className="btn-cyan mx-auto">
              🌳 Go to Career Tree
            </button>
          </div>
        )}

        {/* Summary content */}
        {(data || loading) && (
          <>
            {/* Path label banner */}
            {data?.pathLabel && (
              <div className="glass rounded-xl p-5 mb-8 border border-cyan-400/20">
                <p className="text-xs text-cyan-400 font-mono font-bold uppercase tracking-widest mb-1">
                  Chosen Path
                </p>
                <h2 className="text-white font-bold text-lg leading-relaxed">{data.pathLabel}</h2>
              </div>
            )}

            <SummaryTimeline />

            {/* Actions */}
            {data && (
              <div className="mt-10 flex flex-col sm:flex-row gap-4 pt-8 border-t border-cyan-900/30">
                <button onClick={() => navigate('/tree')} className="btn-outline flex-1 justify-center">
                  ← Explore More Paths
                </button>
                <button onClick={() => navigate('/experts')} className="btn-cyan flex-1 justify-center">
                  🎓 Meet Mentor Experts
                </button>
                <button
                  onClick={handleReset}
                  className="flex-1 py-2.5 rounded-lg border border-slate-700 text-slate-400 hover:text-white hover:border-slate-500 transition-all text-sm font-medium text-center"
                >
                  🔄 Start Over
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
