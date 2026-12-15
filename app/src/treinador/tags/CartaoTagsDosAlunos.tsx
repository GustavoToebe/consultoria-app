import { EyeOff, Funnel, Lock, Palette, Pencil, Tags, Trash2, Eye } from 'lucide-react-native';
import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View, type TextInput, type ViewStyle } from 'react-native';

import { apagarTagDeAluno, criarTagDeAluno, listarTagsDeAlunos, renomearTagDeAluno } from '../../api/tagsDeAlunos';
import type { CorDaTag } from '../../api/tipos';
import { LARGURA_DO_PAINEL_DA_TAG, painelDaTagAoLado, VAO_DAS_TAGS } from '../../dominio/arranjoDasTags';
import { mostrarBuscaDasTags, tagsDaLista, textoDeExcluirTag, textoDosAlunosDaTag } from '../../dominio/listaDeTags';
import { erroDoNomeDaTag, MENSAGEM_TAG_NOME_EM_USO, nomeDaTagParaEnviar, primeiraCorLivre, tagPeloNome, traduzirErroDeTag } from '../../dominio/tagsDeAluno';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO, tingido } from '../../tema/tokens';
import { useAteABaseDaJanela } from '../../ui/ateABaseDaJanela';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { ID_DO_PAINEL_DA_TAG, idDasAcoesDaTag, LinhaDaTag } from './LinhaDaTag';
import { CorpoDoFormularioDaTag, type ErroDoCampoDaTag } from './PainelDaTag';
import { AVISO_DE_SAUDE_DAS_TAGS, AVISO_DE_ONDE_APARECEM } from './textosDasTags';

/** Uma gravação por vez na tela inteira: criar, salvar e excluir nunca se cruzam (a lista é uma só). */
type Envio = null | { tipo: 'criar' | 'salvar' | 'excluir'; id?: string };
/** O que está no formulário do painel: a tag nova ou a em edição (o id e o que se digitou; a `versao` sai da lista ao salvar). */
type Rascunho = { id: string | null; nome: string; cor: CorDaTag | null };

/** Para que servem as tags: o estado vazio da lista e "Como funcionam" (o que vale no app hoje, nada a mais). */
const COMO_USAR: readonly ItemComIcone[] = [
  { icone: Tags, texto: 'Adicione e tire tags em Dados do aluno: digitar um nome novo no campo Tags já cria a tag.' },
  { icone: Funnel, texto: 'Filtre a lista de alunos por uma ou mais tags.' },
  { icone: Palette, texto: 'Mudar o nome ou a cor vale em todos os alunos que têm a tag.' },
  { icone: EyeOff, texto: 'Só a equipe vê as tags: o aluno não vê.' },
];
const TEXTO_DE_COMO_USAR = COMO_USAR.map((i) => i.texto).join(' ');
/** Web: o painel lateral acompanha a rolagem da página (o cabeçalho, não); passando da janela, rola por dentro. */
const GRUDADA = (Platform.OS === 'web' ? { position: 'sticky', top: espaco(2), overflowY: 'auto' } : {}) as unknown as ViewStyle;

/** Web: o foco volta ao ⋯ da linha (o `IconeBotao` não tem `ref`). */
function focarAcoes(id: string) {
  if (Platform.OS !== 'web') return;
  setTimeout(() => document.getElementById(idDasAcoesDaTag(id))?.querySelector<HTMLElement>('[role="button"],button')?.focus(), 0);
}

/**
 * Tags dos alunos (Configurações; `docs/planos/tags-de-aluno.md`; reorganizada em 15/12, `docs/planos/configuracoes-tres-telas-15-12.md`).
 * O aviso de saúde numa faixa âmbar no topo. Duas colunas: a lista (flexível) com uma linha por tag (o chip, "N alunos" que
 * abre Alunos filtrado e o ⋯ com Editar e Excluir) e a busca no topo com mais de 10 tags; e a lateral de ~420 px com "Como
 * funcionam" no topo e o painel "Nova tag" ou, depois de "Editar" (ou de tocar na linha), "Editar tag" com Salvar e Cancelar
 * (a linha editada fica destacada). Decisões do Gustavo (15/12): a lista cresce com as tags e só rola por dentro passando da
 * base da janela, até a base, com a barra fina do app; a lateral tem a altura do próprio conteúdo (vão fixo, no topo) e
 * acompanha a rolagem; as colunas acabam em alturas diferentes (`colunasLivres`). "Como funcionam" nunca fica no fim de uma
 * lista longa: na lateral, no topo; sem ela (faixa compacta, com o painel acima da lista, ou só leitura), é o ⓘ ao lado do
 * título da lista. Só com `ALUNO_LER`, só a lista, sem painel nem ⋯. Nada é otimista: cada
 * mudança espera a resposta, com a `versao` lida da lista (409 recarrega).
 */
export function CartaoTagsDosAlunos() {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const { cores, modo, preferencias } = useTema();
  const { height: janela } = useWindowDimensions();
  const { faixa } = useAreaDaTela();
  const podeGerir = pode('ALUNO_ALTERAR');
  const lista = useCarregar('tags-dos-alunos-configuracoes', () => listarTagsDeAlunos());
  const todas = lista.dados ?? [];
  const topoDaRolagem = useRef<View>(null);
  const [busca, setBusca] = useState('');
  const tags = tagsDaLista(todas, busca);
  const aoLado = painelDaTagAoLado(faixa);

  const [rascunho, setRascunho] = useState<Rascunho>({ id: null, nome: '', cor: null });
  const editada = rascunho.id ? todas.find((t) => t.id === rascunho.id) : undefined;
  // `null` na tag nova = a primeira cor livre, que acompanha a lista; escolher uma cor fixa a escolha até criar.
  const cor = rascunho.cor ?? editada?.cor ?? primeiraCorLivre(todas);
  const [erro, setErro] = useState<ErroDoCampoDaTag | null>(null);
  const campo = useRef<TextInput>(null);
  const [envio, setEnvio] = useState<Envio>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [excluirId, setExcluirId] = useState<string | null>(null);
  const menu = todas.find((t) => t.id === menuId);
  const excluir = todas.find((t) => t.id === excluirId);
  // Erro que não é de um campo (409 de conflito, 404, sem conexão): fica no topo do painel (ou da lista) até a próxima ação.
  const [alerta, setAlerta] = useState<string | null>(null);

  // Até onde a rolagem da lista vai antes de rolar por dentro: a base da janela (só ao lado da lateral, na web). A chave relê
  // o topo quando muda o que fica acima dela (a busca, o alerta).
  const base = useAteABaseDaJanela(topoDaRolagem, `${faixa}|${mostrarBuscaDasTags(todas.length)}|${!!alerta}|${podeGerir}`);
  const barra = modo === 'ESCURO' && !preferencias.barrasEscuras ? 'clara' : 'tema';
  const trocar = (t: (typeof todas)[number]) => lista.definir([...todas.filter((x) => x.id !== t.id), t]);
  const falhou = (e: unknown) => {
    const t = traduzirErroDeTag(e);
    if (t.noCampo) setErro({ mensagem: t.mensagem, noCampo: t.noCampo });
    else setAlerta(t.mensagem);
    if (t.recarregar) lista.recarregar();
  };
  const travado = useRef(false);
  const enviar = async (qual: NonNullable<Envio>, passo: () => Promise<void>) => {
    if (travado.current) return;
    travado.current = true;
    setEnvio(qual);
    setAlerta(null);
    try {
      await passo();
    } finally {
      travado.current = false;
      setEnvio(null);
    }
  };

  const limpar = () => { setRascunho({ id: null, nome: '', cor: null }); setErro(null); setAlerta(null); };
  const editar = (id: string) => {
    const t = todas.find((x) => x.id === id);
    if (!t) return;
    setRascunho({ id, nome: t.nome, cor: null });
    setErro(null);
    setAlerta(null);
    // shortcut: espera fixa para a folha do ⋯ devolver o foco antes de levá-lo ao nome; trocar por um aviso de "folha fechou".
    setTimeout(() => campo.current?.focus(), 250);
  };
  const cancelar = () => {
    const id = rascunho.id;
    limpar();
    if (id) focarAcoes(id);
  };

  const salvar = () => {
    const outras = editada ? todas.filter((t) => t.id !== editada.id) : todas;
    const problema = erroDoNomeDaTag(rascunho.nome) ?? (tagPeloNome(outras, rascunho.nome) ? MENSAGEM_TAG_NOME_EM_USO : null);
    if (problema) {
      setErro({ mensagem: problema, noCampo: 'nome' });
      campo.current?.focus();
      return;
    }
    const nome = nomeDaTagParaEnviar(rascunho.nome);
    if (editada) {
      if (nome === editada.nome && cor === editada.cor) return limpar();
      const atual = editada;
      void enviar({ tipo: 'salvar', id: atual.id }, async () => {
        try {
          const salva = await renomearTagDeAluno(atual.id, { nome, cor, versao: atual.versao });
          trocar(salva);
          limpar();
          avisar(`Tag “${salva.nome}” salva.`, 'sucesso');
        } catch (e) {
          falhou(e);
        }
      });
      return;
    }
    void enviar({ tipo: 'criar' }, async () => {
      try {
        const criada = await criarTagDeAluno({ nome, cor });
        trocar(criada);
        limpar();
        avisar(`Tag “${criada.nome}” criada.`, 'sucesso');
      } catch (e) {
        falhou(e);
        campo.current?.focus();
      }
    });
  };

  const confirmarExcluir = () => {
    const tag = excluir;
    if (!tag) return;
    void enviar({ tipo: 'excluir', id: tag.id }, async () => {
      try {
        await apagarTagDeAluno(tag.id, tag.versao);
        lista.definir(todas.filter((t) => t.id !== tag.id));
        avisar(`Tag “${tag.nome}” excluída.`, 'sucesso');
        if (rascunho.id === tag.id) limpar();
      } catch (e) {
        falhou(e);
      } finally {
        setExcluirId(null);
      }
    });
  };

  const ocupado = !!envio;
  const lateral = aoLado && podeGerir;
  const comoFuncionam = todas.length > 0 ? (
    <Cartao titulo="Como funcionam" nivel={2}><ListaComIcones itens={COMO_USAR} /></Cartao>
  ) : null;
  const comBusca = mostrarBuscaDasTags(todas.length);
  const titulo = lista.dados ? `Tags da consultoria · ${todas.length}` : 'Tags da consultoria';
  const tituloDoPainel = editada ? 'Editar tag' : 'Nova tag';

  const painel = podeGerir ? (
    <View nativeID={ID_DO_PAINEL_DA_TAG} role="region" aria-label={tituloDoPainel} testID="painel-da-tag"
      >
      <Cartao titulo={tituloDoPainel} nivel={2}
        rodape={editada ? (
          <LinhaDeAcoes>
            <Botao rotulo="Cancelar" rotuloAcessivel={`Cancelar edição da tag ${editada.nome}`} tipo="secundario" desabilitado={envio?.tipo === 'salvar'} motivo="Salvando a tag." aoTocar={cancelar} />
            <Botao rotulo="Salvar" rotuloAcessivel={`Salvar a tag ${editada.nome}`} carregando={envio?.tipo === 'salvar'}
              desabilitado={ocupado && envio?.tipo !== 'salvar'} motivo="Aguarde salvar a outra mudança." aoTocar={salvar} />
          </LinhaDeAcoes>
        ) : (
          <Botao rotulo="Criar tag" carregando={envio?.tipo === 'criar'} desabilitado={ocupado && envio?.tipo !== 'criar'} motivo="Aguarde salvar a outra tag." aoTocar={salvar} />
        )}>
        {alerta ? <Alerta tom="atencao" texto={alerta} /> : null}
        <CorpoDoFormularioDaTag key={rascunho.id ?? 'nova'} campo={campo} nome={rascunho.nome} cor={cor} erro={erro} tag={editada}
          aoMudarNome={(n) => { setRascunho((r) => ({ ...r, nome: n })); setErro(null); }}
          aoMudarCor={(c) => { setRascunho((r) => ({ ...r, cor: c })); setErro(null); }} aoEnviar={salvar} />
      </Cartao>
    </View>
  ) : null;

  const linhas: ReactNode = tags.length ? (
    <View role="list" style={estilos.linhas}>
      {tags.map((t) => (
        <LinhaDaTag key={t.id} tag={t} editando={editada?.id === t.id} ocupado={ocupado}
          aoEditar={podeGerir ? () => editar(t.id) : undefined}
          aoAbrirAcoes={podeGerir ? () => { setAlerta(null); setMenuId(t.id); } : undefined} />
      ))}
    </View>
  ) : null;

  const listaDasTags = (
    <Cartao titulo={titulo} nivel={2}
      aoLadoDoTitulo={todas.length > 0 && !lateral ? <DicaDeTexto rotulo="Como funcionam" texto={TEXTO_DE_COMO_USAR} itens={COMO_USAR} /> : undefined}
      descricao={podeGerir ? undefined : 'Só quem pode alterar os alunos cria, edita ou exclui tags.'}>
      {!podeGerir && alerta ? <Alerta tom="atencao" texto={alerta} /> : null}
      {comBusca ? (
        <View style={estilos.busca}>
          <Campo rotulo="Buscar tag" valor={busca} aoMudar={setBusca} autoCorrect={false} autoComplete="off" returnKeyType="search" />
        </View>
      ) : null}
      {/* Ao lado da lateral a lista cresce com as tags e só rola por dentro passando da base da janela, até a base. */}
      <Rolagem refDoTopo={topoDaRolagem} aoMedir={base.aoMedir} barra={barra}
        alturaMaxima={aoLado && base.disponivel !== undefined ? base.disponivel - RECUO_DO_CARTAO : undefined}>
        {lista.erro && !lista.dados ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} /> : null}
        {!lista.dados && lista.carregando ? <Esqueleto texto="Carregando as tags" cartoes={3} /> : null}
        {lista.dados && todas.length === 0 ? (
          <View style={estilos.vazio}>
            <Vazio titulo="Nenhuma tag ainda" nivel={3}
              texto={podeGerir ? 'Crie a primeira no painel “Nova tag”. Tags são rótulos da equipe para achar e filtrar alunos.' : 'A equipe ainda não criou tags para os alunos.'} />
            <ListaComIcones titulo="Para que servem" itens={COMO_USAR} />
          </View>
        ) : null}
        {todas.length > 0 && tags.length === 0 ? <Vazio titulo="Nenhuma tag encontrada" nivel={3} texto="Confira a busca ou apague o texto para ver todas." /> : null}
        {linhas}
      </Rolagem>
    </Cartao>
  );

  return (
    <View style={estilos.raiz}>
      <View testID="aviso-das-tags" style={[estilos.aviso, { borderColor: cores.atencao, backgroundColor: tingido(cores.atencao, cores.superficie) }]}>
        <ListaComIcones tom="aviso" itens={[{ icone: Lock, texto: AVISO_DE_SAUDE_DAS_TAGS }, { icone: Eye, texto: AVISO_DE_ONDE_APARECEM }]} />
      </View>
      {aoLado ? (
        // Colunas livres: a lista e a lateral acabam onde o conteúdo de cada uma acaba (nada estica).
        <View style={estilos.colunas} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
          <View style={estilos.colunaDaLista}>{listaDasTags}</View>
          {lateral ? (
            <View testID="lateral-das-tags" {...({ dataSet: { rolagemFina: barra } } as object)}
              style={[estilos.lateral, { width: LARGURA_DO_PAINEL_DA_TAG }, GRUDADA, Platform.OS === 'web' && { maxHeight: janela - espaco(4) }]}>
              {comoFuncionam}
              {painel}
            </View>
          ) : null}
        </View>
      ) : (
        <>
          {painel}
          {listaDasTags}
        </>
      )}
      {menu ? (
        <FolhaDeAcoes titulo={`Tag “${menu.nome}”`} aoFechar={() => setMenuId(null)} acoes={[
          { rotulo: 'Editar', Icone: Pencil, detalhe: 'Abre a tag no painel para mudar o nome e a cor.', aoTocar: () => editar(menu.id) },
          { rotulo: 'Excluir', Icone: Trash2, perigo: true, detalhe: menu.totalAlunos > 0 ? `Sai de ${textoDosAlunosDaTag(menu.totalAlunos)}.` : 'Nenhum aluno tem esta tag.', aoTocar: () => setExcluirId(menu.id) },
        ]} />
      ) : null}
      <PainelConfirmacao
        visivel={!!excluir}
        titulo={excluir ? `Excluir a tag “${excluir.nome}”?` : 'Excluir a tag?'}
        mensagem={excluir ? textoDeExcluirTag(excluir.totalAlunos) : undefined}
        rotuloConfirmar="Excluir tag"
        perigo
        carregando={envio?.tipo === 'excluir'}
        aoConfirmar={confirmarExcluir}
        aoCancelar={() => { if (excluir) focarAcoes(excluir.id); setExcluirId(null); }}
      />
    </View>
  );
}

/** O recuo de baixo do cartão (o corpo rente às bordas): a lista acaba a 16 px da base da janela, com o cartão inteiro. */
const RECUO_DO_CARTAO = espaco(2.5);

/** A rolagem da lista: cresce com o conteúdo; `alturaMaxima` (ao lado da lateral) é até onde ela vai antes de rolar por dentro. */
function Rolagem({ refDoTopo, aoMedir, alturaMaxima, barra, children }: {
  refDoTopo: RefObject<View | null>; aoMedir: () => void; alturaMaxima?: number; barra: 'clara' | 'tema'; children: ReactNode;
}) {
  // `data-rolagem-fina` (global.css): a barra fina nas cores do tema, clara no escuro sem "Barras de rolagem escuras".
  const fina = { dataSet: { rolagemFina: barra } } as object;
  // No nativo não há teto (a página rola): uma pilha, sem rolagem aninhada.
  if (Platform.OS !== 'web') return <View ref={refDoTopo} style={estilos.pilha}>{children}</View>;
  return (
    <View ref={refDoTopo} onLayout={aoMedir}>
      <ScrollView {...fina} style={alturaMaxima !== undefined ? { maxHeight: alturaMaxima } : undefined} contentContainerStyle={[estilos.pilha, estilos.dentroDaRolagem]}>
        {children}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  raiz: { gap: espaco(2) },
  aviso: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5) },
  // `flex-start`: cada coluna com a altura do próprio conteúdo.
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DAS_TAGS },
  colunaDaLista: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  lateral: { flexShrink: 0, gap: espaco(2) },
  busca: { maxWidth: 360 },
  dentroDaRolagem: { paddingBottom: 2 },
  linhas: { gap: espaco(1) },
  vazio: { gap: espaco(2) },
});
