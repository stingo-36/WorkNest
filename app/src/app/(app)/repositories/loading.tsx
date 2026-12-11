export default function RepositoriesLoading() {
  return (
    <div aria-label="Loading repositories" aria-busy="true" className="w-full animate-pulse">
      <div className="h-10 w-56 max-w-full rounded-lg bg-surface-2" />
      <div className="mt-6 h-24 rounded-3xl bg-surface-2" />
      <div className="mt-8 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((item) => <div key={item} className="h-36 rounded-3xl bg-surface-2" />)}
      </div>
    </div>
  );
}
