import { useState, type ReactNode, type RefObject } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { listarAlunos } from '../../api/rotas';
import type { CorDaTag, TagDaConsultoria, TagDeAluno } from '../../api/tipos';
import { contadorDoNome } from '../../dominio/listaDeTags';
import { MAXIMO_DO_NOME_DA_TAG, nomeDaCor, textoDeRenomear } from '../../dominio/tagsDeAluno';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { LinkTexto } from '../../ui/LinkTexto';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { Botao } from '../../ui/Botao';
import { SelosETagsDaLinha } from '../SelosETagsDaLinha';
import { CoresDaTag } from './CoresDaTag';
import { enderecoDosAlunosDaTag } from './LinhaDaTag';
import { ALUNOS_NO_PAINEL_DA_TAG, textoDeVerTodos } from './textosDasTags';

/** Erro de um campo do painel (o resto vai no alerta do topo). */
export interface ErroDoCampoDaTag { mensagem: string; noCampo?: 'nome' | 'cor' }

/** Uma seção do painel: o rótulo pequeno em cima e o conteúdo; 24 px entre as seções, 8 dentro. */
function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View style={estilos.secao}>
      <Texto variante="rotulo" cor={cores.texto} nivel={3}>{titulo}</Texto>
      {children}
    </View>
  );
}

/** "Como aparece": uma linha da lista de alunos com o chip (iniciais, nome de exemplo e a tag), só desenho. */
function ComoAparece({ tag }: { tag: TagDeAluno }) {
  const { cores } = useTema();
  return (
    <Secao titulo="Como aparece">
      <View accessible accessibilityLabel={`Na lista de alunos: ${tag.nome}, ${nomeDaCor(tag.cor)}`}
        style={[estilos.exemplo, { borderColor: cores.divisor, backgroundColor: cores.superficie }]}>
        <IniciaisDePerfil nome="Nome do aluno" tamanho={36} />
        <View style={estilos.exemploTextos}>
          <Texto variante="bloco" numberOfLines={1}>Nome do aluno</Texto>
          <SelosETagsDaLinha selos={[]} tags={[tag]} />
        </View>
      </View>
    </Secao>
  );
}

/**
 * As duas colunas do corpo do painel (08/12): no painel largo (`painelDaTagEmDuas`), o que se edita (Nome e Cor) à esquerda e
 * o que se vê (Como aparece) à direita; `embaixo` (os alunos da tag) vem depois, na largura do painel, para a coluna dos
 * campos não ficar vazia ao lado de uma lista comprida. No estreito e na folha, uma coluna só. A mesma árvore nos dois:
 * alargar a janela não remonta o campo do nome.
 */
function ColunasDoPainel({ emDuas, editar, ver, embaixo }: { emDuas: boolean; editar: ReactNode; ver: ReactNode; embaixo?: ReactNode }) {
  return (
    <View style={estilos.uma}>
      <View style={emDuas ? estilos.duas : estilos.uma}>
        {editar ? <View style={[estilos.uma, emDuas ? estilos.metade : null]}>{editar}</View> : null}
        <View style={[estilos.uma, emDuas ? estilos.metade : null]}>{ver}</View>
      </View>
      {embaixo}
    </View>
  );
}

/**
 * O formulário de criar: Nome (0/30), "Cor da tag" (começa no primeiro atalho livre; "Personalizada" abre o seletor livre)
 * e "Como aparece", que acompanha a cor em edição no seletor. O botão vai no rodapé.
 */
export function CorpoDaNovaTag({ campo, nome, cor, erro, emDuas = false, aoMudarNome, aoMudarCor, aoCriar }: {
  campo: RefObject<TextInput | null>; nome: string; cor: CorDaTag; erro: ErroDoCampoDaTag | null; emDuas?: boolean;
  aoMudarNome: (n: string) => void; aoMudarCor: (c: CorDaTag) => void; aoCriar: () => void;
}) {
  const { cores } = useTema();
  const [previa, setPrevia] = useState<CorDaTag | null>(null);
  const nomeDaPrevia = nome.trim() || 'Nome da tag';
  return (
    <ColunasDoPainel emDuas={emDuas}
      editar={(
        <>
          <Campo ref={campo} rotulo="Nome" rotuloAcessivel="Nome da nova tag" valor={nome} maxLength={MAXIMO_DO_NOME_DA_TAG} autoCorrect={false} autoComplete="off"
            sufixo={contadorDoNome(nome, MAXIMO_DO_NOME_DA_TAG)} erro={erro?.noCampo === 'nome' ? erro.mensagem : null}
            submitBehavior="submit" returnKeyType="done" onSubmitEditing={aoCriar} aoMudar={aoMudarNome} />
          <Secao titulo="Cor da tag">
            <CoresDaTag rotulo="Cor da nova tag" valor={cor} nomeDaTag={nomeDaPrevia} aoEscolher={aoMudarCor} aoPrever={setPrevia} />
            {erro?.noCampo === 'cor' ? <Texto variante="pequeno" cor={cores.perigo}>{erro.mensagem}</Texto> : null}
          </Secao>
        </>
      )}
      ver={<ComoAparece tag={{ id: 'previa', nome: nomeDaPrevia, cor: previa ?? cor }} />} />
  );
}

/**
 * A tag escolhida: Nome (com "Salvar nome" e "Cancelar" só depois de mexer; Enter salva, Esc desfaz), "Cor da tag" (o atalho
 * grava na hora; a personalizada, em "Usar esta cor"), "Como aparece" e os alunos que têm a tag. Sem `ALUNO_ALTERAR`, só o que dá para ler. O "Excluir tag" vai no rodapé.
 */
export function CorpoDaTag({ tag, podeGerir, campo, rascunho, erroDoNome, salvandoNome, ocupado, emDuas = false, aoMudarNome, aoSalvarNome, aoCancelarNome, aoMudarCor }: {
  tag: TagDaConsultoria; podeGerir: boolean; campo: RefObject<TextInput | null>; emDuas?: boolean;
  /** O nome em edição; `null` = sem mexer (o campo mostra o nome gravado). */
  rascunho: string | null; erroDoNome: string | null; salvandoNome: boolean; ocupado: boolean;
  aoMudarNome: (n: string) => void; aoSalvarNome: () => void; aoCancelarNome: () => void; aoMudarCor: (c: CorDaTag) => void;
}) {
  const nome = rascunho ?? tag.nome;
  const mexeu = rascunho !== null && rascunho !== tag.nome;
  // A cor em edição no seletor livre (só a prévia; grava em "Usar esta cor").
  const [previa, setPrevia] = useState<CorDaTag | null>(null);
  return (
    // Só leitura: nada a editar, uma coluna só (o que se vê ocupa o painel inteiro).
    <ColunasDoPainel emDuas={emDuas && podeGerir}
      editar={podeGerir ? (
        <>
          <View style={estilos.secao}>
            <Campo ref={campo} rotulo="Nome" rotuloAcessivel={`Nome da tag ${tag.nome}`} valor={nome} maxLength={MAXIMO_DO_NOME_DA_TAG} autoCorrect={false} autoComplete="off"
              sufixo={contadorDoNome(nome, MAXIMO_DO_NOME_DA_TAG)} erro={erroDoNome} ajuda={textoDeRenomear(tag)}
              submitBehavior="submit" returnKeyType="done" onSubmitEditing={aoSalvarNome} aoMudar={aoMudarNome}
              onKeyPress={(e) => { if (e.nativeEvent.key === 'Escape') aoCancelarNome(); }} />
            {mexeu ? (
              <View style={estilos.acoesDoNome}>
                <Botao rotulo="Cancelar" rotuloAcessivel={`Cancelar renomear ${tag.nome}`} tipo="secundario" tamanho="pequeno" desabilitado={salvandoNome} motivo="Salvando o nome." aoTocar={aoCancelarNome} />
                <Botao rotulo="Salvar nome" rotuloAcessivel={`Salvar nome da tag ${tag.nome}`} tamanho="pequeno" carregando={salvandoNome}
                  desabilitado={ocupado && !salvandoNome} motivo="Aguarde salvar a outra mudança." aoTocar={aoSalvarNome} />
              </View>
            ) : null}
          </View>
          <Secao titulo="Cor da tag">
            <CoresDaTag rotulo={`Cor da tag ${tag.nome}`} valor={tag.cor} nomeDaTag={tag.nome} ocupado={ocupado} aoEscolher={aoMudarCor} aoPrever={setPrevia} />
          </Secao>
        </>
      ) : null}
      ver={<ComoAparece tag={previa ? { ...tag, cor: previa } : tag} />}
      embaixo={<AlunosDaTag tag={tag} emDuas={emDuas} />} />
  );
}

/**
 * Até 10 alunos com a tag (todos, inativos também, como o link da linha) e "Ver todos", que abre Alunos com o filtro. A
 * chave muda com a tag e com a contagem: trocar de tag descarta a resposta da anterior (`useCarregar`).
 */
function AlunosDaTag({ tag, emDuas }: { tag: TagDaConsultoria; emDuas: boolean }) {
  const alunos = useCarregar(tag.totalAlunos > 0 ? `alunos-da-tag:${tag.id}:${tag.totalAlunos}` : null, () =>
    listarAlunos({ filtros: [['situacao', 'TODOS'], ['meus', 'false'], ['tag', tag.id]], tamanho: ALUNOS_NO_PAINEL_DA_TAG }));
  const pagina = alunos.dadosDeOutraChave ? undefined : alunos.dados;
  return (
    <Secao titulo="Alunos com esta tag">
      {tag.totalAlunos === 0 ? <Texto variante="suave">Nenhum aluno tem esta tag. Adicione em Dados do aluno.</Texto> : null}
      {tag.totalAlunos > 0 && !pagina && alunos.erro ? <MensagemErro texto={textoDoErro(alunos.erro)} erro={alunos.erro} tentarDeNovo={alunos.recarregar} /> : null}
      {tag.totalAlunos > 0 && !pagina && !alunos.erro ? <Esqueleto texto="Carregando os alunos da tag" cartoes={2} /> : null}
      {pagina ? (
        <>
          {pagina.itens.length ? (
            <View role="list" style={[estilos.alunos, emDuas ? estilos.alunosEmDuas : null]}>
              {pagina.itens.map((a) => (
                <View key={a.id} role="listitem" style={[estilos.aluno, emDuas ? estilos.alunoEmDuas : null]}>
                  <IniciaisDePerfil nome={a.nome} tamanho={24} />
                  <View style={estilos.nomeDoAluno}><LinkTexto href={{ pathname: '/treinador/alunos/[id]', params: { id: a.id } }} texto={a.nome} /></View>
                  {a.ativo ? null : <Texto variante="pequeno">Inativo</Texto>}
                </View>
              ))}
            </View>
          ) : <Texto variante="suave">Nenhum aluno tem esta tag agora.</Texto>}
          {pagina.total > 0 ? <LinkTexto href={enderecoDosAlunosDaTag(tag.id)} texto={textoDeVerTodos(pagina.total)} /> : null}
        </>
      ) : null}
    </Secao>
  );
}

const estilos = StyleSheet.create({
  // O mesmo vão do corpo do `Cartao` e da folha entre as seções.
  uma: { gap: espaco(2) },
  duas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  metade: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  secao: { gap: espaco(1) },
  acoesDoNome: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: espaco(1) },
  exemplo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), padding: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  exemploTextos: { flexShrink: 1, minWidth: 0, gap: espaco(0.5) },
  alunos: { gap: espaco(0.5) },
  // Painel largo: os até 10 alunos em duas colunas (metade da altura), na ordem de leitura linha a linha.
  // Sem vão entre as colunas (o `gap` de `alunos` valeria nos dois sentidos e jogaria a segunda para baixo): o recuo é da célula.
  alunosEmDuas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 0 },
  alunoEmDuas: { width: '50%', paddingRight: espaco(2) },
  aluno: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: 32 },
  nomeDoAluno: { flexShrink: 1, minWidth: 0 },
});
