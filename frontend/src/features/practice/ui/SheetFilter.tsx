import { Filter, type FilterProps } from '@/shared/ui';

import styles from './SheetFilter.module.css';

/** A filter in the colours of the sheet. Others stand on the mat. */
export function SheetFilter(props: Omit<FilterProps, 'className'>) {
  return <Filter {...props} className={styles.filter} />;
}
