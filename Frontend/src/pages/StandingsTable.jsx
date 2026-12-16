// Points table for the demo workspace. `rows` come from calculateStandings().
// The top two teams are marked as qualifying, with a dashed line under the second.
export default function StandingsTable({ rows, full = false }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>#</th>
            <th>Team</th>
            <th className="num">P</th>
            <th className="num">W</th>
            {full && <th className="num">L</th>}
            {full && <th className="num">T</th>}
            <th className="num">NRR</th>
            <th className="num">Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.team} className={index === 1 && rows.length > 2 ? 'cut-line' : ''}>
              <td><span className={`rank ${index < 2 ? 'qualified' : ''}`}>{index + 1}</span></td>
              <td className="cell-main">{row.team}</td>
              <td className="num">{row.played}</td>
              <td className="num">{row.won}</td>
              {full && <td className="num">{row.lost}</td>}
              {full && <td className="num">{row.tied}</td>}
              <td className="num">{row.nrr}</td>
              <td className="num"><span className="plate">{row.points}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
