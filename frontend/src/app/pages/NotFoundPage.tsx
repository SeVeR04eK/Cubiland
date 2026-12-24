import { ButtonLink, LostCornerCube } from '@/shared/ui';

import { MatPage } from './MatPage';
import styles from './MatPage.module.css';

export function NotFoundPage() {
  return (
    <MatPage
      title="This piece does not belong here"
      text="The page you are looking for does not exist, or it has moved."
      actions={
        <>
          <ButtonLink to="/">Go to the overview</ButtonLink>
          <ButtonLink to="/timer" kind="secondary">
            Open the timer
          </ButtonLink>
        </>
      }
      picture={<LostCornerCube className={styles.lostCorner} />}
    />
  );
}
