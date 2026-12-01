import { useNavigation } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { criarGuarda, SEM_GUARDA, type Guarda } from './guarda';
import { devolverGuardaDoHistorico, portalDaFolhaDoTopo, useGuardaNoHistorico } from './historicoDasFolhas';
import type { PortalDaFolhaValor } from './Folha';
import { PainelConfirmacao } from './PainelConfirmacao';

const Contexto = createContext<Guarda>(SEM_GUARDA);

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
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const avisar = (e: BeforeUnloadEvent) => {
      if (guarda.pendente()) e.preventDefault();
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
        falhouAoSalvar={falhou}
      />
    </Contexto.Provider>
  );
}

/**
 * O "Sair sem salvar?" da guarda, com os textos num lugar só. Também serve a quem pergunta ao fechar uma Folha que guarda
 * rascunho (as da Comunidade): ali ele vai como filho da Folha, que fica aberta se a pessoa continuar. A guarda não serve
 * para isso porque o fechar da Folha a marca como "fechando" e, no celular, a pergunta iria para trás do Modal dela.
 */
export function AvisoSairSemSalvar({ visivel, portal, aoSair, aoContinuar, aoSalvarESair, salvando = false, falhouAoSalvar = false }: {
  visivel: boolean; portal?: PortalDaFolhaValor; aoSair: () => void; aoContinuar: () => void;
  /** Com ele, três opções (R1128-C03, 01/12): "Salvar e sair" (primária), "Sair sem salvar" (perigo) e "Continuar editando". */
  aoSalvarESair?: () => void;
  salvando?: boolean;
  /** A última tentativa de "Salvar e sair" falhou: a pergunta fica aberta e diz o que fazer. */
  falhouAoSalvar?: boolean;
}) {
  return (
    <PainelConfirmacao
      visivel={visivel}
      // O título é o mesmo com duas ou três opções (as telas e os testes procuram por ele).
      titulo="Sair sem salvar?"
      // A falha do "Salvar e sair" troca o texto (o motivo fica na barra do editor): sem peça a mais no painel.
      mensagem={falhouAoSalvar
        ? 'Não deu para salvar. Continue editando para ver o motivo na barra do editor, ou saia sem salvar (as alterações serão perdidas).'
        : aoSalvarESair
          ? 'Há alterações que ainda não foram salvas. Salve antes de sair ou saia sem salvar (elas serão perdidas).'
          : 'Há alterações que ainda não foram salvas. Se sair agora, elas serão perdidas.'}
      rotuloConfirmar="Sair sem salvar"
      rotuloCancelar="Continuar editando"
      perigo
      portal={portal}
      acaoPrincipal={aoSalvarESair ? { rotulo: 'Salvar e sair', aoTocar: aoSalvarESair, carregando: salvando } : undefined}
      aoConfirmar={aoSair}
      aoCancelar={aoContinuar}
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
 * Com `salvar` (devolve `true` se salvou), a pergunta oferece "Salvar e sair".
 */
export function useGuardaDeSaida(pendente: boolean, salvar?: () => Promise<boolean>) {
  const id = useId();
  const guarda = useContext(Contexto);
  const navigation = useNavigation();
  const salvarAtual = useRef(salvar);
  useEffect(() => {
    salvarAtual.current = salvar;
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
    const desmarcar = guarda.registrar(id, temSalvar ? () => salvarAtual.current?.() ?? Promise.resolve(false) : undefined);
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
