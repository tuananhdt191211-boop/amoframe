export default function Loading() {
  return (
    <div className="br-theme min-h-screen">
      <div className="mx-auto max-w-xl px-4 pt-8 sm:pt-12">
        <div className="h-12 w-48 animate-pulse rounded-full bg-white/70 ring-1 ring-stone-200" />
        <div className="mt-6 h-[50vh] animate-pulse rounded-2xl bg-white/70 ring-1 ring-stone-200" />
      </div>
    </div>
  );
}
