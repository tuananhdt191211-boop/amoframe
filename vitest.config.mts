import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const src = fileURLToPath(new URL("./src", import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      // "server-only" ném lỗi khi bị import ngoài React Server; trong test thay bằng module rỗng
      { find: /^server-only$/, replacement: fileURLToPath(new URL("./tests/stubs/empty.ts", import.meta.url)) },
      { find: /^@\//, replacement: `${src}/` },
    ],
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    env: { TZ: "UTC" },
  },
});
