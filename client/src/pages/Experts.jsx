import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Compass,
  FlaskConical,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import { clearUploadStatus, fetchExperts } from '../store/slices/expertSlice';
import { isApprovedExpert } from '../utils/expertAccess';
import MentorAccess from '../components/MentorAccess';
import MentorUploadForm from '../components/MentorUploadForm';
import ExpertCard from '../components/ExpertCard';
import Alert from '../components/ui/Alert';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import { Skeleton, SkeletonText } from '../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../components/ui/States';
import './mentors.css';

function filterId(name) {
  return `filter-${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'field'}`;
}

function MentorSkeleton() {
  return (
    <div className="mentor-card mentor-card--skeleton" aria-hidden="true">
      <div className="mentor-card__head">
        <Skeleton className="h-14 w-14 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-2.5">
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="h-3 w-2/5" />
        </div>
      </div>
      <Skeleton className="mt-4 h-5 w-36 rounded-full" />
      <SkeletonText lines={3} className="mt-4" />
      <Skeleton className="mt-5 h-10 w-full rounded-md" />
    </div>
  );
}

export default function Experts() {
  const dispatch = useDispatch();
  const { experts, loading, error, uploadStatus } = useSelector((s) => s.experts);
  const { user } = useSelector((s) => s.auth);
  const approvedExpert = isApprovedExpert(user);

  // Tied to the signed-in account, so signing out or switching accounts hides any open form.
  const [uploadOwnerId, setUploadOwnerId] = useState(null);
  const showForm = approvedExpert && Boolean(user?.id) && uploadOwnerId === user.id;
  const [fieldFilter, setFieldFilter] = useState('all');

  useEffect(() => {
    dispatch(fetchExperts());
    return () => dispatch(clearUploadStatus());
  }, [dispatch]);

  const fields = useMemo(() => {
    const counts = new Map();
    experts.forEach((expert) => {
      const field = typeof expert.field === 'string' ? expert.field.trim() : '';
      if (field) counts.set(field, (counts.get(field) || 0) + 1);
    });
    return [
      { name: 'all', label: 'All fields', count: experts.length, id: 'filter-all' },
      ...Array.from(counts, ([name, count]) => ({
        name,
        label: name,
        count,
        id: filterId(name),
      })),
    ];
  }, [experts]);

  const activeFilter = fields.some((field) => field.name === fieldFilter) ? fieldFilter : 'all';
  const filtered =
    activeFilter === 'all' ? experts : experts.filter((expert) => expert.field === activeFilter);

  const toggleUpload = () => {
    dispatch(clearUploadStatus());
    setUploadOwnerId(showForm ? null : user.id);
  };

  const handlePublished = () => {
    setFieldFilter('all');
    setUploadOwnerId(null);
  };

  const countLabel = loading && !experts.length
    ? 'Loading mentor profiles...'
    : activeFilter === 'all'
      ? `${experts.length} ${experts.length === 1 ? 'profile' : 'profiles'} in the directory`
      : `${filtered.length} of ${experts.length} ${experts.length === 1 ? 'profile' : 'profiles'} in ${activeFilter}`;

  return (
    <div className="mentors-page">
      <div className="mentors-atmosphere" aria-hidden="true" />

      <div className="mentors-shell">
        <header className="mentors-hero">
          <div className="mentors-hero__copy">
            <p className="mentors-kicker">
              <Compass className="h-4 w-4" aria-hidden="true" />
              Mentor directory
            </p>
            <h1>
              Learn from people who have{' '}
              <span className="mentors-title-accent">walked the path.</span>
            </h1>
            <p className="mentors-lede">
              Browse short video perspectives on study routes, career directions and the skills
              that matter. Filter by field to find guidance closest to your next step.
            </p>
          </div>

          <MentorAccess showUpload={showForm} onToggleUpload={toggleUpload} />
        </header>

        {approvedExpert && uploadStatus === 'success' && (
          <Alert
            variant="success"
            className="upload-success"
            title="Video published"
            actions={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => dispatch(clearUploadStatus())}
                aria-label="Dismiss upload confirmation"
              >
                Dismiss
              </Button>
            }
          >
            Your mentor video now appears at the top of the directory below.
          </Alert>
        )}

        {approvedExpert && showForm && (
          <MentorUploadForm
            onClose={() => setUploadOwnerId(null)}
            onPublished={handlePublished}
          />
        )}

        <section className="mentor-directory" aria-labelledby="directory-title">
          <div className="directory-head">
            <div>
              <p className="mentors-kicker">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Explore guidance
              </p>
              <h2 id="directory-title">Mentor profiles</h2>
            </div>
            <p className="directory-count" role="status" aria-live="polite">
              {countLabel}
            </p>
          </div>

          <div className="mentor-legend" aria-label="How profiles are labelled">
            <span className="mentor-legend__item">
              <Badge variant="outline" size="sm" icon={FlaskConical}>
                Demonstration profile
              </Badge>
              <span>Sample content included with CareerPath.</span>
            </span>
            <span className="mentor-legend__item">
              <Badge variant="success" size="sm" icon={ShieldCheck}>
                Approved mentor upload
              </Badge>
              <span>Added through an approved mentor account.</span>
            </span>
          </div>

          {experts.length > 0 && (
            <div className="mentor-filters" role="group" aria-label="Filter mentor profiles by field">
              {fields.map((field) => {
                const active = activeFilter === field.name;
                return (
                  <Button
                    key={field.name}
                    id={field.id}
                    type="button"
                    size="pill"
                    variant={active ? 'primary' : 'secondary'}
                    className="mentor-filter"
                    aria-pressed={active}
                    aria-label={`${field.label}, ${field.count} ${
                      field.count === 1 ? 'profile' : 'profiles'
                    }`}
                    onClick={() => setFieldFilter(field.name)}
                  >
                    {field.label}
                    <span className="mentor-filter__count" aria-hidden="true">
                      {field.count}
                    </span>
                  </Button>
                );
              })}
            </div>
          )}

          {error && experts.length > 0 && (
            <Alert
              variant="warning"
              className="directory-alert"
              title="Couldn't refresh mentor profiles"
              actions={
                <Button variant="secondary" size="sm" onClick={() => dispatch(fetchExperts())}>
                  Retry
                </Button>
              }
            >
              Showing the profiles loaded earlier. {error}
            </Alert>
          )}

          {loading && !experts.length && (
            <div className="mentor-grid" role="status" aria-label="Loading mentors">
              {[0, 1, 2, 3, 4, 5].map((item) => (
                <MentorSkeleton key={item} />
              ))}
            </div>
          )}

          {!loading && error && !experts.length && (
            <ErrorState
              icon={TriangleAlert}
              title="Mentor profiles couldn't be loaded"
              description={error}
              action={
                <Button variant="secondary" onClick={() => dispatch(fetchExperts())}>
                  Retry loading mentors
                </Button>
              }
            />
          )}

          {!loading && !error && experts.length > 0 && filtered.length === 0 && (
            <EmptyState
              icon={GraduationCap}
              title="No profiles in this field"
              description={`No mentor profiles are listed under "${activeFilter}" yet.`}
              action={
                <Button variant="secondary" onClick={() => setFieldFilter('all')}>
                  Show all profiles
                </Button>
              }
            />
          )}

          {!loading && !error && experts.length === 0 && (
            <EmptyState
              icon={GraduationCap}
              title="No mentor profiles yet"
              description="Approved mentors have not shared any video guidance yet. Check back soon, or request mentor access if you would like to contribute."
            />
          )}

          {filtered.length > 0 && !(loading && !experts.length) && !(error && !experts.length) && (
            <div className="mentor-grid">
              {filtered.map((expert, index) => (
                <div key={expert._id} className="mentor-grid__item animate-fade-in-up">
                  <ExpertCard expert={expert} index={index} />
                </div>
              ))}
            </div>
          )}

          {loading && experts.length > 0 && (
            <p className="sr-only" role="status">
              Refreshing mentor profiles...
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
