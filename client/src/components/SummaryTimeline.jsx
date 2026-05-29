import { useSelector } from 'react-redux';

export default function SummaryTimeline() {
  const { data, loading, error } = useSelector((s) => s.summary);

  if (loading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-20 w-full" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="card p-6 text-center border-red-500/30">
        <p className="text-red-400 text-sm">{error}</p>
      </div>
    );
  }

  if (!data) return null;

  const timelineSteps = [
    {
      step: '01',
      title: 'Your Career Path',
      content: data.pathLabel,
      icon: '🗺️',
      color: 'cyan',
    },
    {
      step: '02',
      title: 'Expected Timeline',
      content: data.estimatedTimeline,
      icon: '⏱️',
      color: 'amber',
    },
    {
      step: '03',
      title: 'Expert Advice',
      content: data.advice,
      icon: '💡',
      color: 'green',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Timeline */}
      <div className="relative pl-12">
        <div className="timeline-line" />
        {timelineSteps.map(({ step, title, content, icon, color }, idx) => (
          <div
            key={step}
            className="relative mb-8 animate-fade-in-up"
            style={{ animationDelay: `${idx * 0.1}s` }}
          >
            {/* Dot */}
            <div className={`absolute -left-12 w-10 h-10 rounded-full flex items-center justify-center text-lg border-2 ${
              color === 'cyan' ? 'border-cyan-400 bg-cyan-400/10' :
              color === 'amber' ? 'border-amber-400 bg-amber-400/10' :
              'border-green-400 bg-green-400/10'
            }`}>
              {icon}
            </div>

            <div className="card p-5">
              <div className="flex items-center gap-2 mb-2">
                <span className={`font-mono text-xs font-bold ${
                  color === 'cyan' ? 'text-cyan-400' :
                  color === 'amber' ? 'text-amber-400' :
                  'text-green-400'
                }`}>
                  STEP {step}
                </span>
                <h3 className="text-white font-semibold text-sm">{title}</h3>
              </div>
              <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">{content}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Career Outcomes */}
      {data.careerOutcomes && data.careerOutcomes.length > 0 && (
        <div>
          <h3 className="font-mono text-cyan-400 text-sm font-bold uppercase tracking-widest mb-4">
            Career Outcomes
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.careerOutcomes.map((outcome, idx) => (
              <div
                key={idx}
                className="card p-4 flex items-start gap-3 animate-fade-in-up"
                style={{ animationDelay: `${idx * 0.08}s` }}
              >
                <div className="w-8 h-8 rounded-lg bg-amber-400/10 border border-amber-400/30 flex items-center justify-center flex-shrink-0">
                  <span className="text-amber-400 text-sm font-bold">{idx + 1}</span>
                </div>
                <p className="text-slate-300 text-sm leading-relaxed">{outcome}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
