import React from 'react';
import { ViewRoute } from '../../types/skillquest';

export type SectionBackdropKey =
  | 'home'
  | 'assessment'
  | 'recommended-track'
  | 'lesson'
  | 'skill-map'
  | 'portfolio'
  | 'achievements'
  | 'levels-ranks'
  | 'ai-studio';

interface SectionBackdropConfig {
  src: string;
  objectPosition: string;
  ambientOpacity: string;
  bannerOpacity: string;
  accentTint: string;
  scrimClass: string;
}

const SECTION_BACKDROPS: Record<SectionBackdropKey, SectionBackdropConfig> = {
  home: {
    src: '/assets/backgrounds/sections/bg-home.webp',
    objectPosition: 'object-center',
    ambientOpacity: 'opacity-[0.22]',
    bannerOpacity: 'opacity-75 md:opacity-85',
    accentTint: 'from-[#070B18]/92 via-[#080D1E]/72 to-[#0B1022]/25',
    scrimClass:
      'bg-gradient-to-r from-[#070B18]/94 via-[#080E20]/76 to-[#070B18]/30',
  },
  assessment: {
    src: '/assets/backgrounds/sections/bg-assessment.webp',
    objectPosition: 'object-[72%_center] md:object-center',
    ambientOpacity: 'opacity-[0.16]',
    bannerOpacity: 'opacity-65 md:opacity-75',
    accentTint: 'from-[#070B18]/96 via-[#0A1328]/80 to-[#081226]/35',
    scrimClass:
      'bg-gradient-to-r from-[#070B18]/95 via-[#091228]/84 to-[#070B18]/45',
  },
  'recommended-track': {
    src: '/assets/backgrounds/sections/bg-recommended-track.webp',
    objectPosition: 'object-center',
    ambientOpacity: 'opacity-[0.20]',
    bannerOpacity: 'opacity-70 md:opacity-80',
    accentTint: 'from-[#070B18]/96 via-[#09132B]/78 to-[#070B18]/35',
    scrimClass:
      'bg-gradient-to-r from-[#070B18]/95 via-[#091329]/80 to-[#070B18]/45',
  },
  lesson: {
    src: '/assets/backgrounds/sections/bg-lesson.webp',
    objectPosition: 'object-center',
    ambientOpacity: 'opacity-[0.24]',
    bannerOpacity: 'opacity-65 md:opacity-75',
    accentTint: 'from-[#070B18]/92 via-[#0B1228]/72 to-[#070B18]/35',
    scrimClass:
      'bg-gradient-to-r from-[#070B18]/92 via-[#0B1228]/74 to-[#070B18]/40',
  },
  'skill-map': {
    src: '/assets/backgrounds/sections/bg-skill-map.webp',
    objectPosition: 'object-center',
    ambientOpacity: 'opacity-[0.22]',
    bannerOpacity: 'opacity-55 md:opacity-65',
    accentTint: 'from-[#070B18]/92 via-[#09122A]/68 to-[#070B18]/92',
    scrimClass:
      'bg-gradient-to-b from-[#070B18]/78 via-[#081024]/52 to-[#070B18]/92',
  },
  portfolio: {
    src: '/assets/backgrounds/sections/bg-portfolio.webp',
    objectPosition: 'object-center',
    ambientOpacity: 'opacity-[0.24]',
    bannerOpacity: 'opacity-75 md:opacity-85',
    accentTint: 'from-[#070B18]/92 via-[#0A1328]/72 to-[#070B18]/35',
    scrimClass:
      'bg-gradient-to-r from-[#070B18]/92 via-[#0B1228]/74 to-[#070B18]/35',
  },
  achievements: {
    src: '/assets/backgrounds/sections/bg-achievements.webp',
    objectPosition: 'object-center',
    ambientOpacity: 'opacity-[0.22]',
    bannerOpacity: 'opacity-72 md:opacity-82',
    accentTint: 'from-[#070B18]/92 via-[#0E1328]/70 to-[#070B18]/32',
    scrimClass:
      'bg-gradient-to-r from-[#070B18]/94 via-[#0D1328]/74 to-[#070B18]/35',
  },
  'levels-ranks': {
    src: '/assets/backgrounds/sections/bg-levels-ranks.webp',
    objectPosition: 'object-center',
    ambientOpacity: 'opacity-[0.22]',
    bannerOpacity: 'opacity-72 md:opacity-82',
    accentTint: 'from-[#070B18]/92 via-[#0B1126]/74 to-[#070B18]/35',
    scrimClass:
      'bg-gradient-to-r from-[#070B18]/92 via-[#0A1024]/74 to-[#070B18]/38',
  },
  'ai-studio': {
    src: '/assets/backgrounds/sections/bg-ai-studio.webp',
    objectPosition: 'object-[75%_30%] md:object-right',
    ambientOpacity: 'opacity-[0.16]',
    bannerOpacity: 'opacity-65 md:opacity-75',
    accentTint: 'from-[#070B18]/96 via-[#09142B]/80 to-[#070B18]/35',
    scrimClass:
      'bg-gradient-to-r from-[#070B18]/96 via-[#09142B]/84 to-[#070B18]/42',
  },
};

export function mapViewToSectionBackdrop(view: ViewRoute): SectionBackdropKey | null {
  switch (view) {
    case 'dashboard':
    case 'wallet':
      return 'home';
    case 'assessment':
      return 'assessment';
    case 'sub-skill':
    case 'course-detail':
      return 'lesson';
    case 'skill-map':
    case 'admin-curriculum':
      return 'skill-map';
    case 'portfolio':
      return 'portfolio';
    case 'achievements':
      return 'achievements';
    case 'levels':
      return 'levels-ranks';
    case 'ai-studio':
      return 'ai-studio';
    case 'explore':
    case 'my-learning':
    case 'quests':
    case 'quest-detail':
    case 'profile':
      return 'skill-map';
    default:
      return null;
  }
}

interface SectionBackdropProps {
  section: SectionBackdropKey;
  variant?: 'ambient' | 'banner';
  className?: string;
}

/**
 * Integrates SkillQuest's custom landscape & atmospheric artworks as pure backdrop layers.
 * Preserves original aspect ratios, handles mobile/desktop focal points, and enforces >=4.5:1 contrast scrims.
 */
export function SectionBackdrop({
  section,
  variant = 'banner',
  className = '',
}: SectionBackdropProps) {
  const cfg = SECTION_BACKDROPS[section];

  if (variant === 'ambient') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-0 overflow-hidden select-none ${className}`}
      >
        <img
          src={cfg.src}
          alt=""
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover ${cfg.objectPosition} ${cfg.ambientOpacity} transition-opacity duration-500`}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#070B18]/70 via-[#070B18]/82 to-[#070B18]/96" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,transparent_25%,#070B18_92%)]" />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      <img
        src={cfg.src}
        alt=""
        referrerPolicy="no-referrer"
        className={`w-full h-full object-cover ${cfg.objectPosition} ${cfg.bannerOpacity}`}
      />
      <div className={`absolute inset-0 ${cfg.scrimClass}`} />
      <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#080D1F] to-transparent" />
    </div>
  );
}
