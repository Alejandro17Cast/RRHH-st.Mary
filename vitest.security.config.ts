import { defineConfig } from "vitest/config";

// Config aparte (no "vitest.config.ts") a propósito: estas pruebas pegan
// contra el proyecto REAL de Supabase (no hay ambiente de prueba separado)
// y crean/borran colaboradores de prueba en cada corrida. Nunca deben
// correr solas sin que quien las ejecuta lo sepa -- por eso tienen su
// propio comando explícito (`npm run test:security`), no "npm test".
export default defineConfig({
  test: {
    include: ["tests/security/**/*.test.ts"],
    environment: "node",
    testTimeout: 20_000,
    hookTimeout: 20_000,
    fileParallelism: false,
  },
});
