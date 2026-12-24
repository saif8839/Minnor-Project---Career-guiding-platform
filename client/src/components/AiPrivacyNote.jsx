import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

export default function AiPrivacyNote({ className = '' }) {
  return (
    <p className={`text-xs leading-relaxed text-text-muted ${className}`}>
      <ShieldCheck className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-coral" aria-hidden="true" />
      AI uses only the text and path details you submit. Do not enter addresses, phone numbers,
      passwords, school IDs or other personal details.{' '}
      <Link
        to="/privacy"
        className="font-medium text-coral underline decoration-coral/50 underline-offset-2 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
      >
        Privacy notice
      </Link>
    </p>
  );
}
