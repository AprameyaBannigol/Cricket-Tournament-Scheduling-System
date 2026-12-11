export function makeId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

export function isRoundRobin(tournament) {
  return Boolean(tournament?.format?.toLowerCase().includes('round robin'))
}

function addDays(date, count) {
  const result = new Date(`${date}T00:00:00Z`)
  result.setUTCDate(result.getUTCDate() + count)
  return result.toISOString().slice(0, 10)
}

// Circle method: the first team stays fixed while the others rotate one place each round.
export function createRoundRobin(teams, startDate, stadiums, officials, weeklyRestDay) {
  if (teams.length < 2) throw new Error('Register at least two teams before generating fixtures.')
  if (stadiums.length < 2) throw new Error('Register at least two stadiums before generating fixtures.')
  if (officials.length < 2) throw new Error('Register at least two officials before generating fixtures.')

  const rounds = []
  const rotation = [...teams]
  if (rotation.length % 2) rotation.push(null)
  for (let round = 0; round < rotation.length - 1; round += 1) {
    const games = []
    for (let game = 0; game < rotation.length / 2; game += 1) {
      const first = rotation[game]
      const second = rotation[rotation.length - 1 - game]
      if (first && second) games.push([first, second])
    }
    rounds.push(games)
    rotation.splice(1, 0, rotation.pop())
  }

  let date = startDate || '2026-11-01'
  let matchNumber = 1
  const matches = []
  rounds.forEach((games, roundIndex) => {
    while (new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }) === weeklyRestDay) {
      date = addDays(date, 1)
    }
    games.forEach(([teamA, teamB], gameIndex) => {
      const time = gameIndex < 2 ? '09:30' : '14:30'
      const resourceIndex = roundIndex === 0 && gameIndex < 2 ? 0 : gameIndex % stadiums.length
      const officialStart = (roundIndex + gameIndex * 2) % officials.length
      matches.push({
        id: makeId('match'),
        matchNumber,
        round: `League · Round ${roundIndex + 1}`,
        date,
        time,
        teamA: teamA.name,
        teamB: teamB.name,
        stadium: stadiums[resourceIndex].name,
        pitch: `${stadiums[resourceIndex].type} · Pitch ${resourceIndex + 1}`,
        officials: [officials[officialStart].name, officials[(officialStart + 1) % officials.length].name],
        status: 'Scheduled',
      })
      matchNumber += 1
    })
    date = addDays(date, 1)
  })
  return matches
}

function isBlackedOut(official, date) {
  return (official.blackoutDates || '').split(',').some((blackout) => blackout.trim() === date)
}

export function findConflicts(matches, officials) {
  const conflicts = []
  const venueSlots = new Map()
  matches.forEach((match) => {
    const key = `${match.date}|${match.time}|${match.stadium}`
    const previous = venueSlots.get(key)
    if (previous) {
      conflicts.push({
        id: `ground-${previous.id}-${match.id}`,
        matchId: match.id,
        type: 'Ground double-booking',
        severity: 'High',
        message: `${match.stadium} has two matches at ${match.time} on ${match.date}.`,
        suggestion: 'Move one fixture to an available ground or time.',
        resolved: false,
      })
    } else venueSlots.set(key, match)

    match.officials.forEach((name) => {
      const official = officials.find((item) => item.name === name)
      if (official && (!official.available || isBlackedOut(official, match.date))) {
        conflicts.push({
          id: `official-${match.id}-${official.id}`,
          matchId: match.id,
          type: 'Official unavailable',
          severity: 'Medium',
          message: `${official.name} is marked unavailable for ${match.date}.`,
          suggestion: 'Assign another available official.',
          resolved: false,
          officialName: official.name,
        })
      }
    })
  })
  return conflicts
}

// Applies the sample fix for one conflict and returns the updated demo data.
export function resolveDemoConflict(demo, conflictId) {
  const conflict = demo.conflicts.find((item) => item.id === conflictId)
  if (!conflict) return demo
  const match = demo.matches.find((item) => item.id === conflict.matchId)
  if (!match) return demo
  const updatedMatches = demo.matches.map((item) => {
    if (item.id !== conflict.matchId) return item
    if (conflict.type === 'Official unavailable') {
      const replacement = demo.officials.find((official) => official.available
        && !isBlackedOut(official, item.date) && !item.officials.includes(official.name))
      return { ...item, officials: item.officials.map((name) => name === conflict.officialName ? replacement?.name || name : name) }
    }
    const replacement = demo.stadiums.find((stadium) => {
      if (stadium.name === item.stadium || stadium.availabilityStatus === 'maintenance') return false
      return !demo.matches.some((other) => other.id !== item.id && other.date === item.date && other.time === item.time && other.stadium === stadium.name)
    })
    return { ...item, stadium: replacement?.name || item.stadium, time: replacement ? item.time : '14:30' }
  })
  return {
    ...demo,
    matches: updatedMatches,
    conflicts: demo.conflicts.map((item) => item.id === conflictId
      ? { ...item, resolved: true, resolution: conflict.type === 'Official unavailable' ? 'Assigned an available official.' : `Moved match to ${updatedMatches.find((matchItem) => matchItem.id === match.id)?.stadium}.` }
      : item),
  }
}
