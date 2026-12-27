import '@fontsource-variable/rubik';
import '@/shared/styles/global.css';

import { loadTexts } from '@/shared/i18n';
import { followInstallOffer } from '@/shared/lib/installApp';

// The browser may make its offer while the texts are loading.
followInstallOffer();

// Many files of the app make texts as soon as they are loaded, so the language has to
// be there before them. index.html loads the app ahead, so that this costs no time.
void loadTexts()
  .then(() => import('@/app/start'))
  .then(({ start }) => start());
