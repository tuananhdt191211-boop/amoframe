import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // App điện thoại có package.json và eslint riêng
    "mobile/**",
    // Bản đóng gói của app Studio (mobile/scripts/build-web-app.mjs)
    "public/studio-app/**",
    // Skill của Claude Code (mã bên ngoài, giữ nguyên bản gốc)
    ".claude/skills/**",
  ]),
]);

export default eslintConfig;
