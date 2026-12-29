import { useCallback, useEffect, useRef, useState } from 'react';

import { configuracaoPublica } from '../api/rotas';
import type { ConfiguracaoPublica } from '../api/tipos';
import { criarCachePromessa } from '../dominio/cachePromessa';
import { aguardandoVerificacao, falhaDeVerificacao } from '../dominio/verificacaoHumana';
import { ehDesktop } from '../plataforma/ambiente';

/** Uma busca só para o app inteiro (a configuração pública muda raramente); a falha não fica guardada. */
const configuracao = criarCachePromessa<ConfiguracaoPublica>((forcar) => configuracaoPublica(forcar));

type Situacao =
  | { tipo: 'carregando' }
  | { tipo: 'pronta'; config: ConfiguracaoPublica }
  /** A busca falhou: não se sabe se é exigida. Deixa enviar sem token; o 400 `VERIFICACAO_HUMANA` faz buscar de novo. */
  | { tipo: 'desconhecida' };

export interface VerificacaoHumana {
  /** A verificação está ligada: mostrar o widget acima do botão e mandar o `turnstileToken`. */
  exigida: boolean;
  siteKey: string;
  carregando: boolean;
  /** Token do widget (uso único), ou `null` enquanto não houver. */
  token: string | null;
  /** A pessoa tocou em enviar antes do token: o botão fica carregando até ele chegar (e o envio sai sozinho). */
  esperandoToken: boolean;
  /** O widget desistiu (erro com "Tentar de novo"): o botão fica desabilitado com o motivo. */
  falhou: boolean;
  /**
   * Chamar no envio, depois de validar os campos, com o token que a tela vai mandar. Sem token (e exigida) devolve `true` e a
   * tela não envia: `acao` roda com o token assim que ele chegar (um toque a mais só troca a ação guardada, nunca duplica).
   * Com o widget em erro também devolve `true`, sem guardar nada.
   */
  adiarSemToken: (token: string | null | undefined, acao: (token: string) => void) => boolean;
  /** Muda a cada renovação: o widget pede um desafio novo. */
  chave: number;
  aoReceberToken: (token: string | null) => void;
  aoFalhar: (falhou: boolean) => void;
  /**
   * Chamar depois de TODA tentativa de envio que foi à API (sucesso ou erro): o token já foi gasto, então zera e renova o
   * widget. Com `VERIFICACAO_HUMANA` busca a configuração de novo (a verificação pode ter sido ligada depois da primeira busca).
   */
  depoisDoEnvio: (falha?: unknown) => void;
  /** O link "Sou treinador, criar conta" só aparece com o cadastro aberto (sem a configuração, não aparece). */
  cadastroAberto: boolean;
  /** Prazo do link do cadastro, em horas; ausente enquanto a configuração não chega. */
  cadastroValidadeHoras?: number;
  /** Busca a configuração de novo, sem cache (o widget desistiu ou "Tentar de novo"): se a verificação foi desligada, solta o envio. */
  reconferir: () => void;
}

/** Configuração da verificação humana e o token do widget de uma tela pública (entrar, cadastro, esqueci a senha, inscrição). */
export function useVerificacaoHumana(): VerificacaoHumana {
  const [situacao, setSituacao] = useState<Situacao>(() => {
    const config = configuracao.atual();
    return config ? { tipo: 'pronta', config } : { tipo: 'carregando' };
  });
  const [token, setToken] = useState<string | null>(null);
  const [chave, setChave] = useState(0);
  const [widgetFalhou, setWidgetFalhou] = useState(false);
  const [esperandoToken, setEsperandoToken] = useState(false);
  // O envio que esperou o token; roda uma vez só, com o token que chegou.
  const pendente = useRef<((token: string) => void) | null>(null);

  useEffect(() => {
    let vivo = true;
    configuracao.obter().then(
      (config) => {
        if (vivo) setSituacao((atual) => (atual.tipo === 'pronta' && atual.config === config ? atual : { tipo: 'pronta', config }));
      },
      () => {
        if (vivo) setSituacao((atual) => (atual.tipo === 'pronta' ? atual : { tipo: 'desconhecida' }));
      },
    );
    return () => {
      vivo = false;
    };
  }, []);

  const largarEspera = useCallback(() => {
    pendente.current = null;
    setEsperandoToken(false);
  }, []);

  const aoReceberToken = useCallback((novo: string | null) => {
    setToken(novo);
    const acao = pendente.current;
    if (novo && acao) {
      pendente.current = null;
      setEsperandoToken(false);
      acao(novo);
    }
  }, []);

  const aoFalhar = useCallback((falhou: boolean) => {
    setWidgetFalhou(falhou);
    // Desistiu: o botão para de carregar e o erro do widget explica (expirar e erro passageiro seguem esperando a renovação).
    if (falhou) largarEspera();
  }, [largarEspera]);

  const depoisDoEnvio = useCallback((falha?: unknown) => {
    setToken(null);
    // No Desktop o desafio abre uma janela: `chave` só muda quando um envio espera o token (`adiarSemToken`), senão ela
    // abriria sozinha depois de todo envio, inclusive o que entrou.
    if (!ehDesktop()) setChave((n) => n + 1);
    if (falhaDeVerificacao(falha)) {
      configuracao.obter(true).then(
        (config) => setSituacao({ tipo: 'pronta', config }),
        () => undefined,
      );
    }
  }, []);

  const reconferir = useCallback(() => {
    configuracao.obter(true).then(
      (config) => setSituacao({ tipo: 'pronta', config }),
      () => undefined,
    );
  }, []);

  const config = situacao.tipo === 'pronta' ? situacao.config : null;
  const siteKey = config?.siteKey ?? '';
  const exigida = !!config && config.verificacaoHumana && siteKey !== '';
  const falhou = exigida && widgetFalhou;

  const adiarSemToken = useCallback((atual: string | null | undefined, acao: (token: string) => void) => {
    if (!aguardandoVerificacao(exigida, atual)) return false;
    if (!falhou) {
      pendente.current = acao;
      setEsperandoToken(true);
      if (ehDesktop()) setChave((n) => n + 1);
    }
    return true;
  }, [exigida, falhou]);

  return {
    exigida,
    siteKey,
    carregando: situacao.tipo === 'carregando',
    token,
    esperandoToken: exigida && esperandoToken,
    falhou,
    adiarSemToken,
    chave,
    aoReceberToken,
    aoFalhar,
    depoisDoEnvio,
    reconferir,
    cadastroAberto: config?.cadastroAberto === true,
    cadastroValidadeHoras: config?.cadastroValidadeHoras,
  };
}
