import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  ArrowRight,
  ClipboardList,
  Compass,
  GraduationCap,
  Network,
  Search,
} from 'lucide-react';
import SearchBar from '../components/SearchBar';
import { CategoryIcon } from '../components/Category';
import AmbientGradient from '../components/ui/AmbientGradient';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';

const features = [
  {
    icon: Search,
    title: 'Smart Search',
    desc: 'Find any career path by typing a class, subject, skill or job role.',
  },
  {
    icon: Network,
    title: 'Career Tree',
    desc: 'Visually explore branching paths from your starting point to your dream career.',
  },
  {
    icon: ClipboardList,
    title: 'Path Summary',
    desc: 'Get a personalised career roadmap with outcomes, advice and timeline.',
  },
  {
    icon: GraduationCap,
    title: 'Expert Mentors',
    desc: 'Learn from real professionals who have walked the path before you.',
  },
];

const stats = [
  { value: '50+', label: 'Career Paths' },
  { value: '6', label: 'Expert Mentors' },
  { value: '100%', label: 'Free to Use' },
  { value: '∞', label: 'Possibilities' },
];

export default function Home() {
  const navigate = useNavigate();
  const { rootNode } = useSelector((s) => s.tree);

  return (
    <div className="grid-bg min-h-screen">
      {/* Hero */}
      <section className="relative overflow-x-clip px-4 pb-24 pt-32 sm:px-6">
        {/* Ambient glows */}
        <AmbientGradient
          variant="burgundy"
          className="left-1/2 top-16 h-[30rem] w-[30rem] -translate-x-1/2"
        />
        <AmbientGradient variant="crimson" className="-left-24 top-56 h-80 w-80" />
        <AmbientGradient variant="coral" className="-right-24 top-24 h-72 w-72" />

        <div className="relative mx-auto max-w-4xl">
          {/* Badge */}
          <div className="mb-8 flex justify-center">
            <Badge variant="accent" size="md" icon={Compass} className="animate-fade-in-up">
              AI-Powered Career Counselling
            </Badge>
          </div>

          {/* Headline */}
          <h1 className="animate-fade-in-up mb-6 text-center font-display text-display font-bold leading-tight text-text-primary">
            Find Your <span className="text-gradient-crimson">Perfect Path</span>
          </h1>
          <p className="animate-fade-in-up mx-auto mb-12 max-w-2xl text-center text-lead text-text-secondary">
            Explore career possibilities from where you are now. Search any class, subject,
            skill or job and let PathFinder map your journey step by step.
          </p>

          {/* Search bar */}
          <div className="animate-fade-in-up mb-16" style={{ animationDelay: '0.15s' }}>
            <SearchBar large />
          </div>

          {/* Resume session */}
          {rootNode && (
            <div className="mt-8 flex justify-center">
              <Card
                variant="glass"
                className="flex flex-wrap items-center justify-center gap-4 px-5 py-4"
              >
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-border bg-surface-raised text-coral">
                  <CategoryIcon node={rootNode} className="h-5 w-5" emojiClassName="text-2xl" />
                </div>
                <div>
                  <p className="text-eyebrow font-semibold uppercase text-text-muted">
                    Continue exploring
                  </p>
                  <p className="font-semibold text-coral">{rootNode.label}</p>
                </div>
                <Button size="sm" onClick={() => navigate('/tree')}>
                  Resume
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Card>
            </div>
          )}
        </div>
      </section>

      {/* Stats */}
      <section className="my-10 border-y border-border/80 py-12">
        <div className="mx-auto grid max-w-4xl grid-cols-2 gap-6 px-4 md:grid-cols-4">
          {stats.map(({ value, label }) => (
            <div key={label} className="text-center">
              <div className="mb-1 font-display text-h2 font-bold text-coral">{value}</div>
              <div className="text-body-sm text-text-secondary">{label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <div className="mb-14 text-center">
            <h2 className="mb-3 font-display text-h2 font-bold text-text-primary">
              Everything You Need to{' '}
              <span className="text-gradient-crimson">Decide Your Future</span>
            </h2>
            <p className="mx-auto max-w-lg text-body text-text-secondary">
              PathFinder brings together structured career data with expert guidance in one
              seamless experience.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {features.map(({ icon: Icon, title, desc }, idx) => (
              <Card
                key={title}
                className="animate-fade-in-up flex gap-4 p-6"
                style={{ animationDelay: `${idx * 0.08}s` }}
              >
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-crimson/25 bg-crimson/10 text-coral">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="mb-1 font-display text-h4 font-bold text-text-primary">
                    {title}
                  </h3>
                  <p className="text-body-sm leading-relaxed text-text-secondary">{desc}</p>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <Card variant="glass" className="relative overflow-hidden p-10">
            <AmbientGradient
              variant="burgundy"
              className="-right-20 -top-24 h-64 w-64"
            />
            <div className="relative">
              <h2 className="mb-3 font-display text-h2 font-bold text-text-primary">
                Start Your Journey Today
              </h2>
              <p className="mb-8 text-body-sm leading-relaxed text-text-secondary">
                Whether you&apos;re in 10th class or already in college, PathFinder helps you
                make informed decisions about your future.
              </p>
              <div className="flex flex-col justify-center gap-3 sm:flex-row">
                <Button size="lg" onClick={() => navigate('/tree')}>
                  <Network className="h-4 w-4" aria-hidden="true" />
                  Explore Career Tree
                </Button>
                <Button variant="secondary" size="lg" onClick={() => navigate('/experts')}>
                  <GraduationCap className="h-4 w-4" aria-hidden="true" />
                  Meet Expert Mentors
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/80 px-4 py-8 text-center">
        <p className="text-body-sm text-text-muted">
          PathFinder © 2024 · Built for students, by students
        </p>
      </footer>
    </div>
  );
}
