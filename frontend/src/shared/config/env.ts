const DEFAULT_API_BASE_URL = '/api/v1';

// Normalizes the configured base URL so callers can always append paths that
// start with "/".
export function resolveApiBaseUrl(value: string | undefined): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    return DEFAULT_API_BASE_URL;
  }
  return trimmed.replace(/\/+$/, '');
}

export const env = {
  apiBaseUrl: resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL),
  // Whoever runs this copy of Cubiland, for the page about privacy.
  operatorName: import.meta.env.VITE_OPERATOR_NAME || 'The people behind Cubiland',
  contactEmail: import.meta.env.VITE_CONTACT_EMAIL || 'hello@cubiland.example',
} as const;
