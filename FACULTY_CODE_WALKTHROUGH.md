# Cricket-Tournament-Scheduling System Faculty Code Walkthrough

This guide points to the implementation in this checkout. Line references refer to the source files as they are after the comments added for this review. In VS Code, open the file and use **Go to Line** (`Cmd+G` on macOS / `Ctrl+G` on Windows and Linux).

## Quick code-location table

| Faculty question | Exact file path | Method name | Line number | Simple explanation |
| ---------------- | --------------- | ----------- | ----------- | ------------------ |
| Where is round-robin scheduling implemented? | `Backend/src/main/java/com/example/backend/service/FixtureGenerationService.java` | `generateFixtures` | 20 | Builds one fixture for each team pair using the circle rotation. |
| Where are fixtures generated and paired? | `Backend/src/main/java/com/example/backend/service/FixtureGenerationService.java` | `generateFixtures` | 20, 57–79 | Sorts teams, pairs opposite positions, rotates, and skips BYEs. |
| Where is duplicate fixture prevention? | `Backend/src/main/java/com/example/backend/e2/service/SchedulePersistenceService.java` | `resolveFixtures` | 167 | Reads the tournament's fixtures once, reuses the one for each round and team pair, and inserts only those that are missing. |
| Where is the database duplicate guard for a fixture? | `Backend/src/main/java/com/example/backend/e2/repository/FixtureRepository.java` | `insertPendingIfAbsent` | 24–32 | Uses PostgreSQL `ON CONFLICT ... DO NOTHING` on the normalized pair key. |
| Where is the scheduling algorithm? | `Backend/src/main/java/com/example/backend/service/ScheduleAllocationService.java` | `Search.solve` | 330 | Recursively assigns a candidate to each fixture and backtracks on failure. |
| Which algorithm is actually used? | `Backend/src/main/java/com/example/backend/service/ScheduleAllocationService.java` | `Search.solve`, `isFeasible`, `candidateOrder` | 330, 399, 464 | Bounded backtracking with a fewest-options-first fixture choice and heuristic candidate ordering (officials with the fewest duties first). |
| Where are candidate time/resource slots generated? | `Backend/src/main/java/com/example/backend/service/ScheduleAllocationService.java` | `Search.generateCandidates` | 227 | Tries dates, times, stadiums and eligible official combinations. |
| Where is recursive official selection done? | `Backend/src/main/java/com/example/backend/service/ScheduleAllocationService.java` | `Search.addOfficialCombinations` | 296 | Enumerates distinct combinations of the required number of eligible officials. |
| Where are tournament dates, duration and required setup validated? | `Backend/src/main/java/com/example/backend/service/ConstraintValidationService.java` | `validateInput` | 40–162 | Checks the date range, match duration, resources, explicit availability and constraint data. |
| Where is team availability validated? | `Backend/src/main/java/com/example/backend/service/ScheduleAllocationService.java` | `Search.generateCandidates` | 246–252 | A candidate is skipped unless both teams' available window covers the match. Final validation repeats this check in `validateSchedule`, lines 155–205. |
| Where is stadium availability and double-booking checked? | `Backend/src/main/java/com/example/backend/service/ScheduleAllocationService.java` | `Search.generateCandidates`, `isFeasible` | 259–264, 418–422 | Candidates must fit stadium availability and buffer; overlapping bookings are rejected. |
| Where are official availability and overlap checked? | `Backend/src/main/java/com/example/backend/service/ScheduleAllocationService.java` | `Search.generateCandidates`, `isFeasible` | 266–273, 423–426 | Only available, round-eligible officials enter a candidate; one official cannot overlap two matches. |
| Where is minimum rest and team overlap checked? | `Backend/src/main/java/com/example/backend/service/ScheduleAllocationService.java` | `Search.isFeasible` | 427–431 | Shared teams cannot overlap and must receive configured recovery time. |
| Where is stadium travel-time validation? | `Backend/src/main/java/com/example/backend/service/ScheduleAllocationService.java` | `Search.requiredTravelMinutes`, `isFeasible` | 432–459 | Uses directed stadium travel data and requires the larger of configured minimum travel and route time. |
| Where are saved availability blackouts applied? | `Backend/src/main/java/com/example/backend/e2/service/TournamentSchedulingDataLoader.java` | `availabilityByResource`, `subtractBlackouts` | 239, 264 | Subtracts unavailable periods from available windows before the scheduler sees them. |
| Where is schedule generation and readiness exposed through REST? | `Backend/src/main/java/com/example/backend/e2/controller/TournamentScheduleController.java` | `generate`, `readiness`, `list`, `get` | 33–56 | Exposes tournament-scoped generation, readiness and saved version retrieval. |
| Where are schedules saved as versions? | `Backend/src/main/java/com/example/backend/e2/service/TournamentScheduleApiService.java` | `generateAndSave` | 39–71 | Checks the tournament and version name, generates a complete schedule, then persists it. |
| Where are schedule rows and officials persisted? | `Backend/src/main/java/com/example/backend/e2/service/SchedulePersistenceService.java` | `saveSchedule` | 74–144 | Writes a schedule version, matches and match-official assignments in a transaction. |
| Where is schedule version listing and detail lookup? | `Backend/src/main/java/com/example/backend/e2/service/TournamentScheduleApiService.java` | `listSchedules`, `getSchedule` | 83, 100 | Lists versions for the requested tournament and retrieves only a version belonging to it. |
| Where are match results stored? | `Backend/src/main/java/com/example/backend/e2/service/MatchResultService.java` | `save` | 89–139 | Refuses results before the match starts, validates the result (abandoned and no-result matches may omit scores) and upserts one result associated with the fixture. |
| Where is the result table represented? | `Backend/src/main/java/com/example/backend/e2/entity/MatchResult.java` | `MatchResult` entity | 16–68 | Maps the `match_result` table to fixture, match, score, wickets, overs, winner and status. |
| Where are standings and points calculated? | `Backend/src/main/java/com/example/backend/e3/service/TournamentStatisticsService.java` | `standings` | 58–117 | Aggregates each fixture's persisted result, awards configured points and ranks teams. |
| Where are legal balls and NRR calculated? | `Backend/src/main/java/com/example/backend/e3/service/TournamentStatisticsService.java` | `inningsBalls`, `cricketBalls`, `TeamRecord.netRunRate` | 213, 218, 233 | Uses legal-ball notation; all-out innings use configured allocation when available. |
| Where is analytics generated? | `Backend/src/main/java/com/example/backend/e3/service/TournamentStatisticsService.java` | `analytics` | 122–168 | Counts fixtures and results once per fixture and builds team and stadium summaries. |
| Where is the PostgreSQL connection configured? | `Backend/src/main/resources/application.properties` | Spring datasource properties | 8–17 | Reads URL and credentials from environment variables and sets Hibernate to validate. |
| Where is a tournament persisted as a JPA entity? | `Backend/src/main/java/com/example/backend/e2/entity/Tournament.java` | `Tournament` entity | 13 onward | Maps the tournament fields to the database table. |
| Where does tournament creation and editing reach the repository? | `Backend/src/main/java/com/example/backend/e3/service/TournamentManagementService.java` | `createTournament`, `updateTournament`, `listTournaments` | 52, 67, 58 | Converts REST requests to entities and uses the tournament repository. |
| Where are user roles stored? | `Backend/src/main/java/com/example/backend/security/AppUser.java` | `AppUser` entity | 20–43 | Maps `app_user` and its `app_user_role` role collection. |
| Where are the four supported roles declared? | `Backend/src/main/java/com/example/backend/security/AppRole.java` | `AppRole` | 3–8 | Declares ADMIN, ORGANIZER, TEAM_MANAGER and VIEWER. |
| Where is Spring Security and CSRF configured? | `Backend/src/main/java/com/example/backend/security/SecurityConfiguration.java` | `csrfTokenRepository`, `securityFilterChain` | 50–80 | Configures session cookies, CSRF, permitted read-only routes and 401/403 handlers. |
| Where are login credentials and selected role checked? | `Backend/src/main/java/com/example/backend/security/AuthController.java` | `login` | 54–82 | Authenticates the account, rejects an unassigned selected role, and saves the role session. |
| Where are organizer tournament ownership checks? | `Backend/src/main/java/com/example/backend/security/PermissionService.java` | `canManageTournament` | 19–26 | ADMIN may manage any tournament; ORGANIZER must have an assignment row. |
| Where are team and fixture ownership checks? | `Backend/src/main/java/com/example/backend/security/PermissionService.java` | `canManageTeam`, `canManageFixture` | 29–41, 60–68 | Checks team-manager assignments and that a fixture involves an assigned team. |
| Where is ADMIN-only access enforced? | `Backend/src/main/java/com/example/backend/security/AdminAccountController.java` | class-level `@PreAuthorize` | 27–30 | The backend requires `ROLE_ADMIN` for account administration. |
| Where is ORGANIZER dashboard access and filtering enforced? | `Backend/src/main/java/com/example/backend/security/OrganizerDashboardController.java`; `OrganizerDashboardService.java` | `dashboard` | controller 9–21; service 42–54 | Allows ADMIN/ORGANIZER and filters organizer data to assigned tournaments. |
| Where is TEAM_MANAGER dashboard access and filtering enforced? | `Backend/src/main/java/com/example/backend/security/TeamManagerDashboardController.java`; `TeamManagerDashboardService.java` | `dashboard` | controller 9–21; service 41–53 | Requires TEAM_MANAGER and uses assigned team IDs. |
| Where is VIEWER backend access enforced? | `Backend/src/main/java/com/example/backend/security/SecurityConfiguration.java` | read-only GET allowlist | 68–75 | There is no separate viewer-only REST controller. Tournament browse, schedules, results, standings and analytics are explicitly read-only GET routes and are also public. Writes require authentication and controller permissions. |
| Where are role cards and dashboard paths listed? | `Frontend/src/auth/roleNavigation.js` | `loginRoles`, `dashboardDestinationForRole` | 2, 10–11 | Maps the four selectable roles to their dashboard paths. |
| Where does login submission preserve and use the selected role? | `Frontend/src/pages/WorkspacePages.jsx` | `LoginPage.submit` | 335–389 | Sends `selectedRole`, handles errors, then navigates to that role's dashboard. |
| Where do frontend dashboard guards live? | `Frontend/src/App.jsx` | `RequireAdmin`, `RequireOrganizer`, `RequireTeamManager`, `RequireViewer` | 75–109, routes 128–131 | Hides or redirects UI routes for a user without the role; these guards do not replace backend security. |
| Where does React attach session cookies and CSRF tokens? | `Frontend/src/api/client.js` | `requestJson`, `ensureCsrfToken` | 19, 84 | Central API client sends cookies and adds the CSRF header to non-read requests. |
| Where are the frontend schedule/result/statistics APIs connected? | `Frontend/src/api/schedules.js`, `matchResults.js`, `statistics.js` | API methods | schedules 27–49; results 5–10; statistics 4–7 | Calls the corresponding `/api/tournaments/{id}/...` endpoints. |

## Scheduling and constraints explained

### Round-robin fixture generation

`FixtureGenerationService.generateFixtures` sorts teams by ID, adds a BYE placeholder when the count is odd, pairs positions from opposite ends, and rotates all but the first position each round. With four teams A, B, C and D, it produces six pairings: three rounds with two matches each. The algorithm's loop work is **O(n²)** for `n` teams, which matches the `n(n−1)/2` fixtures it must emit.

### Schedule allocation

`ScheduleAllocationService.Search.generateCandidates` first lists dates, configured time slots, stadiums and combinations of eligible officials. `Search.solve` then picks the unassigned fixture with the fewest currently feasible candidates, tries those candidates in a stable heuristic order and recursively continues. If a later fixture has no feasible candidate, it removes the prior assignment and tries another option. This is **backtracking with a most-constrained-fixture (fewest candidates first) choice**. Candidate ordering considers resource use and gaps as a heuristic; it does not relax or replace any hard constraint.

For four teams there are six fixtures. The search assigns one candidate to each of those fixtures, checking stadium, officials, team overlap, recovery and travel rules against matches already assigned. The search can be exponential in the worst case, so actual work is limited by configured node, runtime, assignment and generated-candidate caps: see `Backend/src/main/resources/application.properties:3–6` and `SchedulingSearchProperties.java:8–11`.

Candidate generation grows with the number of fixtures, tournament dates, time slots, stadiums and eligible-official combinations. No single polynomial bound describes the full search because the number of resource combinations depends on the input. The second-pass `ConstraintValidationService.validateSchedule` also compares schedule entries pairwise, so that check is **O(m²)** in scheduled matches.

### Constraints and failure behavior

The following are **hard constraints** in the implementation. An invalid request returns `INVALID_INPUT`; a candidate set with no full assignment returns `NO_FEASIBLE_SCHEDULE`; exceeding a configured search limit returns `SEARCH_LIMIT_REACHED`. The REST controllers translate those states to HTTP errors. There is no soft-constraint mechanism that permits a violation; the comparator in `candidateOrder` only chooses which already-valid option to try first.

| Constraint | Actual check | What happens if it fails |
| ---------- | ------------ | ----------------------- |
| Tournament date range, time zone, match duration, buffer, required officials, slots | `ConstraintValidationService.validateInput` | Adds `INVALID_INPUT` details. |
| Team availability | `validateInput` and `ScheduleAllocationService.Search.generateCandidates`; final check in `validateSchedule` | Candidate is skipped or final schedule is rejected. |
| Stadium availability, supported duration and buffer | `generateCandidates` | Candidate is skipped if the stadium cannot cover match plus buffer. |
| Official availability and eligible round | `generateCandidates` | Candidate is skipped if fewer than the required number of officials qualify. Loader currently sets three required officials per match (`TournamentSchedulingDataLoader.java:50`). |
| Team and official overlap; stadium double booking | `Search.isFeasible`; independently rechecked in `validateResourceConflicts` | Candidate is rejected or the final schedule fails validation. |
| Minimum team recovery | `Search.isFeasible`, `validateResourceConflicts` | Rejects a candidate whose inter-match gap is too short. |
| Most matches per team and per stadium per day | `Search.isFeasible`; independently rechecked in `ConstraintValidationService.validateDailyLimits` | Rejects a candidate that would exceed either daily limit, or the final schedule fails validation. |
| Directed venue travel | `Search.requiredTravelMinutes`, `isFeasible`, `ConstraintValidationService.validateConstraints` | Requires route data when enabled and rejects a short travel gap. |
| Duplicate/changed/missing fixture in final schedule | `ConstraintValidationService.validateSchedule` | Final generated schedule is rejected. |
| Ambiguous local time across timezone offset changes | `validZonedInterval` | Candidate interval is skipped or final interval rejected. |

Availability setup is loaded from the database by `TournamentSchedulingDataLoader.loadForTournament`. Saved `UNAVAILABLE` windows are treated as blackout periods and subtracted from each `AVAILABLE` window before candidate generation. Match duration comes from the saved match configuration. Result entry and NRR likewise read the configured innings overs; the algorithm does not assume a fixed 20- or 50-over format.

## Persistence and request flow

The live scheduling path is:

1. React calls `scheduleApi.generate` in `Frontend/src/api/schedules.js`.
2. `TournamentScheduleController.generate` checks tournament management permission and calls `TournamentScheduleApiService.generateAndSave`.
3. `TournamentSchedulingDataLoader.loadForTournament` reads tournament, teams, stadiums, officials, configuration, availability, constraints and travel-time rows through Spring Data repositories.
4. `ScheduleAllocationService.generateSchedule` creates the fixtures and allocates candidates.
5. `SchedulePersistenceService.saveSchedule` writes `ScheduleVersion`, `Match`, `MatchOfficial`, and (when absent) `Fixture` records transactionally.
6. `TournamentScheduleApiService` returns the saved version; its listing and detail methods retrieve immutable version data scoped to the tournament.

The result flow is React `matchResultsApi` → `MatchResultController` → `MatchResultService.save` → `MatchResultRepository`. `MatchResultService` finds or creates a result by fixture ID; migration `V1__fixture_scoped_match_results.sql` adds a unique index on `fixture_id`, so multiple schedule-version rows for the same fixture do not create separate results. Standings and analytics load fixtures and results through repositories and aggregate once by fixture. NRR is calculated using runs per legal ball; `cricketBalls` converts `17.3` to 105, and `inningsBalls` uses the configured full allocation for an all-out innings.

For the direct algorithm endpoint, `ScheduleController.generateSchedule` maps success to 200, invalid input to 400, no feasible schedule to 422 and a search limit to 503. The persisted tournament endpoint returns 201 on creation; duplicate version names return 409 and an unsatisfied schedule returns 422 through `ApiExceptionHandler`.

PostgreSQL settings are in `Backend/src/main/resources/application.properties`. URL, username and password are supplied by `SPRING_DATASOURCE_URL`, `DB_USERNAME` and `DB_PASSWORD`; `spring.jpa.hibernate.ddl-auto=validate` checks mappings without changing the schema. Additive migration files are under `Backend/src/main/resources/db/migration/`.

## Role access: backend security versus frontend navigation

- `AppRole` defines exactly four roles. Login authenticates the actual account first and returns 403 when `selectedRole` is not one of that account's authorities. It then places only the selected, verified role in the session context.
- Spring Security uses an HTTP session and a CSRF token cookie. The security filter chain explicitly permits selected read-only GET routes and requires authentication for other operations. It formats missing-authentication responses as 401 and denied-access responses as 403.
- `@PreAuthorize` and `PermissionService` enforce backend roles and database assignment ownership. ADMIN is not granted by selecting a frontend card. Organizer checks query `organizer_tournament_assignment`; team manager checks query `team_manager_assignment` and fixture membership.
- React's route guards and `dashboardDestinationForRole` provide navigation and user feedback only. A request that bypasses React is still subject to Spring Security.
- VIEWER uses read-only browse endpoints rather than a separate protected viewer API. Those allowlisted GETs are public. Create, update and delete paths are not in the public GET allowlist and remain protected.

## Small faculty examples

- **Four-team round robin:** With IDs A, B, C and D, the rotations produce AD and BC; then AC and DB; then AB and CD. That is six unique fixtures. Open `FixtureGenerationService.generateFixtures` and follow the `rotating` list.
- **Backtracking:** Suppose match 1 is assigned to a time that leaves no legal time for match 4. `Search.solve` removes match 1's candidate, increments the backtrack counter and tries the next candidate.
- **Resource conflict:** If two matches overlap at the same stadium, `isFeasible` rejects the second candidate. If one team is in both matches, it also checks the configured recovery interval.
- **Travel:** If the team travels from Stadium 1 to Stadium 2, the required gap is the greater of the minimum travel setting and that directed route's travel minutes.
- **NRR balls:** `17.3` means 17 overs plus 3 balls: `17 × 6 + 3 = 105` legal balls. It is not 17.3 decimal overs.

## 5-Minute Live Code Demonstration

1. `Backend/src/main/java/com/example/backend/service/FixtureGenerationService.java` — open `generateFixtures` (line 20) and show the circle rotation and one-pair-per-team fixture output.
2. `Backend/src/main/java/com/example/backend/service/ScheduleAllocationService.java` — open `generateCandidates` (line 227), `solve` (line 330), `isFeasible` (line 399) and `candidateOrder` (line 464). Explain candidate generation, recursive search, backtracking and heuristic order.
3. `Backend/src/main/java/com/example/backend/service/ConstraintValidationService.java` — show `validateInput`, `validateSchedule` and `validateResourceConflicts` to distinguish setup validation from conflict checks.
4. `Backend/src/main/java/com/example/backend/e2/service/TournamentSchedulingDataLoader.java` and `SchedulePersistenceService.java` — show how persisted setup and blackouts become scheduler input, then how the selected schedule is saved as a version.
5. `Backend/src/main/java/com/example/backend/security/SecurityConfiguration.java`, `AuthController.java` and `PermissionService.java` — show CSRF/session setup, selected-role verification and database ownership checks. Point out that frontend guards are not the security boundary.
6. `Backend/src/main/java/com/example/backend/e2/service/MatchResultService.java` and `Backend/src/main/java/com/example/backend/e3/service/TournamentStatisticsService.java` — show one result per fixture, configurable overs, standings points and legal-ball NRR.
7. `Frontend/src/auth/roleNavigation.js`, `Frontend/src/api/client.js` and `Frontend/src/api/schedules.js` — show how the chosen role reaches a dashboard and how React sends session/CSRF-aware API requests.

## Things not to claim

- The allocator is not a pure greedy scheduler. It performs recursive backtracking; its candidate comparator is a heuristic.
- Duplicate fixtures are not prevented by the round-robin DTO generator itself. Reuse and a database uniqueness guard are in the persistence/repository path.
- The current REST security configuration has no viewer-only authorization layer for GET routes; selected public reads are accessible without login. The writes remain protected.
- Do not claim dynamic scoring-based soft-constraint optimization. Candidate ranking is a deterministic heuristic, and listed feasibility rules are hard constraints.
