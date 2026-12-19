import type { Footage, Shot } from './MatchCore';

const frame = (s: number) => Math.round(s * 30);
export type TimedLine = { start: number; end: number; text: string };

export type AutoCue =
  | { kind: 'viralHook'; from: number; dur: number; badge: string; headline: string }
  | { kind: 'splitVerdict'; from: number; dur: number; left: [string, string]; right: [string, string] }
  | { kind: 'odometer'; from: number; dur: number; value: number; suffix: string; label: string }
  | { kind: 'hud'; from: number; dur: number; label: string; sub: string }
  | { kind: 'ribbon'; from: number; dur: number; tag: string; text: string }
  | { kind: 'viewfinder'; from: number; dur: number }
  | { kind: 'barchart'; from: number; dur: number; title: string }
  | { kind: 'angle'; from: number; dur: number; degrees: number; label: string }
  | { kind: 'tierlist'; from: number; dur: number; title: string }
  | { kind: 'pov'; from: number; dur: number; text: string }
  | { kind: 'endcard'; from: number; dur: number };

const clean = (s: string, max = 32) =>
  s.replace(/\s+/g, ' ').replace(/^[,.:;\-–—\s]+|[,.:;\-–—\s]+$/g, '').trim().slice(0, max);

export function selectAutoEffects(input: {
  prompt?: string;
  style: string;
  lines: TimedLine[];
  footage: Footage[];
  shots: Shot[];
  durationFrames: number;
}): AutoCue[] {
  const { prompt = '', lines, durationFrames } = input;
  const cues: AutoCue[] = [];
  const used = new Set<string>();
  let busyUntil = 0;

  const canPlace = (from: number, dur: number) => from >= busyUntil && from + dur <= durationFrames;
  const reserve = (from: number, dur: number, cue: AutoCue) => {
    cues.push(cue);
    used.add(cue.kind);
    busyUntil = from + dur + 60;
  };

  const avoidMatch = prompt.match(/AVOID:\s*([^\n]+)/i);
  const avoid = (avoidMatch ? avoidMatch[1] : '').toLowerCase();
  if (/\b(no|none|zero)\s+(graphics|effects|overlays)\b/.test(avoid)) return [];
  const positivePrompt = prompt.replace(/AVOID:\s*[^\n]+/ig, '');
  const fullText = (positivePrompt + ' ' + lines.map((l) => l.text).join(' ')).toLowerCase();

  if (/viewfinder|all-12-reels/i.test(positivePrompt) && !/viewfinder|rec\b|camera/i.test(avoid)) {
    cues.push({ kind: 'viewfinder', from: 0, dur: Math.min(durationFrames, 150) });
  }
  if (/pov/i.test(fullText) && !/pov/i.test(avoid) && lines.length && canPlace(0, Math.min(72, frame(lines[0].end)))) {
    const dur = Math.max(48, Math.min(75, frame(lines[0].end)));
    reserve(0, dur, { kind: 'pov', from: 0, dur, text: clean(lines[0].text.replace(/^pov[:\s-]*/i, ''), 42) });
  } else if (/viralhookcard|viral broadcast|3d glass/i.test(positivePrompt) && !/hook|3d|glass/i.test(avoid) && lines.length && canPlace(0, Math.min(72, frame(lines[0].end)))) {
    const dur = Math.max(48, Math.min(75, frame(lines[0].end)));
    reserve(0, dur, { kind: 'viralHook', from: 0, dur, badge: 'BREAKDOWN', headline: clean(lines[0].text, 44) });
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const text = line.text.trim();
    if (!text) continue;
    const from = frame(line.start);
    const dur = Math.max(48, Math.min(90, frame(line.end - line.start)));
    if (!canPlace(from, dur)) continue;

    if (!used.has('splitVerdict')) {
      const vs = text.match(/\b([a-z0-9 ]{2,20}?)\s+(?:vs\.?|versus|instead of|or swap to)\s+([a-z0-9 ]{2,20})\b/i);
      if (vs) {
        reserve(from, dur, { kind: 'splitVerdict', from, dur, left: ['SKIP', clean(vs[2], 18)], right: ['DO THIS', clean(vs[1], 18)] });
        continue;
      }
    }

    const numMatch = text.match(/\b(\d{1,4}(?:,\d{3})?)\s*(kg|lbs?|%|cal(?:ories)?|reps?|min(?:utes?)?|days?)\b/i);
    if (numMatch && !used.has('odometer')) {
      const val = Number(numMatch[1].replace(/,/g, ''));
      if (Number.isFinite(val) && val > 0) {
        reserve(from, dur, {
          kind: 'odometer',
          from,
          dur,
          value: val,
          suffix: numMatch[2].slice(0, 3),
          label: 'KEY METRIC',
        });
        continue;
      }
    }

    if (!used.has('angle') && /\b(angle|degree|incline|steep)\b/i.test(text)) {
      const deg = text.match(/\b(\d{2})\s*(?:deg|°)/i);
      reserve(from, dur, { kind: 'angle', from, dur, degrees: deg ? Number(deg[1]) : 30, label: 'ANGLE' });
      continue;
    }

    if (!used.has('hud') && i > 0 && /\b(elbows?|lats?|shoulders?|chest|knees?|hips?|depth|control|cue|form|technique)\b/i.test(text)) {
      reserve(from, dur, { kind: 'hud', from, dur, sub: 'KEY CUE', label: clean(text, 34) });
      continue;
    }

    if (!used.has('tierlist') && /\b(tier\s*list|rank|top\s*3|best.*worst)\b/i.test(text)) {
      reserve(from, dur, { kind: 'tierlist', from, dur, title: 'TIER LIST' });
      continue;
    }

    if (!used.has('barchart') && /\b(progress|results|compound|grow|strength|volume)\b/i.test(text)) {
      reserve(from, dur, { kind: 'barchart', from, dur, title: 'PROGRESS OVER TIME' });
      continue;
    }

    if (!used.has('ribbon') && i > 0 && /\b(mistake|myth|stop|wrong|fool|fix|remember)\b/i.test(text)) {
      reserve(from, dur, { kind: 'ribbon', from, dur, tag: 'KEY TAKEAWAY', text: clean(text, 52) });
      continue;
    }
  }

  if (/endcard|all-12-reels|youtube reference|viral broadcast/i.test(positivePrompt) && !/end\s*card|outro|closing/i.test(avoid) && durationFrames > 90) {
    cues.push({ kind: 'endcard', from: durationFrames - 54, dur: 54 });
  }

  return cues;
}
