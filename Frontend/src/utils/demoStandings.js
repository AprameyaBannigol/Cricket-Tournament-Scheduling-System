// Builds a points table from the demo workspace's completed matches.
// (The live workspace gets its standings from the server instead.)

// Cricket overs are written as overs.balls, so "19.4" means 19 overs and 4 balls = 19.667 overs.
function oversAsDecimal(value) {
  const [overs = 0, balls = 0] = String(value || '0.0').split('.').map(Number)
  return overs + Math.min(balls, 5) / 6
}

export function calculateStandings(teams, matches, matchConfig = {}) {
  const pointsForWin = Number(matchConfig.pointsForWin ?? 2)
  const pointsForTie = Number(matchConfig.pointsForTie ?? 1)
  const pointsForLoss = Number(matchConfig.pointsForLoss ?? 0)

  const rows = teams.map((team) => {
    const row = {
      team: team.name, played: 0, won: 0, lost: 0, tied: 0, points: 0,
      runsFor: 0, runsAgainst: 0, oversFor: 0, oversAgainst: 0,
    }

    const teamMatches = matches.filter((match) =>
      match.status === 'Completed' && (match.teamA === team.name || match.teamB === team.name))

    for (const match of teamMatches) {
      const isTeamA = match.teamA === team.name
      const runsFor = Number(isTeamA ? match.scoreA : match.scoreB) || 0
      const runsAgainst = Number(isTeamA ? match.scoreB : match.scoreA) || 0

      row.played += 1
      row.runsFor += runsFor
      row.runsAgainst += runsAgainst
      row.oversFor += oversAsDecimal(isTeamA ? match.oversA : match.oversB)
      row.oversAgainst += oversAsDecimal(isTeamA ? match.oversB : match.oversA)

      if (runsFor === runsAgainst) {
        row.tied += 1
        row.points += pointsForTie
      } else if (runsFor > runsAgainst) {
        row.won += 1
        row.points += pointsForWin
      } else {
        row.lost += 1
        row.points += pointsForLoss
      }
    }

    // Net run rate = runs scored per over minus runs conceded per over.
    const hasOvers = row.oversFor > 0 && row.oversAgainst > 0
    row.nrrValue = hasOvers ? row.runsFor / row.oversFor - row.runsAgainst / row.oversAgainst : null
    row.nrr = row.nrrValue === null ? '—' : `${row.nrrValue > 0 ? '+' : ''}${row.nrrValue.toFixed(2)}`
    return row
  })

  // Highest points first; net run rate breaks ties.
  return rows.sort((a, b) => b.points - a.points || (b.nrrValue ?? -Infinity) - (a.nrrValue ?? -Infinity))
}
