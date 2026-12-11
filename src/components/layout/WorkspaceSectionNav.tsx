import React from 'react';
import { Award, Briefcase, Compass, Crown, GraduationCap, Radar, ShieldCheck, Sparkles, User } from '@/src/components/ui/lucideIcons';
import { useSkillQuest } from '../../context/SkillQuestContext';
import { getUiCopy } from '../../lib/i18n';
import { usePiUser } from '../../pi/PiAuth';
import { isCurriculumAdminHandle } from '../../services/curriculumService';
import type { ViewRoute } from '../../types/skillquest';

export function WorkspaceSectionNav({ group }: { group: 'learn' | 'progress' }) {
  const { currentView, navigate, preferredLanguage } = useSkillQuest();
  const { user: piUser } = usePiUser();
  const isAdmin = isCurriculumAdminHandle(piUser?.username);
  const copy = getUiCopy(preferredLanguage);

  const items: {
    id: ViewRoute;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }[] =
    group === 'learn'
      ? [
          { id: 'explore', label: copy.nav.exploreSkills, Icon: Compass },
          { id: 'my-learning', label: copy.nav.myLearning, Icon: GraduationCap },
          { id: 'skill-map', label: copy.nav.skillMap, Icon: Radar },
          { id: 'assessment', label: copy.nav.assessment, Icon: Sparkles },
          ...(isAdmin
            ? [{ id: 'admin-curriculum' as ViewRoute, label: copy.views['admin-curriculum'], Icon: ShieldCheck }]
            : []),
        ]
      : [
          { id: 'portfolio', label: copy.nav.portfolio, Icon: Briefcase },
          { id: 'achievements', label: copy.nav.achievements, Icon: Award },
          { id: 'levels', label: copy.nav.levels, Icon: Crown },
          { id: 'profile', label: copy.nav.profile, Icon: User },
        ];

  return (
    <div className="max-w-full overflow-x-auto pb-1">
      <div
        role="navigation"
        aria-label={group === 'learn' ? copy.nav.learningTools : copy.nav.progressIdentity}
        className="inline-flex items-center gap-1.5 p-1 rounded-2xl sq-tab-group"
      >
        {items.map(({ id, label, Icon }) => {
          const active = currentView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigate(id)}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'sq-btn-primary text-white shadow-[0_4px_14px_-4px_rgba(139,92,246,0.65)]'
                  : 'text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-white/5'
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 shrink-0 ${
                  active ? 'text-[#B6F36A]' : 'text-[#38BDF8]'
                }`}
              />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
