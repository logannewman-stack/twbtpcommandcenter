// Shown for a moment while a room gathers its things.
export default function Loading() {
  return (
    <div className="stack" aria-busy="true" aria-label="Loading">
      <div className="page-head">
        <div className="skeleton" style={{ width: 140, height: 12, marginBottom: 18 }} />
        <div className="skeleton" style={{ width: "min(520px, 80%)", height: 44, marginBottom: 14 }} />
        <div className="skeleton" style={{ width: "min(420px, 64%)", height: 16 }} />
      </div>
      <div className="grid grid-wide">
        <div className="skeleton" style={{ height: 220, borderRadius: 22 }} />
        <div className="skeleton" style={{ height: 220, borderRadius: 22 }} />
      </div>
      <div className="grid grid-3">
        <div className="skeleton" style={{ height: 160, borderRadius: 22 }} />
        <div className="skeleton" style={{ height: 160, borderRadius: 22 }} />
        <div className="skeleton" style={{ height: 160, borderRadius: 22 }} />
      </div>
    </div>
  );
}
