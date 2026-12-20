import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchExperts, uploadExpert, clearUploadStatus } from '../store/slices/expertSlice';
import { requestExpert } from '../store/slices/authSlice';
import { isApprovedExpert, isPendingExpert } from '../utils/expertAccess';
import ExpertCard from '../components/ExpertCard';

export default function Experts() {
  const dispatch = useDispatch();
  const { experts, loading, error } = useSelector((s) => s.experts);
  const { isAuthenticated, user, loading: authLoading, error: authError } = useSelector((s) => s.auth);
  const approvedExpert = isApprovedExpert(user);
  const pendingExpert = isPendingExpert(user);
  const canRequestExpert = isAuthenticated && !approvedExpert && !pendingExpert;

  const [showUpload, setShowUpload] = useState(false);
  const [form, setForm] = useState({ name: '', field: '', bio: '', videoUrl: '' });
  const [fieldFilter, setFieldFilter] = useState('all');

  useEffect(() => {
    dispatch(fetchExperts());
  }, [dispatch]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!form.name || !form.field || !form.videoUrl) return;
    const result = await dispatch(uploadExpert(form));
    if (uploadExpert.fulfilled.match(result)) {
      setForm({ name: '', field: '', bio: '', videoUrl: '' });
      setShowUpload(false);
      dispatch(clearUploadStatus());
    }
  };

  const fields = ['all', ...new Set(experts.map((e) => e.field))];
  const filtered = fieldFilter === 'all' ? experts : experts.filter((e) => e.field === fieldFilter);

  return (
    <div className="min-h-screen pt-24 pb-16 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <span className="font-mono text-xs text-cyan-400 uppercase tracking-widest font-bold">Mentors</span>
            <h1 className="font-mono text-2xl sm:text-3xl font-bold text-white mt-1">
              Learn from <span className="text-cyan-400">Expert Mentors</span>
            </h1>
            <p className="text-slate-400 text-sm mt-2">
              Real professionals sharing guidance on career paths they've been through.
            </p>
          </div>
          {approvedExpert && (
            <button
              onClick={() => setShowUpload(!showUpload)}
              className="btn-amber flex-shrink-0"
              id="upload-expert-btn"
            >
              {showUpload ? '✕ Cancel' : '+ Upload Mentor Video'}
            </button>
          )}
        </div>

        {/* Pending / request mentor access */}
        {isAuthenticated && pendingExpert && (
          <div className="card p-5 mb-8 border-amber-400/20 flex items-start gap-3">
            <span className="text-xl">⏳</span>
            <div>
              <h2 className="text-white font-bold text-sm">Mentor verification pending</h2>
              <p className="text-slate-400 text-sm mt-1">
                Your request is awaiting review. You will be able to upload mentor videos once approved.
              </p>
            </div>
          </div>
        )}

        {canRequestExpert && (
          <div className="card p-5 mb-8 border-cyan-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-white font-bold text-sm">Want to mentor students?</h2>
              <p className="text-slate-400 text-sm mt-1">
                Request mentor access. Approved mentors can share video guidance.
              </p>
              {authError && <p className="text-red-400 text-sm mt-2">{authError}</p>}
            </div>
            <button
              onClick={() => dispatch(requestExpert())}
              disabled={authLoading}
              className="btn-outline text-sm flex-shrink-0"
              id="request-expert-btn"
            >
              {authLoading ? 'Submitting...' : 'Request mentor access'}
            </button>
          </div>
        )}

        {/* Upload form (approved experts only) */}
        {showUpload && approvedExpert && (
          <div className="card p-6 mb-8 border-amber-400/20 animate-fade-in-up">
            <h2 className="text-white font-bold text-lg mb-5 flex items-center gap-2">
              <span>📹</span> Upload Mentor Video
            </h2>
            <form onSubmit={handleUpload} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { id: 'expert-name', key: 'name', label: 'Your Name', placeholder: 'Dr. Priya Sharma', required: true },
                { id: 'expert-field', key: 'field', label: 'Field / Specialisation', placeholder: 'Data Science & AI', required: true },
                { id: 'expert-video', key: 'videoUrl', label: 'YouTube Video URL', placeholder: 'https://youtube.com/watch?v=...', required: true, full: true },
                { id: 'expert-bio', key: 'bio', label: 'Short Bio', placeholder: 'IIT alumna, 10+ years in ML...', full: true },
              ].map(({ id, key, label, placeholder, required, full }) => (
                <div key={key} className={full ? 'sm:col-span-2' : ''}>
                  <label className="block text-slate-400 text-xs font-medium mb-1.5 uppercase tracking-wider" htmlFor={id}>
                    {label} {required && <span className="text-amber-400">*</span>}
                  </label>
                  <input
                    id={id}
                    type="text"
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    placeholder={placeholder}
                    required={required}
                    className="w-full bg-[#0A0E1A] border border-cyan-900/60 rounded-lg px-4 py-2.5 text-white placeholder-slate-600 text-sm focus:outline-none focus:border-cyan-400 transition-colors"
                  />
                </div>
              ))}
              <div className="sm:col-span-2 flex justify-end gap-3">
                {error && <p className="text-red-400 text-sm self-center">{error}</p>}
                <button type="submit" disabled={loading} className="btn-amber">
                  {loading ? 'Uploading...' : '🚀 Submit'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Field filter tabs */}
        {experts.length > 0 && (
          <div className="flex gap-2 flex-wrap mb-8 pb-4 border-b border-cyan-900/30">
            {fields.map((f) => (
              <button
                key={f}
                onClick={() => setFieldFilter(f)}
                className={`chip text-xs capitalize transition-all ${
                  fieldFilter === f ? 'chip-cyan' : 'bg-slate-800/60 text-slate-400 border border-slate-700 hover:border-cyan-900'
                }`}
                id={`filter-${f.replace(/\s/g, '-').toLowerCase()}`}
              >
                {f}
              </button>
            ))}
          </div>
        )}

        {/* Loading */}
        {loading && !experts.length && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="skeleton h-64 rounded-xl" />
            ))}
          </div>
        )}

        {/* Experts grid */}
        {filtered.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((expert, idx) => (
              <div
                key={expert._id}
                className="animate-fade-in-up"
                style={{ animationDelay: `${idx * 0.06}s` }}
              >
                <ExpertCard expert={expert} />
              </div>
            ))}
          </div>
        )}

        {/* Empty */}
        {!loading && filtered.length === 0 && (
          <div className="card p-10 text-center border-dashed border-cyan-900/60">
            <div className="text-4xl mb-3">🎓</div>
            <h3 className="text-white font-bold mb-2">No Mentors Found</h3>
            <p className="text-slate-400 text-sm">
              {fieldFilter !== 'all'
                ? `No experts in "${fieldFilter}" yet.`
                : 'No experts have been added yet. Be the first!'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
