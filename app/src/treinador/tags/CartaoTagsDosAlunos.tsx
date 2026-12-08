import { Lock, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type TextInput } from 'react-native';

import { apagarTagDeAluno, criarTagDeAluno, listarTagsDeAlunos, renomearTagDeAluno } from '../../api/tagsDeAlunos';
import type { CorDaTag, TagDaConsultoria } from '../../api/tipos';
import { colunasDasTags, larguraDaGradeDeTags, larguraDoPainelDaTag, painelDaTagEmDuas, VAO_DA_GRADE_DE_TAGS, VAO_DAS_TAGS } from '../../dominio/arranjoDasTags';
import { mostrarBuscaDasTags, tagsDaLista, textoDeExcluirTag, textoDosAlunosDaTag } from '../../dominio/listaDeTags';
import {
  erroDoNomeDaTag, MENSAGEM_TAG_NOME_EM_USO, nomeDaCor, nomeDaTagParaEnviar, primeiraCorLivre, tagPeloNome, traduzirErroDeTag,
} from '../../dominio/tagsDeAluno';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { ID_DO_PAINEL_DA_TAG, idDasAcoesDaTag, LinhaDaTag } from './LinhaDaTag';
import { CorpoDaNovaTag, CorpoDaTag, type ErroDoCampoDaTag } from './PainelDaTag';
import { AVISO_DE_SAUDE_DAS_TAGS } from './textosDasTags';

/** Uma gravação por vez na tela inteira: criar, renomear, trocar a cor e excluir nunca se cruzam (a lista é uma só). */
type Envio = null | { tipo: 'criar' | 'renomear' | 'cor' | 'excluir'; id?: string };
/** O que o painel mostra: o formulário de criar ou a tag escolhida (só o id; a tag sai da lista, com a `versao` em dia). */
type Selecao = { tipo: 'nova' } | { tipo: 'tag'; id: string };

/** Web: o foco volta ao ⋯ da linha (o `IconeBotao` não tem `ref`). */
function focarAcoes(id: string) {
  if (Platform.OS !== 'web') return;
  setTimeout(() => document.getElementById(idDasAcoesDaTag(id))?.querySelector<HTMLElement>('[role="button"],button')?.focus(), 0);
}

/**
 * Tags dos alunos (Configurações; `docs/planos/tags-de-aluno.md`; desenho de 28/11, largura de 30/11, grade de 08/12). Duas
 * colunas da mesma altura: a lista (flexível, cresce até encher a área; as tags numa grade de itens compactos, cada um com o
 * chip, "N alunos" e o ⋯, em quantas colunas couberem, `colunasDasTags`; "Nova tag" no cabeçalho; tocar no item escolhe a
 * tag) e o painel da tag escolhida (um terço da área, de 480 a 640; na área larga, 880 a 1040 com os campos em duas colunas):
 * Nome, Cor da tag (10 atalhos e "Personalizada"), Como aparece, os alunos que a têm e "Excluir tag" na base do cartão. Sem
 * tag escolhida, ou depois de "Nova tag", o painel é o formulário de criar, com a primeira cor livre. Abaixo da
 * faixa normal o painel vira folha. Só com `ALUNO_LER`, tudo só leitura. Nada é otimista: cada mudança espera a resposta,
 * com a `versao` lida da lista (409 recarrega).
 */
export function CartaoTagsDosAlunos() {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const { cores } = useTema();
  const { faixa, largura } = useAreaDaTela();
  const podeGerir = pode('ALUNO_ALTERAR');
  const lista = useCarregar('tags-dos-alunos-configuracoes', () => listarTagsDeAlunos());
  const todas = lista.dados ?? [];
  const [busca, setBusca] = useState('');
  const tags = tagsDaLista(todas, busca);
  const larguraDoPainel = larguraDoPainelDaTag(faixa, largura);
  const emFolha = larguraDoPainel === null;
  const emDuas = painelDaTagEmDuas(larguraDoPainel);
  // As colunas da grade saem da mesma medida do painel (a da `Tela`), sem a grade medir a si mesma: valem já no primeiro desenho.
  const colunasDaGrade = colunasDasTags(larguraDaGradeDeTags(largura, larguraDoPainel));

  const [selecao, setSelecao] = useState<Selecao>({ tipo: 'nova' });
  const [folhaAberta, setFolhaAberta] = useState(false);
  const escolhida = selecao.tipo === 'tag' ? todas.find((t) => t.id === selecao.id) : undefined;

  const [nome, setNome] = useState('');
  // `null` = a primeira cor livre, que acompanha a lista; escolher uma cor fixa a escolha até criar.
  const [corEscolhida, setCorEscolhida] = useState<CorDaTag | null>(null);
  const cor = corEscolhida ?? primeiraCorLivre(todas);
  const [erroDaNova, setErroDaNova] = useState<ErroDoCampoDaTag | null>(null);
  const campoNovo = useRef<TextInput>(null);
  // O nome em edição da tag escolhida (`null` = sem mexer); a `versao` é lida da lista na hora de salvar.
  const [rascunho, setRascunho] = useState<{ id: string; nome: string } | null>(null);
  const [erroDoNome, setErroDoNome] = useState<string | null>(null);
  const campoDoNome = useRef<TextInput>(null);
  const [envio, setEnvio] = useState<Envio>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [excluirId, setExcluirId] = useState<string | null>(null);
  const menu = todas.find((t) => t.id === menuId);
  const excluir = todas.find((t) => t.id === excluirId);
  // Erro que não é de um campo (409 de conflito, 404, sem conexão): fica no topo do painel (ou da lista) até a próxima ação.
  const [alerta, setAlerta] = useState<string | null>(null);

  const trocar = (t: TagDaConsultoria) => lista.definir([...todas.filter((x) => x.id !== t.id), t]);
  const falhou = (e: unknown, noCampo: (erro: ErroDoCampoDaTag) => void) => {
    const t = traduzirErroDeTag(e);
    if (t.noCampo) noCampo({ mensagem: t.mensagem, noCampo: t.noCampo });
    else setAlerta(t.mensagem);
    if (t.recarregar) lista.recarregar();
    return t;
  };
  // A trava em `ref`: o "Desfazer" do aviso chega depois, com o `envio` de quando foi criado.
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

  const escolher = (s: Selecao) => {
    // O rascunho do nome guarda o id: escolher outra tag não apaga o que foi digitado na anterior.
    setSelecao(s);
    setErroDoNome(null);
    setAlerta(null);
    if (emFolha) setFolhaAberta(true);
  };
  const novaTag = () => {
    escolher({ tipo: 'nova' });
    setTimeout(() => campoNovo.current?.focus(), 50);
  };
  const fecharFolha = () => {
    setFolhaAberta(false);
    setSelecao({ tipo: 'nova' });
  };

  const criar = () => {
    const problema = erroDoNomeDaTag(nome) ?? (tagPeloNome(todas, nome) ? MENSAGEM_TAG_NOME_EM_USO : null);
    if (problema) {
      setErroDaNova({ mensagem: problema, noCampo: 'nome' });
      campoNovo.current?.focus();
      return;
    }
    void enviar({ tipo: 'criar' }, async () => {
      try {
        const criada = await criarTagDeAluno({ nome: nomeDaTagParaEnviar(nome), cor });
        trocar(criada);
        setNome('');
        setCorEscolhida(null);
        setErroDaNova(null);
        // A criada fica escolhida: o painel mostra o que ela é (e de onde adicioná-la aos alunos).
        setSelecao({ tipo: 'tag', id: criada.id });
        avisar(`Tag “${criada.nome}” criada.`, 'sucesso');
      } catch (e) {
        falhou(e, setErroDaNova);
        campoNovo.current?.focus();
      }
    });
  };

  const cancelarNome = () => {
    setRascunho(null);
    setErroDoNome(null);
  };
  const salvarNome = () => {
    if (!escolhida || !rascunho || rascunho.id !== escolhida.id) return;
    if (rascunho.nome === escolhida.nome) return cancelarNome();
    const texto = rascunho.nome;
    const problema = erroDoNomeDaTag(texto) ?? (tagPeloNome(todas.filter((t) => t.id !== escolhida.id), texto) ? MENSAGEM_TAG_NOME_EM_USO : null);
    if (problema) {
      setErroDoNome(problema);
      campoDoNome.current?.focus();
      return;
    }
    const atual = escolhida;
    void enviar({ tipo: 'renomear', id: atual.id }, async () => {
      try {
        const salva = await renomearTagDeAluno(atual.id, { nome: nomeDaTagParaEnviar(texto), cor: atual.cor, versao: atual.versao });
        trocar(salva);
        cancelarNome();
        avisar(`Tag renomeada para “${salva.nome}”.`, 'sucesso');
      } catch (e) {
        falhou(e, (f) => setErroDoNome(f.mensagem));
      }
    });
  };

  // Trocar a cor grava na hora; o "Desfazer" do aviso grava a cor de antes com a versão que voltou agora.
  const mudarCor = (t: { id: string; nome: string; versao: number }, nova: CorDaTag, anterior: CorDaTag | null) => {
    void enviar({ tipo: 'cor', id: t.id }, async () => {
      try {
        const salva = await renomearTagDeAluno(t.id, { nome: t.nome, cor: nova, versao: t.versao });
        // O "Desfazer" vem depois e a lista deste momento pode estar velha: busca de novo em vez de trocar a linha.
        if (anterior) {
          trocar(salva);
          avisar(`Cor da tag “${salva.nome}”: ${nomeDaCor(nova)}.`, 'neutro', { rotulo: 'Desfazer', aoTocar: () => mudarCor(salva, anterior, null) });
        } else {
          lista.recarregar();
          avisar(`Cor da tag “${salva.nome}” desfeita.`, 'sucesso');
        }
      } catch (e) {
        falhou(e, (f) => setAlerta(f.mensagem));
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
        if (escolhida?.id === tag.id) {
          setSelecao({ tipo: 'nova' });
          setFolhaAberta(false);
        }
      } catch (e) {
        falhou(e, (f) => setAlerta(f.mensagem));
      } finally {
        setExcluirId(null);
      }
    });
  };

  const ocupado = !!envio;
  const comBusca = mostrarBuscaDasTags(todas.length);
  const titulo = lista.dados ? `Tags da consultoria (${todas.length})` : 'Tags da consultoria';
  const alertaNoTopo = alerta ? <Alerta tom="atencao" texto={alerta} /> : null;
  const painelVisivel = !emFolha || folhaAberta;

  // O painel: o mesmo conteúdo na coluna fixa e na folha; o botão do fim vai no rodapé de cada uma.
  const tituloDoPainel = escolhida ? escolhida.nome : podeGerir ? 'Nova tag' : 'Detalhe da tag';
  const corpoDoPainel: ReactNode = escolhida ? (
    <CorpoDaTag key={escolhida.id} tag={escolhida} podeGerir={podeGerir} campo={campoDoNome} emDuas={emDuas}
      rascunho={rascunho?.id === escolhida.id ? rascunho.nome : null} erroDoNome={erroDoNome} salvandoNome={envio?.tipo === 'renomear'} ocupado={ocupado}
      aoMudarNome={(n) => { setRascunho({ id: escolhida.id, nome: n }); setErroDoNome(null); }} aoSalvarNome={salvarNome} aoCancelarNome={cancelarNome}
      aoMudarCor={(c) => mudarCor(escolhida, c, escolhida.cor)} />
  ) : podeGerir ? (
    <CorpoDaNovaTag campo={campoNovo} nome={nome} cor={cor} erro={erroDaNova} emDuas={emDuas}
      aoMudarNome={(n) => { setNome(n); setErroDaNova(null); }} aoMudarCor={(c) => { setCorEscolhida(c); setErroDaNova(null); }} aoCriar={criar} />
  ) : (
    <Texto variante="suave">Escolha uma tag na lista para ver os alunos que a têm.</Texto>
  );
  const rodapeDoPainel: ReactNode = escolhida ? (podeGerir ? (
    <Botao rotulo="Excluir tag" rotuloAcessivel={`Excluir a tag ${escolhida.nome}`} tipo="perigo" Icone={Trash2}
      desabilitado={ocupado} motivo="Aguarde salvar a outra mudança." aoTocar={() => setExcluirId(escolhida.id)} />
  ) : null) : podeGerir ? (
    <Botao rotulo="Criar tag" aoTocar={criar} carregando={envio?.tipo === 'criar'} desabilitado={ocupado && envio?.tipo !== 'criar'} motivo="Aguarde salvar a outra tag." />
  ) : null;

  const confirmacao = (
    <PainelConfirmacao
      visivel={!!excluir}
      titulo={excluir ? `Excluir a tag “${excluir.nome}”?` : 'Excluir a tag?'}
      mensagem={excluir ? textoDeExcluirTag(excluir.totalAlunos) : undefined}
      rotuloConfirmar="Excluir tag"
      perigo
      carregando={envio?.tipo === 'excluir'}
      aoConfirmar={confirmarExcluir}
      aoCancelar={() => { if (excluir && !escolhida) focarAcoes(excluir.id); setExcluirId(null); }}
    />
  );

  const listaDasTags = (
    <Cartao titulo={titulo} nivel={2} style={emFolha ? undefined : estilos.cartaoEsticado} descricao={podeGerir ? undefined : 'Só quem pode alterar os alunos cria, renomeia ou exclui tags.'}
      acoes={podeGerir ? <Botao rotulo="Nova tag" tipo="acao" Icone={Plus} tamanho="pequeno" aoTocar={novaTag} /> : undefined}>
      {!painelVisivel ? alertaNoTopo : null}
      {comBusca ? (
        <View style={estilos.busca}>
          <Campo rotulo="Buscar tag" valor={busca} aoMudar={setBusca} autoCorrect={false} autoComplete="off" returnKeyType="search" />
        </View>
      ) : null}
      {lista.erro && !lista.dados ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} /> : null}
      {!lista.dados && lista.carregando ? <Esqueleto texto="Carregando as tags" cartoes={3} /> : null}
      {lista.dados && todas.length === 0 ? (
        <Vazio titulo="Nenhuma tag ainda" nivel={3}
          texto={podeGerir ? 'Crie a primeira em “Nova tag” ou digite uma tag nova no campo Tags, em Dados do aluno.' : 'A equipe ainda não criou tags para os alunos.'} />
      ) : null}
      {todas.length > 0 && tags.length === 0 ? <Vazio titulo="Nenhuma tag encontrada" nivel={3} texto="Confira a busca ou apague o texto para ver todas." /> : null}
      {tags.length ? (
        <View role="list" style={estilos.grade}>
          {tags.map((t) => (
            // Largura em porcentagem com o vão por dentro: as colunas fecham a linha em qualquer largura, sem medir nada.
            <View key={t.id} style={[estilos.celula, { width: `${100 / colunasDaGrade}%` }]}>
              <LinhaDaTag tag={t} escolhida={escolhida?.id === t.id && painelVisivel} ocupado={ocupado}
                aoEscolher={() => escolher({ tipo: 'tag', id: t.id })}
                aoAbrirAcoes={podeGerir ? () => { setAlerta(null); setMenuId(t.id); } : undefined} />
            </View>
          ))}
        </View>
      ) : null}
    </Cartao>
  );

  return (
    <View style={estilos.raiz}>
      <View style={estilos.saude}>
        <View aria-hidden><Lock size={16} color={cores.textoSuave} strokeWidth={2} /></View>
        <Texto variante="suave">{AVISO_DE_SAUDE_DAS_TAGS}</Texto>
      </View>
      {emFolha ? listaDasTags : (
        <View style={estilos.colunas}>
          <View style={estilos.lista}>{listaDasTags}</View>
          <View nativeID={ID_DO_PAINEL_DA_TAG} role="region" aria-label={tituloDoPainel} style={[estilos.painel, { width: larguraDoPainel }]}>
            <Cartao titulo={tituloDoPainel} nivel={2} rodape={rodapeDoPainel ?? undefined} style={estilos.cartaoEsticado}>
              {alertaNoTopo}
              {corpoDoPainel}
            </Cartao>
          </View>
        </View>
      )}
      {emFolha ? (
        <Folha visivel={folhaAberta} titulo={tituloDoPainel} aoFechar={fecharFolha} rodape={rodapeDoPainel ?? undefined}>
          <View nativeID={ID_DO_PAINEL_DA_TAG} style={estilos.corpoDaFolha}>
            {alertaNoTopo}
            {corpoDoPainel}
          </View>
          {/* Dentro da folha: o painel de confirmação vai para o portal dela (fora, ficaria atrás do Modal). */}
          {confirmacao}
        </Folha>
      ) : null}
      {menu ? (
        <FolhaDeAcoes titulo={`Tag “${menu.nome}”`} aoFechar={() => setMenuId(null)} acoes={[
          { rotulo: 'Renomear', Icone: Pencil, detalhe: 'Abre a tag com o nome pronto para editar.', aoTocar: () => {
            escolher({ tipo: 'tag', id: menu.id });
            // shortcut: espera fixa para a folha do ⋯ devolver o foco ao ⋯ (que continua na tela) antes de levá-lo ao nome;
            // trocar por um aviso de "folha fechou" do `historicoDasFolhas` se o foco escapar em aparelho lento.
            setTimeout(() => campoDoNome.current?.focus(), 250);
          } },
          { rotulo: 'Excluir', Icone: Trash2, perigo: true, detalhe: menu.totalAlunos > 0 ? `Sai de ${textoDosAlunosDaTag(menu.totalAlunos)}.` : 'Nenhum aluno tem esta tag.', aoTocar: () => setExcluirId(menu.id) },
        ]} />
      ) : null}
      {emFolha && folhaAberta ? null : confirmacao}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: espaco(2) },
  // Logo abaixo do título: o cadeado e a frase curta, sempre à vista.
  saude: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  // `stretch` (30/11): os dois cartões com a altura do mais alto e o cartão enche a coluna, sem buraco embaixo; o "Excluir
  // tag" desce para a base (`rodape` do `Cartao`). O painel deixou de ficar fixo ao rolar (o `sticky` precisa do `flex-start`).
  colunas: { flexDirection: 'row', alignItems: 'stretch', gap: VAO_DAS_TAGS },
  lista: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  painel: { flexShrink: 0 },
  cartaoEsticado: { flexGrow: 1 },
  busca: { maxWidth: 360 },
  // Grade de itens compactos: o vão é metade de cada lado da célula, com a sobra tirada na margem de fora.
  grade: { flexDirection: 'row', flexWrap: 'wrap', margin: -VAO_DA_GRADE_DE_TAGS / 2 },
  celula: { padding: VAO_DA_GRADE_DE_TAGS / 2 },
  corpoDaFolha: { gap: espaco(2) },
});
