/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Địa chỉ API của backend, ví dụ http://localhost:5050/api */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
