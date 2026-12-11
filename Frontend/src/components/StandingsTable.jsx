export default function StandingsTable({ full = false, standings }) {
  return (
    <div className="table-scroll">
      <table className="dark-table">
        <thead><tr><th>#</th><th>Team</th><th>Played</th><th>Won</th>{full && <><th>Lost</th><th>Tied</th></>}<th>Points</th><th>NRR</th></tr></thead>
        <tbody>{standings.map((team, index) => <tr key={team.team}><td><span className={`rank ${index < 2 ? 'rank-first' : ''}`}>{index + 1}</span></td><td><strong>{team.team}</strong></td><td>{team.played}</td><td>{team.won}</td>{full && <><td>{team.lost}</td><td>{team.tied}</td></>}<td><b>{team.points}</b></td><td>{team.nrr}</td></tr>)}</tbody>
      </table>
    </div>
  )
}
