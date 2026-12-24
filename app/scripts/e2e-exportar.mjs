// Exporta a web dos testes de tela, com o pós-processamento do PWA. Usado pelo `playwright.config.ts` (no PC) e pelo job
// `montar` do `e2e.yml` (na CI, uma vez para todas as partes). Uso: node scripts/e2e-exportar.mjs <pasta>
import { execSync } from 'node:child_process';

const pasta = process.argv[2];
if (!pasta) throw new Error('uso: node scripts/e2e-exportar.mjs <pasta>');

execSync(`npx expo export --platform web --output-dir ${pasta} && node scripts/pos-export-pwa.mjs --dist ${pasta}`, {
  stdio: 'inherit',
  // Sem `EXPO_PUBLIC_API_URL`, a web chama a API na mesma origem (`/api`), que os testes simulam.
  // As Novidades do e2e são as fictícias (`src/novidades/ficticias.ts`), nunca o conteúdo real de `app/novidades/`.
  env: { ...process.env, EXPO_PUBLIC_API_URL: '', EXPO_PUBLIC_NOVIDADES_FICTICIAS: '1' },
});
