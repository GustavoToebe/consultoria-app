import { CalendarClock, Save } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { PlanoResumo, Problema, ResultadoValidacao, TipoPlano } from '../../api/tipos';
import {
  contagemPublicavel, itensParaPublicar, MOTIVO_NADA_A_PUBLICAR_NA_PASTA, resumoDosResultados, ROTULO_DO_TIPO, rotuloDoPublicarAlteracoes,
  textoDoResultado, type ItemDaPasta, type ResultadoDoItem,
} from '../../dominio/editorDaPasta';
import { rotuloAgendado } from '../../dominio/liberacaoDePlano';
import { PERMISSOES_DO_PLANO } from '../../dominio/permissoes';
import { contagemDePendentes, TIPOS_DA_PASTA } from '../../dominio/publicarPasta';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Folha } from '../../ui/Folha';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { BotaoDividido } from '../BotaoDePublicarDaPasta';
import { usePlanosDaPasta } from '../usePlanosDaPasta';
import { chaveDoItem, useItensDaSessao } from './sessaoDaPasta';
import { falhaDoItemDaPasta, publicarItemDaPasta, salvarItemDaPasta, type ResultadoPublicacao, type usePlanoEditor } from './usePlanoEditor';

type Editor<C> = ReturnType<typeof usePlanoEditor<C>>;

/** O resultado do `publicar` do editor aberto na forma do resultado por item. */
function doEditor(r: ResultadoPublicacao): ResultadoDoItem {
  if (r.tipo === 'publicado') return { tipo: 'publicado', numero: r.numero };
  if (r.tipo === 'erros') return { tipo: 'erros', erros: r.erros };
  if (r.tipo === 'avisos') return { tipo: 'avisos', avisos: r.avisos };
  if (r.tipo === 'falha' && r.conflito) return { tipo: 'conflito' };
  return { tipo: 'falha', mensagem: r.mensagem };
}

/**
 * O que a pasta (ou o plano fora dela) tem por salvar e por publicar, para o botão e o selo de estado da barra lerem o mesmo.
 * `conferidos`: as listas de todos os tipos chegaram. `agendados`: os sem pendência que o aluno só vê na data.
 */
export function usePendentesDaPasta<C>(tipo: TipoPlano, editor: Editor<C>, plano: PlanoResumo) {
  const { pode } = useSessao();
  const { planos } = usePlanosDaPasta(plano.alunoId, plano.pastaId ?? null, 0, { daSessao: true });
  const sessao = useItensDaSessao();
  const naoSalvos = new Set(sessao.filter((i) => i.pendente).map((i) => i.id));
  if (editor.pendente) naoSalvos.add(plano.id);
  const itens = itensParaPublicar({ planos, aberto: { tipo, plano }, naoSalvos, podePublicar: (t) => pode(PERMISSOES_DO_PLANO[t].publicar) });
  const agendados = TIPOS_DA_PASTA.flatMap((t) => (t === tipo ? [plano, ...(planos?.[t] ?? []).filter((p) => p.id !== plano.id)] : planos?.[t] ?? [])
    .filter((p) => p.liberarEm && !itens.some((i) => i.planoId === p.id))
    .map((p) => `${ROTULO_DO_TIPO[t]}: ${rotuloAgendado(p.liberarEm as string).toLowerCase()}`));
  return { itens, naoSalvos, sessao, agendados, conferidos: contagemDePendentes(planos) !== null };
}

interface Linha { item: ItemDaPasta; resultado: ResultadoDoItem }

/**
 * "Publicar alterações (N) | ▾" do editor de um plano de pasta (18/12): a parte principal publica agora tudo o que o aluno
 * ainda não vê como está (alteração só na tela, em qualquer aba, ou rascunho não publicado), um plano por vez, salvando
 * antes; o ▾ abre as caixas por plano ("Publicar selecionados"), "Salvar rascunho de todos" e "Publicar <tipo>…" (só o aberto,
 * a Folha de sempre, com data e "Avisar o aluno"). O resultado é item a item: o que passou fica publicado; o que falhou fica com o motivo, e os avisos
 * pedem "Publicar mesmo assim" só para esses.
 */
export function PublicarAlteracoesDaPasta<C>({ tipo, editor, plano, pendentes, motivo, aoProblemas, rotuloDoPlano, aoAgendar, semAgendar, esticar }: {
  tipo: TipoPlano;
  /** "Publicar dieta": abre a Folha de publicar só o plano aberto. */
  rotuloDoPlano: string;
  editor: Editor<C>;
  plano: PlanoResumo;
  pendentes: ReturnType<typeof usePendentesDaPasta>;
  /** Por que não há o que publicar (a explicação do selo, ou a permissão que falta): na dica, nunca embaixo do botão. */
  motivo: string | undefined;
  aoProblemas: (r: ResultadoValidacao | null) => void;
  aoAgendar: () => void;
  /** Por que o plano aberto não dá para agendar (nada novo nele); nulo = dá. */
  semAgendar: string | null | undefined;
  esticar: boolean;
}) {
  const { cores, fatorTexto } = useTema();
  const { avisar } = useAviso();
  const refPrincipal = useRef<View>(null);
  const refSeta = useRef<View>(null);
  const [desmarcados, setDesmarcados] = useState<ReadonlySet<string>>(new Set());
  const [publicando, setPublicando] = useState(false);
  const [salvandoTodos, setSalvandoTodos] = useState(false);
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const { itens, naoSalvos, sessao } = pendentes;
  const n = contagemPublicavel(itens);
  const publicaveis = itens.filter((i) => !i.motivo);
  const marcados = publicaveis.filter((i) => !desmarcados.has(i.planoId));
  const ocupado = publicando || salvandoTodos;

  const publicar = async (lista: readonly ItemDaPasta[], confirmarAvisos: boolean) => {
    if (!lista.length || ocupado) return;
    setPublicando(true);
    const feitas: Linha[] = [];
    for (const item of lista) {
      const resultado = item.planoId === plano.id
        ? doEditor(await editor.publicar(confirmarAvisos))
        : await publicarItemDaPasta(item.tipo, item.planoId, item.versao, confirmarAvisos);
      if (item.planoId === plano.id) aoProblemas(resultado.tipo === 'erros' ? { erros: resultado.erros, avisos: [] } : null);
      feitas.push({ item, resultado });
    }
    setPublicando(false);
    const { texto, tom } = resumoDosResultados(feitas.map((l) => ({ rotulo: l.item.rotulo, resultado: l.resultado })));
    avisar(texto, tom);
    // Só o que não passou pede atenção: a lista fica aberta com o motivo de cada um (o publicado aparece como tal).
    setLinhas(feitas.some((l) => l.resultado.tipo !== 'publicado') ? feitas : null);
  };

  const salvarTodos = async () => {
    const chaves = sessao.filter((i) => i.pendente).map((i) => chaveDoItem(i.tipo, i.id));
    const daAberta = chaveDoItem(tipo, plano.id);
    if (editor.pendente && !chaves.includes(daAberta)) chaves.push(daAberta);
    if (!chaves.length) return;
    setSalvandoTodos(true);
    const falhas: string[] = [];
    for (const chave of chaves) {
      if (!(await salvarItemDaPasta(chave))) falhas.push(falhaDoItemDaPasta(chave) ?? 'Confira o título e as datas.');
    }
    setSalvandoTodos(false);
    avisar(falhas.length ? `Não deu para salvar tudo: ${falhas[0]}` : 'Rascunhos salvos.', falhas.length ? 'perigo' : 'sucesso');
  };

  const comAvisos = (linhas ?? []).filter((l) => l.resultado.tipo === 'avisos').map((l) => l.item);
  const avisosDe = (r: ResultadoDoItem): Problema[] => (r.tipo === 'avisos' ? r.avisos : r.tipo === 'erros' ? r.erros : []);

  return (
    <>
      <DicaDoBotao rotulo={rotuloDoPublicarAlteracoes(n)} motivo={n === 0 && !publicando ? motivo : undefined}>
      {() => <BotaoDividido refPrincipal={refPrincipal} refSeta={refSeta} rotulo={rotuloDoPublicarAlteracoes(n)}
        rotuloAcessivel={rotuloDoPublicarAlteracoes(n)} agendado={false} primario={n > 0} carregando={publicando}
        desabilitado={n === 0} larguraMinima={esticar ? 0 : LARGURA_DO_PUBLICAR * fatorTexto} esticar={esticar}
        aoPublicar={() => void publicar(publicaveis, false)} rotuloDaSeta="Escolher o que publicar" larguraDoMenu={320}
        menu={(fechar) => (
          <View style={estilos.menu}>
            <Texto variante="pequeno" style={estilos.tituloDoMenu}>Publicar agora</Texto>
            {itens.length ? itens.map((i) => (
              <CaixaSelecao key={i.planoId} rotulo={i.rotulo} marcado={!i.motivo && !desmarcados.has(i.planoId)} desabilitado={!!i.motivo || ocupado}
                ajuda={i.motivo ?? (i.naoSalvo ? 'Alterações não salvas' : 'Rascunho não publicado')}
                aoMudar={(v) => setDesmarcados((d) => {
                  const novo = new Set(d);
                  if (v) novo.delete(i.planoId); else novo.add(i.planoId);
                  return novo;
                })} />
            )) : <Texto variante="suave">{MOTIVO_NADA_A_PUBLICAR_NA_PASTA}</Texto>}
            <Botao rotulo={marcados.length ? `Publicar selecionados (${marcados.length})` : 'Publicar selecionados'} cheio
              desabilitado={!marcados.length || ocupado} motivo={!marcados.length ? 'Marque ao menos um plano.' : undefined}
              aoTocar={() => fechar(() => void publicar(marcados, false))} />
            <View role="separator" style={[estilos.divisor, { backgroundColor: cores.divisor }]} />
            <Botao rotulo="Salvar rascunho de todos" tipo="secundario" Icone={Save} cheio carregando={salvandoTodos}
              desabilitado={!naoSalvos.size || ocupado} motivo={!naoSalvos.size ? 'Nada por salvar: os rascunhos já estão salvos.' : undefined}
              aoTocar={() => fechar(() => void salvarTodos())} />
            <Botao rotulo={`${rotuloDoPlano}…`} tipo="fantasma" Icone={CalendarClock} cheio desabilitado={!!semAgendar || ocupado}
              motivo={semAgendar ?? undefined} aoTocar={() => fechar(aoAgendar)} />
          </View>
        )} />}
      </DicaDoBotao>
      {linhas ? (
        <Folha visivel titulo="Resultado da publicação" aoFechar={() => setLinhas(null)}
          rodape={comAvisos.length ? (
            <View style={estilos.rodape}>
              <Botao rotulo="Publicar mesmo assim" carregando={publicando} aoTocar={() => { setLinhas(null); void publicar(comAvisos, true); }} />
            </View>
          ) : undefined}>
          <View accessibilityRole="list" style={estilos.linhas}>
            {linhas.map((l) => (
              <View key={l.item.planoId} role="listitem" testID="resultado-da-publicacao" style={[estilos.linha, { borderColor: cores.divisor }]}>
                <View style={estilos.cabecaDaLinha}>
                  <Texto style={estilos.rotulo}>{l.item.rotulo}</Texto>
                  <Selo texto={l.resultado.tipo === 'publicado' ? 'Publicado' : l.resultado.tipo === 'avisos' ? 'Com avisos' : 'Não publicado'}
                    tipo={l.resultado.tipo === 'publicado' ? 'sucesso' : l.resultado.tipo === 'avisos' ? 'atencao' : 'perigo'} />
                </View>
                <Texto variante="pequeno">{textoDoResultado(l.resultado)}</Texto>
                {avisosDe(l.resultado).slice(0, 5).map((p, k) => <Texto key={k} variante="pequeno">• {p.mensagem}</Texto>)}
              </View>
            ))}
          </View>
        </Folha>
      ) : null}
    </>
  );
}

/** "Publicar alterações (9)" com o ícone: o número entra e sai sem mudar a largura. */
const LARGURA_DO_PUBLICAR = 232;

const estilos = StyleSheet.create({
  menu: { padding: espaco(1.5), gap: espaco(1) },
  tituloDoMenu: { fontFamily: fontes.semi },
  divisor: { height: 1 },
  rodape: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: espaco(1) },
  linhas: { gap: 0 },
  linha: { gap: espaco(0.5), paddingVertical: espaco(1.25), borderTopWidth: 1 },
  cabecaDaLinha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  rotulo: { fontFamily: fontes.semi },
});
