/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "false" disables the in-browser mock API. Anything else enables it. */
  readonly VITE_ENABLE_MOCKS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
