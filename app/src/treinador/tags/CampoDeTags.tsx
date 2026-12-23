import { Plus } from 'lucide-react-native';
import { useId, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View, type NativeSyntheticEvent, type TextInputKeyPressEventData } from 'react-native';

import { listarTagsDeAlunos } from '../../api/tagsDeAlunos';
import type { TagDeAluno } from '../../api/tipos';
import {
  erroDoNomeDaTag, MAXIMO_DO_NOME_DA_TAG, MENSAGEM_LIMITE_DE_TAGS, podeAdicionarTag, proximasTags, tagNova, tagPeloNome,
} from '../../dominio/tagsDeAluno';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { MensagemDeErro, useAnunciarErro } from '../../ui/Campo';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { ChipDeTag } from './ChipDeTag';
import { opcoesDoCampo, type OpcaoDoCampo } from './textosDasTags';

/** Quanto o campo espera depois de perder o foco para fechar a lista (o toque numa sugestão chega depois do blur). */
const ESPERA_PARA_FECHAR_MS = 180;

/**
 * Campo "Tags" dos Dados do aluno (`docs/planos/tags-de-aluno.md`, D10), na edição, dentro da Configuração do
 * acompanhamento. Só escolhe (21/12): quem grava, e cria as tags novas, é o Salvar da ficha (`gravarTags`). O rótulo é de quem monta.
 * Os chips ficam dentro da caixa, antes do texto (22/12), e quebram linha com ele; o X de cada um é "Remover tag X" (44 px). Digitar filtra as tags da consultoria que o aluno não tem e oferece "Criar tag".
 * Teclado (combobox da WAI-ARIA, lista dentro do fluxo, sem modal que tire o foco do campo): setas andam nas sugestões,
 * Enter escolhe a destacada, a de nome igual ou cria; Esc fecha a lista; Backspace no campo vazio não apaga nada. Até 10.
 * Quem monta já conferiu `ALUNO_ALTERAR` e aluno não anonimizado. A lista da consultoria só é buscada aqui (na edição).
 */
export function CampoDeTags({ valor: doAluno, aoMudar }: { valor: readonly TagDeAluno[]; aoMudar: (tags: TagDeAluno[]) => void }) {
  const { cores, fatorTexto } = useTema();
  const consultoria = useCarregar('tags-de-alunos', () => listarTagsDeAlunos());
  const [texto, setTexto] = useState('');
  const [aberta, setAberta] = useState(false);
  // -1 = nada destacado (campo vazio: o Enter não escolhe a primeira sugestão por engano).
  const [destaque, setDestaque] = useState(-1);
  const [erro, setErro] = useState<string | null>(null);
  const [comFoco, setComFoco] = useState(false);
  useAnunciarErro(erro, 'Adicionar tag');
  const campo = useRef<TextInput>(null);
  const fechar = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefixo = `tag-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const noLimite = !podeAdicionarTag(doAluno);
  // No limite o campo sai sem avisar o blur: a caixa não pode ficar com cara de foco.
  const focado = comFoco && !noLimite;
  // Foco e erro têm borda de 2 px; o respiro cede 1 px para nada mexer (como no `Campo`).
  const destaqueDaBorda = focado || erro ? 1 : 0;
  const opcoes = opcoesDoCampo(consultoria.dados ?? [], doAluno, texto);
  const atual = destaque < opcoes.length ? destaque : -1;
  const listaAberta = aberta && !noLimite && (opcoes.length > 0 || texto.trim() !== '');
  const jaTem = texto.trim() !== '' && opcoes.length === 0 && !!tagPeloNome(doAluno, texto);

  const focarCampo = () => { if (Platform.OS === 'web') requestAnimationFrame(() => campo.current?.focus()); };
  const cancelarFechar = () => { if (fechar.current) clearTimeout(fechar.current); fechar.current = null; };

  const mudar = (novas: TagDeAluno[]) => {
    aoMudar(novas);
    setTexto('');
    setDestaque(-1);
    setErro(null);
    focarCampo();
  };

  const adicionar = (tag: TagDeAluno) => (noLimite ? setErro(MENSAGEM_LIMITE_DE_TAGS) : mudar(proximasTags(doAluno, { adicionar: tag })));
  const remover = (tag: TagDeAluno) => mudar(proximasTags(doAluno, { remover: tag.id }));
  const criar = (digitado: string) => {
    const problema = erroDoNomeDaTag(digitado);
    if (problema) return setErro(problema);
    adicionar(tagNova(digitado, [...(consultoria.dados ?? []), ...doAluno]));
  };

  const escolher = (o: OpcaoDoCampo) => (o.tipo === 'tag' ? adicionar(o.tag) : criar(o.nome));

  // Enter: a sugestão destacada; senão a tag de nome igual (da consultoria); senão cria.
  const confirmar = () => {
    if (atual >= 0 && opcoes[atual]) return escolher(opcoes[atual]);
    if (!texto.trim()) return;
    const igual = tagPeloNome(consultoria.dados ?? [], texto);
    if (igual) return adicionar(igual);
    if (tagPeloNome(doAluno, texto)) return setTexto('');
    criar(texto);
  };

  const tecla = (e: NativeSyntheticEvent<TextInputKeyPressEventData>) => {
    const k = e.nativeEvent.key;
    if (k === 'Escape') {
      if (listaAberta) e.preventDefault();
      setAberta(false);
      setDestaque(-1);
      return;
    }
    if (k !== 'ArrowDown' && k !== 'ArrowUp') return;
    e.preventDefault();
    setAberta(true);
    if (!opcoes.length) return;
    const passo = k === 'ArrowDown' ? 1 : -1;
    setDestaque(atual < 0 ? (passo > 0 ? 0 : opcoes.length - 1) : (atual + passo + opcoes.length) % opcoes.length);
  };

  const idDaOpcao = (i: number) => `${prefixo}-${i}`;

  return (
    <View style={estilos.raiz}>
      {/* Tocar no vazio da caixa leva ao campo, como numa caixa só. */}
      <Pressable accessible={false} tabIndex={-1} testID="caixa-das-tags" onPress={() => campo.current?.focus()}
        style={[estilos.caixa, {
          backgroundColor: cores.campo, borderColor: erro ? cores.perigo : focado ? cores.anelFoco : cores.bordaCampo,
          borderWidth: 1 + destaqueDaBorda, paddingHorizontal: espaco(0.75) - destaqueDaBorda, paddingVertical: 5 - destaqueDaBorda,
        }]}>
        {doAluno.map((t) => <ChipDeTag key={t.id} tag={t} aoRemover={() => remover(t)} />)}
        {noLimite ? null : <TextInput
          ref={campo}
          accessibilityLabel="Adicionar tag ao aluno"
          accessibilityHint={erro ?? undefined}
          aria-invalid={!!erro}
          placeholder="Buscar ou criar…"
          placeholderTextColor={cores.textoSuave}
          value={texto}
          maxLength={MAXIMO_DO_NOME_DA_TAG}
          autoCorrect={false}
          autoCapitalize="sentences"
          returnKeyType="done"
          submitBehavior="submit"
          onChangeText={(t) => { setTexto(t); setAberta(true); setErro(null); setDestaque(t.trim() ? 0 : -1); }}
          onKeyPress={tecla}
          onSubmitEditing={confirmar}
          onFocus={() => { cancelarFechar(); setComFoco(true); setAberta(true); }}
          onBlur={() => { cancelarFechar(); setComFoco(false); fechar.current = setTimeout(() => { setAberta(false); setDestaque(-1); }, ESPERA_PARA_FECHAR_MS); }}
          style={[estilos.entrada, semContornoNaWeb, { color: cores.texto, fontSize: escalar(16, fatorTexto), flexBasis: escalar(140, fatorTexto) }]}
          // Combobox da WAI-ARIA; os `aria-*` que o tipo do RN não tem, o react-native-web repassa.
          {...({
            role: 'combobox',
            'aria-expanded': listaAberta,
            'aria-autocomplete': 'list',
            'aria-controls': `${prefixo}-lista`,
            'aria-activedescendant': listaAberta && atual >= 0 ? idDaOpcao(atual) : undefined,
          } as object)}
        />}
      </Pressable>
      {erro ? <MensagemDeErro erro={erro} /> : null}
      {/* No limite o campo sai (um campo travado e com foco parecia ativo); a frase diz o porquê e o próximo passo. */}
      {noLimite ? (
        <Texto variante="pequeno" accessibilityLiveRegion="polite">{MENSAGEM_LIMITE_DE_TAGS} Remova uma para adicionar outra.</Texto>
      ) : null}
      {listaAberta ? (
        <View nativeID={`${prefixo}-lista`} {...({ role: 'listbox' } as object)} aria-label="Sugestões de tags"
          style={[estilos.lista, { borderColor: cores.borda, backgroundColor: cores.superficie }]}>
          {opcoes.map((o, i) => (
            <Pressable key={o.tipo === 'tag' ? o.tag.id : 'criar'} nativeID={idDaOpcao(i)} role="option" aria-selected={i === atual}
              accessibilityLabel={o.tipo === 'tag' ? o.tag.nome : `Criar tag “${o.nome}”`}
              onPressIn={cancelarFechar}
              onHoverIn={() => setDestaque(i)}
              onPress={() => escolher(o)}
              style={(estado) => [estilos.opcao, { backgroundColor: i === atual || estado.pressed ? cores.sobre : 'transparent' }]}>
              {o.tipo === 'tag' ? <ChipDeTag tag={o.tag} larguraMaxima={260} /> : (
                <View style={estilos.criar}>
                  <Plus size={16} color={cores.texto} strokeWidth={2.5} />
                  <Texto style={estilos.textoCriar} numberOfLines={1}>Criar tag “{o.nome}”</Texto>
                </View>
              )}
            </Pressable>
          ))}
          {jaTem ? <Texto variante="suave" style={estilos.vazio} accessibilityLiveRegion="polite">O aluno já tem esta tag.</Texto> : null}
        </View>
      ) : null}
      {consultoria.erro ? (
        <MensagemErro texto={`Não foi possível carregar as tags da consultoria. ${textoDoErro(consultoria.erro)}`} erro={consultoria.erro} tentarDeNovo={consultoria.recarregar} />
      ) : null}
    </View>
  );
}

/** O foco é a borda da caixa, não o contorno do navegador no texto. */
const semContornoNaWeb = Platform.OS === 'web' ? { outlineWidth: 0 } : null;

const estilos = StyleSheet.create({
  raiz: { gap: espaco(1) },
  // Uma fileira tem 44 (chip de 32); entre fileiras, 12: os alvos de 44 dos X não se sobrepõem.
  caixa: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(0.75), rowGap: espaco(1.5), minHeight: ALVO_TOQUE, borderRadius: RAIO_CONTROLE },
  // Alvo de 44 num desenho de 32, como o X do chip.
  entrada: { flexGrow: 1, flexShrink: 1, minWidth: 0, height: ALVO_TOQUE, marginVertical: -6, paddingHorizontal: espaco(0.75), paddingVertical: 0, fontFamily: fontes.normal },
  lista: { borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingVertical: espaco(0.5), marginTop: -espaco(0.5) },
  opcao: { minHeight: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.5) },
  criar: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  textoCriar: { fontFamily: fontes.semi, flexShrink: 1 },
  vazio: { paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
});
