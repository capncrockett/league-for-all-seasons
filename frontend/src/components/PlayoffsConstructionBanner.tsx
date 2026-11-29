export function PlayoffsConstructionBanner() {
  return (
    <aside aria-label="Playoff construction notice" className="alert alert-warning block text-left">
      <h2 className="font-bold">Playoffs under construction</h2>
      <p className="mt-1 text-sm">
        We are correcting playoff seeding and bracket routing. Treat the brackets, seeds, seed
        ranges, and playoff and bye odds shown on this site as unreliable until this notice is
        removed.
      </p>
    </aside>
  );
}
