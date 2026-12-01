import type { Difficulty } from '@/types';
import { DIFFICULTY_STYLES } from '@/lib/constants';
import { Badge } from './Badge';

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  return <Badge className={DIFFICULTY_STYLES[difficulty]}>{difficulty}</Badge>;
}
