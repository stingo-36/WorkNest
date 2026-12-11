export default function TicketsLoading() {
  return (
    <div aria-label="Loading tickets" aria-busy="true" className="w-full animate-pulse">
      <div className="h-9 w-40 rounded-lg bg-surface-2" />
      <div className="mt-2 h-5 w-32 rounded bg-surface-2" />
      <div className="mt-5 flex flex-col gap-2 md:min-h-96 md:flex-row">
        {[0, 1, 2].map((item) => <div key={item} className="h-40 flex-1 rounded-2xl bg-surface-2 md:h-auto" />)}
      </div>
      <div className="mt-2 h-40 rounded-2xl bg-surface-3" />
    </div>
  );
}
