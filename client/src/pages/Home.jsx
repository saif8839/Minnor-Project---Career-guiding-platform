import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import SearchBar from '../components/SearchBar';

const features = [
  { icon: '🔍', title: 'Smart Search', desc: 'Find any career path by typing a class, subject, skill or job role.' },
  { icon: '🌳', title: 'Career Tree', desc: 'Visually explore branching paths from your starting point to your dream career.' },
  { icon: '📊', title: 'Path Summary', desc: 'Get a personalised career roadmap with outcomes, advice and timeline.' },
  { icon: '🎓', title: 'Expert Mentors', desc: 'Learn from real professionals who have walked the path before you.' },
];

const stats = [
  { value: '50+', label: 'Career Paths' },
  { value: '6', label: 'Expert Mentors' },
  { value: '100%', label: 'Free to Use' },
  { value: '∞', label: 'Possibilities' },
];

const popularSearches = [
  '10th Class', '12th Class', 'Science', 'B.Tech CSE',
  'Software Engineer', 'Data Scientist', 'MBBS', 'Python', 'React',
];

export default function Home() {
  const navigate = useNavigate();
  const { rootNode } = useSelector((s) => s.tree);

  return (
    <div className="min-h-screen grid-bg">
      {/* Hero */}
      <section className="relative pt-32 pb-24 px-4 sm:px-6 overflow-hidden">
        {/* Ambient glows */}
        <div className="absolute top-20 left-1/4 w-96 h-96 rounded-full bg-cyan-500/5 blur-3xl pointer-events-none" />
        <div className="absolute top-40 right-1/4 w-64 h-64 rounded-full bg-blue-600/5 blur-3xl pointer-events-none" />

        <div className="max-w-4xl mx-auto">
          {/* Badge */}
          <div className="flex justify-center mb-8">
            <span className="chip chip-cyan text-xs px-4 py-1.5 animate-fade-in-up">
              🧭 AI-Powered Career Counselling
            </span>
          </div>

          {/* Headline */}
          <h1 className="font-mono text-4xl sm:text-5xl md:text-6xl font-bold text-center text-white leading-tight mb-6 animate-fade-in-up" style={{ animationDelay: '0.05s' }}>
            Find Your{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-500">
              Perfect Path
            </span>
          </h1>
          <p className="text-slate-400 text-center text-lg md:text-xl mb-12 max-w-2xl mx-auto leading-relaxed animate-fade-in-up" style={{ animationDelay: '0.1s' }}>
            Explore career possibilities from where you are now. Search any class, subject, skill or job and let PathFinder map your journey step by step.
          </p>

          {/* Search bar */}
          <div className="animate-fade-in-up mb-16" style={{ animationDelay: '0.15s' }}>
            <SearchBar large />
          </div>

          {/* Popular searches
          <div className="mt-6 flex flex-wrap gap-2 justify-center animate-fade-in-up" style={{ animationDelay: '0.2s' }}>
            <span className="text-slate-500 text-sm self-center">Try:</span>
            {popularSearches.map((term) => (
              <button
                key={term}
                onClick={() => {
                  // Simulate clicking search
                  const input = document.getElementById('main-search-input');
                  if (input) {
                    input.focus();
                    // Dispatch would need the search — handled in SearchBar
                  }
                }}
                className="chip chip-cyan text-xs cursor-pointer hover:bg-cyan-400/20 transition-colors"
              >
                {term}
              </button>
            ))}
          </div> */}

          {/* Resume session */}
          {rootNode && (
            <div className="mt-8 flex justify-center ">
              <div className="card px-5 py-4 flex items-center gap-4 border-cyan-800/60">
                <div className="text-2xl">{rootNode.icon || '📌'}</div>
                <div>
                  <p className="text-xs text-slate-500 font-medium">Continue exploring</p>
                  <p className="text-cyan-400 font-semibold">{rootNode.label}</p>
                </div>
                <button onClick={() => navigate('/tree')} className="btn-cyan text-sm py-1.5 px-4">
                  Resume →
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Stats */}
      <section className="py-12 my-10 border-y border-cyan-900/30">
        <div className="max-w-4xl mx-auto px-4 grid grid-cols-2 md:grid-cols-4 gap-6">
          {stats.map(({ value, label }) => (
            <div key={label} className="text-center">
              <div className="font-mono text-3xl font-bold text-cyan-400 mb-1">{value}</div>
              <div className="text-slate-500 text-sm">{label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="py-20 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-14">
            <h2 className="font-mono text-2xl sm:text-3xl font-bold text-white mb-3">
              Everything You Need to <span className="text-cyan-400">Decide Your Future</span>
            </h2>
            <p className="text-slate-500 text-base max-w-lg mx-auto">
              PathFinder brings together structured career data with expert guidance in one seamless experience.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {features.map(({ icon, title, desc }, idx) => (
              <div
                key={title}
                className="card p-6 flex gap-4 animate-fade-in-up"
                style={{ animationDelay: `${idx * 0.08}s` }}
              >
                <div className="w-12 h-12 rounded-xl bg-cyan-400/10 flex items-center justify-center text-2xl flex-shrink-0">
                  {icon}
                </div>
                <div>
                  <h3 className="text-white font-bold mb-1">{title}</h3>
                  <p className="text-slate-400 text-sm leading-relaxed">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 px-4 sm:px-6">
        <div className="max-w-2xl mx-auto text-center">
          <div className="card p-10 border-cyan-800/50 relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/5 to-blue-600/5 pointer-events-none" />
            <h2 className="font-mono text-2xl font-bold text-white mb-3">
              Start Your Journey Today
            </h2>
            <p className="text-slate-400 mb-8 text-sm leading-relaxed">
              Whether you're in 10th class or already in college, PathFinder helps you make informed decisions about your future.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button onClick={() => navigate('/tree')} className="btn-cyan">
                🌳 Explore Career Tree
              </button>
              <button onClick={() => navigate('/experts')} className="btn-outline">
                🎓 Meet Expert Mentors
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-cyan-900/30 py-8 px-4 text-center">
        <p className="font-mono text-slate-600 text-sm">
          PathFinder © 2024 · Built for students, by students
        </p>
      </footer>
    </div>
  );
}
