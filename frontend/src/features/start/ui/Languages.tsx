import { Globe } from 'lucide-react';

import { changeLanguage, language, LANGUAGE_CODES, languageOf } from '@/shared/i18n';
import { LinkButton } from '@/shared/ui';

import styles from './Languages.module.css';

/** The language of the page, and the others that visitors can choose. */
export function Languages() {
  return (
    <p className={styles.languages}>
      <Globe aria-hidden="true" size={18} />
      {LANGUAGE_CODES.map((code) => {
        const { name } = languageOf(code);
        if (code === language) return <span key={code}>{name}</span>;
        return (
          <LinkButton key={code} lang={code} onClick={() => changeLanguage(code)}>
            {name}
          </LinkButton>
        );
      })}
    </p>
  );
}
