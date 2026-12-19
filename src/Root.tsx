import React from 'react';
import { AbsoluteFill, Composition, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { z } from 'zod';
import styles from './styles.json';
import { frame, schedule } from './MatchCore';
import { selectAutoEffects } from './AutoEffects';
import {
  AngleGauge,
  CameraViewfinder,
  EndCardBrand,
  FreezeCalloutHUD,
  KineticHighlightBar,
  PovBanner,
  RisingBarChart,
  SplitVerdict,
  StatOdometer,
  TierListCard,
  ViralHookCard,
} from './ViralFx';

const time = { start: z.number().min(0), end: z.number().positive() };
const schema = z.object({
  format: z.enum(['reel', 'short', 'long']).optional(),
  style: z.string(),
  customProfile: z.any().optional(),
  footage: z.array(z.object({ src: z.string(), ...time })),
  lines: z.array(z.object({ ...time, text: z.string() })),
  duration: z.number().min(0).max(600),
  prompt: z.string().optional(),
  autoEffects: z.boolean().optional(),
  captions: z.boolean().optional(),
  brandName: z.string().optional(),
  brandTagline: z.string().optional(),
  headerColor: z.string().optional(),
  captionColor: z.string().optional(),
  captionHighlightColor: z.string().optional(),
  captionColorMode: z.enum(['single', 'highlight', 'multi']).optional(),
  captionShadow: z.enum(['none', 'soft', 'heavy', 'glow']).optional(),
  captionOutline: z.enum(['none', 'thin', 'bold']).optional(),
  captionOutlineColor: z.string().optional(),
  headerPosition: z.enum(['top', 'upper', 'center', 'bottom']).optional(),
  captionPosition: z.enum(['top', 'center', 'lower', 'bottom']).optional(),
  visualColor: z.string().optional(),
  transition: z.enum(['cut', 'zoom', 'fade', 'flash', 'slide', 'whip']).optional(),
  fontStyle: z.enum(['modern', 'impact', 'serif', 'mono']).optional(),
  customEffects: z.array(z.object({ name: z.string(), motion: z.string(), note: z.string().optional() })).optional(),
});

type Props = z.infer<typeof schema>;

const StudioComposition: React.FC<Props> = (p) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const profile = (p.customProfile && p.customProfile.cuts ? p.customProfile : styles.find((x) => x.name === p.style)) || styles[0];
  const plan = schedule(profile, p.footage, durationInFrames);
  const cues = p.autoEffects === false ? [] : selectAutoEffects({ prompt: p.prompt, style: profile.name, lines: p.lines, footage: p.footage, shots: plan.shots, durationFrames: durationInFrames });

  const wide = p.format === 'long';
  const accent = p.visualColor || '#3078FF';
  const headerCol = p.headerColor || '#FFFFFF';
  const captionCol = p.captionColor || '#A7D2F4';
  const highlightCol = p.captionHighlightColor || '#FACC15';
  const colorMode = p.captionColorMode || 'highlight';
  const shadowMode = p.captionShadow || 'soft';
  const outlineMode = p.captionOutline || 'thin';
  const outlineCol = p.captionOutlineColor || '#000000';
  const transition = p.transition || 'cut';
  const fontMap: Record<string, string> = {
    modern: '"Segoe UI", Inter, -apple-system, BlinkMacSystemFont, Arial, sans-serif',
    impact: 'Impact, "Arial Black", "Helvetica Neue", sans-serif',
    serif: 'Georgia, "Times New Roman", serif',
    mono: 'Consolas, "SF Mono", Menlo, monospace',
  };
  const chosenFont = fontMap[p.fontStyle || 'modern'] || fontMap.modern;
  const brandName = p.brandName || 'STUDIO';
  const brandTagline = p.brandTagline || '';
  const customFx = p.customEffects || [];
  const hasFx = (m: string) => customFx.some((e) => e.motion === m);
  const age = (arr: number[]) => f - (arr.filter((x) => x <= f).at(-1) ?? -100);
  const flash = age(plan.flashes);
  const zoomAge = age(plan.zooms);
  const shotStarts = plan.shots.map((s) => s.from).filter((x) => x > 0);
  const cutAge = age(shotStarts);
  const extraZoom = hasFx('punch-zoom') && cutAge >= 0 && cutAge < 10 ? 1 + 0.08 * Math.sin((cutAge / 10) * Math.PI) : 1;
  const punch = (zoomAge >= 0 && zoomAge < 12 ? 1 + 0.06 * Math.sin((zoomAge / 12) * Math.PI) : 1) * extraZoom;
  const transZoom = transition === 'zoom' && cutAge >= 0 && cutAge < 10 ? 1 + 0.1 * (1 - cutAge / 10) : 1;
  const transOpacity = transition === 'fade' && cutAge >= 0 && cutAge < 8 ? 0.25 + 0.75 * (cutAge / 8) : 1;
  const transX =
    transition === 'slide' && cutAge >= 0 && cutAge < 10
      ? Math.round((1 - cutAge / 10) * 160)
      : (transition === 'whip' || hasFx('whip-slide')) && cutAge >= 0 && cutAge < 6
        ? Math.round((1 - cutAge / 6) * 360)
        : 0;
  const transFlash = (transition === 'flash' || hasFx('flash-cut')) && cutAge >= 0 && cutAge < 6 ? 0.55 * (1 - cutAge / 6) : 0;
  const badgeFx = customFx.find((e) => e.motion === 'callout-badge');

  const activeHookCard = cues.some((c) => (c.kind === 'viralHook' || c.kind === 'pov') && f >= c.from && f < c.from + c.dur);
  const line = p.captions === false ? undefined : p.lines.find((x) => frame(x.start) <= f && f < frame(x.end));
  const isHook = line === p.lines[0];
  const hideDuplicateHook = isHook && activeHookCard;
  const headerPos = p.headerPosition || 'top';
  const captionPos = p.captionPosition || 'lower';
  const posStyle = (pos: string, hook: boolean): React.CSSProperties => {
    if (pos === 'top') return { top: wide ? 72 : 185 };
    if (pos === 'upper') return { top: wide ? 170 : 340 };
    if (pos === 'center') return { top: '50%', transform: 'translateY(-50%)' };
    if (pos === 'bottom') return { bottom: wide ? 52 : 190 };
    return hook ? { top: wide ? 90 : 245 } : { bottom: wide ? 86 : 360 };
  };
  const shadowCss =
    shadowMode === 'none'
      ? 'none'
      : shadowMode === 'heavy'
        ? '0 8px 0 rgba(0,0,0,0.85), 0 12px 24px rgba(0,0,0,0.9)'
        : shadowMode === 'glow'
          ? `0 0 18px ${accent}, 0 4px 12px rgba(0,0,0,0.9)`
          : '0 4px 14px #05080e, 0 2px 6px black';
  const strokeCss = outlineMode === 'bold' ? `5px ${outlineCol}` : outlineMode === 'thin' ? `2px ${outlineCol}` : '0px transparent';
  const renderCaptionWords = (txt: string, baseCol: string) => {
    const words = txt.split(/(\s+)/);
    if (colorMode === 'single') return txt;
    const activeIdx = line
      ? Math.min(
          words.filter((w) => w.trim()).length - 1,
          Math.floor(((f - frame(line.start)) / Math.max(1, frame(line.end - line.start))) * Math.max(1, words.filter((w) => w.trim()).length)),
        )
      : -1;
    let wi = -1;
    const palette = [baseCol, highlightCol, accent, headerCol];
    return words.map((tok, i) => {
      if (!tok.trim()) return tok;
      wi += 1;
      const col =
        colorMode === 'multi'
          ? palette[wi % palette.length]
          : wi === activeIdx
            ? highlightCol
            : baseCol;
      return (
        <span key={i} style={{ color: col }}>
          {tok}
        </span>
      );
    });
  };

  return (
    <AbsoluteFill style={{ backgroundColor: '#0a0a0a', color: 'white', overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `scale(${(punch * transZoom).toFixed(4)}) translateX(${transX}px)`, opacity: transOpacity }}>
        {plan.shots.map((x) => (
          <Sequence key={x.from} from={x.from} durationInFrames={x.frames}>
            <OffthreadVideo src={staticFile(x.src)} trimBefore={x.offset} muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </Sequence>
        ))}
      </AbsoluteFill>

      {cues.map((cue, idx) => {
        if (f < cue.from || f >= cue.from + cue.dur) return null;
        const t = f - cue.from;
        switch (cue.kind) {
          case 'viralHook': return <ViralHookCard key={idx} t={t} badge={cue.badge} headline={cue.headline} accent={accent} />;
          case 'splitVerdict': return <SplitVerdict key={idx} t={t} left={cue.left} right={cue.right} accent={accent} />;
          case 'odometer': return <StatOdometer key={idx} t={t} value={cue.value} suffix={cue.suffix} label={cue.label} accent={accent} />;
          case 'hud': return <FreezeCalloutHUD key={idx} t={t} label={cue.label} sub={cue.sub} accent={accent} />;
          case 'ribbon': return <KineticHighlightBar key={idx} t={t} tag={cue.tag} text={cue.text} />;
          case 'viewfinder': return <CameraViewfinder key={idx} t={t} brandName={brandName} />;
          case 'barchart': return <RisingBarChart key={idx} t={t} title={cue.title} accent={accent} />;
          case 'angle': return <AngleGauge key={idx} t={t} degrees={cue.degrees} label={cue.label} accent={accent} />;
          case 'tierlist': return <TierListCard key={idx} t={t} title={cue.title} accent={accent} />;
          case 'pov': return <PovBanner key={idx} t={t} text={cue.text} />;
          case 'endcard': return <EndCardBrand key={idx} t={t} brandName={brandName} tagline={brandTagline} accent={accent} />;
          default: return null;
        }
      })}

      {line && !hideDuplicateHook && (
        <div
          style={{
            position: 'absolute',
            left: wide ? 140 : 80,
            right: wide ? 140 : 80,
            ...posStyle(isHook ? headerPos : captionPos, isHook),
            textAlign: 'center',
            color: isHook ? headerCol : captionCol,
            fontFamily: chosenFont,
            fontWeight: 900,
            fontSize: isHook ? (wide ? 68 : 76) : wide ? 50 : 60,
            lineHeight: 1.08,
            letterSpacing: -1.5,
            textShadow: shadowCss,
            WebkitTextStroke: strokeCss,
            paintOrder: 'stroke fill',
            whiteSpace: 'pre-line',
          }}
        >
          {renderCaptionWords(line.text, isHook ? headerCol : captionCol)}
        </div>
      )}

      {hasFx('vignette-pop') && (
        <AbsoluteFill style={{ pointerEvents: 'none', background: 'radial-gradient(circle, transparent 52%, rgba(0,0,0,0.62) 100%)' }} />
      )}

      {badgeFx && f >= 12 && f < Math.min(durationInFrames, 132) && (
        <div style={{ position: 'absolute', top: wide ? 44 : 118, left: wide ? 56 : 48, background: 'rgba(11,17,28,0.86)', border: `2px solid ${accent}`, borderRadius: 999, padding: '10px 22px', fontFamily: chosenFont, fontWeight: 800, fontSize: wide ? 24 : 28, color: headerCol, letterSpacing: 0.4, boxShadow: '0 8px 24px rgba(0,0,0,0.45)' }}>
          {badgeFx.note || badgeFx.name}
        </div>
      )}

      {(flash < 5 || transFlash > 0) && (
        <AbsoluteFill style={{ background: 'white', opacity: Math.max(flash < 5 ? 0.65 * (1 - flash / 5) : 0, transFlash) }} />
      )}
    </AbsoluteFill>
  );
};

export const RemotionRoot: React.FC = () => (
  <Composition
    id="StudioReel"
    schema={schema}
    component={StudioComposition}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={360}
    defaultProps={{
      format: 'reel',
      style: 'coaching-cue',
      footage: [],
      lines: [{ start: 0, end: 3, text: 'Drop your clips to begin' }],
      duration: 12,
      prompt: '',
      autoEffects: true,
      captions: true,
      brandName: 'MY BRAND',
      brandTagline: '',
      headerColor: '#FFFFFF',
      captionColor: '#A7D2F4',
      visualColor: '#3078FF',
    }}
    calculateMetadata={({ props }) => ({
      width: props.format === 'long' ? 1920 : 1080,
      height: props.format === 'long' ? 1080 : 1920,
      durationInFrames: Math.max(30, frame(props.duration || 12)),
    })}
  />
);
