import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { ErroApi } from '../api/cliente';
import { codigoDeSuporte } from '../dominio/sessaoDeSuporte';
import { useSessao } from '../sessao/SessaoProvider';
import { Carregando, MensagemErro } from '../ui/Estados';
import { TelaPublica } from '../ui/TelaPublica';
import { useSemFragmentoNoEndereco } from '../ui/useSemFragmentoNoEndereco';

const SEM_CODIGO = 'Este link de suporte não tem um código válido. Peça outro na Central.';

/**
 * Entrada do operador da Central em modo suporte (contrato v1, 5.4). O código vem no fragmento do link (não vai ao servidor
 * nem ao Referer) e sai do endereço logo depois de lido; a tela troca o código uma vez só (`POST /auth/suporte/trocar`, código
 * no corpo) e abre a área do treinador com a faixa "Modo suporte". Código usado ou vencido: o mesmo aviso, com o caminho de pedir
 * outro na Central.
 */
export default function Suporte() {
  const [codigo] = useState(() => (Platform.OS === 'web' && typeof window !== 'undefined' ? codigoDeSuporte(window.location.hash) : null));
  const [erro, setErro] = useState<{ texto: string; erro?: unknown } | null>(codigo ? null : { texto: SEM_CODIGO });
  const { entrarComoSuporte, situacao } = useSessao();
  // Uso único: a troca roda uma vez, mesmo com o efeito repetido em desenvolvimento. Espera a sessão guardada no navegador
  // (cookie de quem já usa o app) terminar de abrir: senão ela chegaria depois e tomaria o lugar da sessão de suporte.
  const trocado = useRef(false);
  useEffect(() => {
    if (!codigo || trocado.current || situacao === 'carregando') return;
    trocado.current = true;
    entrarComoSuporte(codigo).then(
      () => router.replace('/treinador'),
      (e: unknown) => setErro({ texto: e instanceof ErroApi ? e.message : 'Não foi possível entrar em modo suporte.', erro: e }),
    );
  }, [codigo, entrarComoSuporte, situacao]);
  useSemFragmentoNoEndereco();
  return (
    <TelaPublica titulo="Modo suporte" subtitulo="Acesso de suporte pedido pela Central." comFundo>
      {erro ? <MensagemErro texto={erro.texto} erro={erro.erro} /> : <Carregando texto="Entrando em modo suporte…" />}
    </TelaPublica>
  );
}
