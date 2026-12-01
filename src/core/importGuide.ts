// Turns a pasted exercise guide into exercises to review. Anything it cannot
// place is returned as unmatched, so nothing disappears without being shown.
import { cleanName, findByName, nameKey } from './exercise';
import type { Exercise, TrackingType } from './types';

export interface ImportItem {
  name: string;
  trackingType: TrackingType;
  muscleGroups: string[];
  equipment: string;
  cues: string;
  include: boolean;
  /** Only matters when the name already exists: false skips, true replaces its cues. */
  replaceCues: boolean;
}

export interface ParsedGuide {
  items: ImportItem[];
  unmatched: string[];
}

const BULLET = /^(\s*)[-*+•]\s+(.*)$/;
const LABEL = /^(goals?|how to|why it works|focus on|variations?|cues?|notes?|tips?)\s*:\s*/i;
const SECTION = /^(session|day|workout|week)\s+\S/i;
const PRESCRIPTION =
  /^(.+?)(?:\s*[,:–—]\s*|\s+-\s+|\s+)(\d+)\s*[x×]\s*(\d+(?:\s*[-–]\s*\d+)?)(?:\s*(sec(?:onds?)?|s|min(?:utes?)?|yards?|yds?|met(?:er|re)s?|m|km|mi(?:les?)?|ft|feet|reps?)\b)?((?:\s*(?:per|each|a|\/)\s*(?:side|leg|arm|way|direction))?)\.?$/i;

/** Removes heading marks, bold and wiki-link brackets around a title. */
function plainTitle(line: string): string {
  return line
    .trim()
    .replace(/^#{1,6}\s+/, '')
    .replace(/\*\*|__/g, '')
    .replace(/\[\[(?:[^\][|]*\|)?([^\][]+)\]\]/g, '$1')
    .replace(/^\d+[.)]\s+/, '')
    .trim();
}

function inferTracking(unit: string, equipment: string): TrackingType {
  if (/^(s|min)/i.test(unit)) return 'time';
  if (/^(y|m|k|f)/i.test(unit)) return 'distance_time';
  return /barbell|dumbbell|cable|kettlebell|machine/i.test(equipment) ? 'weight_reps' : 'reps';
}

const LOADED: [RegExp, string][] = [
  [/\bbarbell/i, 'Barbell'],
  [/\b(dumbbell|goblet)/i, 'Dumbbell'],
  [/\bkettlebell/i, 'Kettlebell'],
  [/\b(cable|pulldown)/i, 'Cable'],
  [/\bmachine/i, 'Machine'],
];

/** The title wins; otherwise the "How to" line. Variations are ignored on purpose. */
function inferEquipment(name: string, cueLines: string[]): string {
  const howTo = cueLines.find((line) => /how to/i.test(line)) ?? '';
  for (const text of [name, howTo]) {
    const found = LOADED.find(([pattern]) => pattern.test(text));
    if (found) return found[1];
  }
  if (/\bband/i.test(name)) return 'Band';
  return /\bbench\b/i.test(name) ? 'Bench' : '';
}

// The first match wins, so specific names come before general ones.
const MUSCLES: [RegExp, string[]][] = [
  [/romanian|\brdl\b|deadlift|good morning/i, ['Hamstrings', 'Glutes']],
  [/pallof|plank|dead bug|bird dog|\bchop\b|low-to-high|crunch|sit-up/i, ['Core']],
  [/\bcarry\b/i, ['Forearms', 'Core']],
  [/hip thrust|glute|bridge/i, ['Glutes']],
  [/squat|lunge|step-up|leg press/i, ['Quads', 'Glutes']],
  [/calf/i, ['Calves']],
  [/leg curl|hamstring/i, ['Hamstrings']],
  [/leg extension/i, ['Quads']],
  [/face pull|\by-t\b|rear delt|pull-apart/i, ['Upper back', 'Shoulders']],
  [/wall slide|serratus|overhead press|shoulder press|lateral raise|landmine/i, ['Shoulders']],
  [/wrist/i, ['Forearms']],
  [/pulldown|pull-up|chin-up|\brow\b/i, ['Back', 'Biceps']],
  [/push-up|bench press|chest/i, ['Chest', 'Triceps']],
  [/triceps|pushdown|skull/i, ['Triceps']],
  [/curl/i, ['Biceps']],
];

function inferMuscles(name: string): string[] {
  return MUSCLES.find(([pattern]) => pattern.test(name))?.[1] ?? [];
}

interface Building {
  name: string;
  unit: string;
  suggested: string;
  cueLines: string[];
}

function finish({ name, unit, suggested, cueLines }: Building): ImportItem {
  const equipment = inferEquipment(name, cueLines);
  return {
    name,
    trackingType: inferTracking(unit, equipment),
    muscleGroups: inferMuscles(name),
    equipment,
    cues: [suggested, cueLines.join('\n')].filter(Boolean).join('\n\n'),
    include: true,
    replaceCues: false,
  };
}

const boldLabel = (text: string) => text.replace(LABEL, (label) => `**${label.trim()}** `).trim();

export function parseGuide(source: string): ParsedGuide {
  const lines = source.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').replace(/ /g, ' ').split('\n');
  const built: Building[] = [];
  const unmatched: string[] = [];
  let current: Building | undefined;
  let section = '';
  let start = 0;

  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((line, i) => i > 0 && line.trim() === '---');
    if (end > 0) {
      unmatched.push(...lines.slice(1, end).filter((line) => line.trim()));
      start = end + 1;
    }
  }

  const begin = (name: string, unit: string, prescription: string): Building => {
    const details = [prescription, section && `(${section})`].filter(Boolean).join(' ');
    const building: Building = {
      name: cleanName(name),
      unit,
      cueLines: [],
      suggested: prescription ? `Suggested: ${details}` : section && `From: ${section}`,
    };
    built.push(building);
    return building;
  };

  for (let i = start; i < lines.length; i++) {
    const line = lines[i]!.trimEnd();
    const text = line.trim();
    if (!text || /^([-*_])(\s*\1){2,}$/.test(text)) continue;

    const bullet = BULLET.exec(line);
    if (bullet) {
      if (current) current.cueLines.push(`${bullet[1]}- ${bullet[1] ? bullet[2] : boldLabel(bullet[2]!)}`);
      else unmatched.push(text);
      continue;
    }

    const title = plainTitle(text);
    const isHeading = /^#{1,6}\s/.test(text);
    const prescription = PRESCRIPTION.exec(title);
    if (prescription && !LABEL.test(title) && !/^\s/.test(line)) {
      const [, name, sets, reps, unit = '', side = ''] = prescription;
      current = begin(name!, unit, `${sets} × ${reps}${unit && ` ${unit}`}${side && ` ${side.trim()}`}`);
      continue;
    }
    if (SECTION.test(title)) {
      section = title.split(':')[0]!.trim();
      current = undefined;
      continue;
    }
    // Copying from a rendered page can lose the bullets.
    if (current && LABEL.test(title)) {
      current.cueLines.push(`- ${boldLabel(title)}`);
      continue;
    }
    if (current && !isHeading && (/^\s{2,}/.test(line) || current.cueLines.length === 0)) {
      current.cueLines.push(line);
      continue;
    }
    const next = lines.slice(i + 1).find((later) => later.trim());
    if (next && BULLET.test(next) && !title.includes(':')) {
      current = begin(title, '', '');
      continue;
    }
    if (isHeading) section = title;
    else unmatched.push(text);
    current = undefined;
  }
  return { items: built.map(finish), unmatched };
}

export type ImportStatus =
  | { kind: 'add' }
  | { kind: 'skip' }
  | { kind: 'invalid' }
  /** The same name is already in the library. */
  | { kind: 'exists'; exercise: Exercise; replace: boolean }
  /** The same name appears earlier in this import. */
  | { kind: 'repeat' };

/** Decides what happens to each item. Also re-run at save time against fresh data. */
export function planImport(items: ImportItem[], existing: Exercise[]): ImportStatus[] {
  const claimed = new Set<string>();
  return items.map((item) => {
    if (!item.include) return { kind: 'skip' };
    const key = nameKey(item.name);
    if (!key) return { kind: 'invalid' };
    if (claimed.has(key)) return { kind: 'repeat' };
    const match = findByName(existing, item.name);
    if (match) {
      if (item.replaceCues) claimed.add(key);
      return { kind: 'exists', exercise: match, replace: item.replaceCues };
    }
    claimed.add(key);
    return { kind: 'add' };
  });
}
