import { Bell, CheckCheck, WifiOff } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { ItemDoSino } from '../api/tipos';
import { acaoDoToque, destinoValido, soNaoLidas } from '../dominio/notificacoes';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, LARGURA_MENU_LATERAL } from '../tema/tokens';
import { Abas } from '../ui/Abas';
import { Botao } from '../ui/Botao';
import { Carregando, MensagemErro, Vazio } from '../ui/Estados';
import { Texto } from '../ui/Texto';
import { FolhaDoComunicado } from './FolhaDoComunicado';
import { ListaDoSino } from './ListaDoSino';
import { useSino } from './sino';
import type { useListaDoSino } from './useListaDoSino';

type Aba = 'todas' | 'nao-lidas';

/**
 * O miolo do sino, igual no painel e no histórico do aluno: abas Todas e Não lidas com "Marcar todas como lidas" à direita, a
 * lista por dia e "Carregar mais antigas". Comunicado e novidade abrem a folha do texto; aviso vai ao destino (rota interna
 * validada) e conta como lido. `irPara` navega (o painel fecha antes).
 */
export function ConteudoDoSino({ lista, irPara }: { lista: ReturnType<typeof useListaDoSino>; irPara: (destino: string) => void }) {
  const { usuario } = useSessao();
  const { cores } = useTema();
  const sino = useSino();
  const [aba, setAba] = useState<Aba>('todas');
  const [aberto, setAberto] = useState<ItemDoSino | null>(null);
  const naoLidas = soNaoLidas(lista.itens);
  const quantasNaoLidas = Math.max(sino.total, naoLidas.length);
  const mostrados = aba === 'todas' ? lista.itens : naoLidas;
  const treinador = usuario?.papel === 'TREINADOR';
  const estreito = useWindowDimensions().width < LARGURA_MENU_LATERAL;

  const tocar = (item: ItemDoSino) => {
    const acao = acaoDoToque(item);
    if (acao === 'folha') { setAberto(item); return; }
    lista.marcar(item);
    const destino = destinoValido(item.destino);
    if (acao === 'destino' && destino) irPara(destino);
  };

  // Só com algo por ler: nada por ler é estado vazio, não ação bloqueada (o motivo visível empurrava as abas). Sem internet,
  // desabilitado com o motivo.
  const motivoDeMarcar = !sino.online ? 'Sem internet: marque quando a conexão voltar.' : undefined;
  const marcarTodas = quantasNaoLidas === 0 ? null : (
    <Botao rotulo="Marcar todas como lidas" tipo="fantasma" tamanho="pequeno" Icone={CheckCheck}
      desabilitado={!!motivoDeMarcar} motivo={motivoDeMarcar} aoTocar={lista.marcarTodas} />
  );

  const corpo = (() => {
    if (lista.situacao === 'sem-internet') {
      return <Vazio Icone={WifiOff} titulo="Sem internet" texto="As notificações aparecem aqui quando a conexão voltar." />;
    }
    if (lista.situacao === 'carregando') return <Carregando texto="Carregando notificações" />;
    const erro = lista.situacao === 'erro'
      ? <MensagemErro texto="Não deu para carregar os avisos agora. Confira a conexão e tente de novo." erro={lista.erro} tentarDeNovo={lista.recarregar} />
      : null;
    if (!mostrados.length) {
      if (erro) return erro;
      return aba === 'nao-lidas'
        ? <Vazio Icone={CheckCheck} titulo="Tudo lido" texto="Você está em dia: nenhuma notificação por ler." acao={{ rotulo: 'Ver todas', aoTocar: () => setAba('todas') }} />
        : <Vazio Icone={Bell} titulo="Nenhuma notificação"
            texto={treinador ? 'Avisos do sistema, comunicados e novidades do app aparecem aqui.' : 'Avisos do seu plano, dos compromissos e comunicados aparecem aqui.'} />;
    }
    return (
      <>
        {erro}
        <ListaDoSino itens={mostrados} aoTocar={tocar} />
        {lista.temMais ? (
          <View style={estilos.mais}>
            <Botao rotulo="Carregar mais antigas" tipo="secundario" carregando={lista.carregandoMais} aoTocar={lista.carregarMais} />
            {lista.erroAoCarregarMais ? <Texto variante="pequeno" style={{ color: cores.perigo }}>Não deu para carregar mais. Tente de novo.</Texto> : null}
          </View>
        ) : null}
      </>
    );
  })();

  return (
    <View style={estilos.conteudo}>
      {/* No celular o botão ao lado das abas cortava "Não lidas": desce para a própria linha, à direita. */}
      <Abas<Aba> ativa={aba} aoMudar={setAba} depois={estreito ? undefined : marcarTodas}
        abas={[{ valor: 'todas', rotulo: 'Todas' }, { valor: 'nao-lidas', rotulo: 'Não lidas', contagem: quantasNaoLidas || undefined }]}>
        {estreito && marcarTodas ? <View style={estilos.linhaDoMarcar}>{marcarTodas}</View> : null}
        {corpo}
      </Abas>
      {aberto ? (
        <FolhaDoComunicado item={lista.itens.find((i) => i.id === aberto.id) ?? aberto} podeMarcar={sino.online}
          aoFechar={() => setAberto(null)}
          aoMarcar={() => { lista.marcar(aberto); setAberto(null); }}
          aoAbrir={(destino) => { lista.marcar(aberto); setAberto(null); irPara(destino); }} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  conteudo: { gap: espaco(2) },
  mais: { alignItems: 'center', gap: espaco(1), paddingTop: espaco(1) },
  linhaDoMarcar: { alignItems: 'flex-end' },
});
