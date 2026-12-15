import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**", "coverage/**"] },
  ...tseslint.configs.recommended,
  { rules: { "@typescript-eslint/explicit-function-return-type": ["error", { allowExpressions: true }] } },
);
