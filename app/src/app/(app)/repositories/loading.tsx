export default function RepositoriesLoading() {
  return (
    <div aria-label="Loading repositories" aria-busy="true" className="w-full animate-pulse">
      <div className="h-10 w-56 max-w-full rounded-lg bg-surface-2" />
      <div className="mt-6 grid gap-3 lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="h-[33rem] rounded-3xl bg-surface-2" />
        <div className="hidden h-[33rem] rounded-3xl bg-surface-2 lg:block" />
      </div>
    </div>
  );
}
