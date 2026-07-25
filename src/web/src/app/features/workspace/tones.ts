import type { TaskItemStatus } from '../../api/models/task-item-status';
import type { TaskPriority } from '../../api/models/task-priority';
import type { BadgeTone } from '../../shared/ui/badge';

export const PRIORITY_TONE: Record<TaskPriority, BadgeTone> = {
  Low: 'neutral',
  Medium: 'info',
  High: 'warn',
  Critical: 'danger',
};

export const STATUS_TONE: Record<TaskItemStatus, BadgeTone> = {
  'To Do': 'neutral',
  'In Progress': 'info',
  'In Review': 'warn',
  Done: 'ok',
};
