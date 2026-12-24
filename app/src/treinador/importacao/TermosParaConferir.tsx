import { Check, CheckCircle2 } from 'lucide-react-native';
import { useState, type Ref } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { listarAlimentos } from '../../api/rotas';
import {
  alunosDaSituacao, ehDuvidaDeSituacao, escolhaDoTermo, grupoMuscularInferido, melhorSugestao, MOTIVO_SEM_SUGESTAO_SEGURA,
  RESUMO_DA_ESCOLHA, resumoDaSituacao, ROTULO_DA_SITUACAO, rotuloDaDuvida, termosDeVariosArquivos, termosNaOrdemDaTabela,
  trechoDaDuvida, type EscolhaDoTermo, type SituacaoEscolhida,
} from '../../dominio/importacaoAssistida';
import type { DecisaoImportacao, DuvidaImportacao, SugestaoDuvida } from '../../servicos/importacaoAssistida';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Escolha as EscolhaSegmentada } from '../../ui/Escolha';
import { Interruptor } from '../../ui/Campos';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { coresDoDesabilitado } from '../../ui/desabilitado';
import { coresDaSelecao } from '../../ui/selecao';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Tabela, type ColunaDaTabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaAlimentos } from '../dieta/FolhaAlimentos';
import { FolhaBiblioteca } from '../treino/FolhaBiblioteca';
import { BuscaNaBiblioteca } from './BuscaNaBiblioteca';

/** Resposta sendo escrita para uma dúvida (uma por vez). */
export interface EdicaoDoTermo {
  id: string;
  resposta: string;
  salvarDicionario: boolean;
}

/** Trecho com mais que isto ganha "Ver trecho inteiro" (fechado, duas linhas). */
const TRECHO_CURTO = 80;
/** "Usar sugestão · Corrigir · Manter como está" numa linha (~370 px no texto padrão, com os vãos; ampliado, quebram linha). */
const LARGURA_DA_ACAO = 380;
/** Abaixo disto viram cartões: a soma dos mínimos das colunas (160 + 160 + 140 + 380), os vãos e o recuo da tabela. */
const LARGURA_DA_TABELA = 960;
/** Altura mínima da coluna Ação: a do seletor (alvo de 44 px + a moldura), igual no resolvido. */
const ALTURA_DA_ACAO = ALVO_TOQUE + 8;

type Escolha = EscolhaDoTermo;

/** O que a linha marca: em edição, "Corrigir"; senão, como ficou o resolvido (`escolhaDoTermo`). */
const escolhaDaLinha = (d: DuvidaImportacao, emEdicao: boolean): Escolha | null => (emEdicao ? 'corrigir' : escolhaDoTermo(d));

/**
 * Ação do termo (10/12; botões soltos desde 21/12): "Usar sugestão · Corrigir · Manter como está" numa `LinhaDeAcoes`, que
 * quebra linha, com a seleção neutra (`coresDaSelecao`: a escolhida ganha a superfície de seleção e o ✓). Cada parte é um botão com `aria-pressed` e não um rádio:
 * cada toque grava na API, então mover o foco pelas setas não pode responder. O nome acessível diz o termo ("Usar Supino
 * inclinado para sup inc"). Sem sugestão, a parte "Usar sugestão" não aparece (a coluna Sugestão diz "Sem sugestão segura").
 */
function AcaoDoTermo({ d, escolha, ocupado, carregando, refCorrigir, aoUsar, aoCorrigir, aoManter }: {
  d: DuvidaImportacao;
  escolha: Escolha | null;
  ocupado: boolean;
  carregando: boolean;
  refCorrigir?: Ref<View>;
  aoUsar: (s: SugestaoDuvida) => void;
  aoCorrigir: () => void;
  aoManter: () => void;
}) {
  const { cores } = useTema();
  const melhor = melhorSugestao(d);
  const partes: { chave: Escolha; rotulo: string; nome: string; aoTocar: () => void; sem?: string }[] = [
    melhor
      ? { chave: 'usar', rotulo: 'Usar sugestão', nome: `Usar ${melhor.termo} para ${d.termoOriginal}`, aoTocar: () => aoUsar(melhor) }
      : { chave: 'usar', rotulo: 'Usar sugestão', nome: `Usar sugestão para ${d.termoOriginal}`, aoTocar: () => undefined, sem: MOTIVO_SEM_SUGESTAO_SEGURA },
    { chave: 'corrigir', rotulo: 'Corrigir', nome: `Corrigir o termo ${d.termoOriginal}`, aoTocar: aoCorrigir },
    { chave: 'manter', rotulo: 'Manter como está', nome: `Manter ${d.termoOriginal} como está no documento`, aoTocar: aoManter },
  ];
  return (
    <View role="group" aria-label={`Ação para ${d.termoOriginal}`} style={estilos.grupoDaAcao}>
      {/* Três botões soltos na fila que quebra linha (A4 de 21/12): na trilha colada as partes liam como uma frase só. */}
      <LinhaDeAcoes alinhar="fim">
        {partes.map((p) => {
          const escolhida = escolha === p.chave;
          const desabilitada = ocupado || !!p.sem;
          // A seleção neutra das opções soltas (`coresDaSelecao`: superfície de seleção e ✓); sem sugestão, o cinza do desabilitado.
          const visual = p.sem ? coresDoDesabilitado(cores) : coresDaSelecao(cores, escolhida);
          return (
            <Pressable key={p.chave} ref={p.chave === 'corrigir' ? refCorrigir : undefined} accessibilityRole="button" accessibilityLabel={p.nome}
              aria-pressed={escolhida} accessibilityState={{ disabled: desabilitada }} disabled={desabilitada}
              accessibilityHint={p.sem ?? (ocupado ? 'Aguarde a resposta em andamento.' : undefined)}
              {...(p.sem ? ({ title: p.sem } as object) : {})}
              // Tocar de novo na parte já escolhida não manda nada (o "Corrigir" reabre a edição).
              onPress={escolhida && p.chave !== 'corrigir' ? undefined : p.aoTocar}
              style={(estado) => [estilos.parte, { backgroundColor: !escolhida && !desabilitada && sobre(estado) ? cores.sobre : visual.fundo, borderColor: visual.borda }]}>
              {escolhida ? <Check size={14} color={visual.texto} strokeWidth={2.5} aria-hidden /> : null}
              <Texto style={[estilos.textoDaParte, { color: desabilitada && !escolhida ? cores.textoSuave : visual.texto, fontFamily: escolhida ? fontes.semi : fontes.medio }]}>{p.rotulo}</Texto>
            </Pressable>
          );
        })}
        {carregando ? <View style={estilos.girando}><ActivityIndicator size="small" color={cores.texto} accessibilityLabel="Enviando a resposta" /></View> : null}
      </LinhaDeAcoes>
    </View>
  );
}

/**
 * "Termos para conferir" (10/12, etapa 3): uma linha por termo na `Tabela` (cartões abaixo de 960 px), em colunas
 * proporcionais, sem vão: Termo (com "×N" ocorrências ao lado, o estado e o tipo embaixo) · Onde aparece (o trecho e,
 * com termos de mais de um arquivo, o arquivo) · Sugestão (a melhor da biblioteca; resolvido, o que ficou) · Ação (os
 * botões do `AcaoDoTermo`). Pendente leva o selo âmbar; resolvido, o ✓ verde e o texto apagado (`textoSuave`, que
 * mantém 4,5:1). "Corrigir" abre, embaixo da linha, as sugestões, o campo com busca na biblioteca e o "Lembrar nas
 * próximas importações"; resolvido com decisão também tem "Desfazer".
 */
export function TermosParaConferir({ duvidas, decisoes, edicao, salvando, respondendo, revogando, pendente, buscaNaBiblioteca, aoEditar, aoMudarResposta, aoMudarDicionario, aoSalvar, aoCancelar, aoResponder, aoResponderSituacao, aoRevogar, abrirOrigem }: {
  duvidas: readonly DuvidaImportacao[];
  /** O botão que recebe o foco ao entrar na tela (T-206): o ref vai só no "Corrigir" desta dúvida. */
  pendente?: { id: string; ref: Ref<View> };
  decisoes: ReadonlyMap<string, DecisaoImportacao>;
  edicao: EdicaoDoTermo | null;
  salvando: boolean;
  /** Dúvida respondida direto da linha ("Usar sugestão" ou "Manter como está"): o carregando gira só nela. */
  respondendo: string | null;
  /** Decisão sendo desfeita: o carregando gira só na linha dela (2.7). */
  revogando: string | null;
  /** Com `BIBLIOTECA_LER`: o campo busca exercícios e alimentos da biblioteca. */
  buscaNaBiblioteca: boolean;
  aoEditar: (d: DuvidaImportacao, resposta: string, referenciaId: string | null) => void;
  aoMudarResposta: (texto: string) => void;
  aoMudarDicionario: (valor: boolean) => void;
  aoSalvar: () => void;
  aoCancelar: () => void;
  /** Resposta de um toque, sem abrir a edição. `null` = manter o termo do documento. */
  aoResponder: (d: DuvidaImportacao, sugestao: SugestaoDuvida | null) => void;
  /** A situação lida em dúvida ("Pausado"): Ativo ou Inativo para todos os alunos com a palavra. */
  aoResponderSituacao: (d: DuvidaImportacao, situacao: SituacaoEscolhida) => void;
  aoRevogar: (decisao: DecisaoImportacao) => void;
  /** O "Ver origem" da dúvida; nulo quando o arquivo dela não está mais na sessão. */
  abrirOrigem?: (d: DuvidaImportacao) => (() => void) | null;
}) {
  const { cores } = useTema();
  const [trechosAbertos, setTrechosAbertos] = useState<ReadonlySet<string>>(new Set());
  // "Corrigir" de exercício ou alimento com a biblioteca à vista: o modal de escolher dela, com a busca já preenchida.
  const [corrigindo, setCorrigindo] = useState<DuvidaImportacao | null>(null);
  const corrigePelaBiblioteca = (d: DuvidaImportacao) => buscaNaBiblioteca && (d.tipo.startsWith('EXERCICIO') || d.tipo.startsWith('ALIMENTO'));
  const alimentoEmCorrecao = !!corrigindo && corrigindo.tipo.startsWith('ALIMENTO');
  const alimentos = useCarregar(alimentoEmCorrecao ? 'importacao-corrigir-alimentos' : null, async () => {
    const [comida, suplementos] = await Promise.all([listarAlimentos(), listarAlimentos(undefined, 'SUPLEMENTO')]);
    return [...comida, ...suplementos];
  });
  const escolherDaBiblioteca = (d: DuvidaImportacao, nome: string, referenciaId: string | null) => {
    setCorrigindo(null);
    aoResponder(d, { termo: nome, referenciaId, origem: referenciaId ? 'BIBLIOTECA' : 'MANUAL', nota: null });
  };
  const ocupado = salvando || !!respondendo || !!revogando;
  const alternarTrecho = (id: string) => setTrechosAbertos((atual) => {
    const proximo = new Set(atual);
    if (proximo.has(id)) proximo.delete(id);
    else proximo.add(id);
    return proximo;
  });

  const comArquivo = termosDeVariosArquivos(duvidas);
  // Resolvido fica apagado: o texto em `textoSuave` (4,5:1), nunca opacidade.
  const corDaLinha = (d: DuvidaImportacao) => (d.resolvida ? cores.textoSuave : cores.texto);
  const colunas: ColunaDaTabela<DuvidaImportacao>[] = [
    {
      chave: 'termo', titulo: 'Termo', flex: 1.2, minimo: 160, principal: true,
      render: (d) => {
        const vezes = d.ocorrenciaIds?.length ?? d.ocorrencias;
        return (
          <View style={estilos.celula}>
            <View style={estilos.emLinha}>
              <Texto style={estilos.termo} cor={corDaLinha(d)}>{d.termoOriginal}</Texto>
              {ehDuvidaDeSituacao(d)
                ? <Selo texto={alunosDaSituacao(d)} pilula />
                : <View accessibilityLabel={`${vezes} ${vezes === 1 ? 'ocorrência' : 'ocorrências'}`}><Selo texto={`×${vezes}`} pilula /></View>}
            </View>
            <View style={estilos.emLinha}>
              {d.resolvida ? <Selo texto="Resolvido" tipo="sucesso" Icone={Check} /> : <Selo texto="Pendente" tipo="atencao" />}
              <Texto variante="pequeno">{rotuloDaDuvida(d.tipo)}</Texto>
            </View>
          </View>
        );
      },
    },
    {
      chave: 'onde', titulo: 'Onde aparece', flex: 2, minimo: 160,
      render: (d) => {
        if (ehDuvidaDeSituacao(d)) {
          return (
            <View style={estilos.celula}>
              <Texto variante="suave">Situação escrita no documento. Sem a escolha, esses alunos não entram.</Texto>
              {comArquivo ? <Texto variante="pequeno">{`Arquivo: ${d.arquivoOrigem?.trim() || '—'}`}</Texto> : null}
            </View>
          );
        }
        const trecho = trechoDaDuvida(d);
        const aberto = trechosAbertos.has(d.id);
        const verOrigem = abrirOrigem?.(d);
        return (
          <View style={estilos.celula}>
            <Texto variante="suave" numberOfLines={aberto ? undefined : 2}>{trecho}</Texto>
            {comArquivo ? <Texto variante="pequeno">{`Arquivo: ${d.arquivoOrigem?.trim() || '—'}`}</Texto> : null}
            {trecho.length > TRECHO_CURTO ? (
              <Botao rotulo={aberto ? 'Ver menos' : 'Ver trecho inteiro'} rotuloAcessivel={`${aberto ? 'Ver menos do' : 'Ver o'} trecho de ${d.termoOriginal}`}
                tipo="fantasma" tamanho="pequeno" aoTocar={() => alternarTrecho(d.id)} />
            ) : null}
            {verOrigem ? <Botao rotulo="Ver origem" rotuloAcessivel={`Ver a origem de ${d.termoOriginal}`} tipo="fantasma" tamanho="pequeno" aoTocar={verOrigem} /> : null}
          </View>
        );
      },
    },
    {
      chave: 'sugestao', titulo: 'Sugestão', flex: 1.2, minimo: 140,
      render: (d) => {
        if (ehDuvidaDeSituacao(d)) {
          return d.resolvida
            ? <Texto cor={corDaLinha(d)}><Texto variante="suave">Ficou como: </Texto>{ROTULO_DA_SITUACAO[d.respostaEscolhida as SituacaoEscolhida] ?? '—'}</Texto>
            : <Texto variante="suave">Falta definir</Texto>;
        }
        if (d.resolvida) return <Texto cor={corDaLinha(d)}><Texto variante="suave">Ficou como: </Texto>{d.respostaEscolhida ?? '—'}</Texto>;
        const melhor = melhorSugestao(d);
        return melhor ? <Texto style={estilos.termo}>{melhor.termo}</Texto> : <Texto variante="suave">Sem sugestão segura</Texto>;
      },
    },
    {
      chave: 'acao', titulo: 'Ação', largura: LARGURA_DA_ACAO, acao: true, tituloNaTabela: true, alinhar: 'direita',
      render: (d) => {
        const decisao = d.resolvida ? decisoes.get(d.id) : undefined;
        if (ehDuvidaDeSituacao(d)) {
          if (d.resolvida) {
            return (
              <View style={estilos.resolvido}>
                <View style={estilos.resumoDaEscolha}>
                  <Check size={16} color={cores.sucesso} strokeWidth={2.5} aria-hidden />
                  <Texto cor={cores.textoSuave} style={estilos.termo}>{resumoDaSituacao(d)}</Texto>
                </View>
                {decisao ? (
                  <Botao rotulo="Desfazer" rotuloAcessivel={`Desfazer a situação de ${d.termoOriginal}`} tipo="fantasma" tamanho="pequeno"
                    carregando={revogando === decisao.decisaoId} desabilitado={ocupado && revogando !== decisao.decisaoId}
                    motivo="Aguarde a resposta em andamento." aoTocar={() => aoRevogar(decisao)} />
                ) : null}
              </View>
            );
          }
          // Nada marcado: só a escolha do treinador decide (sem padrão silencioso).
          return (
            <View style={estilos.acoes}>
              <EscolhaSegmentada<SituacaoEscolhida | null> descricao={`Situação de “${d.termoOriginal}”`} valor={null}
                opcoes={[{ valor: 'ATIVO', rotulo: 'Ativo' }, { valor: 'INATIVO', rotulo: 'Inativo' }]}
                aoMudar={(v) => { if (v && !ocupado) aoResponderSituacao(d, v); }} />
            </View>
          );
        }
        const resolvida = escolhaDoTermo(d);
        // Resolvido (e fora da edição): o resumo da escolha e o "Desfazer" na mesma linha, sem o seletor inteiro.
        if (resolvida && edicao?.id !== d.id) {
          return (
            <View style={estilos.resolvido}>
              <View style={estilos.resumoDaEscolha}>
                <Check size={16} color={cores.sucesso} strokeWidth={2.5} aria-hidden />
                <Texto cor={cores.textoSuave} style={estilos.termo}>{RESUMO_DA_ESCOLHA[resolvida]}</Texto>
              </View>
              {decisao ? (
                <Botao rotulo="Desfazer" rotuloAcessivel={`Desfazer a resposta de ${d.termoOriginal}`} tipo="fantasma" tamanho="pequeno"
                  carregando={revogando === decisao.decisaoId} desabilitado={ocupado && revogando !== decisao.decisaoId}
                  motivo="Aguarde a resposta em andamento." aoTocar={() => aoRevogar(decisao)} />
              ) : null}
            </View>
          );
        }
        return (
          <View style={estilos.acoes}>
            <AcaoDoTermo d={d} escolha={escolhaDaLinha(d, edicao?.id === d.id)} ocupado={ocupado} carregando={respondendo === d.id}
              refCorrigir={pendente?.id === d.id ? pendente.ref : undefined}
              aoUsar={(s) => aoResponder(d, s)}
              aoCorrigir={() => (corrigePelaBiblioteca(d) ? setCorrigindo(d)
                : aoEditar(d, d.resolvida ? d.respostaEscolhida ?? d.termoOriginal : d.termoOriginal, decisao?.referenciaId ?? null))}
              aoManter={() => aoResponder(d, null)} />
          </View>
        );
      },
    },
  ];

  const emEdicao = edicao ? duvidas.find((d) => d.id === edicao.id) : undefined;
  return (
    <>
    <Tabela
      rotulo="Termos para conferir"
      larguraMinima={LARGURA_DA_TABELA}
      vao={espaco(2)}
      linhas={termosNaOrdemDaTabela(duvidas)}
      chave={(d) => d.id}
      colunas={colunas}
      // Só a linha em edição tem detalhe: as outras ficam com a altura de uma linha.
      detalhe={emEdicao && edicao ? (d) => (d.id === emEdicao.id ? (
        <View style={estilos.edicao}>
          {d.sugestoes?.length ? (
            <View style={estilos.bloco}>
              <Texto variante="rotulo">Sugestões</Texto>
              <LinhaDeAcoes>
                {d.sugestoes.map((sug) => (
                  <Botao key={`${sug.termo}-${sug.referenciaId ?? ''}`} rotulo={sug.termo} tipo="secundario"
                    aoTocar={() => aoEditar(d, sug.termo, sug.referenciaId ?? null)} />
                ))}
              </LinhaDeAcoes>
            </View>
          ) : null}
          <Campo rotulo="Nome correto do exercício ou alimento" valor={edicao.resposta} aoMudar={aoMudarResposta} />
          {buscaNaBiblioteca ? <BuscaNaBiblioteca tipo={d.tipo} texto={edicao.resposta} aoEscolher={(nome, id) => aoEditar(d, nome, id)} /> : null}
          <Interruptor rotulo="Lembrar nas próximas importações" ajuda="Fica no dicionário da consultoria." valor={edicao.salvarDicionario} aoMudar={aoMudarDicionario} />
          <LinhaDeAcoes>
            <Botao rotulo="Salvar resposta" tipo="primario" Icone={CheckCircle2} carregando={salvando}
              desabilitado={!edicao.resposta.trim()} motivo="Escreva o nome correto." aoTocar={aoSalvar} />
            <Botao rotulo="Cancelar" tipo="fantasma" aoTocar={aoCancelar} />
          </LinhaDeAcoes>
        </View>
      ) : null) : undefined}
    />
    {corrigindo && !alimentoEmCorrecao ? (
      <FolhaBiblioteca visivel buscaInicial={corrigindo.termoOriginal}
        grupoInicial={(grupos) => grupoMuscularInferido(corrigindo.termoOriginal, grupos)}
        aoEscolher={([e]) => { if (e) escolherDaBiblioteca(corrigindo, e.nome, 'id' in e ? e.id : null); }}
        aoFechar={() => setCorrigindo(null)} />
    ) : null}
    {corrigindo && alimentoEmCorrecao && alimentos.dados ? (
      <FolhaAlimentos titulo="Corrigir alimento" alimentos={alimentos.dados} buscaInicial={corrigindo.termoOriginal}
        aoEscolher={(a) => escolherDaBiblioteca(corrigindo, a.nome, a.id)} aoFechar={() => setCorrigindo(null)} />
    ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  celula: { gap: espaco(0.5), alignItems: 'flex-start' },
  emLinha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5) },
  termo: { fontFamily: fontes.medio },
  // A coluna Ação tem largura fixa e altura mínima: todas as linhas com a mesma estrutura, centradas na vertical.
  acoes: { alignItems: 'flex-end', justifyContent: 'center', minHeight: ALTURA_DA_ACAO, maxWidth: '100%' },
  resolvido: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), minHeight: ALTURA_DA_ACAO, width: '100%' },
  resumoDaEscolha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), flexShrink: 1 },
  grupoDaAcao: { maxWidth: '100%' },
  parte: {
    minHeight: ALVO_TOQUE, minWidth: ALVO_TOQUE, paddingHorizontal: espaco(1.5), borderRadius: RAIO_CONTROLE, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  textoDaParte: { fontSize: 14, paddingVertical: 4 },
  girando: { paddingHorizontal: espaco(1) },
  // O campo não estica na linha de ~1200 px: o nome de um exercício cabe com folga em 640.
  edicao: { maxWidth: 640, gap: espaco(2), paddingTop: espaco(1), paddingBottom: espaco(1) },
  bloco: { gap: espaco(0.5) },
});
