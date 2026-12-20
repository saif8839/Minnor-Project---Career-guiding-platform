export function Skeleton({ className = '', ...props }) {
  return <div aria-hidden="true" className={`skeleton ${className}`} {...props} />;
}

export function SkeletonText({ lines = 3, className = '' }) {
  return (
    <div className={`space-y-2 ${className}`} aria-hidden="true">
      {Array.from({ length: lines }).map((_, index) => (
        <Skeleton
          key={index}
          className={`h-3 ${index === lines - 1 ? 'w-2/3' : 'w-full'}`}
        />
      ))}
    </div>
  );
}

export function SkeletonCard({ className = '' }) {
  return (
    <div
      className={`rounded-xl border border-border bg-surface p-5 ${className}`}
      aria-hidden="true"
    >
      <div className="flex items-start justify-between gap-4">
        <Skeleton className="h-12 w-12 rounded-lg" />
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
      <Skeleton className="mt-5 h-4 w-2/3" />
      <SkeletonText lines={2} className="mt-3" />
      <Skeleton className="mt-6 h-9 w-full rounded-md" />
    </div>
  );
}

export default Skeleton;
