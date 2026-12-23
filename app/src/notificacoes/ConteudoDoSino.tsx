import { Bell, CheckCheck, WifiOff } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { agruparPorPeriodo, linhasDasNovidades, linhasDosAvisos, type LinhaDoSino } from '../dominio/notificacoes';
import { useNovidades } from '../novidades/estadoDasNovidades';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Abas } from '../ui/Abas';
import { Botao } from '../ui/Botao';
import { ChipsMultiplos } from '../ui/ChipsDeFiltro';
import { Carregando, MensagemErro, Vazio } from '../ui/Estados';
import { Texto } from '../ui/Texto';
import { FolhaDaNovidade, FolhaDoComunicado } from './FolhaDoComunicado';
import { ListaDoSino } from './ListaDoSino';
import { useSino } from './sino';
import type { AbaDoSino, useListaDoSino } from './useListaDoSino';

const SEM_INTERNET = 'Sem internet: marque quando a conexão voltar.';

/**
 * O miolo do sino, igual no painel e no histórico do aluno. O treinador tem duas abas: "Para você" (avisos e comunicados, o número
 * do sino) e "Novidades" (as do app, que não entram nele); o aluno só tem os avisos, sem abas. Acima da lista, "Só não lidas" e
 * "Marcar todas como lidas" (só a aba aberta). Tocar marca como lida e leva ao lugar; comunicado e novidade em destaque abrem o texto.
 * `irPara` navega (o painel fecha antes); `aoFecharTudo` é o ✕ do texto aberto por cima do painel.
 */
export function ConteudoDoSino({ lista, irPara, aoFecharTudo }: {
  lista: ReturnType<typeof useListaDoSino>;
  irPara: (destino: string) => void;
  aoFecharTudo?: () => void;
}) {
  const { usuario } = useSessao();
  const { cores } = useTema();
  const sino = useSino();
  const novidades = useNovidades();
  const treinador = usuario?.papel === 'TREINADOR';
  const [aba, setAba] = useState<AbaDoSino>('para-voce');
  const [soNaoLidas, setSoNaoLidas] = useState(false);
  const [aberto, setAberto] = useState<{ abre: 'comunicado' | 'novidade'; id: string } | null>(null);

  const dasNovidades = aba === 'novidades';
  // Estado das novidades desconhecido: não dá para dizer o que falta ler, então o filtro não esconde nada.
  const linhas = dasNovidades ? linhasDasNovidades(novidades.lista, novidades.estado?.vistas ?? null) : linhasDosAvisos(lista.avisos);
  const filtrando = soNaoLidas && (!dasNovidades || !!novidades.estado);
  const mostradas = filtrando ? linhas.filter((l) => !l.lida) : linhas;
  const avisosPorLer = Math.max(sino.total, lista.avisos.filter((a) => !a.lida).length);
  const porLer = dasNovidades ? novidades.naoVistas.length : avisosPorLer;

  const tocar = (linha: LinhaDoSino) => {
    lista.marcar(linha);
    if (linha.abre === 'destino') { if (linha.destino) irPara(linha.destino); return; }
    if (linha.abre) setAberto({ abre: linha.abre, id: linha.id });
  };

  const barra = linhas.length || soNaoLidas || porLer ? (
    <View style={estilos.barra}>
      <ChipsMultiplos rotulo="Filtro das notificações" rotuloVisivel={false} opcoes={[{ valor: 'nao-lidas', rotulo: 'Só não lidas' }]}
        marcados={soNaoLidas ? ['nao-lidas'] : []} aoMudar={(marcados) => setSoNaoLidas(marcados.length > 0)} />
      {/* Só com algo por ler: nada por ler é estado, não ação bloqueada. */}
      {porLer ? (
        <Botao rotulo="Marcar todas como lidas" tipo="fantasma" tamanho="pequeno" Icone={CheckCheck}
          desabilitado={!dasNovidades && !sino.online} motivo={SEM_INTERNET} aoTocar={() => lista.marcarTodas(aba)} />
      ) : null}
    </View>
  ) : null;

  const corpo = (() => {
    if (!dasNovidades && lista.situacao === 'sem-internet') {
      return <Vazio Icone={WifiOff} titulo="Sem internet" texto="As notificações aparecem aqui quando a conexão voltar." />;
    }
    if (!dasNovidades && lista.situacao === 'carregando') return <Carregando texto="Carregando notificações" />;
    const erro = !dasNovidades && lista.situacao === 'erro'
      ? <MensagemErro texto="Não deu para carregar os avisos agora. Confira a conexão e tente de novo." erro={lista.erro} tentarDeNovo={lista.recarregar} />
      : null;
    const temMais = !dasNovidades && lista.temMais;
    // Filtrando, o que falta ler pode estar nas páginas que ainda não vieram: nesse caso não está tudo em dia.
    const maisAdiante = filtrando && temMais && avisosPorLer > 0;
    if (!mostradas.length && !maisAdiante) {
      if (erro) return erro;
      if (!treinador && !filtrando) {
        return <Vazio Icone={Bell} titulo="Nenhuma notificação" texto="Avisos do seu plano, dos compromissos e comunicados aparecem aqui." />;
      }
      return <Vazio Icone={CheckCheck} texto="Tudo em dia por aqui." acao={filtrando ? { rotulo: 'Ver todas', aoTocar: () => setSoNaoLidas(false) } : undefined} />;
    }
    return (
      <>
        {erro}
        {mostradas.length
          ? <ListaDoSino grupos={agruparPorPeriodo(mostradas)} aoTocar={tocar} podeMarcar={dasNovidades ? !!novidades.estado : sino.online}
              aoMarcar={lista.marcar} aoDesmarcar={lista.desmarcar} />
          : <Texto variante="suave" style={estilos.explicacao}>As que faltam ler são mais antigas.</Texto>}
        {temMais ? (
          <View style={estilos.mais}>
            <Botao rotulo="Carregar mais antigas" tipo="secundario" carregando={lista.carregandoMais} aoTocar={lista.carregarMais} />
            {lista.erroAoCarregarMais ? <Texto variante="pequeno" style={{ color: cores.perigo }}>Não deu para carregar mais. Tente de novo.</Texto> : null}
          </View>
        ) : null}
      </>
    );
  })();

  const comunicado = aberto?.abre === 'comunicado' ? lista.avisos.find((i) => i.id === aberto.id) : undefined;
  const voltar = () => setAberto(null);
  return (
    <View style={estilos.conteudo}>
      {treinador ? (
        <Abas<AbaDoSino> ativa={aba} aoMudar={setAba}
          abas={[{ valor: 'para-voce', rotulo: 'Para você', contagem: avisosPorLer || undefined },
            { valor: 'novidades', rotulo: 'Novidades', contagem: novidades.naoVistas.length || undefined }]}>
          {barra}
          {corpo}
        </Abas>
      ) : <>{barra}{corpo}</>}
      {comunicado ? <FolhaDoComunicado item={comunicado} aoVoltar={voltar} aoFecharTudo={aoFecharTudo} aoAbrir={(destino) => { voltar(); irPara(destino); }} /> : null}
      {aberto?.abre === 'novidade' ? <FolhaDaNovidade id={aberto.id} aoTrocar={(id) => setAberto({ abre: 'novidade', id })} aoVoltar={voltar} aoFecharTudo={aoFecharTudo} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  conteudo: { gap: espaco(2) },
  barra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  explicacao: { textAlign: 'center' },
  mais: { alignItems: 'center', gap: espaco(1), paddingTop: espaco(1) },
});
