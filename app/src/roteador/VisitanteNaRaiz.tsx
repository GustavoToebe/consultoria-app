import { Redirect } from 'expo-router';

/** `/` sem sessão no celular: a escolha de onde entrar. Na web, `VisitanteNaRaiz.web.tsx`. */
export function VisitanteNaRaiz() {
  return <Redirect href="/entrar" />;
}
