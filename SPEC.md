# Workout Pacer — Product Spec & Build Plan

> Hand this file to Claude Code as the project brief. Rename it or copy the "Project rules" section into `CLAUDE.md` at the repo root so every session picks it up.

## 1. The problem

I have more exercises I want to do than time in the gym. I lose time in three places:
1. **Logging** in Obsidian templates between sets.
2. **Looking up exercise notes** in a separate "exercise guide" note.
3. **Drifting on rest/pace**, so I cut exercises short or skip them.

**Goal:** an app that runs my workout for me. It paces each set and rest period, makes logging take about two taps, puts my exercise cues one tap away, and shows my progress over time.

**Success metric:** I finish the full planned workout in my time window most days. The app should measure this itself (planned vs. completed, and planned vs. actual duration).

---

## 2. Platform & stack (v1)

**Installable PWA (Progressive Web App)**, local-first, no backend, no login.

| Concern | Choice | Why |
|---|---|---|
| Framework | Vite + React + TypeScript | Fast, well-known, and Claude Code handles it well |
| Styling | Tailwind CSS | Quick mobile-first UI |
| Storage | IndexedDB via **Dexie.js** | Works offline and handles structured queries for history and charts |
| Charts | Recharts | Simple line and bar charts |
| PWA | `vite-plugin-pwa` | Installs to the home screen and works offline (gym wifi is bad) |
| Tests | Vitest | For timer, progression, and pacing logic |
| Hosting | GitHub Pages or Vercel (free) | Static site, so hosting costs nothing |

**Known PWA limitation (important):** on iPhone, a PWA's JavaScript pauses when the screen locks, and it can't schedule a local "rest is over" notification. Mitigations for v1:
- Use the **Screen Wake Lock API** to keep the screen on during an active workout.
- Make every timer **timestamp-based**: store `endsAt`, never count down ticks. Then the timer is correct the moment you unlock the phone.
- Play an audio beep and vibrate (Android) when a timer ends, as long as the app is in the foreground.
- **Test early in Phase 3 on the real phone:** iPhones have no web vibration, the silent switch may mute beeps, and wake lock in home-screen apps needs about iOS 18.4 or later.

If lock-screen alerts turn out to matter a lot, port to **React Native/Expo** later (`expo-notifications` supports scheduled local notifications). Keep the logic layer framework-agnostic (pure TS in `src/core/`) so that port is cheap.

---

## 3. Core features (from original idea)

### 3.1 Exercise library
- Name, muscle group(s), equipment, and **tracking type**: `weight×reps` | `reps only` (bodyweight) | `time` (plank) | `distance/time` (cardio).
- **Exercise notes (cues):** markdown text such as setup tips, form cues, or "think about X." These are permanent and belong to the exercise.
- Optional: video/reference link, alternative exercises (used for swaps), and a default rest time.

### 3.2 Workout templates
- A template is an ordered list of exercises. Each item has: sets, rep range (e.g. 8–12), optional work-timer seconds, rest seconds, and **priority** (`core` or `optional`).
- Group templates into a **split** (PPL, Upper/Lower, etc.) with a rotation, so the home screen shows **"Next up: Pull."**
- You can start a one-off **ad-hoc workout** without saving a template, then optionally "save as template" at the end.
- Duplicate and edit templates, and archive old splits without losing their history.

### 3.3 Workout runner (the heart of the app)
The workout is a state machine:

```
READY → WORK (set n, optional timer) → "Done" → REST (timer running, LOG weight/reps meanwhile) → next set … → next exercise … → SUMMARY
```

- **Timer toggle:** global setting plus a per-workout override. With timers off, the runner still steps through sets; it just doesn't count down.
- **Logging screen** must be fast:
  - Prefilled with **last session's numbers** for that set, so "same as last time" is one tap.
  - Big +/− steppers (weight increment configurable, e.g. 5 lb; reps ±1).
  - Tapping "Done" at the end of a set starts the rest timer immediately; logging happens while it runs, so time spent logging never adds to rest.
  - If rest ends before the set is logged, the log entry stays open and nothing is lost.
- **Rest timer:** big countdown, +15s / −15s / skip, beep at 0, warning at 10s.
- **Notes drawer:** collapsed by default and expanded with one tap (or swipe up). Shows the exercise cues plus last session's numbers and notes. Exercise cues can be edited from here.
- **Session notes:** quick per-set or per-exercise note ("left shoulder felt off"), separate from the permanent cues.
- **Mid-workout controls:** skip exercise, swap to an alternative (machine taken), reorder the remaining exercises, add a set, end early.
- **Superset-ready:** steps are modeled so that items sharing a `supersetGroup` can alternate. The UI for this ships in Phase 6, but the state machine must not need a rewrite.
- **Crash-safe:** persist workout state after every action so a refresh, app kill, or phone restart resumes exactly where you were.

### 3.4 History & analytics
- Session list (date, template, duration, completed vs. planned).
- Per-exercise page: full set history, a **line graph of top-set weight and estimated 1RM** over time, and PR markers.
- Weekly volume (sets × reps × weight) per muscle group as a bar chart.
- **Adherence:** % of planned exercises completed and planned vs. actual duration. This directly tracks the original problem.

---

## 4. Ideas added beyond the original notes

Ranked by how directly they address the time problem:

1. **Time budget mode.** Before starting, set "I have 50 min." The runner shows a projected finish time, live, and turns amber/red if you're behind pace. When you fall behind, it suggests what to cut, dropping `optional` exercises first or reducing a set, so the decision is made for you instead of by accident.
2. **Template time estimate.** The template editor shows the estimated total duration (sets × (work + rest) + transitions), so you can see a template won't fit in 45 minutes before you get to the gym.
3. **Supersets/circuits.** Pair exercises (e.g. bench + row) and alternate sets with one rest after the pair. This is the biggest real-world time saver for a "too many exercises" problem.
4. **Previous performance inline.** "Last: 185×8, 185×7, 180×8" shows on the set screen. This removes the need to look anything up.
5. **Progression hint (double progression).** If you hit the top of the rep range on all sets last time, suggest +5 lb; otherwise aim for +1 rep. This is a suggestion only and is easy to ignore.
6. **Set types and effort:** warm-up / working / drop set, plus an optional RIR or RPE field. Warm-ups are excluded from analytics by default.
7. **Units and plates:** lb/kg setting, and optionally a plate calculator for barbell lifts.
8. **Obsidian bridge:**
   - **Import** the existing exercise guide note into the exercise library (one-time, markdown parsing).
   - **Export** each finished workout as a markdown note in the same format as the current Obsidian log template, so the vault stays the long-term record.
9. **Backup:** export/import all data as JSON, plus CSV export of set logs. Local-only data can be lost if browser storage is cleared, so add a "last backup" reminder.
10. **Workout summary screen:** duration, volume, PRs hit, exercises skipped, and a "what to do differently next time" note.

**Out of scope for v1:** accounts/cloud sync, social features, Apple Health/Google Fit, AI coaching.

---

## 5. Data model (Dexie tables)

```ts
Exercise {
  id: string; name: string;
  muscleGroups: string[]; equipment?: string;
  trackingType: 'weight_reps' | 'reps' | 'time' | 'distance_time';
  cues: string;              // markdown, permanent notes
  referenceUrl?: string;
  alternativeIds: string[];
  defaultRestSec: number;
  defaultWorkSec?: number;   // countdown per set; 0 = none, absent = app default
  warmup?: boolean;          // added to workouts as a warm-up
  archived: boolean;
}

// Owns its templates and their order; templates don't point back.
Split { id: string; name: string; templateIds: string[]; nextIndex: number; active: boolean; archived: boolean; }

Template {
  id: string; name: string;
  items: TemplateItem[];
  archived: boolean;
}
TemplateItem {
  id: string;                // this slot; an exercise can appear twice
  exerciseId: string; sets: number;
  repMin?: number; repMax?: number;
  workSec?: number;          // optional work timer (timed sets)
  distance?: number;         // target, always meters (shown in yards)
  perSide?: boolean;         // targets are per side
  restSec: number;
  priority: 'core' | 'optional';
  supersetGroup?: string;    // items sharing a group alternate
  autoStart?: boolean;       // set timer starts when rest ends
  warmup?: boolean;          // listed first; sets logged as warm-ups
}

RunnerState {                  // everything needed to resume; see src/core/runner.ts
  version: 1; timersEnabled: boolean;
  tracking: Record<exerciseId, trackingType>;   // snapshot
  steps: { key, itemId, setIndex, restSec }[];
  current?: string;
  phase: ready | work | rest | finish;          // with since, and endsAt while a timer runs
  done: string[]; skipped: string[];
  pending: { key, doneAt, values }[];           // done but not saved yet
}

Session {
  id: string; templateId?: string;
  title?: string;                 // name snapshot
  splitId?: string; slotIndex?: number;   // place in the rotation; finishing advances it
  startedAt: number; endedAt?: number;
  timeBudgetMin?: number;
  plannedItems: TemplateItem[];   // snapshot, so later template edits don't rewrite history
  status: 'active' | 'completed' | 'abandoned';
  runnerState?: RunnerState;      // for crash-safe resume
  notes?: string;
}

SetLog {
  id: string; sessionId: string;
  exerciseId: string;        // what was actually performed (differs after a swap)
  itemId?: string;           // the planned TemplateItem.id; absent if unplanned
  setIndex: number; type: 'warmup' | 'working' | 'drop';
  weight?: number; weightUnit?: 'lb' | 'kg';   // unit when logged; set whenever weight is
  reps?: number; durationSec?: number;
  distance?: number;         // always meters
  rir?: number; note?: string;
  nextTime?: 'up' | 'same' | 'down';   // reminder for next time
  completedAt: number;
}

Settings { id: 'settings'; units: 'lb' | 'kg'; weightStep: number; timersEnabled: boolean; autoStart?: boolean; sound: boolean; soundMode?: 'mix' | 'loud'; vibrate: boolean; defaultRestSec: number; defaultWorkSec: number; lastBackupAt?: number; }
```

The implemented types are in `src/core/types.ts`; keep this section in sync with them.

Index `SetLog` on `[exerciseId+completedAt]` and `sessionId`.

---

## 6. Suggested folder structure

```
src/
  core/            # pure TS, no React — runner state machine, timers, pacing, progression, 1RM, export
  db/              # Dexie schema + repository functions
  features/
    exercises/     # library + cue editor
    templates/     # template + split editor
    runner/        # active workout screens
    history/       # sessions + analytics
    settings/
  components/      # shared UI (Stepper, TimerRing, Drawer, etc.)
```

---

## 7. Build phases (one Claude Code session or PR each)

Each phase ends with something usable on my phone.

| # | Phase | Done when |
|---|---|---|
| 0 | Scaffold: Vite/React/TS/Tailwind, Dexie schema, PWA manifest, deploy pipeline | App installs to the phone home screen and works offline |
| 1 | Exercise library + markdown cues + Obsidian import | Can create/edit exercises and view cues; old exercise guide imported |
| 2 | Templates + splits, "Next up" home screen, template time estimate | Can build my PPL split |
| 3 | **Workout runner:** state machine, timestamp timers, wake lock, logging with prefill, notes drawer, crash-safe resume, JSON backup export/import | Can run a full real workout; backup file restores all data |
| 4 | Summary screen + history list + per-exercise charts (top set, e1RM, PRs) | Can see progress graphs |
| 5 | Time budget mode + pacing + cut suggestions + adherence stats | Projected finish time works in the gym |
| 6 | Supersets UI, swaps/reorder, progression hints, set types/RIR | — |
| 7 | Obsidian export, CSV export, "last backup" reminder | Workouts export to vault |

**Phase 3 is the MVP.** Use the app in the real gym after Phase 3 and adjust before building analytics.

---

## 8. Project rules (copy into CLAUDE.md)

- Mobile-first. Design for a 390px-wide screen, one-handed use, sweaty thumbs: tap targets ≥ 48px and the primary action at the bottom of the screen.
- All business logic lives in `src/core/` as pure functions with Vitest tests. UI components stay thin.
- Timers are always timestamp-based (`endsAt`), never interval-decremented counters.
- Persist runner state to IndexedDB on every state transition.
- Never mutate historical sessions when templates change; sessions keep a snapshot.
- No backend, no auth, no analytics/tracking libraries.
- Before starting a phase: propose a plan, wait for approval, then implement, then run tests and the build.
- Keep dependencies minimal; ask before adding a new one.

---

## 9. Kickoff prompt for Claude Code

> Read SPEC.md. We're building Phase 0 only. Enter plan mode, propose the scaffold (packages, folder structure, Dexie schema from section 5, PWA config, and a GitHub Pages deploy workflow), and wait for my approval before writing code. Also create CLAUDE.md from section 8.

After each phase: test on the phone, note what felt slow, then start the next phase with "Read SPEC.md and CLAUDE.md. Build Phase N."

---

## 10. Open decisions

- [ ] PWA (v1 plan) vs. Expo native: depends on whether lock-screen rest alerts are a must-have.
- [ ] Per-set work timers: useful for timed sets/holds, but for normal lifting a set ends when you're done. The default is probably "timer off for work, on for rest."
- [x] Obsidian import format: `Name, 3 x 8-10` title lines with bulleted cues, grouped by session. See `src/core/importGuide.ts`.
- [ ] Exact Obsidian export format: paste a current workout log note so the exporter matches it.
