import { Redirect, type Href } from 'expo-router';

import { ehPainelEmbutidoSplitView } from '../desktop/barraJanelaDesktop';
import { destinoDoLink } from '../dominio/destinoDoLink';
import { ehDesktop } from '../plataforma/ambiente';
import { VisitanteNaRaiz } from '../roteador/VisitanteNaRaiz';
import { useSessao } from '../sessao/SessaoProvider';
import { Carregando } from '../ui/Estados';
import { Tela } from '../ui/Tela';

function obterRotaPainelEmbutido(): string | null {
  if (!ehPainelEmbutidoSplitView() || typeof window === 'undefined' || !window.location?.search) {
    return null;
  }
  try {
    const rota = new URLSearchParams(window.location.search).get('ovt_rota');
    if (rota && rota.startsWith('/') && !rota.startsWith('//') && rota !== '/') {
      return rota;
    }
  } catch {
    return null;
  }
  return null;
}

/** Sem sessão → a apresentação ou Entrar (`VisitanteNaRaiz`); treinador → /treinador; aluno → /aluno. O papel vem do login. */
export default function Inicio() {
  const { situacao, usuario } = useSessao();
  if (situacao === 'carregando') {
    return (
      <Tela>
        <Carregando />
      </Tela>
    );
  }
  if (situacao === 'anonimo' || !usuario) {
    return ehDesktop() ? <Redirect href="/treinador/entrar" /> : <VisitanteNaRaiz />;
  }
  if (ehDesktop() && usuario.papel === 'ALUNO') {
    return <Redirect href="/aluno" />;
  }
  const rotaPainel = obterRotaPainelEmbutido();
  if (rotaPainel) {
    return <Redirect href={rotaPainel as Href} />;
  }
  return <Redirect href={destinoDoLink(usuario.papel) ?? (usuario.papel === 'TREINADOR' ? '/treinador' : '/aluno')} />;
}
