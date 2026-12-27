const KEY = 'cubiland-cube-addresses';

/** The Bluetooth addresses of cubes, by the id that the browser gives them on this website. */
type Addresses = Record<string, string>;

function read(): Addresses {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Addresses | null) ?? {};
  } catch {
    return {};
  }
}

function write(addresses: Addresses) {
  try {
    localStorage.setItem(KEY, JSON.stringify(addresses));
  } catch {
    // Then the address is asked for again.
  }
}

export const savedAddress = (deviceId: string): string | null => read()[deviceId] ?? null;

export const saveAddress = (deviceId: string, address: string) =>
  write({ ...read(), [deviceId]: address });

export function forgetAddress(deviceId: string) {
  const { [deviceId]: forgotten, ...others } = read();
  if (forgotten) write(others);
}

/** Such as "CF:30:16:00:7B:4A"; null if it is none. */
export function parseAddress(text: string): string | null {
  const digits = text.replaceAll(/[\s:-]/g, '').toUpperCase();
  return /^[\dA-F]{12}$/.test(digits) ? digits.match(/../g)!.join(':') : null;
}
