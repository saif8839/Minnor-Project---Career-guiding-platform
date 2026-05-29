import { useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { fetchChildren } from '../store/slices/treeSlice';
import { fetchSummary } from '../store/slices/summarySlice';
import NodeCard from '../components/NodeCard';
import PathBreadcrumb from '../components/PathBreadcrumb';
import SearchBar from '../components/SearchBar';

export default function Tree() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { rootNode, selectedPath, currentChildren, loading, error } = useSelector((s) => s.tree);
  const { user } = useSelector((s) => s.auth);

  // On mount: if rootNode exists load its children, else load root-level nodes
  useEffect(() => {
    if (rootNode) {
      dispatch(fetchChildren(rootNode._id));
    } else {
      // Load all root nodes (parentId = null) from /api/nodes
      dispatch(fetchChildren('root')).catch(() => {
        // If /api/nodes/root fails, we show empty state
      });
    }
  }, [rootNode, dispatch]);

  const handleSummarise = () => {
    const nodeIds = selectedPath.map((n) => n._id);
    if (nodeIds.length === 0) return;
    dispatch(fetchSummary({ nodeIds, userId: user?.id || null }));
    navigate('/summary');
  };

  // Active node is last in path
  const activeNode = selectedPath[selectedPath.length - 1];

  return (
    <div className="min-h-screen pt-20 pb-28 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-1">
            <span className="font-mono text-xs text-cyan-400 uppercase tracking-widest font-bold">Career Tree</span>
          </div>
          <h1 className="font-mono text-2xl sm:text-3xl font-bold text-white">
            {rootNode ? (
              <>
                <span className="text-slate-400">Exploring from</span>{' '}
                <span className="text-cyan-400">{rootNode.label}</span>
              </>
            ) : (
              'Choose Your Starting Point'
            )}
          </h1>
        </div>

        {/* Search to change root */}
        <div className="mb-8">
          <SearchBar />
        </div>

        {/* Breadcrumb */}
        {selectedPath.length > 0 && (
          <div className="mb-8">
            <PathBreadcrumb />
          </div>
        )}

        {/* Current level label */}
        {activeNode && (
          <div className="mb-5 flex items-center gap-3">
            <div className="w-px h-6 bg-cyan-400/40" />
            <div>
              <p className="text-xs text-slate-500 font-medium">Showing paths after</p>
              <p className="text-cyan-400 font-semibold text-sm">{activeNode.label}</p>
            </div>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="skeleton h-52 rounded-xl" />
            ))}
          </div>
        )}

        {/* Error */}
        {error && !loading && (
          <div className="card p-6 text-center border-red-500/30">
            <div className="text-3xl mb-3">⚠️</div>
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}

        {/* No children / leaf node */}
        {!loading && !error && currentChildren.length === 0 && selectedPath.length > 0 && (
          <div className="card p-10 text-center border-dashed border-cyan-900/60">
            <div className="text-4xl mb-4 animate-float">🎯</div>
            <h3 className="text-white font-bold text-lg mb-2">You've reached a skill level!</h3>
            <p className="text-slate-400 text-sm mb-6">
              <span className="text-cyan-400 font-semibold">{activeNode?.label}</span> is a final node on this career path.
              Click "Summarise My Path" to get your personalised career report.
            </p>
            <button onClick={handleSummarise} className="btn-amber mx-auto">
              ✨ Summarise My Path
            </button>
          </div>
        )}

        {/* Empty start state */}
        {!loading && !rootNode && currentChildren.length === 0 && (
          <div className="card p-10 text-center border-dashed border-cyan-900/60">
            <div className="text-5xl mb-4 animate-float">🧭</div>
            <h3 className="text-white font-bold text-lg mb-2">Search to Begin</h3>
            <p className="text-slate-400 text-sm">
              Use the search bar above to find your starting point — a class, subject, skill or job role.
            </p>
          </div>
        )}

        {/* Node cards grid */}
        {!loading && currentChildren.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {currentChildren.map((node, idx) => (
              <div
                key={node._id}
                className="animate-fade-in-up"
                style={{ animationDelay: `${idx * 0.06}s` }}
              >
                <NodeCard node={node} />
              </div>
            ))}
          </div>
        )}

        {/* Path depth indicator */}
        {selectedPath.length > 1 && (
          <div className="mt-8 flex items-center gap-3">
            <div className="h-px flex-1 bg-cyan-900/30" />
            <span className="text-xs text-slate-600 font-mono">
              depth {selectedPath.length} / select a node to go deeper
            </span>
            <div className="h-px flex-1 bg-cyan-900/30" />
          </div>
        )}
      </div>

      {/* Floating Summarise button */}
      {selectedPath.length >= 2 && (
        <div className="fixed bottom-6 right-6 z-50">
          <button
            onClick={handleSummarise}
            className="btn-amber shadow-2xl shadow-amber-500/30 animate-glow px-6 py-3 text-base rounded-xl"
            id="summarise-path-btn"
          >
            ✨ Summarise My Path
          </button>
        </div>
      )}
    </div>
  );
}
