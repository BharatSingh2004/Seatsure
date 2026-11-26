export default function Pagination({ meta, onPage }) {
  if (!meta || meta.totalPages <= 1) return null
  return (
    <div className="pagination">
      <button className="btn ghost" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>← Prev</button>
      <span className="muted">Page {meta.page} of {meta.totalPages} · {meta.total} events</span>
      <button className="btn ghost" disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}>Next →</button>
    </div>
  )
}
