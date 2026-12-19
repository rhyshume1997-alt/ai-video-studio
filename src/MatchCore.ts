export type Profile = {
  id: string;
  name: string;
  label?: string;
  seconds: number;
  average: number;
  cuts: number[];
  zooms: number[];
  flashes: number[];
  whips: number[];
  hook: number[];
};

export type Footage = { src: string; start: number; end: number };
export type Timed = { start: number; end: number };
export type Shot = { from: number; frames: number; src: string; offset: number };

export const frame = (s: number) => Math.round(s * 30);

export function schedule(profile: Profile, footage: Footage[], duration: number) {
  const repeat = (arr: number[]) => {
    const set = new Set<number>();
    const span = Math.max(1, frame(profile.seconds));
    for (let f = 0; f < duration; f += span) {
      for (const t of arr) {
        const n = f + frame(t);
        if (n >= 0 && n < duration) set.add(n);
      }
    }
    return Array.from(set).sort((a, b) => a - b);
  };

  const shots: Shot[] = [];
  const cuts = repeat(profile.cuts);
  const zooms = repeat(profile.zooms);
  const flashes = repeat(profile.flashes);
  const whips = repeat(profile.whips);

  const clips = footage.filter((c) => frame(c.end) > frame(c.start) && c.src);
  if (!clips.length) throw Error('Select at least one valid video clip');

  let cursor = 0;
  while (cursor < duration) {
    const c = clips[shots.length % clips.length];
    const next = cuts.find((n) => n > cursor);
    const clipLen = Math.max(1, frame(c.end) - frame(c.start));
    const end = Math.min(duration, cursor + clipLen, next ?? cursor + Math.max(1, frame(profile.average)));
    shots.push({ from: cursor, frames: end - cursor, src: c.src, offset: frame(c.start) });
    cursor = end;
  }

  const hook = profile.hook.map(frame).filter((x) => x > 0 && x < 90);
  return { shots, zooms, flashes, whips, hook };
}
