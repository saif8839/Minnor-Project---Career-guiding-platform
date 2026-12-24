import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { ArrowLeft, ShieldCheck, UserRound } from 'lucide-react';
import Alert from '../components/ui/Alert';
import Badge from '../components/ui/Badge';
import Card from '../components/ui/Card';
import { buttonClasses } from '../utils/buttonClasses';
import { PRIVACY_LAST_UPDATED, PRIVACY_SECTIONS } from '../utils/privacyContent';

export default function Privacy() {
  const isAuthenticated = useSelector((s) => s.auth.isAuthenticated);

  return (
    <div className="career-workspace">
      <div className="workspace-shell max-w-4xl">
        <Link className="workspace-back" to="/">
          <ArrowLeft size={15} aria-hidden="true" /> Back to home
        </Link>

        <header className="workspace-header">
          <p className="workspace-kicker"><ShieldCheck size={16} aria-hidden="true" /> Privacy and AI data</p>
          <h1 id="privacy-title">Privacy notice</h1>
          <p>What CareerPath collects, how AI requests are processed, how long data is kept and how to delete it.</p>
          <p className="mt-3 text-xs text-text-muted">Last updated: {PRIVACY_LAST_UPDATED}</p>
        </header>

        <Alert variant="info" title="Plain-language project notice" className="mb-6">
          Consent wording, age-assurance decisions and legal review for wider public use are still open.
          This page explains current behavior; it is not a legal-compliance certification or a guarantee of AI accuracy.
        </Alert>

        <nav aria-label="Privacy notice sections" className="mb-8">
          <p className="mb-2 text-eyebrow font-semibold uppercase text-text-muted">On this page</p>
          <ul className="flex flex-wrap gap-2">
            {PRIVACY_SECTIONS.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="inline-flex rounded-full border border-border bg-surface/70 px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-5">
          {PRIVACY_SECTIONS.map((section) => (
            <Card as="section" key={section.id} id={section.id} className="scroll-mt-24 p-6 sm:p-8" aria-labelledby={`${section.id}-title`}>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <Badge variant="neutral" size="sm">{section.title}</Badge>
              </div>
              <h2 id={`${section.id}-title`} className="font-display text-h3 font-semibold text-text-primary">
                {section.title}
              </h2>
              {section.paragraphs?.map((paragraph) => (
                <p key={paragraph} className="mt-3 text-body-sm leading-relaxed text-text-secondary">
                  {paragraph}
                </p>
              ))}
              {section.items?.length > 0 && (
                <ul className="mt-4 list-disc space-y-2 pl-5 text-body-sm leading-relaxed text-text-secondary marker:text-coral">
                  {section.items.map((item) => <li key={item}>{item}</li>)}
                </ul>
              )}
            </Card>
          ))}
        </div>

        <Card className="mt-6 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <p className="workspace-kicker"><UserRound size={15} aria-hidden="true" /> Your controls</p>
            <h2 className="mt-2 font-display text-h4 font-semibold text-text-primary">
              {isAuthenticated ? 'Manage or delete your account data' : 'Sign in to manage your account data'}
            </h2>
            <p className="mt-1 text-body-sm text-text-secondary">
              {isAuthenticated
                ? 'Delete reports from their report page, or delete your whole account from Account & data.'
                : 'Signed-in users can delete reports and their account from Account & data.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {isAuthenticated ? (
              <Link to="/account" className={buttonClasses({ variant: 'danger', size: 'md' })}>
                Account & data
              </Link>
            ) : (
              <Link to="/login" className={buttonClasses({ variant: 'secondary', size: 'md' })}>
                Sign in
              </Link>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
