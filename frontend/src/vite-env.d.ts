interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_OPERATOR_NAME?: string;
  readonly VITE_CONTACT_EMAIL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** The texts of a language, which the build makes from its file. */
declare module '*.po' {
  export const messages: import('@lingui/core').Messages;
}
