import nextVitals from "eslint-config-next/core-web-vitals";

const config = [
  ...nextVitals,
  {
    // Aturan baru React Compiler (eslint-config-next 16): saran performa untuk
    // kode yang sudah berjalan, dijadikan peringatan agar bisa dirapikan bertahap.
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/error-boundaries": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/static-components": "warn",
    },
  },
  { ignores: [".next/**", "node_modules/**", "supabase/**", "public/**"] },
];

export default config;
