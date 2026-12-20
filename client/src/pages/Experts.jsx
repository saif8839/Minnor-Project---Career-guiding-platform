import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Clock3, GraduationCap, Plus, Send, Upload, X } from 'lucide-react';
import { fetchExperts, uploadExpert, clearUploadStatus } from '../store/slices/expertSlice';
import { requestExpert } from '../store/slices/authSlice';
import { isApprovedExpert, isPendingExpert } from '../utils/expertAccess';
import ExpertCard from '../components/ExpertCard';
import Alert from '../components/ui/Alert';
import AmbientGradient from '../components/ui/AmbientGradient';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { Field, Input } from '../components/ui/Input';
import { SkeletonCard } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/States';

const uploadFields = [
  {
    id: 'expert-name',
    key: 'name',
    label: 'Your Name',
    placeholder: 'Dr. Priya Sharma',
    required: true,
  },
  {
    id: 'expert-field',
    key: 'field',
    label: 'Field / Specialisation',
    placeholder: 'Data Science & AI',
    required: true,
  },
  {
    id: 'expert-video',
    key: 'videoUrl',
    label: 'YouTube Video URL',
    placeholder: 'https://youtube.com/watch?v=...',
    required: true,
    full: true,
  },
  {
    id: 'expert-bio',
    key: 'bio',
    label: 'Short Bio',
    placeholder: 'IIT alumna, 10+ years in ML...',
    full: true,
  },
];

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
    <div className="grid-bg min-h-screen px-4 pb-16 pt-24 sm:px-6">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="relative mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <AmbientGradient
            variant="burgundy"
            className="-left-24 -top-28 h-64 w-64 opacity-70"
          />
          <div className="relative">
            <p className="text-eyebrow font-semibold uppercase text-coral">Mentors</p>
            <h1 className="mt-1 font-display text-h1 font-bold text-text-primary">
              Learn from <span className="text-gradient-crimson">Expert Mentors</span>
            </h1>
            <p className="mt-2 text-body-sm text-text-secondary">
              Real professionals sharing guidance on career paths they&apos;ve been through.
            </p>
          </div>
          {approvedExpert && (
            <Button
              variant="accent"
              onClick={() => setShowUpload(!showUpload)}
              className="relative shrink-0"
              id="upload-expert-btn"
            >
              {showUpload ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              {showUpload ? 'Cancel' : 'Upload Mentor Video'}
            </Button>
          )}
        </div>

        {/* Pending / request mentor access */}
        {isAuthenticated && pendingExpert && (
          <Card variant="glass" className="mb-8 flex items-start gap-3 p-5">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-warning/25 bg-warning/10 text-warning">
              <Clock3 className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-body-sm font-bold text-text-primary">
                Mentor verification pending
              </h2>
              <p className="mt-1 text-body-sm text-text-secondary">
                Your request is awaiting review. You will be able to upload mentor videos once
                approved.
              </p>
            </div>
          </Card>
        )}

        {canRequestExpert && (
          <Card
            variant="glass"
            className="mb-8 flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center"
          >
            <div>
              <h2 className="font-display text-body-sm font-bold text-text-primary">
                Want to mentor students?
              </h2>
              <p className="mt-1 text-body-sm text-text-secondary">
                Request mentor access. Approved mentors can share video guidance.
              </p>
              {authError && (
                <Alert variant="danger" className="mt-3">
                  {authError}
                </Alert>
              )}
            </div>
            <Button
              variant="secondary"
              onClick={() => dispatch(requestExpert())}
              disabled={authLoading}
              className="shrink-0"
              id="request-expert-btn"
            >
              {authLoading ? 'Submitting...' : 'Request mentor access'}
            </Button>
          </Card>
        )}

        {/* Upload form (approved experts only) */}
        {showUpload && approvedExpert && (
          <Card variant="glass" className="animate-fade-in-up mb-8 p-6">
            <h2 className="mb-5 flex items-center gap-2 font-display text-h4 font-bold text-text-primary">
              <Upload className="h-4 w-4 text-coral" aria-hidden="true" />
              Upload Mentor Video
            </h2>
            <form onSubmit={handleUpload} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {uploadFields.map(({ id, key, label, placeholder, required, full }) => (
                <Field
                  key={key}
                  label={label}
                  htmlFor={id}
                  required={required}
                  className={full ? 'sm:col-span-2' : ''}
                >
                  <Input
                    id={id}
                    type="text"
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    placeholder={placeholder}
                    required={required}
                  />
                </Field>
              ))}
              <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-end">
                {error && (
                  <p className="text-sm text-danger sm:mr-auto" role="alert">
                    {error}
                  </p>
                )}
                <Button type="submit" loading={loading}>
                  {!loading && <Send className="h-4 w-4" aria-hidden="true" />}
                  {loading ? 'Uploading...' : 'Submit'}
                </Button>
              </div>
            </form>
          </Card>
        )}

        {/* Field filter tabs */}
        {experts.length > 0 && (
          <div className="mb-8 flex flex-wrap gap-2 border-b border-border pb-4">
            {fields.map((f) => (
              <Button
                key={f}
                type="button"
                size="pill"
                variant={fieldFilter === f ? 'primary' : 'secondary'}
                onClick={() => setFieldFilter(f)}
                className="capitalize"
                id={`filter-${f.replace(/\s/g, '-').toLowerCase()}`}
              >
                {f}
              </Button>
            ))}
          </div>
        )}

        {/* Loading */}
        {loading && !experts.length && (
          <div
            className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
            role="status"
            aria-label="Loading mentors"
          >
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        )}

        {/* Experts grid */}
        {filtered.length > 0 && (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
          <EmptyState
            icon={GraduationCap}
            title="No Mentors Found"
            description={
              fieldFilter !== 'all'
                ? `No experts in "${fieldFilter}" yet.`
                : 'No experts have been added yet. Be the first!'
            }
          />
        )}
      </div>
    </div>
  );
}
