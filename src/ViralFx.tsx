import React from 'react';
import { AbsoluteFill, Easing, interpolate, spring } from 'remotion';

const FPS = 30;
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const snappy = (t: number) => spring({ frame: t, fps: FPS, config: { damping: 14, stiffness: 210, mass: 0.7 } });
const smooth = (t: number) => spring({ frame: t, fps: FPS, config: { damping: 18, stiffness: 120, mass: 0.9 } });

const GLASS: React.CSSProperties = {
  background: 'linear-gradient(145deg, rgba(14,22,40,0.88), rgba(7,11,22,0.92))',
  border: '1.5px solid rgba(167,210,244,0.34)',
  boxShadow: '0 24px 60px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.16)',
  backdropFilter: 'blur(18px)',
};

const FONT = '"Segoe UI", Inter, Arial, sans-serif';

export const ViralHookCard: React.FC<{ t: number; badge?: string; headline: string; accent: string }> = ({
  t,
  badge = 'BREAKDOWN',
  headline,
  accent,
}) => {
  const s = snappy(t);
  const rotX = interpolate(s, [0, 1], [34, 0], clamp);
  const y = interpolate(s, [0, 1], [-55, 0], clamp);
  const scale = interpolate(s, [0, 1], [0.86, 1], clamp);
  const lineW = interpolate(t, [6, 20], [0, 100], { ...clamp, easing: Easing.out(Easing.cubic) });

  return (
    <div style={{ position: 'absolute', left: 72, right: 72, top: 195, perspective: 1100, opacity: interpolate(t, [0, 5], [0, 1], clamp) }}>
      <div style={{ ...GLASS, borderRadius: 28, padding: '26px 34px 30px', transform: `translateY(${y}px) rotateX(${rotX}deg) scale(${scale})` }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, padding: '6px 16px', borderRadius: 999, background: `${accent}33`, border: `1px solid ${accent}88`, color: '#E2EEFF', fontFamily: FONT, fontWeight: 800, fontSize: 22, letterSpacing: 2.2, marginBottom: 14 }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: accent, boxShadow: `0 0 12px ${accent}` }} />
          {badge}
        </div>
        <div style={{ color: '#FFFFFF', fontFamily: FONT, fontWeight: 900, fontSize: 54, lineHeight: 1.08, letterSpacing: -1.4, textTransform: 'uppercase', textShadow: '0 4px 18px rgba(0,0,0,0.55)' }}>
          {headline}
        </div>
        <div style={{ marginTop: 18, height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
          <div style={{ width: `${lineW}%`, height: '100%', background: `linear-gradient(90deg, ${accent}, #A7D2F4, #C8A45D)` }} />
        </div>
      </div>
    </div>
  );
};

export const SplitVerdict: React.FC<{ t: number; left: [string, string]; right: [string, string]; accent: string }> = ({
  t,
  left,
  right,
  accent,
}) => {
  const s1 = snappy(t);
  const s2 = snappy(Math.max(0, t - 6));
  const lx = interpolate(s1, [0, 1], [-180, 0], clamp);
  const rx = interpolate(s2, [0, 1], [180, 0], clamp);
  const vsScale = snappy(Math.max(0, t - 10));

  const cardStyle = (col: string): React.CSSProperties => ({
    ...GLASS,
    flex: 1,
    borderRadius: 26,
    padding: '26px 24px',
    borderColor: col,
  });

  return (
    <div style={{ position: 'absolute', left: 60, right: 60, top: 560, display: 'flex', alignItems: 'stretch', gap: 22, opacity: interpolate(t, [0, 5], [0, 1], clamp) }}>
      <div style={{ ...cardStyle('#EF4444'), transform: `translateX(${lx}px)` }}>
        <div style={{ display: 'inline-block', padding: '5px 14px', borderRadius: 999, background: 'rgba(239,68,68,0.22)', color: '#FCA5A5', fontFamily: FONT, fontWeight: 900, fontSize: 22, letterSpacing: 1.5, marginBottom: 12 }}>
          ✕ {left[0]}
        </div>
        <div style={{ color: '#FFFFFF', fontFamily: FONT, fontWeight: 900, fontSize: 38, lineHeight: 1.12, textTransform: 'uppercase' }}>{left[1]}</div>
      </div>
      <div style={{ alignSelf: 'center', width: 78, height: 78, borderRadius: '50%', background: accent, border: '3px solid #FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', fontFamily: FONT, fontWeight: 900, fontSize: 30, transform: `scale(${vsScale})`, flexShrink: 0 }}>
        VS
      </div>
      <div style={{ ...cardStyle('#22C55E'), transform: `translateX(${rx}px)` }}>
        <div style={{ display: 'inline-block', padding: '5px 14px', borderRadius: 999, background: 'rgba(34,197,94,0.22)', color: '#86EFAC', fontFamily: FONT, fontWeight: 900, fontSize: 22, letterSpacing: 1.5, marginBottom: 12 }}>
          ✓ {right[0]}
        </div>
        <div style={{ color: '#FFFFFF', fontFamily: FONT, fontWeight: 900, fontSize: 38, lineHeight: 1.12, textTransform: 'uppercase' }}>{right[1]}</div>
      </div>
    </div>
  );
};

export const StatOdometer: React.FC<{ t: number; value: number; suffix: string; label: string; accent: string }> = ({
  t,
  value,
  suffix,
  label,
  accent,
}) => {
  const s = smooth(t);
  const shown = Math.round(interpolate(t, [0, 22], [0, value], { ...clamp, easing: Easing.out(Easing.exp) }));
  const r = 104;
  const circ = 2 * Math.PI * r;
  const dash = circ * (1 - interpolate(t, [0, 24], [0, 0.82], { ...clamp, easing: Easing.out(Easing.cubic) }));

  return (
    <div style={{ position: 'absolute', right: 68, top: 430, width: 260, height: 260, transform: `scale(${interpolate(s, [0, 1], [0.7, 1], clamp)})`, opacity: interpolate(t, [0, 6], [0, 1], clamp) }}>
      <div style={{ ...GLASS, width: 260, height: 260, borderRadius: '50%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
        <svg width={260} height={260} style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}>
          <circle cx={130} cy={130} r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={12} />
          <circle cx={130} cy={130} r={r} fill="none" stroke={accent} strokeWidth={12} strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={dash} />
        </svg>
        <div style={{ color: '#FFFFFF', fontFamily: FONT, fontWeight: 900, fontSize: shown >= 1000 ? 50 : 66, lineHeight: 1 }}>
          {shown.toLocaleString('en-GB')}
          <span style={{ fontSize: 30, color: '#A7D2F4', marginLeft: 3 }}>{suffix}</span>
        </div>
        <div style={{ marginTop: 8, color: '#C8A45D', fontFamily: FONT, fontWeight: 800, fontSize: 20, letterSpacing: 2, textTransform: 'uppercase' }}>{label}</div>
      </div>
    </div>
  );
};

export const FreezeCalloutHUD: React.FC<{ t: number; label: string; sub?: string; accent: string }> = ({
  t,
  label,
  sub = 'KEY CUE',
  accent,
}) => {
  const s = snappy(t);
  const pulse = 1 + 0.08 * Math.sin(t * 0.35);
  const lineProg = interpolate(t, [4, 16], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', opacity: interpolate(t, [0, 5], [0, 1], clamp) }}>
      <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0 }}>
        <g transform={`translate(540, 880) scale(${s * pulse})`}>
          <circle r={68} fill={`${accent}22`} stroke={accent} strokeWidth={4} strokeDasharray="14 10" />
          <circle r={34} fill="none" stroke="#A7D2F4" strokeWidth={3} />
          <circle r={8} fill="#FFFFFF" />
        </g>
        <path d="M 588 832 L 690 710 L 960 710" fill="none" stroke="#A7D2F4" strokeWidth={5} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - lineProg} />
      </svg>
      <div style={{ ...GLASS, position: 'absolute', left: 110, right: 110, top: 560, borderRadius: 22, padding: '20px 28px', borderLeft: `8px solid ${accent}`, transform: `translateY(${interpolate(s, [0, 1], [24, 0], clamp)}px)` }}>
        <div style={{ color: '#C8A45D', fontFamily: FONT, fontWeight: 800, fontSize: 20, letterSpacing: 2.2, marginBottom: 6 }}>◎ {sub}</div>
        <div style={{ color: '#FFFFFF', fontFamily: FONT, fontWeight: 900, fontSize: 40, lineHeight: 1.1, textTransform: 'uppercase' }}>{label}</div>
      </div>
    </AbsoluteFill>
  );
};

export const KineticHighlightBar: React.FC<{ t: number; tag: string; text: string }> = ({ t, tag, text }) => {
  const s = snappy(t);
  const y = interpolate(s, [0, 1], [90, 0], clamp);
  return (
    <div style={{ position: 'absolute', left: 72, right: 72, top: 470, transform: `translateY(${y}px)`, opacity: interpolate(t, [0, 5], [0, 1], clamp) }}>
      <div style={{ ...GLASS, borderRadius: 22, padding: '22px 28px', borderLeft: '8px solid #C8A45D' }}>
        <div style={{ color: '#C8A45D', fontFamily: FONT, fontWeight: 900, fontSize: 22, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 6 }}>{tag}</div>
        <div style={{ color: '#FFFFFF', fontFamily: FONT, fontWeight: 800, fontSize: 38, lineHeight: 1.16 }}>{text}</div>
      </div>
    </div>
  );
};

export const CameraViewfinder: React.FC<{ t: number; brandName: string }> = ({ t, brandName }) => {
  const blink = Math.floor(t / 15) % 2 === 0 ? 1 : 0.25;
  const op = interpolate(t, [0, 8], [0, 0.92], clamp);
  const sec = Math.floor(t / 30);
  const tc = `00:00:${String(sec).padStart(2, '0')}:${String(t % 30).padStart(2, '0')}`;
  const corner = (top: boolean, left: boolean): React.CSSProperties => ({
    position: 'absolute',
    width: 44,
    height: 44,
    [top ? 'top' : 'bottom']: 70,
    [left ? 'left' : 'right']: 48,
    borderTop: top ? '4px solid rgba(255,255,255,0.75)' : undefined,
    borderBottom: !top ? '4px solid rgba(255,255,255,0.75)' : undefined,
    borderLeft: left ? '4px solid rgba(255,255,255,0.75)' : undefined,
    borderRight: !left ? '4px solid rgba(255,255,255,0.75)' : undefined,
  });
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', opacity: op }}>
      <div style={corner(true, true)} />
      <div style={corner(true, false)} />
      <div style={corner(false, true)} />
      <div style={corner(false, false)} />
      <div style={{ position: 'absolute', top: 84, left: 108, display: 'flex', alignItems: 'center', gap: 10, fontFamily: 'Consolas, monospace', fontWeight: 700, fontSize: 22, color: '#FFFFFF' }}>
        <span style={{ width: 14, height: 14, borderRadius: '50%', background: '#EF4444', opacity: blink }} />
        REC · {tc}
      </div>
      <div style={{ position: 'absolute', top: 84, right: 108, fontFamily: 'Consolas, monospace', fontWeight: 700, fontSize: 20, color: '#A7D2F4' }}>
        4K · 30FPS · {brandName.toUpperCase()}
      </div>
    </AbsoluteFill>
  );
};

export const RisingBarChart: React.FC<{ t: number; title?: string; accent: string }> = ({ t, title = 'PROGRESS OVER TIME', accent }) => {
  const s = snappy(t);
  const bars: [string, number][] = [['WK 1', 28], ['WK 4', 54], ['WK 8', 78], ['WK 12', 98]];
  return (
    <div style={{ ...GLASS, position: 'absolute', left: 110, right: 110, top: 520, borderRadius: 26, padding: '26px 32px', transform: `scale(${interpolate(s, [0, 1], [0.85, 1], clamp)})`, opacity: interpolate(t, [0, 6], [0, 1], clamp) }}>
      <div style={{ color: '#A7D2F4', fontFamily: FONT, fontWeight: 900, fontSize: 24, letterSpacing: 2, marginBottom: 20 }}>{title}</div>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 18, height: 220 }}>
        {bars.map(([lbl, pct], idx) => {
          const h = interpolate(t - idx * 4, [0, 18], [0, pct], { ...clamp, easing: Easing.out(Easing.cubic) });
          const hi = idx === bars.length - 1;
          return (
            <div key={lbl} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
              <div style={{ width: '100%', height: `${h}%`, borderRadius: '12px 12px 4px 4px', background: hi ? `linear-gradient(180deg, #C8A45D, ${accent})` : accent }} />
              <div style={{ marginTop: 10, color: '#FFFFFF', fontFamily: FONT, fontWeight: 800, fontSize: 20 }}>{lbl}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const AngleGauge: React.FC<{ t: number; degrees: number; label?: string; accent: string }> = ({ t, degrees, label = 'ANGLE', accent }) => {
  const s = snappy(t);
  const shown = Math.round(interpolate(t, [0, 18], [0, degrees], { ...clamp, easing: Easing.out(Easing.cubic) }));
  return (
    <div style={{ ...GLASS, position: 'absolute', right: 68, top: 460, width: 260, borderRadius: 24, padding: '22px 20px', textAlign: 'center', transform: `scale(${interpolate(s, [0, 1], [0.8, 1], clamp)})`, opacity: interpolate(t, [0, 5], [0, 1], clamp) }}>
      <svg width={200} height={110} viewBox="0 0 200 110" style={{ display: 'block', margin: '0 auto' }}>
        <path d="M 20 96 A 80 80 0 0 1 180 96" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={12} strokeLinecap="round" />
        <path d="M 20 96 A 80 80 0 0 1 180 96" fill="none" stroke={accent} strokeWidth={12} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - Math.min(1, shown / 90)} />
      </svg>
      <div style={{ color: '#FFFFFF', fontFamily: FONT, fontWeight: 900, fontSize: 54, lineHeight: 1, marginTop: -22 }}>{shown}°</div>
      <div style={{ color: '#C8A45D', fontFamily: FONT, fontWeight: 800, fontSize: 18, letterSpacing: 1.8, marginTop: 6 }}>{label}</div>
    </div>
  );
};

export const TierListCard: React.FC<{ t: number; title?: string; accent: string }> = ({ t, title = 'TIER LIST', accent }) => {
  const s = snappy(t);
  const items: [string, string, string][] = [
    ['S', '#22C55E', 'HIGH IMPACT · REPEAT DAILY'],
    ['A', accent, 'SMART ADJUSTMENT'],
    ['C', '#EF4444', 'WASTED EFFORT'],
  ];
  return (
    <div style={{ ...GLASS, position: 'absolute', left: 78, right: 78, top: 520, borderRadius: 24, padding: '22px 24px', transform: `translateY(${interpolate(s, [0, 1], [60, 0], clamp)}px)`, opacity: interpolate(t, [0, 6], [0, 1], clamp) }}>
      <div style={{ color: '#A7D2F4', fontFamily: FONT, fontWeight: 900, fontSize: 22, letterSpacing: 2, marginBottom: 14 }}>{title}</div>
      {items.map(([tier, col, txt], i) => {
        const rs = snappy(Math.max(0, t - i * 5));
        return (
          <div key={tier + i} style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 10, transform: `translateX(${interpolate(rs, [0, 1], [-50, 0], clamp)}px)`, opacity: rs }}>
            <div style={{ width: 58, height: 54, borderRadius: 12, background: col, color: '#080C16', fontFamily: FONT, fontWeight: 900, fontSize: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{tier}</div>
            <div style={{ color: '#FFFFFF', fontFamily: FONT, fontWeight: 800, fontSize: 26, lineHeight: 1.15 }}>{txt}</div>
          </div>
        );
      })}
    </div>
  );
};

export const PovBanner: React.FC<{ t: number; text: string }> = ({ t, text }) => {
  const s = snappy(t);
  return (
    <div style={{ ...GLASS, position: 'absolute', left: 88, right: 88, top: 185, borderRadius: 20, padding: '16px 26px', textAlign: 'center', transform: `scale(${interpolate(s, [0, 1], [0.88, 1], clamp)})`, opacity: interpolate(t, [0, 5], [0, 1], clamp) }}>
      <span style={{ color: '#A7D2F4', fontFamily: FONT, fontWeight: 900, fontSize: 30, marginRight: 10 }}>POV:</span>
      <span style={{ color: '#FFFFFF', fontFamily: FONT, fontWeight: 800, fontSize: 30 }}>{text}</span>
    </div>
  );
};

export const EndCardBrand: React.FC<{ t: number; brandName: string; tagline: string; accent: string }> = ({
  t,
  brandName,
  tagline,
  accent,
}) => {
  const s = snappy(t);
  return (
    <div style={{ ...GLASS, position: 'absolute', left: 160, right: 160, bottom: 320, borderRadius: 24, padding: '22px 28px', textAlign: 'center', transform: `translateY(${interpolate(s, [0, 1], [50, 0], clamp)}px)`, opacity: interpolate(t, [0, 6], [0, 1], clamp) }}>
      <div style={{ color: '#FFFFFF', fontFamily: FONT, fontWeight: 900, fontSize: 52, letterSpacing: -1 }}>
        {brandName}<span style={{ color: accent }}>.</span>
      </div>
      {tagline && (
        <div style={{ color: '#A7D2F4', fontFamily: FONT, fontWeight: 700, fontSize: 22, letterSpacing: 1.4, marginTop: 4 }}>
          {tagline.toUpperCase()}
        </div>
      )}
    </div>
  );
};
