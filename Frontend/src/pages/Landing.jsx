import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, CalendarDays, Check, Clock3, Flag, MapPin, Trophy, Users } from 'lucide-react'
import { useTournamentSetup } from '../context/TournamentSetupContext'
import { calculateStandings } from '../data/demoStandings'

export function DemoLandingPage() {
  const preview = useTournamentSetup()
  return <LandingPage preview={preview} />
}

export default function LandingPage({ preview }) {
  const { activeTournament, teams = [], stadiums = [], matches = [], matchConfig } = preview ?? {}
  const activeMatches = matches.filter((match) => match.tournamentId === activeTournament?.id)
  const activeTeams = teams.filter((team) => team.tournamentId === activeTournament?.id)
  return (
    <div className="landing-page">
      <section className="landing-hero">
        <div className="hero-copy">
          <span className="eyebrow"><span className="eyebrow-dot" /> Cricket, organized</span>
          <h1>Every fixture in place.<br /><span>Your tournament, in play.</span></h1>
          <p>
            Plan cricket competitions from team registration to match day.
            Keep fixtures, grounds and tournament information in one clear place.
          </p>
          <div className="hero-actions">
            <Link className="button button-primary button-large" to="/tournaments/create">
              Create your tournament <ArrowRight size={17} />
            </Link>
            <Link className="button button-quiet" to="/tournaments">
              Explore tournaments <ArrowUpRight size={16} />
            </Link>
          </div>
          <div className="hero-capabilities">
            <span><Check size={15} /> Cricket-first setup</span>
            <span><Check size={15} /> Fixtures at a glance</span>
            <span><Check size={15} /> Shareable tournament pages</span>
          </div>
        </div>
        {preview
          ? <StandingsPreview teams={activeTeams} matches={activeMatches} tournament={activeTournament} matchConfig={matchConfig} />
          : <div className="product-panel setup-preview">
              <div className="panel-heading"><div><span className="panel-kicker">TOURNAMENTS</span><strong>Find your competition</strong></div><Trophy size={18} /></div>
              <Link className="text-link" to="/tournaments">Browse tournaments <ArrowRight size={16} /></Link>
              <p className="preview-caption"><a className="text-link" href="/demo">Explore the sample tournament in demo mode</a></p>
            </div>}
      </section>

      <section className="landing-section">
        <div className="section-copy">
          <span className="eyebrow">01 / Set the stage</span>
          <h2>Start with the competition you’re running.</h2>
          <p>
            Add the tournament essentials, register teams and choose a format
            that fits your cricket calendar.
          </p>
          <Link className="text-link" to="/tournaments/create">Set up a tournament <ArrowRight size={16} /></Link>
        </div>
        {preview ? <div className="product-panel setup-preview">
          <div className="panel-heading">
            <div><span className="panel-kicker">TOURNAMENT SETUP</span><strong>{activeTournament?.name || 'KLE Cricket Championship 2026'}</strong></div>
            <span className="panel-tag">Draft</span>
          </div>
          <div className="setup-progress"><span style={{ width: '57%' }} /></div>
          {['Tournament details', 'Team registration', 'Match format', 'Grounds & officials'].map((item, index) => (
            <div className="setup-row" key={item}>
              <span className={`setup-step ${index < 2 ? 'is-done' : ''}`}>{index < 2 ? <Check size={12} /> : index + 1}</span>
              <span>{item}</span>
              <span className="setup-row-state">{index < 2 ? 'Complete' : 'To do'}</span>
            </div>
          ))}
          <p className="preview-caption">A preview of the organizer setup experience · sample content</p>
        </div> : <div className="product-panel setup-preview">
          <div className="panel-heading"><div><span className="panel-kicker">TOURNAMENT SETUP</span><strong>Details, format and review</strong></div><Trophy size={17} /></div>
          <Link className="text-link" to="/tournaments/create">Start setup <ArrowRight size={16} /></Link>
        </div>}
      </section>

      <section className="landing-section section-reverse">
        <div className="section-copy">
          <span className="eyebrow">02 / Bring fixtures together</span>
          <h2>See the matchday shape at a glance.</h2>
          <p>
            Review generated fixtures, match times and grounds in a schedule
            view built for the people running the tournament.
          </p>
          <Link className="text-link" to="/schedule">View the schedule <ArrowRight size={16} /></Link>
        </div>
        {preview ? <div className="product-panel fixture-preview">
          <div className="panel-heading">
            <div><span className="panel-kicker">FIXTURE PREVIEW</span><strong>Matchday 03 · 4 Nov</strong></div>
            <CalendarDays size={17} />
          </div>
          {activeMatches.slice(0, 3).map((match) => (
            <div className="fixture-row" key={match.id}>
              <span className="fixture-time">{match.time}</span>
              <div className="fixture-teams"><strong>{match.teamA}</strong><span>vs</span><strong>{match.teamB}</strong></div>
              <span className="fixture-venue"><MapPin size={12} />{match.stadium} · {match.date}</span>
            </div>
          ))}
          <p className="preview-caption">Sample fixtures from the selected tournament · demonstration data</p>
        </div> : <div className="product-panel fixture-preview">
          <div className="panel-heading"><div><span className="panel-kicker">FIXTURES</span><strong>Schedule preview</strong></div><CalendarDays size={17} /></div>
          <a className="text-link" href="/demo/schedule">Browse sample fixtures <ArrowRight size={16} /></a>
        </div>}
      </section>

      <section className="landing-section">
        <div className="section-copy">
          <span className="eyebrow">03 / Keep the details close</span>
          <h2>Grounds and officials, alongside the plan.</h2>
          <p>
            Keep venue and match-official information with your tournament.
            Scheduling inputs remain transparent while allocation tools evolve.
          </p>
          <div className="inline-links">
            <Link className="text-link" to="/stadiums">Manage grounds <ArrowRight size={16} /></Link>
            <Link className="text-link" to="/officials">Manage officials <ArrowRight size={16} /></Link>
          </div>
        </div>
        {preview ? <div className="product-panel resource-preview">
          <div className="panel-heading"><div><span className="panel-kicker">REGISTERED GROUNDS</span><strong>Competition venues</strong></div><MapPin size={17} /></div>
          {stadiums.slice(0, 3).map((stadium) => (
            <div className="resource-row" key={stadium.id}>
              <span className="resource-icon"><Flag size={15} /></span>
              <span className="resource-name"><strong>{stadium.name}</strong><small>{stadium.type}</small></span>
              <span className={`availability ${stadium.status === 'Available' ? 'available' : ''}`}>{stadium.status}</span>
            </div>
          ))}
          <p className="preview-caption">Sample venue information · availability is not validated by a backend</p>
        </div> : <div className="product-panel resource-preview">
          <div className="panel-heading"><div><span className="panel-kicker">REGISTERED GROUNDS</span><strong>Competition venues</strong></div><MapPin size={17} /></div>
          <a className="text-link" href="/demo/stadiums">Browse sample grounds <ArrowRight size={16} /></a>
        </div>}
      </section>

      <section className="public-showcase">
        <span className="eyebrow">One public view for everyone following along</span>
        <h2>Fixtures and standings, easy to find.</h2>
        <p>Share a tournament page with players, supporters and the wider cricket community.</p>
        <Link className="button button-primary" to={activeTournament ? `/tournaments/${activeTournament.id}` : "/tournaments"}>View a tournament <ArrowRight size={16} /></Link>
        <div className="public-showcase-links">
          <Link to="/standings"><Trophy size={15} /> Points table</Link>
          <Link to="/schedule"><CalendarDays size={15} /> Match fixtures</Link>
          <Link to="/tournaments"><Users size={15} /> All tournaments</Link>
        </div>
      </section>
    </div>
  )
}

function StandingsPreview({ teams, matches, tournament, matchConfig }) {
  const standings = calculateStandings(teams, matches, matchConfig)
  return (
    <div className="hero-preview">
      <div className="preview-topbar">
        <span className="tournament-mark"><Trophy size={16} /></span>
        <div><strong>{tournament?.name || 'KLE Cricket Championship 2026'}</strong><small>{tournament?.format || 'T20 Round Robin'}</small></div>
        <span className="preview-live"><i /> DEMO</span>
      </div>
      <div className="preview-tabs"><span className="active">Standings</span><span>Fixtures</span><span>Teams</span></div>
      <div className="standings-table">
        <div className="standings-head"><span>#</span><span>Team</span><span>P</span><span>W</span><span>Pts</span><span>NRR</span></div>
        {standings.slice(0, 5).map((row, index) => (
          <div className="standings-row" key={row.team}>
            <span className={index === 0 ? 'rank rank-first' : 'rank'}>{index + 1}</span>
            <strong>{row.team}</strong><span>{row.played}</span><span>{row.won}</span><b>{row.points}</b><span>{row.nrr}</span>
          </div>
        ))}
      </div>
      <div className="preview-bottom"><span>Sample standings for demonstration</span><span>Open public view <ArrowUpRight size={13} /></span></div>
      {matches[0] && <div className="floating-fixture"><span className="floating-label">UP NEXT · MATCH {matches[0].matchNumber}</span><strong>{matches[0].teamA} <span>vs</span> {matches[0].teamB}</strong><small><Clock3 size={12} /> {matches[0].date}, {matches[0].time} · {matches[0].stadium}</small></div>}
    </div>
  )
}
