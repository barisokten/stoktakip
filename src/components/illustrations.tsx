import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

export function LeafArt({ size = 150 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 160 160">
      <Defs>
        <LinearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#95D5B2" />
          <Stop offset="1" stopColor="#40916C" />
        </LinearGradient>
      </Defs>
      <G transform="rotate(-24 90 80)">
        <Path d="M90 8c40 26 46 92 0 144C44 100 50 34 90 8z" fill="url(#lg)" opacity={0.9} />
        <Path d="M90 8c22 40 18 100 0 144" fill="#2D6A4F" opacity={0.35} />
        <Path
          d="M90 20v130M90 50l-22-16M90 50l22-16M90 78l-28-20M90 78l28-20M90 106l-26-18M90 106l26-18"
          stroke="#D8F3DC"
          strokeWidth={2.2}
          fill="none"
          strokeLinecap="round"
          opacity={0.8}
        />
      </G>
      <Path d="M118 112c18 2 30 12 34 30-16-2-28-12-34-30z" fill="#C9A26B" opacity={0.9} />
    </Svg>
  );
}

export function FlaskArt({ size = 150 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 160 160">
      <Rect x={70} y={14} width={30} height={16} rx={4} fill="#3B2416" />
      <Path d="M74 30h22v22c22 8 34 28 34 50 0 28-20 44-45 44s-45-16-45-44c0-22 12-42 34-50z" fill="#FFE8D2" opacity={0.28} />
      <Path d="M42 104c12-8 28 6 43 0s30-10 43-2c0 26-20 42-43 42s-43-16-43-40z" fill="#F3C089" />
      <Path d="M50 98c10-4 24 4 35 0" stroke="#FFFFFF" strokeWidth={3} fill="none" opacity={0.55} strokeLinecap="round" />
      <Path d="M60 52c-14 8-22 22-22 40" stroke="#FFFFFF" strokeWidth={5} fill="none" opacity={0.35} strokeLinecap="round" />
      <Circle cx={124} cy={40} r={7} fill="#F3C089" opacity={0.8} />
      <Circle cx={138} cy={60} r={4} fill="#F3C089" opacity={0.6} />
    </Svg>
  );
}

export function HeroLeaf({ size = 200 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <G transform="rotate(-30 100 100)">
        <Path d="M100 10c50 30 56 120 0 180C44 130 50 40 100 10z" fill="#40916C" />
        <Path d="M100 10c26 50 22 120 0 180" fill="#081C15" opacity={0.25} />
        <Path
          d="M100 26v160M100 60l-26-20M100 60l26-20M100 96l-32-24M100 96l32-24M100 132l-30-22M100 132l30-22"
          stroke="#B7E4C7"
          strokeWidth={2.4}
          fill="none"
          strokeLinecap="round"
        />
      </G>
    </Svg>
  );
}

export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Rect width={40} height={40} rx={12} fill="#FFFFFF" opacity={0.14} />
      <Path d="M11 29c0-10 6-17 18-18-1 12-8 18-18 18z" fill="#95D5B2" />
      <Path d="M11 29 22 18" stroke="#1B4332" strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}
