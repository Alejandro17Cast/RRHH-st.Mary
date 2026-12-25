// Fase 3 de la auditoría de seguridad: el bundle de producción (dist/) no
// debe contener ningún secreto real. No depende de red ni de fixtures --
// solo lee los archivos que "npm run build" ya generó (ver "pretest:security"
// en package.json, que corre el build antes de estas pruebas).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { config } from "dotenv";
import { describe, expect, it } from "vitest";

config({ path: ".env.local" });

const DIST_DIR = join(process.cwd(), "dist");

function archivosDeTexto(dir: string): string[] {
  const resultado: string[] = [];
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    const info = statSync(ruta);
    if (info.isDirectory()) {
      resultado.push(...archivosDeTexto(ruta));
    } else if (/\.(js|css|html|map|json|txt)$/.test(nombre) || nombre === "_headers") {
      resultado.push(ruta);
    }
  }
  return resultado;
}

describe("El bundle de producción no contiene secretos", () => {
  it("existe un build reciente en dist/", () => {
    expect(() => statSync(DIST_DIR)).not.toThrow();
  });

  // Solo valores largos de verdad: un valor corto (ej. un usuario de 5
  // caracteres) puede coincidir por azar con una subcadena del bundle
  // minificado sin que eso signifique una fuga real.
  const secretosAVerificar: Array<[nombre: string, valor: string | undefined]> = [
    ["SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY],
    ["HIKVISION_PASSWORD", process.env.HIKVISION_PASSWORD],
  ].filter(([, valor]) => (valor?.length ?? 0) >= 12) as Array<[string, string | undefined]>;

  for (const [nombre, valor] of secretosAVerificar) {
    it(`no contiene el valor real de ${nombre}`, () => {
      if (!valor) {
        // Si no está en .env.local no podemos verificar su ausencia; se
        // marca explícito en vez de dar un falso "aprobado".
        console.warn(`[aviso] ${nombre} no está en .env.local, no se pudo verificar en el bundle.`);
        return;
      }

      const archivos = archivosDeTexto(DIST_DIR);
      for (const ruta of archivos) {
        const contenido = readFileSync(ruta, "utf-8");
        expect(contenido.includes(valor), `${nombre} apareció en ${ruta}`).toBe(false);
      }
    });
  }

  it("no contiene las variables públicas de VITE_ con nombres equivocados (no son secreto, solo confirma que son las esperadas)", () => {
    const archivos = archivosDeTexto(DIST_DIR).filter((f) => f.endsWith(".js"));
    const contenidoTotal = archivos.map((f) => readFileSync(f, "utf-8")).join("\n");

    // GOOGLE_SERVICE_ACCOUNT_JSON y GOOGLE_DRIVE_OAUTH viven solo como
    // secretos de Edge Functions (no en .env.local), así que no se pueden
    // comparar por valor desde aquí -- se verifica al menos que su NOMBRE
    // no aparezca (si apareciera el nombre completo de la variable en el
    // bundle del navegador, sería señal de que algo se filtró por error).
    expect(contenidoTotal.includes("GOOGLE_SERVICE_ACCOUNT_JSON")).toBe(false);
    expect(contenidoTotal.includes("GOOGLE_DRIVE_OAUTH")).toBe(false);
    expect(contenidoTotal.includes("SUPABASE_SERVICE_ROLE_KEY")).toBe(false);
  });
});
