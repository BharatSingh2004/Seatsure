// Seat map: rows A, B, C… with clickable seats. Booked seats are disabled.
export default function SeatMap({ seats, selected, onToggle, max = 10 }) {
  const rows = seats.reduce((acc, s) => {
    (acc[s.rowLabel] ||= []).push(s)
    return acc
  }, {})

  return (
    <div className="seatmap">
      <div className="stage">STAGE</div>
      {Object.entries(rows).map(([row, rowSeats]) => (
        <div className="seat-row" key={row}>
          <span className="row-label">{row}</span>
          {rowSeats.map((s) => {
            const isSel = selected.includes(s.id)
            const booked = s.status === 'BOOKED'
            return (
              <button
                key={s.id}
                title={s.label}
                className={`seat ${booked ? 'booked' : ''} ${isSel ? 'selected' : ''}`}
                disabled={booked || (!isSel && selected.length >= max)}
                onClick={() => onToggle(s.id)}
              >
                {s.seatNo}
              </button>
            )
          })}
        </div>
      ))}
      <div className="legend">
        <span><i className="seat" /> Available</span>
        <span><i className="seat selected" /> Selected</span>
        <span><i className="seat booked" /> Booked</span>
      </div>
    </div>
  )
}
