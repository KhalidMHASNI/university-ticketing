/** Give it the size of what will replace it: className="h-4 w-32". */
export function Skeleton({ className }: { className: string }) {
  return <div aria-hidden="true" className={`animate-shimmer rounded-sm bg-closed-soft ${className}`} />;
}

/** A page that is on its way: a title, a line of controls, rows. */
export function PageSkeleton() {
  return (
    <div aria-hidden="true">
      <Skeleton className="h-8 w-64 max-w-full" />
      <Skeleton className="mt-3 h-4 w-96 max-w-full" />
      <div className="panel mt-6 grid gap-5 p-5">
        {["w-2/3", "w-1/2", "w-3/4", "w-2/5", "w-3/5", "w-1/2"].map((width, index) => (
          <div key={index} className="flex items-center gap-4">
            <Skeleton className="size-8 shrink-0" />
            <div className={`h-4 ${width}`}>
              <Skeleton className="h-full w-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
