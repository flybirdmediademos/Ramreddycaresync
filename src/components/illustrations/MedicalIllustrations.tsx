import {
  Stethoscope,
  HeartPulse,
  Sparkles,
  Bone,
  Brain,
  Baby,
  Flower2,
  Ear,
  Eye,
  Smile,
  Activity,
  Droplets,
  Wind,
  HeartHandshake,
  Flame,
  ShieldPlus,
  Accessibility,
} from 'lucide-react';

export function CareSyncLogo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dim = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';
  return (
    <div className="inline-flex items-center gap-2.5">
      <div
        className={`${dim} rounded-2xl bg-gradient-to-br from-[#2E2A4A] via-[#7C3AED] to-[#6D28D9] flex items-center justify-center shadow-md shadow-[#7C3AED]/20 relative overflow-hidden`}
      >
        <svg viewBox="0 0 36 36" className="h-6 w-6">
          <path
            d="M15 7h6v8h8v6h-8v8h-6v-8H7v-6h8V7z"
            fill="#FFFFFF"
            opacity="0.95"
          />
          <path
            d="M6 19h5l2.5-5 3.5 9 3-6 2 2h8"
            fill="none"
            stroke="#4ADE80"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <div className="leading-tight">
        <div className="text-base font-extrabold tracking-tight text-[#1F1738]">
          RamReddy <span className="text-[#7C3AED]">Caresync</span>
        </div>
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B6085]">
          Reddy Hospital Mgmt
        </div>
      </div>
    </div>
  );
}

export function SpecializationIcon({
  iconKey,
  accentColor = '#7C3AED',
  className = 'h-6 w-6',
}: {
  iconKey: string;
  accentColor?: string;
  className?: string;
}) {
  const props = { className, style: { color: accentColor }, strokeWidth: 2 };
  switch (iconKey) {
    case 'heart':
      return <HeartPulse {...props} />;
    case 'sparkles':
      return <Sparkles {...props} />;
    case 'bone':
      return <Bone {...props} />;
    case 'brain':
      return <Brain {...props} />;
    case 'baby':
      return <Baby {...props} />;
    case 'flower':
      return <Flower2 {...props} />;
    case 'ear':
      return <Ear {...props} />;
    case 'eye':
      return <Eye {...props} />;
    case 'smile':
      return <Smile {...props} />;
    case 'activity':
      return <Activity {...props} />;
    case 'droplets':
      return <Droplets {...props} />;
    case 'wind':
      return <Wind {...props} />;
    case 'heart-handshake':
      return <HeartHandshake {...props} />;
    case 'flame':
      return <Flame {...props} />;
    case 'shield-plus':
      return <ShieldPlus {...props} />;
    case 'accessibility':
      return <Accessibility {...props} />;
    case 'stethoscope':
    default:
      return <Stethoscope {...props} />;
  }
}
