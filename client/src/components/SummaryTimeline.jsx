import { useSelector } from 'react-redux';
import { Clock3, Lightbulb, Map } from 'lucide-react';
import Alert from './ui/Alert';
import Card from './ui/Card';
import Skeleton from './ui/Skeleton';

export default function SummaryTimeline() {
  const { data, loading, error } = useSelector((s) => s.summary);

  if (loading) {
    return (
      <div className="space-y-4" role="status" aria-label="Generating your career summary">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <Alert variant="danger" title="Unable to load summary">
        {error}
      </Alert>
    );
  }

  if (!data) return null;

  const timelineSteps = [
    {
      step: '01',
      title: 'Your Career Path',
      content: data.pathLabel,
      icon: Map,
      dot: 'border-crimson/40 bg-crimson/10 text-coral',
      label: 'text-coral',
    },
    {
      step: '02',
      title: 'Expected Timeline',
      content: data.estimatedTimeline,
      icon: Clock3,
      dot: 'border-warning/40 bg-warning/10 text-warning',
      label: 'text-warning',
    },
    {
      step: '03',
      title: 'Expert Advice',
      content: data.advice,
      icon: Lightbulb,
      dot: 'border-success/40 bg-success/10 text-success',
      label: 'text-success',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Timeline */}
      <div className="relative pl-12">
        <div className="timeline-line" />
        {timelineSteps.map(({ step, title, content, icon: Icon, dot, label }, idx) => (
          <div
            key={step}
            className="animate-fade-in-up relative mb-8"
            style={{ animationDelay: `${idx * 0.1}s` }}
          >
            {/* Dot */}
            <div
              className={`absolute -left-12 flex h-10 w-10 items-center justify-center rounded-full border-2 ${dot}`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </div>

            <Card className="p-5">
              <div className="mb-2 flex items-center gap-2">
                <span className={`text-caption font-semibold uppercase ${label}`}>
                  Step {step}
                </span>
                <h3 className="font-display text-body-sm font-semibold text-text-primary">
                  {title}
                </h3>
              </div>
              <p className="whitespace-pre-wrap text-body-sm leading-relaxed text-text-secondary">
                {content}
              </p>
            </Card>
          </div>
        ))}
      </div>

      {/* Career Outcomes */}
      {data.careerOutcomes && data.careerOutcomes.length > 0 && (
        <div>
          <h3 className="mb-4 text-eyebrow font-semibold uppercase text-coral">
            Career Outcomes
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {data.careerOutcomes.map((outcome, idx) => (
              <Card
                key={idx}
                className="animate-fade-in-up flex items-start gap-3 p-4"
                style={{ animationDelay: `${idx * 0.08}s` }}
              >
                <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-coral/30 bg-coral/10 text-sm font-bold text-coral">
                  {idx + 1}
                </div>
                <p className="text-body-sm leading-relaxed text-text-secondary">{outcome}</p>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
