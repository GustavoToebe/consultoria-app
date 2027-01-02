import { Permitido } from '../../../ui/Permitido';
import { useSessao } from '../../../sessao/SessaoProvider';
import { preCarregarResumoDaFicha } from '../../../treinador/preCarregarDaFicha';
import { EntradaEmCascata, usePrimeiraLista } from '../../../ui/EntradaEmCascata';
import { router, useLocalSearchParams } from 'expo-router';
import { ClipboardPaste, ExternalLink, Pencil, Plus } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { ResponsavelEquipe } from '../../../api/equipeTipos';
import { idsDoFiltro } from '../../../api/convitesEmLote';
import { obterConfiguracaoDaGamificacao } from '../../../api/gamificacao';
import { listarAlunos, responsaveisEquipe } from '../../../api/rotas';
import { listarTagsDeAlunos } from '../../../api/tagsDeAlunos';
import type { AlunoResumo } from '../../../api/tipos';
import { statusAtualizacaoTreinador } from '../../../dominio/atualizacao';
import { SEM_DADO } from '../../../dominio/formatos';
import { agruparAlunos, colunasDaLista, metadadosDaLinha, primeiroNome, ultimoRegistroDaLinha, vazioDaLista, type TomDoGrupo } from '../../../dominio/gruposDeAlunos';
import { textoDaSelecao } from '../../../dominio/loteDeAlunos';
import { acoesPermitidas } from '../../../dominio/manutencaoColetiva';
import {
  chaveDosFiltros, chipsDosFiltros, filtrosVisiveis, lerDoEndereco, paraEndereco, pedidoDaApi, permissoesDosFiltros, SEM_FILTROS,
  ATALHOS_DE_FASE, juntarFases, CHAVES_DO_ENDERECO, ORDENS, rascunhoLimpo, semOFiltro, semOQueNaoPode, type ChaveDoFiltro, type FiltrosDeAlunos, type ParametrosDoEndereco,
} from '../../../dominio/filtrosDeAlunos';
import { motivoVisivel } from '../../../dominio/acessoAoApp';
import { linkParaFalarComOTreinador } from '../../../dominio/contatoDaConsultoria';
import { selosDeExcecaoDoAluno } from '../../../dominio/selosDaLinhaDeAluno';
import { SELECAO_DE_ALUNOS, selecaoDepoisDosFiltros } from '../../../dominio/painelDeFiltros';
import { abrirEmNovaJanela } from '../../../desktop/gerenciadorDeJanelas';
import { ehDesktop } from '../../../plataforma/ambiente';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, LARGURA_LISTA, LARGURA_MENU_LATERAL } from '../../../tema/tokens';
import { BotaoDoWhatsApp } from '../../../treinador/BotaoDoWhatsApp';
import { ICONE_DO_SELO } from '../../../treinador/iconesDosSelos';
import { SeletoresDosFiltrosDeAlunos } from '../../../treinador/SeletoresDosFiltrosDeAlunos';
import { SelosETagsDaLinha, useMaisTagsDaLinha } from '../../../treinador/SelosETagsDaLinha';
import { rotuloDasTagsNaLinha } from '../../../treinador/tags/textosDasTags';
import { BarraDeFiltros } from '../../../ui/BarraDeFiltros';
import { ALVOS_DO_TUTORIAL } from '../../../dominio/tutorial';
import { BarraDeLote } from '../../../ui/BarraDeLote';
import { FolhaColarLista } from '../../../treinador/alunos/FolhaColarLista';
import { ManutencaoColetiva } from '../../../treinador/alunos/ManutencaoColetiva';
import { useAviso } from '../../../ui/Aviso';
import { Botao } from '../../../ui/Botao';
import { Cabecalho } from '../../../ui/Cabecalho';
import { Cartao } from '../../../ui/Cartao';
import { ChipsMultiplos } from '../../../ui/ChipsDeFiltro';
import { Escolha } from '../../../ui/Escolha';
import { Esqueleto } from '../../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../../ui/Estados';
import { textoDoErro } from '../../../ui/erros';
import { IconeBotao } from '../../../ui/IconeBotao';
import { CabecalhoDasColunas, LARGURA_DAS_COLUNAS, LinhaDaLista, ListaDeLinhas, type CelulasDaLinha, type ColunaDaLista, type SeloDaLinha } from '../../../ui/LinhaDaLista';
import { Selo } from '../../../ui/Selo';
import { Tela } from '../../../ui/Tela';
import { Texto } from '../../../ui/Texto';
import { guardarPercurso } from '../../../ui/percursoDaLista';
import { useAtrasado } from '../../../ui/useCarregar';
import { useCarregarDaSessao } from '../../../ui/cacheDaSessao';
import { BolinhaDoGrupo, CelulaDoAluno, estiloDoUltimo, GradeDeGrupos } from '../../../treinador/GruposDaLista';

const TAMANHO_PAGINA = 30;

/**
 * Colunas da lista no PC (guia de 11/11, pág. 18, e a grade da prévia `visual-vendavel`): a situação logo depois do nome
 * e o resto em colunas estáveis. O mínimo do nome dá lugar ao segundo botão da linha: em 1024 px as outras não perdem espaço.
 */
const COLUNAS: readonly ColunaDaLista[] = [
  { chave: 'aluno', rotulo: 'Aluno', peso: 2, minima: 172 },
  { chave: 'atualizacao', rotulo: 'Atualização', peso: 1.5 },
  { chave: 'plano', rotulo: 'Plano em uso', peso: 1.3 },
  { chave: 'ultimo', rotulo: 'Último registro', peso: 1 },
  { chave: 'responsavel', rotulo: 'Responsável', peso: 1 },
];

export default function Alunos() {
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const { pode, perfilEquipe, usuario, pagamentosHabilitados, soAlunosProprios } = useSessao();
  const { avisar } = useAviso();
  // Modo "Selecionar" (ações em lote): os marcados valem entre páginas, mas mudar busca ou filtro limpa a marcação.
  const [selecionando, setSelecionando] = useState(false);
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set());
  const [manutencaoAberta, setManutencaoAberta] = useState(false);
  const [colarAberto, setColarAberto] = useState(false);
  // A coleta de "Marcar todos do filtro", que pagina a lista.
  const [coletando, setColetando] = useState(false);
  // Sobe a cada mudança de busca, filtro ou saída da seleção: a coleta que volta depois disso é descartada.
  const geracaoDaSelecao = useRef(0);
  // Sem as duas permissões a API manda a atualização nula: um grupo só ("Alunos") e sem a coluna Atualização.
  const veAtualizacao = pode('ATUALIZACAO_LER') && pode('ALUNO_SENSIVEL_LER');
  const podeEditar = pode('ALUNO_ALTERAR');
  // O Selecionar existe para a Manutenção coletiva: só aparece se o perfil pode aplicar ao menos uma das ações dela.
  const podeSelecionar = acoesPermitidas({ pode, financeiroLigado: !!pagamentosHabilitados, soAlunosProprios }).length > 0;
  const veRegistro = pode('REGISTRO_LER');
  // Nome do responsável (primeiro nome) pela rota que já existe; se falhar, a coluna fica "—" e a lista segue.
  const responsaveis = useCarregarDaSessao(`responsaveis-da-lista:${usuario?.id}`, () => responsaveisEquipe().catch((): ResponsavelEquipe[] => []), { validade: 0 }).dados ?? [];
  const nomeDoResponsavel = (id: string | null | undefined) => {
    const r = id ? responsaveis.find((x) => x.id === id) : undefined;
    return r ? primeiroNome(r.nome) : null;
  };
  // Filtros no endereço (`dominio/filtrosDeAlunos`): o Início abre a lista já filtrada e o voltar sai da tela.
  // Quem não tem acesso total começa nos próprios alunos, como antes; filtro sem a permissão é ignorado.
  const comecaEmMeus = !perfilEquipe?.acessoTotal;
  // "Em atraso" e a ordem por atraso só com `FINANCEIRO_LER` e o financeiro ligado (sem a permissão a API dá 403).
  // Elo: as chaves da gamificação só para quem pode vê-las. Enquanto carregam, o filtro do endereço vale; o seletor só
  // aparece com "ligada" confirmada e o filtro sai quando a resposta diz "desligada".
  const gamificacao = useCarregarDaSessao(pode('COMUNIDADE_MODERAR') ? `gamificacao-da-lista:${usuario?.id}` : null, () => obterConfiguracaoDaGamificacao(), { validade: 0 }).dados;
  const permissoes = permissoesDosFiltros(pode, !!pagamentosHabilitados, gamificacao?.gamificacaoAtiva !== false);
  const soProprios = soAlunosProprios;
  // Com a trava a API força "Meus" (D6 de `docs/planos/permissoes-da-equipe-01-12.md`): o filtro de responsável não tem o que escolher.
  const visiveis = filtrosVisiveis(permissoes).filter((c) => (!soProprios || c !== 'responsavel') && (c !== 'patente' || !!gamificacao?.gamificacaoAtiva));
  const parametros = useLocalSearchParams<Record<keyof ParametrosDoEndereco, string | string[]>>();
  const filtros = semOQueNaoPode(lerDoEndereco(parametros, comecaEmMeus), permissoes);
  const chaveFiltros = chaveDosFiltros(filtros);
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(0);
  const termo = useAtrasado(busca.trim(), 300);
  // Cache da sessão (só em memória, da conta): voltar à lista mostra a página de antes na hora e a revalida por trás.
  const { dados, erro, carregando, recarregar, dadosDeOutraChave } = useCarregarDaSessao(`alunos:${usuario?.id}|${termo}|${chaveFiltros}|${pagina}`, () =>
    listarAlunos({ busca: termo, pagina, filtros: pedidoDaApi(filtros, usuario?.id) }), { validade: 0, aoVoltar: !selecionando },
  );
  const animar = usePrimeiraLista(!!dados, `${termo}|${chaveFiltros}|${pagina}`);
  const limparSelecao = () => { geracaoDaSelecao.current++; setPagina(0); setMarcados(new Set()); };
  // Buscar também limpa o lote, e a pessoa é avisada (como em Cobranças), só se havia algo marcado.
  const mudarBusca = (texto: string) => {
    if (marcados.size > 0) avisar('A seleção de alunos foi limpa porque a lista mudou.', 'neutro');
    setBusca(texto);
    limparSelecao();
  };
  // Aplicar troca o endereço sem empilhar histórico (o voltar sai da tela) e volta à página 1; os mesmos filtros (a chave
  // inclui o responsável) não fazem nada. `setParams`, não `router.replace`: o replace troca a rota inteira e a tela
  // perderia a busca digitada. Chave que sai vai como `undefined` (o setParams junta com os parâmetros de antes).
  const aplicar = (novos: FiltrosDeAlunos) => {
    const depois = chaveDosFiltros(novos);
    if (depois === chaveFiltros) return;
    const { aviso } = selecaoDepoisDosFiltros([...marcados], chaveFiltros, depois, SELECAO_DE_ALUNOS);
    if (aviso) avisar(aviso, 'neutro');
    limparSelecao();
    const params = paraEndereco(novos, comecaEmMeus);
    router.setParams(Object.fromEntries(CHAVES_DO_ENDERECO.map((k) => [k, params[k]])));
  };
  const sairDaSelecao = () => { geracaoDaSelecao.current++; setSelecionando(false); setMarcados(new Set()); };
  // Filtro novo carregando: a lista à vista é a do anterior; nada se marca nela (nem por teclado).
  const alternar = (id: string) => {
    if (dadosDeOutraChave) return;
    const novo = new Set(marcados);
    if (novo.has(id)) novo.delete(id); else novo.add(id);
    setMarcados(novo);
  };
  const marcarOsVisiveis = () => {
    if (dadosDeOutraChave) return;
    setMarcados(new Set([...marcados, ...(dados?.itens ?? []).map((a) => a.id)]));
  };
  // Todos do filtro, também das páginas não carregadas (sem teto: a Manutenção coletiva fatia em chamadas de 100).
  const marcarTodosDoFiltro = () => {
    if (dadosDeOutraChave || coletando) return;
    const geracao = geracaoDaSelecao.current;
    setColetando(true);
    idsDoFiltro({ busca: termo, filtros: pedidoDaApi(filtros, usuario?.id) }).then(
      (ids) => { if (geracao === geracaoDaSelecao.current) setMarcados(new Set(ids)); },
      (e: unknown) => { if (geracao === geracaoDaSelecao.current) avisar(textoDoErro(e), 'perigo'); },
    ).finally(() => setColetando(false));
  };
  const paginas = dados ? Math.max(1, Math.ceil(dados.total / TAMANHO_PAGINA)) : 1;
  // Grupos da página que veio (D1): Para revisar, Atrasados, Em dia e Sem pasta com período; grupo vazio não aparece. Na ordem
  // por atraso, um grupo só: agrupar pela atualização embaralharia a ordem que o servidor mandou.
  const grupos = agruparAlunos(dados?.itens ?? [], veAtualizacao && filtros.ordem !== 'ATRASO');
  // As setas de aluno da ficha andam nesta mesma lista: a ordem da tela, com a busca e os filtros.
  const lembrarOPercurso = (alunoId: string) => guardarPercurso({
    busca: termo, filtros: pedidoDaApi(filtros, usuario?.id), agrupada: veAtualizacao && filtros.ordem !== 'ATRASO', pagina, tamanho: TAMANHO_PAGINA,
    total: dados?.total ?? 0, ids: grupos.flatMap((g) => g.itens.map((a) => a.id)), atual: alunoId,
  });
  // Sem ver atualizações a API manda `atualizacao` nula (coluna "—" em toda linha); sem REGISTRO_LER, "Último registro" não existe (N2).
  const colunas = colunasDaLista(COLUNAS, { atualizacao: veAtualizacao, registro: veRegistro });
  // A entrada em cascata segue a ordem da tela, de um grupo para o outro.
  const inicios = grupos.map((_, i) => grupos.slice(0, i).reduce((n, g) => n + g.itens.length, 0));
  const nomeCompleto = (id: string) => responsaveis.find((r) => r.id === id)?.nome ?? null;
  // Tags da consultoria para o seletor e os nomes do "Filtrando:" (id que não está nela = "Outra tag"). Falha aqui não
  // derruba a lista: o seletor some e o painel avisa.
  const tagsDaConsultoria = useCarregarDaSessao(`tags-da-lista-de-alunos:${usuario?.id}`, () => listarTagsDeAlunos(), { validade: 0 });
  const nomeDaTag = (id: string) => tagsDaConsultoria.dados?.find((t) => t.id === id)?.nome ?? null;
  const chips = chipsDosFiltros(filtros, nomeCompleto, nomeDaTag);
  const vazio = vazioDaLista({ termo, chaves: chips.map((c) => c.chave), responsaveis: filtros.responsaveis, soProprios });
  // Tela larga: revisão (24/11): com espaço para duas listas inteiras, os cartões de grupo vão em duas colunas
  // (`GradeDeGrupos`, a mesma do Sem registro); senão, um embaixo do outro como sempre.
  const cartaoDoGrupo = (gi: number, ultimoDaColuna: boolean) => {
    const g = grupos[gi];
    return (
    <Cartao key={g.chave} style={estiloDoUltimo(ultimoDaColuna)} titulo={g.titulo} descricao={g.resumo} marcador={g.tom ? <Bolinha tom={g.tom} /> : undefined}>
      <CabecalhoDasColunas colunas={colunas} marcar={selecionando} aoLado={selecionando ? 0 : botoesDaLinha(podeEditar, true)} />
      <ListaDeLinhas emColunas>
        {g.itens.map((a, i) => (
          <EntradaEmCascata key={a.id} indice={inicios[gi] + i} animar={animar}>
            <LinhaAluno aluno={a} colunas={colunas} responsavel={nomeDoResponsavel(a.responsavelId)} podeEditar={podeEditar} veRegistro={veRegistro} veFinanceiro={pode('FINANCEIRO_LER')}
              selecionando={selecionando} marcado={marcados.has(a.id)} aoMarcar={() => alternar(a.id)} aoIrParaAFicha={() => lembrarOPercurso(a.id)} />
          </EntradaEmCascata>
        ))}
      </ListaDeLinhas>
    </Cartao>
    );
  };

  return (
    <View style={estilos.raiz}>
    <Tela bordas={['top']} largura={LARGURA_LISTA}>
      <Cabecalho
        titulo="Alunos"
        mostrarMarca="celular"
        descricao="Busque e filtre quem você acompanha, cadastre um aluno novo, aja em vários de uma vez e abra a ficha para ver e montar os planos."
        acoes={
          <View style={estilos.acoesDoTopo}>
            {podeSelecionar ? (
              <Botao rotulo={selecionando ? 'Sair da seleção' : 'Selecionar'} tipo="secundario" aoTocar={() => (selecionando ? sairDaSelecao() : setSelecionando(true))} />
            ) : null}
            {/* Só na web: o envio monta o arquivo na memória do navegador (09/12). */}
            {Platform.OS === 'web' ? <Permitido codigo="ALUNO_ALTERAR"><Botao rotulo="Colar lista" tipo="secundario" Icone={ClipboardPaste}
              rotuloAcessivel="Colar lista de alunos: preencher e-mails e liberar acesso" aoTocar={() => setColarAberto(true)} /></Permitido> : null}
            <Permitido codigo="ALUNO_ALTERAR"><Botao
              rotulo="Novo aluno"
              Icone={Plus}
              aoTocar={() => router.push('/treinador/alunos/novo')}
            /></Permitido>
          </View>
        }
      />
      {/* Busca → "Filtros" (painel lateral, `docs/planos/filtros-laterais.md`) → "Filtrando:". "Para revisar" e
          "Atrasados" ficam também à vista (31/12): são o filtro Atualização do painel, no mesmo endereço, não um segundo filtro (D10). */}
      <BarraDeFiltros
        busca={{ valor: busca, aoMudar: mudarBusca, rotulo: 'Buscar nome do aluno',
          ...(celular ? { placeholder: 'Buscar nome do aluno', campo: { rotuloOculto: true } } : null) }}
        // No celular o `entre` vazio só estreita a busca (como em Cobranças): com a contagem, o "Filtros" descia de linha e os atalhos pulavam.
        entre={celular ? <></> : undefined}
        valor={filtros}
        aoAplicar={aplicar}
        limpo={SEM_FILTROS}
        chips={chips}
        aoTirar={(chave) => aplicar(semOFiltro(filtros, chave as ChaveDoFiltro))}
        painelLateral={{ titulo: 'Filtros de alunos', rodape: 'limparEMostrar', limpar: rascunhoLimpo }}
        alvo={ALVOS_DO_TUTORIAL.filtrosDosAlunos}
        resultado={{ itens: { um: 'aluno', varios: 'alunos' }, total: dadosDeOutraChave ? undefined : dados?.total, buscar: (r) => listarAlunos({ busca: termo, pagina: 0, filtros: pedidoDaApi(r, usuario?.id) }).then((p) => p.total) }}
        seletores={(atuais, mudar) => (
          <SeletoresDosFiltrosDeAlunos visiveis={visiveis} filtros={atuais} aoMudar={mudar} responsaveis={responsaveis} usuarioId={usuario?.id}
            tags={tagsDaConsultoria.dados ?? null} tagsFalharam={!!tagsDaConsultoria.erro} nomeDe={nomeCompleto} nomeDaTag={nomeDaTag} />
        )}
        // A ordem não é filtro do painel: aplica na hora, pelo mesmo `aplicar` (endereço `ordem`, volta à página 1).
        depois={visiveis.includes('atualizacao') || visiveis.includes('ordem') ? (
          <>
            {visiveis.includes('atualizacao') ? (
              <ChipsMultiplos rotulo="Atalhos da atualização" rotuloVisivel={false} opcoes={ATALHOS_DE_FASE} marcados={filtros.atualizacao}
                aoMudar={(marcados) => aplicar({ ...filtros, atualizacao: juntarFases(filtros.atualizacao, ATALHOS_DE_FASE, marcados) })} />
            ) : null}
            {visiveis.includes('ordem') ? (
              <Escolha rotulo="Ordenar por" opcoes={[...ORDENS]} valor={filtros.ordem} aoMudar={(ordem) => aplicar({ ...filtros, ordem })} />
            ) : null}
          </>
        ) : undefined}
      />
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {!dados && carregando ? <Esqueleto /> : null}
      {dados && dados.itens.length === 0 ? (
        <Vazio
          titulo={vazio.titulo}
          texto={vazio.texto}
          acao={vazio.verTodos ? { rotulo: 'Ver todos os alunos', aoTocar: () => aplicar(semOFiltro(filtros, 'responsavel')) }
            : termo || chips.length || !podeEditar ? undefined : { rotulo: 'Cadastrar aluno', aoTocar: () => router.push('/treinador/alunos/novo') }}
        />
      ) : null}
      {/* Filtro novo ainda carregando: as linhas à vista são do anterior; esmaecidas e sem toque, como em Cobranças. */}
      <GradeDeGrupos linhas={grupos.map((g) => g.itens.length)} cartao={cartaoDoGrupo} esmaecido={carregando && !!dados} travado={dadosDeOutraChave} />
      {dados && paginas > 1 ? (
        <View style={estilos.paginacao}>
          <Botao rotulo="Anterior" tipo="secundario" desabilitado={pagina === 0} aoTocar={() => setPagina(pagina - 1)} />
          <Texto variante="suave">
            Página {pagina + 1} de {paginas} · {dados.total} alunos
          </Texto>
          <Botao
            rotulo="Próxima"
            tipo="secundario"
            desabilitado={pagina + 1 >= paginas}
            aoTocar={() => setPagina(pagina + 1)}
          />
        </View>
      ) : null}
    </Tela>
    {/* No modo Selecionar a barra fica fixa embaixo: a contagem e as ações não somem ao rolar a lista. */}
    {selecionando ? (
      <BarraDeLote texto={textoDaSelecao(marcados.size)}>
        <Botao rotulo="Marcar visíveis" tipo="secundario" desabilitado={!dados || dados.itens.length === 0 || dadosDeOutraChave} motivo={dadosDeOutraChave ? 'Carregando o filtro novo.' : undefined} aoTocar={marcarOsVisiveis} />
        {dados && dados.total > dados.itens.length ? (
          <Botao rotulo={`Marcar todos do filtro (${dados.total})`} tipo="secundario" carregando={coletando}
            desabilitado={dadosDeOutraChave} motivo="Carregando o filtro novo." aoTocar={marcarTodosDoFiltro} />
        ) : null}
        {marcados.size > 0 ? <Botao rotulo="Limpar marcação" tipo="fantasma" aoTocar={() => setMarcados(new Set())} /> : null}
        <Botao rotulo="Manutenção coletiva" desabilitado={marcados.size === 0} motivo="Marque ao menos um aluno." aoTocar={() => setManutencaoAberta(true)} />
      </BarraDeLote>
    ) : null}
    {colarAberto ? <FolhaColarLista aoFechar={() => setColarAberto(false)} aoConcluir={() => { setColarAberto(false); recarregar(); }} /> : null}
    {/* A folha fotografa os marcados ao abrir; fechar sem aplicar mantém a seleção, aplicar recarrega e sai dela. */}
    {manutencaoAberta ? (
      <ManutencaoColetiva alunoIds={[...marcados]} aoFechar={() => setManutencaoAberta(false)}
        aoConcluir={() => { setManutencaoAberta(false); sairDaSelecao(); recarregar(); }} />
    ) : null}
    </View>
  );
}

/** Bolinha na cor do estado na faixa do grupo (`BolinhaDoGrupo`, a mesma do Sem registro). */
function Bolinha({ tom }: { tom: TomDoGrupo }) {
  const { cores } = useTema();
  return <BolinhaDoGrupo cor={cores[tom]} />;
}

interface PropsDaLinhaAluno {
  aluno: AlunoResumo;
  colunas: readonly ColunaDaLista[];
  /** Primeiro nome do responsável; nulo = "—". */
  responsavel: string | null;
  podeEditar: boolean;
  veRegistro: boolean;
  /** `FINANCEIRO_LER`: sem ele o `ATRASO` aparece como "Acesso desativado" (`dominio/acessoAoApp.motivoVisivel`). */
  veFinanceiro: boolean;
  selecionando: boolean;
  marcado: boolean;
  aoMarcar: () => void;
  /** Antes de abrir a ficha por aqui: guarda a ordem da lista para as setas de aluno. */
  aoIrParaAFicha: () => void;
}

/** Quantos botões a linha tem ao lado: WhatsApp, abrir em janela (só no aplicativo de computador) e lápis. */
const botoesDaLinha = (podeEditar: boolean, whatsApp: boolean) => Number(whatsApp) + Number(ehDesktop()) + Number(podeEditar);

/**
 * Uma linha da lista (D2 e D3): no PC, colunas Aluno (iniciais, nome e só os selos de exceção, "Atraso de N dias", "Inativo" e "Sem
 * acesso"), Atualização, Plano em uso, Último registro e Responsável; no celular, o aluno em cima e uma linha com o plano
 * e o último registro, mais o selo da atualização. A linha é o link para a ficha; o WhatsApp (só com telefone válido) e
 * o lápis (editar cadastro) ficam antes da seta, fora do link. No PC a linha é linha de tabela (divisória e realce, sem caixa). No Selecionar a linha inteira
 * vira a caixa de marcar (sem link, sem botões).
 */
function LinhaAluno({ aluno, colunas, responsavel, podeEditar, veRegistro, veFinanceiro, selecionando, marcado, aoMarcar, aoIrParaAFicha }: PropsDaLinhaAluno) {
  const { pode } = useSessao();
  const { width } = useWindowDimensions();
  const atualizacao = aluno.atualizacao ? statusAtualizacaoTreinador(aluno.atualizacao) : null;
  const ultimo = ultimoRegistroDaLinha(aluno.ultimoRegistro);
  const plano = aluno.planoAtivo?.titulo ?? null;
  const tags = aluno.tags ?? [];
  // A pílula do atraso diz quantos dias (`diasDeAtraso` do `GET /alunos`, nulo sem FINANCEIRO_LER) e usa o `perigo` da cobrança vencida, sem cor nova.
  const excecoes = selosDeExcecaoDoAluno({ ativo: aluno.ativo, temAcesso: aluno.temAcesso, diasDeAtraso: aluno.diasDeAtraso, acessoDesativadoMotivo: motivoVisivel(aluno.acessoDesativadoMotivo, veFinanceiro) });
  // O "+N" das tags é um botão próprio (abre a lista das outras), irmão do link da linha; no Selecionar fica só o texto.
  const maisTags = useMaisTagsDaLinha(tags, aluno.nome);
  const seloDaAtualizacao: SeloDaLinha | null = atualizacao
    ? { texto: atualizacao.texto, tipo: atualizacao.tipo, Icone: ICONE_DO_SELO[atualizacao.tipo] }
    : null;
  const celulas: CelulasDaLinha = {
    aluno: (
      <CelulaDoAluno nome={aluno.nome}>
        <SelosETagsDaLinha selos={excecoes} tags={tags} mais={selecionando ? undefined : maisTags.desenho} prenderMais={maisTags.prender} />
      </CelulaDoAluno>
    ),
    plano: plano ? <Texto numberOfLines={2}>{plano}</Texto> : <Texto variante="suave">Sem plano ativo</Texto>,
    // Na coluna o cabeçalho já diz "Atualização": vale o `curto` ("Para revisar"), que cabe numa linha; empilhado
    // (celular), o selo da linha leva o `texto`. A linha em volta alinha o selo à esquerda, como o rótulo da coluna.
    atualizacao: atualizacao && seloDaAtualizacao
      ? <View style={estilos.inicioDaCelula}><Selo texto={atualizacao.curto} tipo={seloDaAtualizacao.tipo} Icone={seloDaAtualizacao.Icone} /></View>
      : <Texto variante="suave">{SEM_DADO}</Texto>,
    ultimo: <Texto numerico cor={ultimo.suave ? 'suave' : undefined} numberOfLines={1}>{ultimo.texto}</Texto>,
    responsavel: <Texto numberOfLines={1} cor={responsavel ? undefined : 'suave'}>{responsavel ?? SEM_DADO}</Texto>,
  };
  // Celular: o que as colunas mostram vira uma linha de metadados e o selo da atualização embaixo do nome.
  const metadados = metadadosDaLinha(plano, aluno.ultimoRegistro, veRegistro);
  // A pílula do atraso já vai na célula do aluno com as outras exceções (também empilhada); aqui só a da atualização.
  const selos = seloDaAtualizacao ? [seloDaAtualizacao] : [];
  const comColunas = { definicao: colunas, celulas };
  if (selecionando) {
    return <LinhaDaLista titulo={aluno.nome} metadados={metadados} selos={selos} colunas={comColunas} rotulo={aluno.nome} marcar={{ marcado, aoMudar: aoMarcar }} />;
  }
  const ficha = `/treinador/alunos/${aluno.id}` as const;
  // O nome acessível começa por "Abrir <nome>" e diz o que as colunas mostram (o leitor de tela lê o rótulo do link). As
  // tags escondidas não entram: quem as diz é o botão "+N", logo depois do link.
  const rotulo = [
    `Abrir ${aluno.nome}`,
    atualizacao?.texto,
    ...excecoes.map((s) => s.texto),
    rotuloDasTagsNaLinha(tags),
    plano ?? 'Sem plano ativo',
    veRegistro ? (aluno.ultimoRegistro ? `Último registro: ${ultimo.texto.toLowerCase()}` : ultimo.texto) : null,
    responsavel ? `Responsável: ${responsavel}` : null,
  ].filter(Boolean).join('. ');
  const noDesktop = ehDesktop();
  // Em colunas o lugar do WhatsApp existe em toda linha, para as colunas alinharem; empilhada, só em quem tem telefone válido.
  const botoes = botoesDaLinha(podeEditar, width >= LARGURA_DAS_COLUNAS || !!linkParaFalarComOTreinador(aluno.telefone));
  const acoesDaLinha = botoes > 0 ? (
    <View style={estilos.acoesDaLinha}>
      <BotaoDoWhatsApp telefone={aluno.telefone} rotulo={`Conversar com ${aluno.nome} no WhatsApp`} dica="Abrir WhatsApp" />
      {noDesktop ? (
        <IconeBotao
          moldura
          Icone={ExternalLink}
          rotulo="Abrir ficha em nova janela"
          aoTocar={() => void abrirEmNovaJanela({ rota: `/treinador/alunos/${aluno.id}`, titulo: 'ficha', tipo: 'auxiliar', recursoId: aluno.id })}
        />
      ) : null}
      {podeEditar ? (
        <IconeBotao moldura Icone={Pencil} rotulo={`Editar cadastro de ${aluno.nome}`}
          aoTocar={() => { aoIrParaAFicha(); router.push({ pathname: '/treinador/alunos/[id]', params: { id: aluno.id, editar: '1' } }); }} />
      ) : null}
    </View>
  ) : undefined;
  return (
    <LinhaDaLista
      titulo={aluno.nome}
      metadados={metadados}
      selos={selos}
      colunas={comColunas}
      href={ficha}
      aoAbrir={() => { aoIrParaAFicha(); router.push(ficha); }}
      // Parou em cima: o cabeçalho e o Resumo da ficha já vêm para o cache da sessão (texto D, 15/12).
      aoPararEmCima={() => preCarregarResumoDaFicha(aluno.id, pode)}
      rotulo={rotulo}
      aoLado={acoesDaLinha}
      botoesAoLado={botoes}>
      {maisTags.sobreposicao}
    </LinhaDaLista>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  acoesDoTopo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  acoesDaLinha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  inicioDaCelula: { flexDirection: 'row' },
  paginacao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), flexWrap: 'wrap' },
});
