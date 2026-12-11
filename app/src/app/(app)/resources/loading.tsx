export default function ResourcesLoading() {
  return (
    <div aria-label="Loading resources" aria-busy="true" className="w-full animate-pulse">
      <div className="h-10 w-48 rounded-lg bg-surface-2" />
      <div className="mt-2 h-5 w-40 rounded bg-surface-2" />
      <div className="mt-8 grid gap-5 md:grid-cols-2">
        {[0, 1, 2, 3].map((item) => <div key={item} className="h-72 rounded-3xl bg-surface-2" />)}
      </div>
    </div>
  );
}
