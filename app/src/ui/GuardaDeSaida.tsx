import { useNavigation } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Dumbbell, Info, PersonStanding, Utensils } from 'lucide-react-native';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { resumoDasAlteracoes, textoDaSaidaDaPasta } from '../dominio/editorDaPasta';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { Botao } from './Botao';
import { criarGuarda, SEM_GUARDA, type Guarda, type SobreDaSaida } from './guarda';
import { devolverGuardaDoHistorico, portalDaFolhaDoTopo, useGuardaNoHistorico } from './historicoDasFolhas';
import type { PortalDaFolhaValor } from './Folha';
import { PainelConfirmacao } from './PainelConfirmacao';
import { Texto } from './Texto';

const Contexto = createContext<Guarda>(SEM_GUARDA);

// A guarda montada agora (uma por vez: a do painel do treinador), para quem vive fora dela, na raiz (o aviso de versão).
let guardaMontada: Guarda | null = null;

/**
 * Para quem está fora da `GuardaDeSaida` (a barra de versão nova, na raiz): a guarda montada agora, ou a que nunca
 * pergunta. `confirmar` abre o mesmo "Sair sem salvar?" (com "Salvar e sair" quando a tela sabe salvar).
 */
export function guardaAtiva(): Guarda {
  return guardaMontada ?? SEM_GUARDA;
}

/**
 * Nada é salvo sozinho nos editores: quem tem alteração pendente chama `useGuardaDeSaida(true)` e qualquer saída da
 * tela (menu, busca, trilha, voltar, cartão do usuário, botão físico) passa por `confirmar`, que pergunta antes. Na web,
 * fechar ou recarregar a aba cai no aviso do navegador (`beforeunload`), o único possível ali.
 */
export function GuardaDeSaida({ children }: { children: ReactNode }) {
  const [acao, setAcao] = useState<(() => void) | null>(null);
  // Os editores da pasta (Treino, Dieta, Mobilidade): uma linha por item, lida uma vez ao abrir a pergunta.
  const [porItem, setPorItem] = useState<ItemDaSaida[] | null>(null);
  // "Salvar e sair": salvando agora, e se a última tentativa falhou (a pergunta fica aberta com o aviso).
  const [salvando, setSalvando] = useState(false);
  const [falhou, setFalhou] = useState(false);

  const guarda = useMemo<Guarda>(() => {
    const g = criarGuarda((a) => {
      setPorItem(itensDaSaida(g));
      setAcao(() => a);
    });
    return g;
  }, []);

  useEffect(() => {
    guardaMontada = guarda;
    return () => {
      if (guardaMontada === guarda) guardaMontada = null;
    };
  }, [guarda]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    // Liberada = a pessoa já respondeu "Sair sem salvar" (o recarregar da versão nova): o navegador não pergunta de novo.
    const avisar = (e: BeforeUnloadEvent) => {
      if (guarda.pendente() && !guarda.liberado()) e.preventDefault();
    };
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [guarda]);

  const fechar = () => { setAcao(null); setPorItem(null); setFalhou(false); };
  const sair = () => {
    const a = acao;
    fechar();
    if (a) sairLiberado(guarda, a);
  };
  /** "Sair sem salvar": quem criou algo no servidor antes de a pessoa salvar (o post com imagem) desfaz agora. Os itens da pasta têm a pergunta deles. */
  const sairSemSalvar = () => {
    for (const p of guarda.pendentes()) if (!p.sobre.item) p.descartar?.();
    sair();
  };
  // Calculado ao abrir a pergunta: a tela pendente sabe salvar? (o editor de questionário, a ficha… não oferecem).
  const salvarTudo = acao !== null ? guarda.salvarPendentes() : null;
  const salvarESair = salvarTudo ? () => {
    if (salvando) return;
    setSalvando(true);
    setFalhou(false);
    void salvarTudo().then(
      (ok) => { setSalvando(false); if (ok) sair(); else setFalhou(true); },
      () => { setSalvando(false); setFalhou(true); },
    );
  } : undefined;

  return (
    <Contexto.Provider value={guarda}>
      {children}
      {porItem && acao !== null ? (
        <AvisoSairPorItem itens={porItem} portal={portalDaFolhaDoTopo()} aoSair={sair} aoContinuar={fechar} />
      ) : null}
      <AvisoSairSemSalvar
        visivel={acao !== null && !porItem}
        // Com uma Folha aberta a pergunta iria para trás do Modal dela. No celular, a que está fechando fica de fora
        // (a de baixo, ou a raiz). Na web, vai para dentro da Folha do topo.
        portal={acao !== null ? portalDaFolhaDoTopo() : undefined}
        aoSair={sairSemSalvar}
        aoContinuar={fechar}
        aoSalvarESair={salvarESair}
        salvando={salvando}
        erro={falhou ? ERRO_DO_SALVAR_E_SAIR : null}
        {...(acao !== null ? guarda.sobrePendente() : null)}
      />
    </Contexto.Provider>
  );
}

/** A falha do "Salvar e sair" da guarda (a mesma de antes de 11/12): o motivo fica na barra do editor. */
const ERRO_DO_SALVAR_E_SAIR = 'Não deu para salvar. Continue editando para ver o motivo na barra do editor, ou saia sem salvar (as alterações serão perdidas).';

/** Rótulos da pergunta; quem pergunta outra coisa com o mesmo desenho (trocar de plano, descartar a edição) troca os seus. */
export interface TextosDaSaida {
  titulo: string;
  sair: string;
  continuar: string;
  salvar: string;
  /** No lugar de "Você tem alterações não salvas…", quando o que se perde não é uma edição (fotos escolhidas). */
  mensagem?: string;
}

const TEXTOS_DA_SAIDA: TextosDaSaida = { titulo: 'Sair sem salvar?', sair: 'Sair sem salvar', continuar: 'Continuar editando', salvar: 'Salvar e sair' };

/**
 * "Você tem alterações não salvas em Treino de Ana." O número só quando o editor sabe quantas são (o Início); o nome só
 * quando a tela diz o que está editando. Nada inventado.
 */
export function textoDaSaida({ nome, alteracoes }: SobreDaSaida): string {
  const quantas = alteracoes && alteracoes > 0
    ? `${alteracoes} ${alteracoes === 1 ? 'alteração não salva' : 'alterações não salvas'}`
    : 'alterações não salvas';
  const onde = nome?.trim() ? ` em ${nome.trim()}` : '';
  return `Você tem ${quantas}${onde}.`;
}

/**
 * A janela única de "alterações não salvas" do app (11/12): a da guarda (`GuardaDeSaida`), a das Folhas que guardam
 * rascunho (`useFecharComAviso`), o Cancelar do Início, a troca pelo seletor Treino/Dieta/Mobilidade e o Cancelar dos
 * dados do aluno. Desenho na variante `saida` do `PainelConfirmacao`. Três saídas, as mesmas de antes:
 * - "Salvar e sair" (só com `aoSalvarESair`): o foco abre nele; enquanto salva vira "Salvando…", desabilitado, e a
 *   janela não fecha por nada; se falhar, fica aberta com `erro` dentro e ninguém sai;
 * - "Continuar editando" (também Esc e clique fora): não perde nada;
 * - "Sair sem salvar": sai na hora, sem segunda pergunta.
 * Nas Folhas ela vai como filha da Folha, que fica aberta se a pessoa continuar; a guarda não serve ali porque o fechar
 * da Folha a marca como "fechando" e, no celular, a pergunta iria para trás do Modal dela.
 */
export function AvisoSairSemSalvar({ visivel, portal, aoSair, aoContinuar, aoSalvarESair, salvando = false, erro, nome, alteracoes, rotuloDoSalvar, textos }: {
  visivel: boolean; portal?: PortalDaFolhaValor; aoSair: () => void; aoContinuar: () => void;
  aoSalvarESair?: () => void;
  salvando?: boolean;
  /** A última tentativa de salvar falhou: o porquê, dentro da janela. */
  erro?: string | null;
  textos?: Partial<TextosDaSaida>;
} & SobreDaSaida) {
  const t = { ...TEXTOS_DA_SAIDA, ...(rotuloDoSalvar ? { salvar: rotuloDoSalvar } : null), ...textos };
  // Salvando, nada fecha a janela (o fim do salvar decide); senão o salvar terminaria e sairia com a pessoa já editando.
  const seLivre = (f: () => void) => () => { if (!salvando) f(); };
  return (
    <PainelConfirmacao
      variante="saida"
      visivel={visivel}
      titulo={t.titulo}
      mensagem={t.mensagem ?? textoDaSaida({ nome, alteracoes })}
      rotuloConfirmar={t.sair}
      rotuloCancelar={t.continuar}
      portal={portal}
      acaoPrincipal={aoSalvarESair ? { rotulo: salvando ? 'Salvando…' : t.salvar, aoTocar: aoSalvarESair, carregando: salvando } : undefined}
      aoConfirmar={seLivre(aoSair)}
      aoCancelar={seLivre(aoContinuar)}
      erro={erro}
    />
  );
}

/**
 * Navega sem perguntar: a ação navega e o navegador da pilha dispara `beforeRemove` na hora, e com a saída liberada ele
 * não pergunta de novo. Na web, a entrada da guarda sai do histórico antes (a ação corre depois do `popstate`).
 */
function sairLiberado(guarda: Guarda, acao: () => void) {
  const soltar = guarda.liberar();
  devolverGuardaDoHistorico(() => {
    try {
      acao();
    } finally {
      setTimeout(soltar, 0);
    }
  });
}

/**
 * Tela com alteração não salva: registra na guarda e segura o "voltar" (seta, botão físico, navegador) para perguntar.
 * Com `salvar` (devolve `true` se salvou), a pergunta oferece "Salvar e sair"; `sobre` dá o nome do que se edita (e o
 * número de alterações, se o editor sabe) para o texto da pergunta. `descartar` corre só no "Sair sem salvar".
 */
export function useGuardaDeSaida(pendente: boolean, salvar?: () => Promise<boolean>, sobre?: SobreDaSaida, { semRegistro = false, descartar }: { semRegistro?: boolean; descartar?: () => void } = {}) {
  const id = useId();
  const guarda = useContext(Contexto);
  const navigation = useNavigation();
  const salvarAtual = useRef(salvar);
  const sobreAtual = useRef(sobre);
  const descartarAtual = useRef(descartar);
  useEffect(() => {
    salvarAtual.current = salvar;
    sobreAtual.current = sobre;
    descartarAtual.current = descartar;
  });
  const temSalvar = !!salvar;
  // O voltar do navegador (web) cai numa entrada de guarda e pergunta aqui; confirmar sai por um `history.go` só, com a
  // saída liberada até o `popstate` passar (senão o `beforeRemove` abaixo perguntaria de novo).
  useGuardaNoHistorico(pendente, (sair) =>
    guarda.confirmar(() => {
      const soltar = guarda.liberar();
      sair();
      setTimeout(soltar, 1500);
    }),
  );
  useEffect(() => {
    if (!pendente) return;
    // `semRegistro`: os pendentes já estão na guarda por outro caminho (os itens da pasta); aqui só se segura o voltar.
    const desmarcar = semRegistro ? () => undefined
      : guarda.registrar(id, temSalvar ? () => salvarAtual.current?.() ?? Promise.resolve(false) : undefined, () => sobreAtual.current ?? {}, () => descartarAtual.current?.());
    const soltar = navigation.addListener('beforeRemove', (e) => {
      if (guarda.liberado()) return;
      e.preventDefault();
      guarda.confirmar(() => navigation.dispatch(e.data.action));
    });
    return () => {
      desmarcar();
      soltar();
    };
  }, [pendente, id, guarda, navigation, temSalvar, semRegistro]);
}

/**
 * Quem navega (menu, busca, trilha, voltar) embrulha a navegação em `confirmar`; `pendente()` diz se há o que perder.
 * Quem já perguntou por conta própria (o Sair da conta) usa `liberar` para a navegação seguinte não perguntar de novo.
 */
export function useSaidaGuardada() {
  const { confirmar, pendente, liberar, registrar } = useContext(Contexto);
  return { confirmar, pendente, liberar, registrar };
}

/**
 * Formulário que acabou de salvar e sai da tela (o "Cadastrar" do novo aluno): a alteração já não está pendente, mas a
 * guarda ainda está montada. Sai como a saída confirmada, sem perguntar e sem deixar a entrada da guarda no histórico.
 */
export function useSairSemPerguntar() {
  const guarda = useContext(Contexto);
  return useCallback((acao: () => void) => sairLiberado(guarda, acao), [guarda]);
}

/** Uma linha da pergunta por item (os editores da pasta). `salvar` rejeita com o motivo quando não salva. */
interface ItemDaSaida {
  id: string;
  rotulo: string;
  nome?: string | null;
  alteracoes?: number;
  salvar: () => Promise<boolean>;
  descartar: () => void;
}

/** Os pendentes, se TODOS são itens de uma sessão (rótulo, salvar e descartar); senão nulo e vale a pergunta de sempre. */
function itensDaSaida(guarda: Guarda): ItemDaSaida[] | null {
  const pendentes = guarda.pendentes();
  if (!pendentes.length) return null;
  const itens: ItemDaSaida[] = [];
  for (const p of pendentes) {
    if (!p.sobre.item || !p.salvar || !p.descartar) return null;
    itens.push({ id: p.id, rotulo: p.sobre.item, nome: p.sobre.nome, alteracoes: p.sobre.alteracoes, salvar: p.salvar, descartar: p.descartar });
  }
  return itens;
}

type SituacaoDaLinha = { tipo: 'salvando' } | { tipo: 'resolvida'; como: 'salvo' | 'descartado' } | { tipo: 'erro'; mensagem: string };

const FALHA_DO_ITEM = 'Não deu para salvar. Confira o título e as datas.';

/** O ícone de cada tipo de plano, na cor do ponto "não salvo" do seletor da pasta (`atencao`). */
const ICONE_DO_ITEM = { Treino: Dumbbell, Dieta: Utensils, Mobilidade: PersonStanding } as const;

/**
 * "Sair sem salvar?" dos editores da pasta (18/12; 28/12 sem ações repetidas), com o rodapé das outras telas. Com UM
 * pendente, um cartão ("Treino · 2 alterações" e o nome da pasta) e [Salvar e sair]. Com dois ou mais, o nome da pasta
 * uma vez só no topo, uma linha por item com [Descartar] [Salvar] e [Salvar tudo e sair]; a linha resolvida fica com
 * "✓ Rascunho salvo" ou "Descartado", sem botões, e resolvidas todas sai da tela. Salvar grava só o rascunho; o que
 * falha fica com o motivo na linha e ninguém sai. Salvando, nada fecha a janela.
 */
function AvisoSairPorItem({ itens, portal, aoSair, aoContinuar }: {
  itens: ItemDaSaida[]; portal?: PortalDaFolhaValor; aoSair: () => void; aoContinuar: () => void;
}) {
  const { cores } = useTema();
  const [situacao, setSituacao] = useState<Record<string, SituacaoDaLinha>>({});
  const resolvidas = useRef(new Set<string>());
  const abertas = itens.filter((i) => situacao[i.id]?.tipo !== 'resolvida');
  // O desenho é o da abertura: resolver uma linha não troca a janela no meio.
  const unico = itens.length === 1 ? itens[0] : undefined;
  const pasta = itens.find((i) => i.nome)?.nome;
  const salvando = Object.values(situacao).some((s) => s.tipo === 'salvando');
  const marcar = (id: string, s: SituacaoDaLinha) => setSituacao((a) => ({ ...a, [id]: s }));
  const resolver = (id: string, como: 'salvo' | 'descartado') => {
    resolvidas.current.add(id);
    marcar(id, { tipo: 'resolvida', como });
    if (itens.every((i) => resolvidas.current.has(i.id))) aoSair();
  };
  const salvar = (i: ItemDaSaida) => {
    marcar(i.id, { tipo: 'salvando' });
    return i.salvar().then(
      (ok) => { if (ok) resolver(i.id, 'salvo'); else marcar(i.id, { tipo: 'erro', mensagem: FALHA_DO_ITEM }); return ok; },
      (e: unknown) => { marcar(i.id, { tipo: 'erro', mensagem: e instanceof Error && e.message ? e.message : FALHA_DO_ITEM }); return false; },
    );
  };
  const descartar = (i: ItemDaSaida) => { i.descartar(); resolver(i.id, 'descartado'); };
  const salvarTudo = async () => { for (const i of abertas) await salvar(i); };
  const descartarTudo = () => {
    for (const i of abertas) i.descartar();
    aoSair();
  };
  const icone = (rotulo: string) => {
    const Icone = ICONE_DO_ITEM[rotulo as keyof typeof ICONE_DO_ITEM];
    return Icone ? <Icone size={18} color={cores.atencao} strokeWidth={2} aria-hidden /> : null;
  };
  const motivoDaFalha = (s?: SituacaoDaLinha) => (s?.tipo === 'erro'
    ? <Texto variante="pequeno" cor={cores.perigo} accessibilityLiveRegion="polite">{s.mensagem}</Texto>
    : null);
  return (
    <PainelConfirmacao
      variante="saida"
      visivel
      titulo={TEXTOS_DA_SAIDA.titulo}
      mensagem={unico ? textoDaSaida({}) : textoDaSaidaDaPasta(itens.map((i) => i.rotulo), pasta)}
      rotuloConfirmar={TEXTOS_DA_SAIDA.sair}
      rotuloCancelar={TEXTOS_DA_SAIDA.continuar}
      portal={portal}
      acaoPrincipal={{ rotulo: salvando ? 'Salvando…' : unico ? TEXTOS_DA_SAIDA.salvar : 'Salvar tudo e sair', aoTocar: () => { if (!salvando) void salvarTudo(); }, carregando: salvando }}
      aoConfirmar={() => { if (!salvando) descartarTudo(); }}
      aoCancelar={() => { if (!salvando) aoContinuar(); }}>
      {unico ? (
        <View testID="linha-da-saida" style={[estilos.cartao, { borderColor: cores.divisor }]}>
          {icone(unico.rotulo)}
          <View style={estilos.textoDoCartao}>
            <Texto testID="resumo-da-saida" style={estilos.rotuloDoItem}>{`${unico.rotulo} · ${resumoDasAlteracoes(unico.alteracoes)}`}</Texto>
            {unico.nome ? <Texto variante="pequeno" cor={cores.textoSuave}>{unico.nome}</Texto> : null}
            {motivoDaFalha(situacao[unico.id])}
          </View>
        </View>
      ) : (
        <View accessibilityRole="list">
          {itens.map((i) => {
            const s = situacao[i.id];
            return (
              <View key={i.id} accessibilityRole="none" role="listitem" testID="linha-da-saida" style={[estilos.item, { borderColor: cores.divisor }]}>
                <View style={estilos.nomeDoItem}>
                  <View style={estilos.cabecaDoItem}>
                    {icone(i.rotulo)}
                    <Texto style={estilos.rotuloDoItem}>{i.rotulo}</Texto>
                  </View>
                  {s?.tipo === 'resolvida'
                    ? <Texto variante="pequeno" cor={s.como === 'salvo' ? cores.sucesso : cores.textoSuave} accessibilityLiveRegion="polite">{s.como === 'salvo' ? '✓ Rascunho salvo' : 'Descartado'}</Texto>
                    : <Texto variante="pequeno" testID="resumo-da-saida">{resumoDasAlteracoes(i.alteracoes)}</Texto>}
                  {motivoDaFalha(s)}
                </View>
                {s?.tipo === 'resolvida' ? null : (
                  <View style={estilos.acoesDoItem}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Descartar: ${i.rotulo}`} disabled={salvando} onPress={() => descartar(i)}
                      style={[estilos.descartar, salvando ? { opacity: 0.5 } : null]}>
                      <Texto style={[estilos.textoDoDescartar, { color: cores.perigo }]}>Descartar</Texto>
                    </Pressable>
                    <Botao rotulo="Salvar" rotuloAcessivel={`Salvar: ${i.rotulo}`} tipo="secundario" carregando={s?.tipo === 'salvando'}
                      desabilitado={salvando && s?.tipo !== 'salvando'} motivo={salvando ? 'Aguarde o salvamento em curso.' : undefined}
                      aoTocar={() => void salvar(i)} />
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
      <View style={estilos.nota}>
        <Info size={18} color={cores.textoSuave} aria-hidden />
        <Texto variante="pequeno" cor={cores.textoSuave} style={estilos.textoDaNota}>O aluno só vê depois que você publicar.</Texto>
      </View>
    </PainelConfirmacao>
  );
}

const estilos = StyleSheet.create({
  cartao: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.25), padding: espaco(1.5), borderWidth: 1, borderRadius: RAIO },
  textoDoCartao: { flex: 1, minWidth: 0, gap: 2 },
  nota: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  textoDaNota: { flex: 1 },
  item: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), paddingVertical: espaco(1), borderTopWidth: 1 },
  nomeDoItem: { flexGrow: 1, flexShrink: 1, flexBasis: 120, minWidth: 0, gap: 2 },
  cabecaDoItem: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  rotuloDoItem: { fontFamily: fontes.semi },
  descartar: { minHeight: ALVO_TOQUE, minWidth: ALVO_TOQUE, paddingHorizontal: espaco(1), alignItems: 'center', justifyContent: 'center' },
  textoDoDescartar: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
  acoesDoItem: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), justifyContent: 'flex-end' },
});
