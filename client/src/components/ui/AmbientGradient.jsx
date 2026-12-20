const variants = {
  crimson: 'ambient-crimson',
  burgundy: 'ambient-burgundy',
  coral: 'ambient-coral',
};

export default function AmbientGradient({ variant = 'crimson', className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute ${variants[variant] ?? variants.crimson} ${className}`}
    />
  );
}
