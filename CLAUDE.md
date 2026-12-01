# Workout Pacer — project rules

- Mobile-first. Design for a 390px-wide screen, one-handed use, sweaty thumbs: tap targets ≥ 48px and the primary action at the bottom of the screen.
- All business logic lives in `src/core/` as pure functions with Vitest tests. UI components stay thin.
- Timers are always timestamp-based (`endsAt`), never interval-decremented counters.
- Persist runner state to IndexedDB on every state transition.
- Never mutate historical sessions when templates change; sessions keep a snapshot.
- No backend, no auth, no analytics/tracking libraries.
- Before starting a phase: propose a plan, wait for approval, then implement, then run tests and the build.
- Keep dependencies minimal; ask before adding a new one.

