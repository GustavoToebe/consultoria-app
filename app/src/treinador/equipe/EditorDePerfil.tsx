import { router, type Href } from 'expo-router';
import { Eye, EyeOff, Lock } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import * as api from '../../api/rotas';
import type { PerfilEquipe, PermissaoEquipe } from '../../api/equipeTipos';
import {
  arranjoDaPagina, contagemNoIndice, estadoDaSecao, filtrarMatriz, LARGURA_DO_INDICE, montarMatriz, perfilAlterado, resumoDasPermissoes, rotulosDaMatriz,
  textoDoUso, VAO_DAS_COLUNAS,
} from '../../dominio/matrizDePermissoes';
import { permissaoMarcavel } from '../../dominio/perfilEquipe';
import { semAcento } from '../../dominio/telas';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_LISTA } from '../../tema/tokens';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho, type PassoDaTrilha } from '../../ui/Cabecalho';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { useGuardaDeSaida, useSaidaGuardada, useSairSemPerguntar } from '../../ui/GuardaDeSaida';
import { IndiceDeSecoes, type ItemDeSecao } from '../../ui/IndiceDeSecoes';
import { useSecaoVisivel } from '../../ui/IndiceDosTermos';
import { Alerta, Vazio } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { useRolagem } from '../../ui/RolagemComTopo';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { useSecoesAbertas } from '../../ui/useSecoesAbertas';
import { IndicadorDeSalvamento } from '../plano/IndicadorDeSalvamento';
import { SecaoDePermissoes } from './SecaoDePermissoes';
import { useAtorEquipe } from './useAtorEquipe';

/** Texto da opção "Só os próprios alunos" (R1128-C38). */
export const AJUDA_SO_ALUNOS_PROPRIOS = 'Vê e edita só os alunos de quem ele é responsável. Os outros alunos não aparecem nem abrem.';
/** Quem edita tem a trava: não pode dar um perfil sem ela (a API recusa com 403). */
const MOTIVO_DA_TRAVA_DO_ATOR = 'Seu perfil tem esta opção, então os perfis que você cria ou edita também ficam com ela.';
/** "Ver" × "Criar e editar" (R1128-C42), coerente com a trava: "Ver" fica travado enquanto "Criar e editar" está marcado. */
const COMO_FUNCIONA: readonly ItemComIcone[] = [
  { icone: Eye, texto: '“Ver” deixa abrir e consultar; “Criar e editar” deixa mudar.' },
  { icone: EyeOff, texto: 'Desmarcar só “Criar e editar” mantém a pessoa vendo. Para tirar o acesso, desmarque também “Ver”.' },
  { icone: Lock, texto: 'As permissões necessárias para outra ficam marcadas e travadas, com o cadeado. Para liberar uma delas, desmarque a que depende dela.' },
];
/** A explicação em uma linha (11/12); o texto inteiro fica em "Como funciona". */
export const EXPLICACAO_CURTA = 'Ver deixa consultar; Criar e editar deixa mudar. Permissões necessárias para outra ficam travadas com cadeado.';

/** A lista dos perfis, dentro de Configurações (abaixo de 1024 px de janela, a tela do item leva à rota inteira). */
export const LISTA_DE_PERFIS: Href = '/treinador/configuracoes/equipe-perfis';
export const TRILHA_DOS_PERFIS: PassoDaTrilha[] = [
  { rotulo: 'Configurações', href: '/treinador/configuracoes' },
  { rotulo: 'Equipe' },
  { rotulo: 'Perfis e permissões', href: LISTA_DE_PERFIS },
];

/** Volta para quem abriu (a lista, por onde quer que ela tenha aberto); link direto, para a lista em Configurações. */
const voltarParaALista = () => (router.canGoBack() ? router.back() : router.replace(LISTA_DE_PERFIS));
/** Os campos do formulário a partir do que está salvo (`null` = perfil novo). */
const valoresDoPerfil = (p: PerfilEquipe | null) => ({ nome: p?.nome ?? '', descricao: p?.descricao ?? '', ativo: p?.ativo ?? true, soAlunosProprios: p?.soAlunosProprios === true, permissoes: p?.permissoes ?? [] });
/** Id no DOM do começo da seção: o índice rola até ele e lê qual está à vista (`useSecaoVisivel`). */
const ancoraDaSecao = (secao: string) => `perfil-secao-${semAcento(secao).replace(/[^a-z0-9]+/g, '-')}`;

/**
 * Editar ou criar perfil de acesso numa página própria (11/12, plano `docs/planos/editar-perfil-pagina-11-12.md`; antes, uma
 * folha de 900 px): cabeçalho dos editores (trilha, título, "● Alterações não salvas", Cancelar e Salvar perfil), nome e
 * descrição, o resumo, e as seções de permissões com o índice à esquerda quando cabe (`arranjoDaPagina`). O teto
 * (`permissaoMarcavel`), as dependências e o lock otimista (`versao`) seguem os de antes; a API decide de verdade. O corpo
 * enviado é o mesmo: `permissoes` é a lista de códigos marcados.
 */
export function EditorDePerfil({ inicial, catalogo, secoesAbertas = [] }: {
  inicial: PerfilEquipe | null;
  catalogo: PermissaoEquipe[];
  /** Seções que nascem abertas (o `?secao=` do endereço); as outras nascem fechadas (4.8). */
  secoesAbertas?: readonly string[];
}) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { confirmar } = useSaidaGuardada();
  const sairSemPerguntar = useSairSemPerguntar();
  const { largura, aoMedir } = useFaixaDeLargura();
  // Antes da medida (largura 0), uma coluna e blocos: no PC a primeira pintura já vem medida.
  const arranjo = arranjoDaPagina(largura);
  const ator = useAtorEquipe();
  // Quem tem a trava só cria e edita perfil com ela (teto da API, D9 de `docs/planos/permissoes-da-equipe-01-12.md`): a caixa nasce marcada e travada.
  const atorTravado = ator.soAlunosProprios === true;
  // O perfil salvo que o formulário edita: depois de um conflito (409), só muda quando a pessoa escolhe, com a `versao` nova.
  const [base, setBase] = useState(inicial);
  const [conflito, setConflito] = useState(false);
  const partida = valoresDoPerfil(base);
  const [nome, setNome] = useState(partida.nome);
  const [descricao, setDescricao] = useState(partida.descricao);
  const [ativo, setAtivo] = useState(partida.ativo);
  const [soAlunosProprios, setSoAlunosProprios] = useState(partida.soAlunosProprios || atorTravado);
  const [permissoes, setPermissoes] = useState<readonly string[]>(partida.permissoes);
  const [filtro, setFiltro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const matriz = montarMatriz(catalogo);
  const rotulos = rotulosDaMatriz(matriz);
  const visiveis = filtrarMatriz(matriz, filtro);
  const secoes = useSecoesAbertas(matriz.map((s) => s.secao), secoesAbertas);
  const marcadas = new Set(permissoes);
  const marcavel = (codigo: string) => permissaoMarcavel(ator, codigo);
  const resumo = resumoDasPermissoes(marcadas, catalogo);
  const alterado = perfilAlterado(partida, { nome, descricao, ativo, soAlunosProprios, permissoes });
  const ancoras = visiveis.map((s) => ancoraDaSecao(s.secao));
  const { atual, marcar } = useSecaoVisivel(arranjo.indice ? ancoras : []);

  const filtrar = (termo: string) => { setFiltro(termo); secoes.aoBuscar(termo, filtrarMatriz(matriz, termo).map((s) => s.secao)); };
  /** Devolve `true` se salvou (o "Salvar e sair" da guarda de saída só sai nesse caso). Não navega. */
  const salvar = async (): Promise<boolean> => {
    if (ocupado || !nome.trim()) return false;
    setOcupado(true);
    try {
      const dados = { nome: nome.trim(), descricao: descricao.trim() || null, permissoes: [...permissoes], ativo, soAlunosProprios, versao: base?.versao ?? null };
      if (base) await api.alterarPerfilEquipe(base.id, dados); else await api.criarPerfilEquipe(dados);
      avisar('Perfil salvo.', 'sucesso');
      return true;
    } catch (e) {
      const mudou = !!base && codigoApi(e) === 'CONFLITO_EDICAO';
      if (mudou) setConflito(true);
      // O aviso também no toast: quem salvou pelo botão do fim da página não vê o alerta do topo.
      avisar(mudou ? 'Outra pessoa alterou este perfil. Nada foi salvo: veja o aviso no alto da página.' : textoDoErro(e), 'perigo');
      return false;
    } finally { setOcupado(false); }
  };
  /** Depois de um 409, busca o que está salvo. `manter` fica com o digitado e troca só a base: o próximo salvar grava por cima. */
  const usarVersaoAtual = async (manter: boolean) => {
    if (ocupado || !base) return;
    setOcupado(true);
    try {
      const atual = (await api.perfisEquipe()).find((p) => p.id === base.id);
      if (!atual) { avisar('Este perfil foi excluído. Volte para a lista de perfis.', 'perigo'); return; }
      if (!manter) {
        const v = valoresDoPerfil(atual);
        setNome(v.nome); setDescricao(v.descricao); setAtivo(v.ativo); setSoAlunosProprios(v.soAlunosProprios || atorTravado); setPermissoes(v.permissoes);
      }
      setBase(atual);
      setConflito(false);
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
    } finally { setOcupado(false); }
  };
  // A guarda fica de pé durante o salvar: tirá-la devolvia a entrada dela no histórico (`history.go`, assíncrono), que chegava
  // depois do `replace` do "Salvar e sair" e desfazia a saída (a pessoa salvava e continuava no editor).
  useGuardaDeSaida(alterado, salvar, { nome });
  const salvarEVoltar = () => void salvar().then((ok) => { if (ok) sairSemPerguntar(voltarParaALista); });
  const cancelar = () => confirmar(voltarParaALista);
  const irPara = (i: number) => {
    const s = visiveis[i];
    if (!s) return;
    secoes.abrir(s.secao);
    marcar(i);
  };

  const botaoSalvar = (
    <Botao rotulo="Salvar perfil" carregando={ocupado} desabilitado={!nome.trim()} motivo="Preencha o nome do perfil." aoTocar={salvarEVoltar} />
  );
  const filtroDasPermissoes = (
    <Campo rotulo="Filtrar permissões" valor={filtro} aoMudar={filtrar} maxLength={60} placeholder="Ex.: treino, convite, anonimizar…" />
  );

  return (
    <Tela largura={LARGURA_LISTA} bordas={['top']}>
      <Cabecalho titulo={base ? 'Editar perfil' : 'Novo perfil'} trilha={[...TRILHA_DOS_PERFIS, { rotulo: base?.nome ?? 'Novo perfil' }]} setaNaTrilha acoesNaLinha
        descricao="O que este perfil deixa ver e fazer no app. Vale para todos os membros da equipe que usam o perfil."
        voltar={LISTA_DE_PERFIS} aoVoltar={cancelar}
        acoes={(
          <View style={estilos.acoes} accessibilityRole="toolbar" accessibilityLabel="Ações do perfil">
            {alterado ? <IndicadorDeSalvamento situacao="pendente" salvoAs={null} /> : null}
            <Botao rotulo="Cancelar" tipo="secundario" aoTocar={cancelar} />
            {botaoSalvar}
          </View>
        )} />

      <View style={estilos.pagina} onLayout={aoMedir}>
        {conflito ? (
          <Alerta tom="atencao" texto="Outra pessoa alterou este perfil enquanto você editava. Nada foi salvo e o que você mudou continua na tela. Recarregar troca pelo que está salvo; manter as suas alterações faz o próximo “Salvar perfil” gravar a sua tela por cima do que ela salvou.">
            <View style={estilos.acoesDoConflito}>
              <Botao rotulo="Recarregar versão atual" tipo="secundario" carregando={ocupado} aoTocar={() => void usarVersaoAtual(false)} />
              <Botao rotulo="Manter as minhas alterações" tipo="secundario" carregando={ocupado} aoTocar={() => void usarVersaoAtual(true)} />
            </View>
          </Alerta>
        ) : null}
        {/* Topo: o perfil e o resumo, lado a lado quando cabem, com a mesma altura (`preencher`). */}
        <View style={estilos.topo}>
          <Cartao titulo="Perfil" preencher style={estilos.cartaoDoPerfil}>
            <Campo rotulo="Nome do perfil" valor={nome} aoMudar={setNome} maxLength={120} />
            <Campo rotulo="Descrição" valor={descricao} aoMudar={setDescricao} linhas={3} maxLength={500} />
            <CaixaSelecao rotulo="Perfil ativo" marcado={ativo} aoMudar={setAtivo} />
            {/* Fora da matriz (R1128-C38): recorta os alunos, não as ações. A API filtra; aqui é só a escolha. */}
            <CaixaSelecao rotulo="Só os próprios alunos" ajuda={atorTravado ? `${AJUDA_SO_ALUNOS_PROPRIOS} ${MOTIVO_DA_TRAVA_DO_ATOR}` : AJUDA_SO_ALUNOS_PROPRIOS}
              marcado={soAlunosProprios} desabilitado={atorTravado} aoMudar={setSoAlunosProprios} />
          </Cartao>
          <Cartao titulo="Resumo" preencher style={estilos.cartaoDoResumo}>
            {/* Resumo vivo: muda a cada caixa; fonte numérica só nos números. */}
            <View aria-live="polite">
              <Texto variante="subtitulo"><Texto variante="subtitulo" numerico>{resumo.total}</Texto> {resumo.unidade} · <Texto variante="subtitulo" numerico>{resumo.sensiveis}</Texto> com dado sensível{soAlunosProprios ? ' · só os próprios alunos' : ''}</Texto>
            </View>
            {base && base.usuarios !== null ? <Texto variante="suave">{textoDoUso(base.usuarios)}</Texto> : null}
            <Texto variante="suave" cor={cores.texto}>{EXPLICACAO_CURTA}</Texto>
            <SecaoRecolhivel titulo="Como funciona" nivel={3}>
              {/* R1128-C42: desmarcar só "Criar e editar" deixava a pessoa vendo sem ninguém perceber; o nível de cada recurso aparece embaixo do nome. */}
              <ListaComIcones itens={COMO_FUNCIONA} />
            </SecaoRecolhivel>
          </Cartao>
        </View>

        <View style={estilos.colunas}>
          {arranjo.indice ? (
            <View style={estilos.colunaDoIndice}>
              {filtroDasPermissoes}
              {visiveis.length ? (
                <IndiceDasSecoes atual={atual} aoEscolher={irPara}
                  itens={visiveis.map((s, i) => ({ chave: ancoras[i], titulo: s.secao, meta: contagemNoIndice(estadoDaSecao(s.codigos, marcadas, marcavel)) }))} />
              ) : null}
            </View>
          ) : null}
          <View style={estilos.colunaDasSecoes}>
            {arranjo.indice ? null : filtroDasPermissoes}
            {visiveis.length ? visiveis.map((s, i) => (
              <AlvoDeRolagem key={s.secao} chave={ancoras[i]}>
                <View id={ancoras[i]}>
                  <SecaoDePermissoes secao={s} marcadas={marcadas} marcavel={marcavel} rotulos={rotulos} forma={arranjo.forma}
                    aberta={secoes.estaAberta(s.secao)} aoAlternar={() => secoes.alternar(s.secao)} aoMudar={(f) => setPermissoes((atuais) => f(atuais))} />
                </View>
              </AlvoDeRolagem>
            )) : (
              <Vazio texto={`Nenhuma permissão com “${filtro.trim()}”.`} acao={{ rotulo: 'Limpar filtro', aoTocar: () => filtrar('') }} />
            )}
            {/* "Salvar perfil" de novo no fim (11/12): quem marcou a última seção não precisa voltar ao topo. */}
            <LinhaDeAcoes alinhar="fim">
              <Botao rotulo="Cancelar" tipo="secundario" aoTocar={cancelar} />
              {botaoSalvar}
            </LinhaDeAcoes>
          </View>
        </View>
      </View>
    </Tela>
  );
}

/**
 * O índice das seções, parado ao rolar (`fixo`). Componente à parte porque a rolagem (`useRolagem`) é a da `Tela`, que o
 * editor desenha: só quem está dentro dela a enxerga. O toque abre a seção (quem chama) e rola até o começo dela.
 */
function IndiceDasSecoes({ itens, atual, aoEscolher }: { itens: ItemDeSecao[]; atual: number; aoEscolher: (posicao: number) => void }) {
  const { rolarAte } = useRolagem();
  return (
    <IndiceDeSecoes titulo="Seções" aria="Seções das permissões" fixo={espaco(2)} style={estilos.indice} itens={itens} atual={atual}
      aoEscolher={(i) => { aoEscolher(i); rolarAte([itens[i].chave]); }} />
  );
}

const estilos = StyleSheet.create({
  indice: { width: '100%' },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(1) },
  pagina: { gap: espaco(3) },
  acoesDoConflito: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(3) },
  cartaoDoPerfil: { flexGrow: 3, flexShrink: 1, flexBasis: 480 },
  cartaoDoResumo: { flexGrow: 2, flexShrink: 1, flexBasis: 320 },
  colunas: { flexDirection: 'row', gap: VAO_DAS_COLUNAS, alignItems: 'stretch' },
  colunaDoIndice: { width: LARGURA_DO_INDICE, gap: espaco(2) },
  colunaDasSecoes: { flex: 1, minWidth: 0, gap: espaco(2) },
});
