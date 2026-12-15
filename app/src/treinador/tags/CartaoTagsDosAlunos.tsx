import { EyeOff, Funnel, Lock, Palette, Pencil, Tags, Trash2, Eye } from 'lucide-react-native';
import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { Platform, ScrollView, StyleSheet, View, type LayoutChangeEvent, type TextInput } from 'react-native';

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

/** Para que servem as tags: o estado vazio da lista e o pé dela (o que vale no app hoje, nada a mais). */
const COMO_USAR: readonly ItemComIcone[] = [
  { icone: Tags, texto: 'Adicione e tire tags em Dados do aluno: digitar um nome novo no campo Tags já cria a tag.' },
  { icone: Funnel, texto: 'Filtre a lista de alunos por uma ou mais tags.' },
  { icone: Palette, texto: 'Mudar o nome ou a cor vale em todos os alunos que têm a tag.' },
  { icone: EyeOff, texto: 'Só a equipe vê as tags: o aluno não vê.' },
];

/** Web: o foco volta ao ⋯ da linha (o `IconeBotao` não tem `ref`). */
function focarAcoes(id: string) {
  if (Platform.OS !== 'web') return;
  setTimeout(() => document.getElementById(idDasAcoesDaTag(id))?.querySelector<HTMLElement>('[role="button"],button')?.focus(), 0);
}

/**
 * Tags dos alunos (Configurações; `docs/planos/tags-de-aluno.md`; reorganizada em 15/12, `docs/planos/configuracoes-tres-telas-15-12.md`).
 * O aviso de saúde numa faixa âmbar no topo. Duas colunas da mesma altura: a lista (flexível) com uma linha por tag (o chip,
 * "N alunos" que abre Alunos filtrado e o ⋯ com Editar e Excluir), a busca no topo com mais de 10 tags e, embaixo, como as
 * tags funcionam; e o painel de ~420 px, que é "Nova tag" ou, depois de "Editar" (ou de tocar na linha), "Editar tag" com
 * Salvar e Cancelar (a linha editada fica destacada). A lista cresce com as tags (15/12): a linha tem a altura da lista
 * inteira, até a base da janela, ou a do painel, se ele for mais alto; só passando da base a lista rola por dentro, com a
 * barra fina do app. O painel acompanha a altura da linha, com o botão no pé. Na
 * faixa compacta o painel vai para cima da lista. Só com `ALUNO_LER`, só a lista, sem painel nem ⋯. Nada é otimista: cada
 * mudança espera a resposta, com a `versao` lida da lista (409 recarrega).
 */
export function CartaoTagsDosAlunos() {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const { cores, modo, preferencias } = useTema();
  const { faixa } = useAreaDaTela();
  const podeGerir = pode('ALUNO_ALTERAR');
  const lista = useCarregar('tags-dos-alunos-configuracoes', () => listarTagsDeAlunos());
  const todas = lista.dados ?? [];
  const linhaDasColunas = useRef<View>(null);
  const altura = useAlturaDaLista(linhaDasColunas, todas.length > 0);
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
  const comBusca = mostrarBuscaDasTags(todas.length);
  const titulo = lista.dados ? `Tags da consultoria · ${todas.length}` : 'Tags da consultoria';
  const tituloDoPainel = editada ? 'Editar tag' : 'Nova tag';

  const painel = podeGerir ? (
    <View nativeID={ID_DO_PAINEL_DA_TAG} role="region" aria-label={tituloDoPainel} testID="painel-da-tag"
      style={aoLado ? [estilos.painel, { width: LARGURA_DO_PAINEL_DA_TAG, minHeight: altura.daLinha }] : null}>
      <Cartao titulo={tituloDoPainel} nivel={2} preencher={aoLado} style={aoLado ? estilos.cheio : undefined}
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
          aoMudarCor={(c) => { setRascunho((r) => ({ ...r, cor: c })); setErro(null); }} aoEnviar={salvar} espalhar={aoLado} />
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
    <Cartao titulo={titulo} nivel={2} preencher={aoLado && podeGerir} style={aoLado && podeGerir ? estilos.cheio : undefined}
      descricao={podeGerir ? undefined : 'Só quem pode alterar os alunos cria, edita ou exclui tags.'}>
      {!podeGerir && alerta ? <Alerta tom="atencao" texto={alerta} /> : null}
      {comBusca ? (
        <View style={estilos.busca}>
          <Campo rotulo="Buscar tag" valor={busca} aoMudar={setBusca} autoCorrect={false} autoComplete="off" returnKeyType="search" />
        </View>
      ) : null}
      {/* Ao lado do painel a lista tem a altura da linha: só o que passa da base da janela rola por dentro. */}
      <Rolagem rola={aoLado && podeGerir} altura={altura} barra={modo === 'ESCURO' && !preferencias.barrasEscuras ? 'clara' : 'tema'}
        pe={todas.length > 0 ? <View style={[estilos.pe, { borderTopColor: cores.divisor }]}><ListaComIcones titulo="Como funcionam" itens={COMO_USAR} /></View> : null}>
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
        <View ref={linhaDasColunas} onLayout={altura.aoMedirLinha} style={estilos.colunas}>
          {/* A lista fica presa às bordas da coluna; a altura da linha é a do painel, que recebe a da lista (`useAlturaDaLista`). */}
          <View style={podeGerir ? estilos.colunaDaLista : estilos.listaSozinha}>
            {podeGerir ? <View style={StyleSheet.absoluteFill} onLayout={altura.aoMedirCartao}>{listaDasTags}</View> : listaDasTags}
          </View>
          {painel}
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

/**
 * A altura da linha lista + painel: a da lista inteira (o cartão menos a rolagem mais o conteúdo dela), no máximo até a base
 * da janela (`useAteABaseDaJanela`). No nativo não há teto: a página rola. Até as medidas chegarem, `undefined` (vale a
 * altura do painel).
 */
function useAlturaDaLista(linha: RefObject<View | null>, comPe: boolean) {
  const base = useAteABaseDaJanela(linha);
  const [m, setM] = useState({ cartao: 0, rolagem: 0, conteudo: 0, pe: 0 });
  // O conteúdo natural da rolagem (as linhas, o vão e o pé, que no cartão esticado desce ao fim): não a altura esticada.
  const lista = m.cartao - m.rolagem + m.conteudo + (comPe && m.pe ? espaco(2) + m.pe : 0) + 2;
  // Rola por dentro só se as linhas das tags passarem da base; senão a linha tem a lista inteira (e a página rola, se for o caso).
  const teto = base.disponivel !== undefined && m.cartao - m.rolagem + m.conteudo > base.disponivel ? base.disponivel : Number.POSITIVE_INFINITY;
  const daLinha = m.cartao && m.conteudo ? Math.min(lista, teto) : undefined;
  return {
    daLinha, aoMedirLinha: base.aoMedir,
    aoMedirCartao: (e: LayoutChangeEvent) => { const cartao = e.nativeEvent.layout.height; setM((a) => (a.cartao === cartao ? a : { ...a, cartao })); },
    aoMedirRolagem: (e: LayoutChangeEvent) => { const rolagem = e.nativeEvent.layout.height; setM((a) => (a.rolagem === rolagem ? a : { ...a, rolagem })); },
    aoMedirConteudo: (e: LayoutChangeEvent) => { const conteudo = e.nativeEvent.layout.height; setM((a) => (a.conteudo === conteudo ? a : { ...a, conteudo })); },
    aoMedirPe: (e: LayoutChangeEvent) => { const pe = e.nativeEvent.layout.height; setM((a) => (a.pe === pe ? a : { ...a, pe })); },
  };
}

/**
 * Rolagem por dentro (a lista ao lado do painel) ou só uma pilha (a lista sozinha ou embaixo do painel). `pe` ("Como
 * funcionam") vem no fim, dentro da rolagem: com muitas tags a lista vai até a base da janela e ele fica no fim dela.
 */
function Rolagem({ rola, altura, barra, pe, children }: { rola: boolean; altura: ReturnType<typeof useAlturaDaLista>; barra: 'clara' | 'tema'; pe: ReactNode; children: ReactNode }) {
  if (!rola) return <View style={estilos.pilha}>{children}{pe}</View>;
  // `data-rolagem-fina` (global.css): a barra fina nas cores do tema, clara no escuro sem "Barras de rolagem escuras".
  const fina = { dataSet: { rolagemFina: barra } } as object;
  return (
    <ScrollView {...fina} style={estilos.rolagem} contentContainerStyle={[estilos.pilha, estilos.dentroDaRolagem]} onLayout={altura.aoMedirRolagem}>
      <View style={estilos.pilha} onLayout={altura.aoMedirConteudo}>{children}</View>
      {pe ? <View style={estilos.peNoFim} onLayout={altura.aoMedirPe}>{pe}</View> : null}
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  raiz: { gap: espaco(2) },
  aviso: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5) },
  // `stretch`: as duas colunas com a altura da linha (a do painel, que recebe a da lista); a lista, presa às bordas da dela.
  colunas: { flexDirection: 'row', alignItems: 'stretch', gap: VAO_DAS_TAGS },
  colunaDaLista: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, position: 'relative' },
  listaSozinha: { flexGrow: 1, minWidth: 0 },
  painel: { flexShrink: 0 },
  cheio: { flexGrow: 1, minHeight: 0 },
  busca: { maxWidth: 360 },
  rolagem: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 0 },
  // `flexGrow` + `marginTop: auto` no pé: com o painel mais alto que a lista, "Como funcionam" desce ao fim do cartão.
  dentroDaRolagem: { paddingBottom: 2, flexGrow: 1 },
  linhas: { gap: espaco(1) },
  vazio: { gap: espaco(2) },
  pe: { borderTopWidth: 1, paddingTop: espaco(2) },
  peNoFim: { marginTop: 'auto' },
});
