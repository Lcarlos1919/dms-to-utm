import nextCoreWebVitals from "eslint-config-next/core-web-vitals"
import nextTypescript from "eslint-config-next/typescript"

const config = [
  { ignores: [".next/**", "node_modules/**", ".test-build/**", "next-env.d.ts", "components/BorderGlow.jsx"] },
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    // Dívida existente: aparece como aviso até ser corrigida, sem travar o lint.
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "prefer-const": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/error-boundaries": "warn",
    },
  },
]

export default config
