import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { registerUser, clearError } from '../store/slices/authSlice';

export default function Signup() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading, error, isAuthenticated } = useSelector((s) => s.auth);

  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [requestExpert, setRequestExpert] = useState(false);

  useEffect(() => {
    if (isAuthenticated) navigate('/');
    return () => dispatch(clearError());
  }, [isAuthenticated, navigate, dispatch]);

  const handleSubmit = (e) => {
    e.preventDefault();
    dispatch(registerUser({ ...form, requestExpert }));
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 grid-bg">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center text-2xl font-bold text-white shadow-lg shadow-cyan-500/30 mx-auto mb-4">
            P
          </div>
          <h1 className="font-mono text-2xl font-bold text-white">Create Account</h1>
          <p className="text-slate-400 text-sm mt-1">Join PathFinder and start exploring</p>
        </div>

        {/* Card */}
        <div className="card p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-slate-400 text-xs font-medium mb-1.5 uppercase tracking-wider" htmlFor="signup-name">
                Full Name
              </label>
              <input
                id="signup-name"
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Arjun Sharma"
                required
                className="w-full bg-[#0A0E1A] border border-cyan-900/60 rounded-lg px-4 py-3 text-white placeholder-slate-600 text-sm focus:outline-none focus:border-cyan-400 transition-colors"
              />
            </div>

            <div>
              <label className="block text-slate-400 text-xs font-medium mb-1.5 uppercase tracking-wider" htmlFor="signup-email">
                Email Address
              </label>
              <input
                id="signup-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="arjun@example.com"
                required
                className="w-full bg-[#0A0E1A] border border-cyan-900/60 rounded-lg px-4 py-3 text-white placeholder-slate-600 text-sm focus:outline-none focus:border-cyan-400 transition-colors"
              />
            </div>

            <div>
              <label className="block text-slate-400 text-xs font-medium mb-1.5 uppercase tracking-wider" htmlFor="signup-password">
                Password
              </label>
              <input
                id="signup-password"
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Min 8 chars, letters & numbers"
                required
                minLength={6}
                className="w-full bg-[#0A0E1A] border border-cyan-900/60 rounded-lg px-4 py-3 text-white placeholder-slate-600 text-sm focus:outline-none focus:border-cyan-400 transition-colors"
              />
            </div>

            {/* Role selector */}
            <div>
              <label className="block text-slate-400 text-xs font-medium mb-2 uppercase tracking-wider">
                I am a...
              </label>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { value: false, label: '🎒 Student' },
                  { value: true, label: '🎓 Mentor' },
                ].map(({ value, label }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setRequestExpert(value)}
                    className={`py-3 rounded-lg text-sm font-semibold border transition-all ${
                      requestExpert === value
                        ? value
                          ? 'bg-amber-400/10 border-amber-400 text-amber-400'
                          : 'bg-cyan-400/10 border-cyan-400 text-cyan-400'
                        : 'bg-transparent border-slate-700 text-slate-400 hover:border-slate-500'
                    }`}
                    id={value ? 'role-expert' : 'role-student'}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {requestExpert && (
                <p className="text-slate-500 text-xs mt-2">
                  Mentor accounts require approval before uploading videos.
                </p>
              )}
            </div>

            {error && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
                <p className="text-red-400 text-sm">{error}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-cyan w-full justify-center py-3 text-base"
              id="signup-submit-btn"
            >
              {loading ? (
                <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Creating account...</>
              ) : (
                'Create Account →'
              )}
            </button>
          </form>

          <div className="mt-6 pt-6 border-t border-cyan-900/30 text-center">
            <p className="text-slate-500 text-sm">
              Already have an account?{' '}
              <Link to="/login" className="text-cyan-400 font-semibold hover:text-cyan-300 transition-colors">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
