import { useNavigation } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { criarGuarda, SEM_GUARDA, type Guarda, type SobreDaSaida } from './guarda';
import { devolverGuardaDoHistorico, portalDaFolhaDoTopo, useGuardaNoHistorico } from './historicoDasFolhas';
import type { PortalDaFolhaValor } from './Folha';
import { PainelConfirmacao } from './PainelConfirmacao';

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
  // "Salvar e sair": salvando agora, e se a última tentativa falhou (a pergunta fica aberta com o aviso).
  const [salvando, setSalvando] = useState(false);
  const [falhou, setFalhou] = useState(false);

  const guarda = useMemo<Guarda>(() => criarGuarda((a) => setAcao(() => a)), []);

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

  const fechar = () => { setAcao(null); setFalhou(false); };
  const sair = () => {
    const a = acao;
    fechar();
    if (a) sairLiberado(guarda, a);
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
      <AvisoSairSemSalvar
        visivel={acao !== null}
        // Com uma Folha aberta a pergunta iria para trás do Modal dela. No celular, a que está fechando fica de fora
        // (a de baixo, ou a raiz). Na web, vai para dentro da Folha do topo.
        portal={acao !== null ? portalDaFolhaDoTopo() : undefined}
        aoSair={sair}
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
export function AvisoSairSemSalvar({ visivel, portal, aoSair, aoContinuar, aoSalvarESair, salvando = false, erro, nome, alteracoes, textos }: {
  visivel: boolean; portal?: PortalDaFolhaValor; aoSair: () => void; aoContinuar: () => void;
  aoSalvarESair?: () => void;
  salvando?: boolean;
  /** A última tentativa de salvar falhou: o porquê, dentro da janela. */
  erro?: string | null;
  textos?: Partial<TextosDaSaida>;
} & SobreDaSaida) {
  const t = { ...TEXTOS_DA_SAIDA, ...textos };
  // Salvando, nada fecha a janela (o fim do salvar decide); senão o salvar terminaria e sairia com a pessoa já editando.
  const seLivre = (f: () => void) => () => { if (!salvando) f(); };
  return (
    <PainelConfirmacao
      variante="saida"
      visivel={visivel}
      titulo={t.titulo}
      mensagem={textoDaSaida({ nome, alteracoes })}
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
 * número de alterações, se o editor sabe) para o texto da pergunta.
 */
export function useGuardaDeSaida(pendente: boolean, salvar?: () => Promise<boolean>, sobre?: SobreDaSaida) {
  const id = useId();
  const guarda = useContext(Contexto);
  const navigation = useNavigation();
  const salvarAtual = useRef(salvar);
  const sobreAtual = useRef(sobre);
  useEffect(() => {
    salvarAtual.current = salvar;
    sobreAtual.current = sobre;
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
    const desmarcar = guarda.registrar(id, temSalvar ? () => salvarAtual.current?.() ?? Promise.resolve(false) : undefined, () => sobreAtual.current ?? {});
    const soltar = navigation.addListener('beforeRemove', (e) => {
      if (guarda.liberado()) return;
      e.preventDefault();
      guarda.confirmar(() => navigation.dispatch(e.data.action));
    });
    return () => {
      desmarcar();
      soltar();
    };
  }, [pendente, id, guarda, navigation, temSalvar]);
}

/**
 * Quem navega (menu, busca, trilha, voltar) embrulha a navegação em `confirmar`; `pendente()` diz se há o que perder.
 * Quem já perguntou por conta própria (o Sair da conta) usa `liberar` para a navegação seguinte não perguntar de novo.
 */
export function useSaidaGuardada() {
  const { confirmar, pendente, liberar } = useContext(Contexto);
  return { confirmar, pendente, liberar };
}

/**
 * Formulário que acabou de salvar e sai da tela (o "Cadastrar" do novo aluno): a alteração já não está pendente, mas a
 * guarda ainda está montada. Sai como a saída confirmada, sem perguntar e sem deixar a entrada da guarda no histórico.
 */
export function useSairSemPerguntar() {
  const guarda = useContext(Contexto);
  return useCallback((acao: () => void) => sairLiberado(guarda, acao), [guarda]);
}
