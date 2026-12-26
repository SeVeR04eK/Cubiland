import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

export type AchievementId =
  | 'FIRST_SOLVE'
  | 'OFF_THE_GROUND'
  | 'SUB_60'
  | 'CENTURY'
  | 'SHARP_EYE'
  | 'SUB_30'
  | 'PLL_COMPLETE'
  | 'FIVE_HUNDRED'
  | 'BEGINNER_GRADUATE'
  | 'SUB_20'
  | 'OLL_COMPLETE'
  | 'THOUSAND'
  | 'SUB_15'
  | 'SUB_10';

/** An achievement of someone else. */
export interface EarnedPattern {
  achievement: AchievementId;
  earned_at: string;
}

export interface Achievement {
  achievement: AchievementId;
  stars: number;
  /** Null while the user does not have it. */
  earned_at: string | null;
  unit: 'SOLVES' | 'MILLISECONDS' | 'LESSONS' | 'ANSWERS' | 'CASES';
  /** Null for MILLISECONDS without any solve that has a time. */
  current: number | null;
  /** To be reached, or for MILLISECONDS to be beaten. */
  target: number;
}

export interface Level {
  level: number;
  starts_at: number;
  stars_per_sticker: number;
}

export interface Achievements {
  stars: number;
  level: number;
  levels: Level[];
  /** The easiest first. */
  items: Achievement[];
}

/** Loaded again wherever it is shown, because every solve and lesson can change it. */
export const achievementsQuery = () =>
  queryOptions({
    queryKey: ['progression', 'achievements'],
    queryFn: ({ signal }) => apiRequest<Achievements>('/progression/achievements', { signal }),
    staleTime: 0,
  });
