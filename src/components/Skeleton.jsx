// Grey placeholder blocks shown while a page streams in. The pulse stops
// for people who prefer reduced motion.
export const Block = ({ className = "" }) => (
  <div className={`animate-pulse rounded-2xl bg-black/[0.06] motion-reduce:animate-none ${className}`} />
);

/** Two-column detail page: big image on the left, text on the right. */
export function DetailSkeleton({ label }) {
  return (
    <div role="status" aria-live="polite" className="mx-auto max-w-[1400px] px-4 py-10 md:px-10">
      <span className="sr-only">{label}</span>
      <div className="grid gap-10 lg:grid-cols-2">
        <Block className="aspect-square w-full rounded-3xl" />
        <div className="space-y-4">
          <Block className="h-4 w-24" />
          <Block className="h-10 w-3/4" />
          <Block className="h-6 w-32" />
          <Block className="h-24 w-full" />
          <Block className="h-12 w-48 rounded-full" />
        </div>
      </div>
    </div>
  );
}

/** Article page: wide cover image, then lines of text. */
export function ArticleSkeleton({ label }) {
  return (
    <div role="status" aria-live="polite" className="mx-auto max-w-4xl px-4 py-10">
      <span className="sr-only">{label}</span>
      <Block className="h-64 w-full rounded-3xl sm:h-96" />
      <div className="mt-8 space-y-4">
        <Block className="h-10 w-2/3" />
        <Block className="h-4 w-40" />
        {Array.from({ length: 6 }, (_, i) => (
          <Block key={i} className="h-4 w-full" />
        ))}
      </div>
    </div>
  );
}

/** Dashboard page: header, stat cards and a table. */
export function DashboardSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-6 p-6">
      <span className="sr-only">Loading dashboard…</span>
      <Block className="h-10 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Block key={i} className="h-28" />
        ))}
      </div>
      <Block className="h-80 w-full" />
    </div>
  );
}
