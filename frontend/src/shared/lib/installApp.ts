import { create } from 'zustand';

/** What Chrome and its relatives give a page that can be installed. */
interface InstallOffer extends Event {
  /** Asks the user. It works once. */
  prompt: () => Promise<unknown>;
}

const useInstallOffer = create<{ offer: InstallOffer | null }>()(() => ({ offer: null }));

/**
 * Keeps the offer of the browser for the menu, instead of letting it cover the
 * page. It can come before the app is loaded, so this starts first.
 */
export function followInstallOffer(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    useInstallOffer.setState({ offer: event as InstallOffer });
  });
  window.addEventListener('appinstalled', () => useInstallOffer.setState({ offer: null }));
}

/** Only browsers on iPhones and iPads know this. It is true in an installed app. */
const isIosPage = () => (navigator as Navigator & { standalone?: boolean }).standalone === false;

/**
 * How this browser installs the app: `ask` opens its question. On an iPhone only
 * the user can do it. `null` where it cannot, or is done.
 */
export function useInstall(): { ask: () => void } | 'byHand' | null {
  const offer = useInstallOffer((state) => state.offer);
  if (offer) {
    return {
      ask: () => {
        useInstallOffer.setState({ offer: null });
        void offer.prompt();
      },
    };
  }
  return isIosPage() ? 'byHand' : null;
}
