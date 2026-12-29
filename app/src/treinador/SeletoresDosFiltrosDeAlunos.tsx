import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { profissoesDosAlunos } from '../api/rotas';
import type { ResponsavelEquipe } from '../api/equipeTipos';
import type { TagDaConsultoria } from '../api/tipos';
import {
  ACESSOS, ativosDaSecao, chipsDoRascunho, FASES_DE_ESTADO, FASES_DE_PRAZO, juntarFases, MEUS, opcoesDeResponsavel, PATENTES, PLANOS_CURTOS, rascunhoLimpo,
  REGISTROS, ROTULO_DA_PASTA, ROTULO_SEM_NASCIMENTO, secoesAbertasAoAbrir, secoesVisiveis, semOChipDoRascunho, SITUACOES,
  type AcessoDoFiltro, type ChaveDoFiltro, type FaseDoFiltro, type FiltrosDeAlunos, type PatenteDoFiltro, type PlanoDoFiltro, type RegistroDoFiltro,
} from '../dominio/filtrosDeAlunos';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { ChipsDeUmaOpcao, ChipsMultiplos } from '../ui/ChipsDeFiltro';
import { SecaoRecolhivel } from '../ui/SecaoRecolhivel';
import { SelecaoMultiplaSuspensa } from '../ui/SelecaoMultiplaSuspensa';
import { Texto } from '../ui/Texto';
import { ChipsDoRascunho } from './filtrosDeAlunos/ChipsDoRascunho';
import { SegmentoDoFiltro } from './filtrosDeAlunos/SegmentoDoFiltro';
import { SeletorDeProfissao } from './SeletorDeProfissao';
import { opcoesDoFiltroDeTags } from './tags/textosDasTags';

interface Props {
  /** Os filtros que esta pessoa pode usar (`filtrosVisiveis`); o resto nem aparece. A ordem não entra (é o "Ordenar por" da lista). */
  visiveis: readonly ChaveDoFiltro[];
  filtros: FiltrosDeAlunos;
  aoMudar: (filtros: FiltrosDeAlunos) => void;
  responsaveis: readonly ResponsavelEquipe[];
  usuarioId: string | null | undefined;
  /** Tags da consultoria (`GET /tags-de-alunos`); `null` = ainda não chegaram. Sem nenhuma, o seletor não aparece. */
  tags?: readonly TagDaConsultoria[] | null;
  /** A lista de tags falhou: no lugar do seletor, um aviso discreto (a lista de alunos segue). */
  tagsFalharam?: boolean;
  /** Nomes para os chips do topo (o nome completo do responsável e o da tag). */
  nomeDe?: (id: string) => string | null;
  nomeDaTag?: (id: string) => string | null;
  /** Uma seção a mais no fim, no mesmo desenho (o "Aviso automático" do Sem registro); `ativos` = filtros ligados nela. */
  secaoExtra?: { chave: string; titulo: string; ativos: number; conteudo: ReactNode };
}

const TODOS = 'TODOS';
type Unico<T extends string> = T | typeof TODOS;

/**
 * Seletores do painel "Filtros de alunos" (`docs/planos/filtros-de-alunos-painel.md`): no topo, o que está marcado no
 * rascunho (chips com ✕ e "Limpar tudo"); embaixo, seções recolhíveis com a contagem de filtros ligados no título: Aluno
 * (situação, responsável, tags, profissão, acesso, sem data de nascimento), Acompanhamento (atualização em duas linhas, estado e prazo, último registro e elo),
 * Plano e pasta, Financeiro. Ao abrir, a primeira seção abre e as outras só com filtro ligado (nada disso vai ao endereço).
 * Controle por tipo de escolha: segmento para uma escolha curta, chips para várias (ou o "Último registro", uma escolha de
 * rótulos longos), lista suspensa com busca para responsável, tags e profissão. Seção ou filtro sem permissão some. Cada mudança
 * devolve o rascunho inteiro; o endereço só muda no "Mostrar N".
 */
export function SeletoresDosFiltrosDeAlunos({ visiveis, filtros, aoMudar, responsaveis, usuarioId, tags, tagsFalharam, nomeDe, nomeDaTag, secaoExtra }: Props) {
  const { cores } = useTema();
  const secoes = secoesVisiveis(visiveis);
  // Decidido ao abrir o painel (o `abertaInicial` só vale na montagem): mexer num filtro não abre nem fecha seção.
  const abertas = secoesAbertasAoAbrir(filtros, secoes);
  const mostra = (c: ChaveDoFiltro) => visiveis.includes(c);
  const mudar = (parte: Partial<FiltrosDeAlunos>) => aoMudar({ ...filtros, ...parte });

  // As contagens das profissões seguem a situação e "Meus alunos" sozinho (o que a rota aceita).
  const soMeus = filtros.responsaveis.length === 1 && filtros.responsaveis[0] === MEUS;

  const conteudo: Record<ChaveDoFiltro, ReactNode> = {
    situacao: <SegmentoDoFiltro rotulo="Situação" opcoes={SITUACOES} valor={filtros.situacao} aoMudar={(situacao) => mudar({ situacao })} />,
    responsavel: (
      <SelecaoMultiplaSuspensa rotulo="Responsável" opcoes={opcoesDeResponsavel(responsaveis, usuarioId)} marcados={new Set(filtros.responsaveis)}
        aoMudar={(m) => mudar({ responsaveis: [...m] })} rotuloDeTodos="Todos" style={estilos.cheio} />
    ),
    tag: tagsFalharam ? <Texto variante="pequeno">Não foi possível carregar as tags para filtrar.</Texto> : tags?.length ? (
      <SelecaoMultiplaSuspensa rotulo="Tags" opcoes={opcoesDoFiltroDeTags(tags)} marcados={new Set(filtros.tags)} rotuloDeTodos="Qualquer"
        aoMudar={(m) => mudar({ tags: [...m] })} style={estilos.cheio} />
    ) : null,
    profissao: (
      <SeletorDeProfissao chave={`alunos|${filtros.situacao}|${soMeus}`} buscar={() => profissoesDosAlunos({ situacao: filtros.situacao, meus: soMeus })}
        marcadas={filtros.profissoes} aoMudar={(profissoes) => mudar({ profissoes })} />
    ),
    acesso: (
      <View style={estilos.filtro}>
        <RotuloDoFiltro rotulo="Acesso ao app" varios />
        <ChipsMultiplos<AcessoDoFiltro> rotulo="Acesso ao app" rotuloVisivel={false} opcoes={ACESSOS} marcados={filtros.acesso} aoMudar={(acesso) => mudar({ acesso })} />
      </View>
    ),
    atualizacao: (
      // As duas linhas são partes da mesma lista (`FASES`): marcar numa preserva a outra.
      <View role="group" aria-label="Atualização" style={estilos.filtro}>
        <RotuloDoFiltro rotulo="Atualização" varios />
        {([['Estado', FASES_DE_ESTADO], ['Prazo', FASES_DE_PRAZO]] as const).map(([rotulo, linha]) => (
          <View key={rotulo} style={estilos.linhaDaAtualizacao}>
            <Texto variante="pequeno">{rotulo}</Texto>
            <ChipsMultiplos<FaseDoFiltro> rotulo={rotulo} rotuloVisivel={false} opcoes={linha} marcados={filtros.atualizacao.filter((v) => linha.some((o) => o.valor === v))}
              aoMudar={(m) => mudar({ atualizacao: juntarFases(filtros.atualizacao, linha, m) })} />
          </View>
        ))}
      </View>
    ),
    registro: (
      // Uma escolha, mas quatro rótulos longos: chips de uma escolha (o mesmo desenho), sem "Qualquer" (nada marcado = qualquer).
      <ChipsDeUmaOpcao<Unico<RegistroDoFiltro>> rotulo="Último registro" opcoes={REGISTROS} valor={filtros.registro ?? TODOS} todos={TODOS}
        aoMudar={(v) => mudar({ registro: v === TODOS ? null : v })} />
    ),
    patente: (
      <ChipsDeUmaOpcao<Unico<PatenteDoFiltro>> rotulo="Elo" opcoes={PATENTES} valor={filtros.patente ?? TODOS} todos={TODOS}
        aoMudar={(v) => mudar({ patente: v === TODOS ? null : v })} />
    ),
    plano: (
      <SegmentoDoFiltro<Unico<PlanoDoFiltro>> rotulo="Plano em uso" opcoes={[{ valor: TODOS, rotulo: 'Todos' }, ...PLANOS_CURTOS]} valor={filtros.plano ?? TODOS}
        aoMudar={(v) => mudar({ plano: v === TODOS ? null : v })} />
    ),
    pasta: (
      <ChipsMultiplos<'A_RENOVAR'> rotulo="Pasta" opcoes={[{ valor: 'A_RENOVAR', rotulo: ROTULO_DA_PASTA }]} marcados={filtros.pastaARenovar ? ['A_RENOVAR'] : []}
        aoMudar={(m) => mudar({ pastaARenovar: m.length > 0 })} />
    ),
    semNascimento: (
      <ChipsMultiplos<'SEM'> rotulo="Cadastro" opcoes={[{ valor: 'SEM', rotulo: ROTULO_SEM_NASCIMENTO }]} marcados={filtros.semNascimento ? ['SEM'] : []}
        aoMudar={(m) => mudar({ semNascimento: m.length > 0 })} />
    ),
    emAtraso: (
      <SegmentoDoFiltro<'TODAS' | 'EM_ATRASO'> rotulo="Cobrança" opcoes={[{ valor: 'TODAS', rotulo: 'Todas' }, { valor: 'EM_ATRASO', rotulo: 'Em atraso' }]}
        valor={filtros.emAtraso ? 'EM_ATRASO' : 'TODAS'} aoMudar={(v) => mudar({ emAtraso: v === 'EM_ATRASO' })} />
    ),
    ordem: null,
  };

  return (
    <View style={estilos.raiz}>
      <ChipsDoRascunho chips={chipsDoRascunho(filtros, visiveis, nomeDe, nomeDaTag)} aoTirar={(chave) => aoMudar(semOChipDoRascunho(filtros, chave))}
        aoLimpar={() => aoMudar(rascunhoLimpo(filtros))} />
      <View>
        {[...secoes.map((s) => ({
          chave: s.chave, titulo: s.titulo, ativos: ativosDaSecao(filtros, s), aberta: abertas.includes(s.chave),
          conteudo: s.filtros.filter(mostra).map((c) => (conteudo[c] ? <View key={c}>{conteudo[c]}</View> : null)),
        })), ...(secaoExtra ? [{ ...secaoExtra, aberta: secoes.length === 0 || secaoExtra.ativos > 0 }] : [])].map((s, i) => (
          <View key={s.chave} style={[estilos.secao, i > 0 && estilos.secaoSeguinte, i > 0 && { borderTopColor: cores.divisor }]}>
            <SecaoRecolhivel titulo={s.titulo} abertaInicial={s.aberta} rotuloAcessivel={nomeDaSecao(s.titulo, s.ativos)}
              aoLadoDoTitulo={s.ativos > 0 ? <ContagemDaSecao quantos={s.ativos} /> : undefined}>
              <View style={estilos.filtros}>{s.conteudo}</View>
            </SecaoRecolhivel>
          </View>
        ))}
      </View>
    </View>
  );
}

/** "Aluno, 2 filtros ligados" (o número do título vai ao leitor de tela junto do nome; o mesmo "ligado" do botão "Filtros"). */
export const nomeDaSecao = (titulo: string, ativos: number) =>
  ativos === 0 ? titulo : `${titulo}, ${ativos} ${ativos === 1 ? 'filtro ligado' : 'filtros ligados'}`;

/** O rótulo do filtro com a dica discreta de que aceita vários ("Acesso ao app · pode marcar vários"). */
function RotuloDoFiltro({ rotulo, varios }: { rotulo: string; varios?: boolean }) {
  const { cores } = useTema();
  return (
    <View style={estilos.rotulo}>
      <Texto variante="rotulo" cor={cores.texto}>{rotulo}</Texto>
      {varios ? <Texto variante="pequeno">· pode marcar vários</Texto> : null}
    </View>
  );
}

/** Contagem neutra ao lado do título da seção (a mesma pílula do botão "Filtros"). */
function ContagemDaSecao({ quantos }: { quantos: number }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.contagem, { backgroundColor: cores.superficie3 }]}>
      <Texto variante="pequeno" numerico cor={cores.texto} style={estilos.numero}>{String(quantos)}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: espaco(2) },
  cheio: { alignSelf: 'stretch' },
  // Entre seções, o divisor e mais espaço do que entre os filtros de dentro (que já é o dobro do rótulo para os chips).
  secao: { paddingBottom: espaco(1.5) },
  secaoSeguinte: { borderTopWidth: 1, paddingTop: espaco(1) },
  filtros: { gap: espaco(2.5), paddingTop: espaco(1) },
  filtro: { gap: espaco(1) },
  linhaDaAtualizacao: { gap: espaco(0.5) },
  rotulo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(0.75) },
  contagem: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  numero: { fontFamily: fontes.semi },
});
