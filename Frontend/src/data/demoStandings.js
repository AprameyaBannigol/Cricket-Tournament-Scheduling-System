export function calculateStandings(teams, matches, matchConfig = {}) {
  const pointsForWin = Number(matchConfig.pointsForWin ?? 2)
  const pointsForTie = Number(matchConfig.pointsForTie ?? 1)
  const pointsForLoss = Number(matchConfig.pointsForLoss ?? 0)
  return teams.map((team) => {
    const record = { team: team.name, played: 0, won: 0, lost: 0, tied: 0, points: 0, runsFor: 0, runsAgainst: 0, oversFor: 0, oversAgainst: 0 }
    matches.filter((match) => match.status === 'Completed' && (match.teamA === team.name || match.teamB === team.name)).forEach((match) => {
      record.played += 1
      const teamA = match.teamA === team.name
      const runsFor = Number(teamA ? match.scoreA : match.scoreB) || 0
      const runsAgainst = Number(teamA ? match.scoreB : match.scoreA) || 0
      record.runsFor += runsFor
      record.runsAgainst += runsAgainst
      record.oversFor += oversAsDecimal(teamA ? match.oversA : match.oversB)
      record.oversAgainst += oversAsDecimal(teamA ? match.oversB : match.oversA)
      const result = match.winner || (runsFor === runsAgainst ? 'Tie' : runsFor > runsAgainst ? team.name : (teamA ? match.teamB : match.teamA))
      if (result === 'Tie' || runsFor === runsAgainst) {
        record.tied += 1
        record.points += pointsForTie
      } else if (result === team.name) {
        record.won += 1
        record.points += pointsForWin
      } else {
        record.lost += 1
        record.points += pointsForLoss
      }
    })
    const nrrValue = record.oversFor > 0 && record.oversAgainst > 0
      ? (record.runsFor / record.oversFor) - (record.runsAgainst / record.oversAgainst)
      : null
    const nrr = nrrValue === null ? '—' : `${nrrValue > 0 ? '+' : ''}${nrrValue.toFixed(2)}`
    return { ...record, nrr, nrrValue }
  }).sort((left, right) => right.points - left.points || (right.nrrValue ?? -Infinity) - (left.nrrValue ?? -Infinity))
}

// 19.4 overs means 19 overs and 4 balls, not 19.4 as a decimal.
function oversAsDecimal(value) {
  const [overs = 0, balls = 0] = String(value || '0.0').split('.').map(Number)
  return overs + Math.min(balls, 5) / 6
}
