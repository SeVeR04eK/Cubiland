import { t } from '@lingui/core/macro';

import type { ApiError } from '@/services/api';
import { language } from '@/shared/i18n';

/** What the backend says about a field, which it only knows in English. */
export function fieldMessage(error: ApiError, field: string): string | undefined {
  const message = error.fieldError(field);
  return message && (language === 'en' ? message : t`This is not accepted. Try something else.`);
}
