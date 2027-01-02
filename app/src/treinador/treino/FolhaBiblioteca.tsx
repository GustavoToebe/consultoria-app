import { Plus } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { listarExercicios } from '../../api/rotas';
import type { Exercicio, ExercicioPlano } from '../../api/tipos';
import { podeSerAlternativa } from '../../dominio/alternativasDoExercicio';
import { useSessao } from '../../sessao/SessaoProvider';
import { FolhaCriarExercicio, type ExercicioManualDaMontagem } from './FolhaCriarExercicio';
import { filtrosAoAbrir, linhaDoManual, preFiltroDaTroca } from '../../dominio/escolhaDoExercicio';
import {
  chipsDosExercicios, coincideComABusca, contagemDosGrupos, contagemDosTipos, detalheDoExercicio, modalidadesExistentes, nomeDaModalidade, opcoesDeModalidade,
  passaNosFiltros, rotuloDoMostrar, SEM_FILTROS_DE_EXERCICIOS, semOFiltro, type FiltrosDeExercicios,
} from '../../dominio/exerciciosDaBiblioteca';
import { selecaoDepoisDoGrupo } from '../../dominio/filtrosDosCartoes';
import { comContagemDasModalidades } from '../../dominio/painelDeExercicios';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { DesenhoDaCaixa, LinhaDaLista } from '../../ui/LinhaDaLista';
import { Texto } from '../../ui/Texto';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { CHAVE_DOS_EXERCICIOS } from '../plano/cacheDosPlanos';
import { AlertaDeCuidado, useAlertasDaEscolha } from '../../ui/AlertaDeCuidado';
import { LADO_DA_MINIATURA, LegendaDasModalidades, LinhaDoExercicio, PainelDeExercicios } from '../biblioteca/ModalidadeDoExercicio';
import { FolhaDeEscolhaDaBiblioteca } from '../FolhaDeEscolhaDaBiblioteca';
import { FiltroDoTipoDeCardio } from './FiltroDoTipoDeCardio';

/** Compara sem acento e sem caixa ("rosca" acha "Rosca Direta"). */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Chave estável dos filtros (os conjuntos em ordem): o "Mostrar mais" e a linha ativa recomeçam quando ela muda. */
const chaveDosFiltros = (f: FiltrosDeExercicios) => JSON.stringify([[...f.grupos].sort(), [...f.modalidades].sort(), f.video, f.imagem, [...f.tiposDeCardio].sort()]);

/**
 * Escolher o exercício da biblioteca da consultoria (`docs/design-e-front.md`; a mesma linha, legenda e painel de filtros da
 * Biblioteca › Exercícios), na casca `FolhaDeEscolhaDaBiblioteca` (a mesma do alimento, 14/12). Também dá para usar só o
 * nome digitado, sem ligar à biblioteca: quando a busca não acha nenhum
 * exercício, a lista mostra só "Usar “texto” como exercício manual" (aí o progresso desse exercício não junta com outros planos). Com
 * `multiplo` (exercício novo de musculação) dá para marcar vários e adicionar de uma vez; sem ele (trocar um exercício, e
 * o cardio, que é sempre um só, 27.5) a escolha é uma e fecha a folha.
 * `aoEscolher` recebe sempre a lista, na ordem em que foram marcados. Com `cardio` ("+ Adicionar cardio", trocar um cardio
 * ou a alternativa de um cardio) a folha é "Escolher cardio": só os cardios da biblioteca, sem o filtro de modalidade, com
 * o "Tipo de cardio" no lugar do grupo muscular (que o cardio não tem, D13 de docs/planos/cardio-e-hiit.md) e a linha
 * "● Cardio · Escada". Os filtros (grupo muscular ou tipo de cardio em vários, modalidade, vídeo
 * e imagem) nunca abrem outro modal (item 10 de 28/11, `dominio/painelDeFiltrosDaEscolha`): com a janela de 1440 ou mais, o
 * painel fica sempre aberto ao lado da lista (sem X nem botão "Filtros"), a folha alarga e cada mudança vale na hora; de 1024 a 1439
 * ele entra por cima da lista na mesma folha, com o rascunho e o rodapé; abaixo, é a etapa da folha (`ui/EtapaDeFiltros`).
 * Por cima e na etapa, com o painel aberto, X, Esc, fundo e voltar fecham só ele e voltam à lista com a busca e as marcações
 * (aplicar outros filtros tira só o que não passa neles, com aviso: `selecaoDepoisDoGrupo`); ao lado, Esc e fundo fecham a
 * folha. Trocar exercício e Adicionar alternativa usam esta mesma folha.
 *
 * `atual` (trocar): a folha abre filtrada pelo grupo dele (no cardio, pelo tipo; um chip que se tira) e com a linha dele
 * marcada "Atual".
 * A lista é um `listbox` controlado pela busca (combobox da WAI-ARIA, como o `CampoDeTags`): ↑↓ andam pelas linhas à vista
 * (e a do manual), Enter escolhe (ou marca, em `multiplo`) e o foco fica na busca.
 *
 * `alternativaDe` ("Adicionar alternativa" do exercício): escolha única, só o que pode ser alternativa dele
 * (`podeSerAlternativa`: mesmo tipo, sem o principal nem as que já estão) e sem nome digitado (a alternativa é da biblioteca).
 */
/** O pré-filtro da troca ou, sem ele, o grupo que quem abre escolheu entre os da biblioteca. */
const preFiltroInicial = (pre: ReturnType<typeof preFiltroDaTroca>, grupos: readonly { valor: string }[], grupoInicial?: (grupos: readonly string[]) => string | null) =>
  pre.grupo || pre.tipoDeCardio || !grupoInicial ? pre : { ...pre, grupo: grupoInicial(grupos.map((g) => g.valor)) };

export function FolhaBiblioteca({
  visivel,
  multiplo = false,
  cardio = false,
  alternativaDe,
  atual,
  buscaInicial,
  grupoInicial,
  criarNaMontagem = false,
  soDaBiblioteca = false,
  soForca = false,
  aoEscolher,
  aoFechar,
}: {
  visivel: boolean;
  multiplo?: boolean;
  cardio?: boolean;
  alternativaDe?: ExercicioPlano;
  atual?: ExercicioPlano;
  /** A busca já preenchida ao abrir (Enter na busca da sessão vazia do modo Simples); sem ela, abre sem busca. */
  buscaInicial?: string;
  /** Sem `atual`: o grupo que a folha abre filtrado, escolhido entre os grupos da biblioteca (o "Corrigir" da importação). */
  grupoInicial?: (grupos: readonly string[]) => string | null;
  criarNaMontagem?: boolean;
  /** Quem abre precisa de um exercício da biblioteca (o do campeonato): sem a linha "Usar … como exercício manual". */
  soDaBiblioteca?: boolean;
  /** Só força (o plano novo do Over): cardio e mobilidade têm prescrição própria e se incluem no editor. */
  soForca?: boolean;
  aoEscolher: (escolhidos: (Exercicio | ExercicioManualDaMontagem)[]) => void;
  aoFechar: () => void;
}) {
  const { cores } = useTema();
  const { pode } = useSessao();
  // Editor do plano de um aluno: a escolha já mostra o que pede conferência (fora dele, nada).
  const alertaDe = useAlertasDaEscolha();
  const comAlerta = (exercicioId: string, linha: ReactElement) => (alertaDe(exercicioId) ? <View>{linha}<AlertaDeCuidado exercicioId={exercicioId} /></View> : linha);
  const [criar, setCriar] = useState<string | null>(null);
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set());
  // Quantos saíram da seleção no último Aplicar (fica até a próxima mudança de filtro ou o fechar).
  const [avisoDoGrupo, setAvisoDoGrupo] = useState<string | null>(null);
  const consulta = !criarNaMontagem || pode('BIBLIOTECA_LER');
  const { dados, erro, carregando, recarregar } = useCarregarDaSessao(visivel && consulta ? CHAVE_DOS_EXERCICIOS : null, () => listarExercicios());
  const daFolha = (consulta ? dados ?? [] : []).filter((e) => (alternativaDe ? podeSerAlternativa(alternativaDe, e) : soForca ? e.modalidade !== 'CARDIO' && (e.finalidade ?? 'MUSCULACAO') === 'MUSCULACAO' : !cardio || e.modalidade === 'CARDIO'));
  // O cardio não tem grupo muscular: o painel troca os grupos pelos tipos de cardio.
  const grupos = cardio ? [] : contagemDosGrupos(daFolha);
  const tipos = cardio ? contagemDosTipos(daFolha) : [];
  // Só se adiciona o que passa nos filtros: sai da seleção o resto. A frase nomeia o grupo quando ele é o único filtro.
  const aoAplicarFiltros = (f: FiltrosDeExercicios) => {
    const algum = chipsDosExercicios(f, grupos);
    const soUmGrupo = algum.length === 1 && f.grupos.size === 1 ? [...f.grupos][0] : null;
    const r = selecaoDepoisDoGrupo(marcados, algum.length ? new Set(daFolha.filter((e) => passaNosFiltros(e, f)).map((e) => e.id)) : null, soUmGrupo);
    setMarcados(r.marcados);
    setAvisoDoGrupo(r.aviso);
  };
  // Cada abertura começa sem nada marcado (estado derivado da prop, o padrão do React).
  const [estavaVisivel, setEstavaVisivel] = useState(visivel);
  if (visivel !== estavaVisivel) {
    setEstavaVisivel(visivel);
    if (!visivel) setCriar(null);
    if (!visivel) { setMarcados(new Set()); setAvisoDoGrupo(null); }
  }
  const assunto = cardio ? 'cardio' : 'exercícios';
  const alternar = (id: string, marcar: boolean) =>
    setMarcados((agora) => {
      const novo = new Set(agora);
      if (marcar) novo.add(id);
      else novo.delete(id);
      return novo;
    });
  /** Os marcados na ordem em que foram marcados (o `Set` guarda a ordem de inserção). */
  const marcadosEmOrdem = (): Exercicio[] => {
    const porId = new Map((dados ?? []).map((e) => [e.id, e]));
    return [...marcados].flatMap((id) => porId.get(id) ?? []);
  };
  const adicionar = () => aoEscolher(marcadosEmOrdem());

  // Os filtros: os mesmos seletores nos três modos (ao lado, numa coluna; por cima e na etapa, em duas a partir de 700 px).
  const seletores = (atual: FiltrosDeExercicios, mudar: (f: FiltrosDeExercicios) => void) => (
    <PainelDeExercicios atual={atual} mudar={mudar} grupos={grupos} comModalidade={!cardio}
      // O cardio não tem grupo muscular: o "Tipo de cardio" fica no lugar dele.
      esquerda={cardio ? <FiltroDoTipoDeCardio opcoes={tipos} marcados={atual.tiposDeCardio} aoMudar={(m) => mudar({ ...atual, tiposDeCardio: m })} /> : undefined}
      opcoesDeModalidades={comContagemDasModalidades(opcoesDeModalidade(modalidadesExistentes(daFolha), atual.modalidades), daFolha)} />
  );

  return (
    <FolhaDeEscolhaDaBiblioteca<Exercicio, FiltrosDeExercicios>
      visivel={visivel}
      titulo={alternativaDe ? 'Escolher alternativa' : cardio ? 'Escolher cardio' : 'Escolher exercício'}
      assunto={assunto}
      itens={!consulta || dados ? daFolha : null} erro={erro} carregando={carregando} recarregar={recarregar}
      idDe={(e) => e.id}
      filtrosAoAbrir={filtrosAoAbrir(preFiltroInicial(preFiltroDaTroca(atual, daFolha, cardio), grupos, grupoInicial))}
      limpo={SEM_FILTROS_DE_EXERCICIOS}
      chaveDosFiltros={chaveDosFiltros}
      chips={(f) => chipsDosExercicios(f, grupos)}
      semOFiltro={semOFiltro}
      passa={(e, f, busca) => passaNosFiltros(e, f) && coincideComABusca(e, busca, true)}
      seletores={seletores}
      rotuloDoMostrar={(n) => rotuloDoMostrar(n, cardio)}
      aoAplicarFiltros={aoAplicarFiltros}
      busca={{ rotulo: 'Buscar na biblioteca', placeholder: cardio ? 'Ex.: Esteira, bicicleta' : 'Nome, grupo ou equipamento', inicial: buscaInicial, enterKeyHint: multiplo ? 'done' : 'go' }}
      idAtual={atual?.exercicioId}
      rotuloDaLista={alternativaDe ? 'Exercícios para alternativa' : cardio ? 'Cardios da biblioteca' : 'Exercícios da biblioteca'}
      multiplo={multiplo}
      marcado={(e) => marcados.has(e.id)}
      rotuloDaOpcao={(e, doAtual) => [e.nome, `${nomeDaModalidade(e.modalidade)}${detalheDoExercicio(e) ? ` · ${detalheDoExercicio(e)}` : ''}`, doAtual ? 'atual' : '', alertaDe(e.id)?.texto].filter(Boolean).join(', ')}
      linha={(e, { ativa, atual: doAtual, marcado }) => comAlerta(e.id,
        <LinhaDoExercicio exercicio={e} marcado={ativa} antes={multiplo ? <DesenhoDaCaixa marcado={marcado} /> : undefined}
          selos={[...(e.criadoNaMontagem ? [{ texto: 'Criado na montagem', tipo: 'neutro' as const }] : []), ...(doAtual ? [{ texto: 'Atual', tipo: 'neutro' as const }] : [])]} />,
      )}
      linhaExtra={(resultados, busca) => {
        if (criarNaMontagem && (!alternativaDe || pode('BIBLIOTECA_ALTERAR'))) return {
          chave: 'criar', rotulo: busca.trim() ? `Criar “${busca.trim()}”` : 'Criar exercício', acionar: () => setCriar(busca.trim()),
          desenho: (ativa) => <LinhaDaLista titulo={busca.trim() ? `Criar “${busca.trim()}”` : 'Criar exercício'} marcado={ativa}
            valores={<Texto variante={resultados ? 'pequeno' : 'subtitulo'}>+ Adicionar um exercício novo</Texto>} />,
        };
        const manual = soDaBiblioteca ? null : linhaDoManual(busca, { alternativa: !!alternativaDe, cardio, resultados });
        return manual ? {
          chave: 'manual', rotulo: manual.rotulo, acionar: () => aoEscolher([...marcadosEmOrdem(), { nome: manual.nome }]),
          desenho: (ativa) => (
            <LinhaDaLista titulo={manual.texto} marcado={ativa}
              inicio={(
                <View style={estilos.inicio}>
                  {multiplo ? <View style={estilos.lugarDaCaixa} /> : null}
                  <View style={[estilos.mais, { borderColor: cores.divisor, backgroundColor: cores.superficie3 }]}><Plus size={22} color={cores.texto} strokeWidth={2.25} /></View>
                </View>
              )} />
          ),
        } : null;
      }}
      aoAcionar={(e) => (multiplo ? alternar(e.id, !marcados.has(e.id)) : aoEscolher([e]))}
      vazio={({ comFiltros, busca }) => (
        daFolha.length === 0
          ? alternativaDe ? 'Nenhum outro exercício do mesmo tipo na biblioteca. Cadastre ou importe na tela Biblioteca.'
            : cardio ? 'A biblioteca não tem cardio. Digite o nome (ex.: Esteira) para usar um cardio manual.'
              : `A biblioteca está vazia. Importe exercícios do catálogo na tela Biblioteca${soDaBiblioteca ? '' : ', ou digite o nome para usar um exercício manual'}.`
          : comFiltros && busca ? `Nenhum ${cardio ? 'cardio' : 'exercício'} com “${busca}” nesses filtros.`
            : comFiltros ? `Nenhum ${cardio ? 'cardio' : 'exercício'} com esses filtros.`
              : `Nenhum ${cardio ? 'cardio' : 'exercício'} com “${busca}” na biblioteca.`
      )}
      aviso={alternativaDe ? (
        <Texto variante="pequeno">{`Só aparecem exercícios da biblioteca do mesmo tipo de “${alternativaDe.nome || 'o exercício'}” (cardio só por cardio) que ainda não são alternativas dele.`}</Texto>
      ) : undefined}
      antesDaLista={({ visiveis, cortada }) => {
        // "Marcar" vale só para o que está na tela (os exibidos), nunca para o que o "Mostrar mais" ainda não trouxe.
        const todosMarcados = visiveis.length > 0 && visiveis.every((e) => marcados.has(e.id));
        const marcarOsVisiveis = () =>
          setMarcados((agora) => {
            const novo = new Set(agora);
            for (const e of visiveis) {
              if (todosMarcados) novo.delete(e.id);
              else novo.add(e.id);
            }
            return novo;
          });
        return (<>
          {multiplo && visiveis.length > 1 ? (
            <Botao rotulo={todosMarcados ? (cortada ? 'Desmarcar os exibidos' : 'Desmarcar todos os exercícios da lista') : cortada ? `Marcar os ${visiveis.length} exibidos` : `Marcar todos os ${visiveis.length} da lista`} tipo="fantasma" aoTocar={marcarOsVisiveis} />
          ) : null}
          {/* Na folha do cardio todas as linhas são Cardio: a legenda só repetiria isso. */}
          {visiveis.length && !cardio ? <LegendaDasModalidades modalidades={modalidadesExistentes(visiveis)} /> : null}
        </>);
      }}
      extraNaEtapa={multiplo && marcados.size > 0 ? (
        <Texto variante="pequeno">
          {marcados.size === 1 ? '1 exercício marcado' : `${marcados.size} exercícios marcados`}. Ao aplicar outros filtros, sai da seleção o que não passar neles.
        </Texto>
      ) : undefined}
      statusDoRodape={avisoDoGrupo ? <Texto variante="pequeno" role="status">{avisoDoGrupo}</Texto> : undefined}
      rodape={multiplo ? (
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo={marcados.size > 1 ? `Adicionar ${marcados.size} exercícios` : 'Adicionar exercício'}
            aoTocar={adicionar} desabilitado={marcados.size === 0} motivo="Marque ao menos um exercício." />
        </>
      ) : undefined}
      sobreposta={visivel && criar !== null ? <FolhaCriarExercicio inicial={criar} cardio={cardio || alternativaDe?.modalidade === 'CARDIO'}
      permitirLocal={!alternativaDe} aceita={(e) => alternativaDe ? podeSerAlternativa(alternativaDe, e) : !cardio || e.modalidade === 'CARDIO'}
      aoFechar={() => setCriar(null)} aoUsar={(e) => aoEscolher([...marcadosEmOrdem(), e])} /> : null}
      aoFechar={aoFechar} />
  );
}

const estilos = StyleSheet.create({
  inicio: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  // O lugar da caixa desenhada (24 px) na escolha de vários: o "+" alinha com as miniaturas de cima.
  lugarDaCaixa: { width: 24 },
  mais: { width: LADO_DA_MINIATURA, height: LADO_DA_MINIATURA, borderWidth: 1, borderRadius: RAIO, alignItems: 'center', justifyContent: 'center' },
});
