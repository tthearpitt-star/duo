import type { GameType } from '../../shared/config';

const Spark = ({ x, y, s = 6, fill = '#fff', cls = '' }: { x: number; y: number; s?: number; fill?: string; cls?: string }) => (
  <path className={cls} style={{ transformOrigin: `${x}px ${y}px` }} fill={fill} d={`M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s}Z`} />
);

const Cloud = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`} fill="#fff" opacity=".85"><ellipse cx="0" cy="0" rx="16" ry="7" /><circle cx="-6" cy="-5" r="7" /><circle cx="6" cy="-7" r="9" /></g>
);

/** Little illustrated scenes for each game, used on cards and dialogs. */
export function GameArt({ game, className = '' }: { game: GameType; className?: string }) {
  const id = `art-${game}`;
  return (
    <svg viewBox="0 0 160 100" className={className} role="img" aria-label={game} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="0" y2="1">
          {game === 'spell' && <><stop offset="0" stopColor="#f3ecff" /><stop offset="1" stopColor="#d9c8ff" /></>}
          {game === 'kart' && <><stop offset="0" stopColor="#e6f9ef" /><stop offset="1" stopColor="#bfeed8" /></>}
          {game === 'spider' && <><stop offset="0" stopColor="#fff0e4" /><stop offset="1" stopColor="#ffd2c2" /></>}
          {game === 'ztype' && <><stop offset="0" stopColor="#c9d6ff" /><stop offset="1" stopColor="#8f86e0" /></>}
        </linearGradient>
        <radialGradient id={`${id}-ball`} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#fff" /><stop offset=".35" stopColor="#ffc4de" /><stop offset="1" stopColor="#a98bff" /></radialGradient>
      </defs>
      <rect width="160" height="100" fill={`url(#${id}-bg)`} />
      {game === 'spell' && (
        <g>
          <Cloud x={30} y={22} /><Cloud x={132} y={16} k={0.8} />
          <ellipse cx="80" cy="84" rx="30" ry="6" fill="#8f76e0" opacity=".25" />
          <path d="M58 86 Q60 74 80 74 Q100 74 102 86Z" fill="#f2c75c" /><path d="M62 80 Q80 76 98 80" stroke="#fff3c4" strokeWidth="2" fill="none" strokeLinecap="round" />
          <circle cx="80" cy="50" r="27" fill={`url(#${id}-ball)`} />
          <ellipse cx="70" cy="38" rx="8" ry="5" fill="#fff" opacity=".7" transform="rotate(-30 70 38)" />
          <Spark x={80} y={52} s={9} fill="#fff7c2" cls="twinkle" />
          <Spark x={34} y={52} s={7} fill="#fff" cls="twinkle" /><Spark x={128} y={46} s={8} fill="#ffe28a" cls="twinkle" /><Spark x={116} y={78} s={5} fill="#fff" /><Spark x={44} y={78} s={5} fill="#ffd1ec" />
        </g>
      )}
      {game === 'kart' && (
        <g>
          <Cloud x={34} y={20} /><Cloud x={124} y={28} k={0.7} />
          <path d="M0 70 Q40 58 80 66 T160 62 V100 H0Z" fill="#8fd694" />
          <rect y="74" width="160" height="22" fill="#7d7699" /><path d="M0 85 H160" stroke="#fff8f4" strokeWidth="2.5" strokeDasharray="10 9" />
          <ellipse cx="82" cy="90" rx="38" ry="4" fill="#4b3340" opacity=".18" />
          <path d="M42 80 Q40 62 56 60 L66 60 L74 50 Q80 46 90 48 L100 60 Q122 60 122 78 Z" fill="#ff7aa2" />
          <path d="M72 58 L78 50 Q82 48 88 50 L94 58Z" fill="#dff3ff" />
          <circle cx="82" cy="46" r="8" fill="#f8d2bf" /><path d="M74 46 Q82 34 90 46 Q86 40 82 40 Q78 40 74 46Z" fill="#2b1a1d" />
          {[60, 106].map((cx) => <g key={cx}><circle cx={cx} cy="82" r="10" fill="#3a2f4a" /><circle cx={cx} cy="82" r="4.5" fill="#fff8f4" /></g>)}
          <path d="M122 70 H132" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".7" /><path d="M126 76 H138" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".5" />
          <Spark x={24} y={50} s={5} fill="#fff" cls="twinkle" />
        </g>
      )}
      {game === 'spider' && (
        <g>
          <Cloud x={28} y={18} /><Cloud x={132} y={24} k={0.8} />
          <rect y="72" width="160" height="28" fill="#7d7699" /><rect y="68" width="160" height="5" fill="#fff0f5" />
          <path d="M0 87 H160" stroke="#ffd45e" strokeWidth="2.4" strokeDasharray="10 9" />
          <g transform="translate(112 79)"><rect x="-13" y="-8" width="26" height="11" rx="4" fill="#ff7aa2" /><rect x="-5" y="-14" width="11" height="8" rx="3" fill="#dff3ff" /><circle cx="-7" cy="3" r="3.5" fill="#3a2f4a" /><circle cx="7" cy="3" r="3.5" fill="#3a2f4a" /></g>
          <g stroke="#5b3f93" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M64 46 L44 32 L36 44" /><path d="M64 52 L40 54 L32 66" /><path d="M66 58 L46 72 L40 62" /><path d="M70 60 L60 76 L52 68" />
            <path d="M96 46 L116 32 L124 44" /><path d="M96 52 L120 54 L128 66" /><path d="M94 58 L114 72 L120 62" /><path d="M90 60 L100 76 L108 68" />
          </g>
          <ellipse cx="80" cy="56" rx="19" ry="17" fill="#5b3f93" /><circle cx="80" cy="36" r="14" fill="#6d4eab" />
          <circle cx="74" cy="34" r="6" fill="#fff" /><circle cx="86" cy="34" r="6" fill="#fff" /><circle cx="75" cy="35" r="3" fill="#2b1a3d" /><circle cx="87" cy="35" r="3" fill="#2b1a3d" />
          <circle cx="76" cy="33.5" r="1" fill="#fff" /><circle cx="88" cy="33.5" r="1" fill="#fff" />
          <path d="M76 43 Q80 46 84 43" stroke="#ffb3d1" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <ellipse cx="68" cy="41" rx="3" ry="2" fill="#ff9ec2" opacity=".7" /><ellipse cx="92" cy="41" rx="3" ry="2" fill="#ff9ec2" opacity=".7" />
          <Spark x={28} y={36} s={5} fill="#fff" cls="twinkle" /><Spark x={138} y={44} s={6} fill="#fff7c2" cls="twinkle" />
        </g>
      )}
      {game === 'ztype' && (
        <g>
          {[[20, 20], [50, 62], [134, 18], [142, 70], [100, 12], [24, 84]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.6" fill="#fff" className="twinkle" style={{ animationDelay: `${i * 0.3}s` }} />)}
          <circle cx="126" cy="30" r="14" fill="#ffb3d1" /><ellipse cx="126" cy="30" rx="24" ry="5.5" fill="none" stroke="#fff3c4" strokeWidth="2.4" transform="rotate(-20 126 30)" />
          <circle cx="33" cy="72" r="7" fill="#a6f0d2" />
          <g transform="translate(76 52) rotate(32)">
            <path d="M-8 18 Q0 40 8 18Z" fill="#ffb02e" /><path d="M-4 18 Q0 32 4 18Z" fill="#fff3a8" />
            <path d="M-12 14 L-20 26 L-8 20Z" fill="#ff7aa2" /><path d="M12 14 L20 26 L8 20Z" fill="#ff7aa2" />
            <path d="M0 -30 Q16 -12 12 18 L-12 18 Q-16 -12 0 -30Z" fill="#fff" />
            <path d="M0 -30 Q8 -24 11 -14 L-11 -14 Q-8 -24 0 -30Z" fill="#ff7aa2" />
            <circle cx="0" cy="-2" r="6.5" fill="#9fd8ff" stroke="#8f86e0" strokeWidth="2" /><circle cx="-2" cy="-4" r="2" fill="#fff" />
          </g>
          <Spark x={36} y={36} s={6} fill="#fff7c2" cls="twinkle" /><Spark x={110} y={80} s={5} fill="#fff" cls="twinkle" />
        </g>
      )}
    </svg>
  );
}

/** Floating hearts and sparkles for the welcome screen. */
export function Confetti() {
  const bits: [number, number, string, number, number][] = [
    [8, 10, '#ff9ec2', 18, 0], [86, 8, '#c9b3ff', 14, 0.8], [14, 44, '#ffe28a', 12, 1.5], [90, 40, '#9fe6c8', 16, 0.4],
    [6, 76, '#c9b3ff', 12, 1.1], [92, 74, '#ff9ec2', 20, 1.9], [48, 4, '#ffe28a', 12, 0.6],
  ];
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-0 overflow-hidden">
      {bits.map(([x, y, c, s, d], i) => (
        <svg key={i} viewBox="0 0 24 24" width={s} height={s} className={i % 2 ? 'twinkle' : 'bob'} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, animationDelay: `${d}s` }}>
          {i % 3 === 0
            ? <path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.6A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11Z" fill={c} />
            : <path d="M12 1Q12 12 23 12Q12 12 12 23Q12 12 1 12Q12 12 12 1Z" fill={c} />}
        </svg>
      ))}
    </div>
  );
}
