/** Áreas da web que são baixadas à parte. O que não está em nenhuma (raiz e entrada) vai no pacote inicial. */
export type Area = 'aluno' | 'treinador' | 'publicas';

const NO_PACOTE_INICIAL = /^\.\/(?:\(entrada\)\/.*|_layout|index|entrar|\+not-found)\.tsx$/;

/** Área de um arquivo de `src/app` (`./aluno/dieta.tsx`); `null` = pacote inicial. Mesma divisão de `areas/*.ts`. */
export function areaDaRota(arquivo: string): Area | null {
  if (NO_PACOTE_INICIAL.test(arquivo)) return null;
  if (arquivo.startsWith('./aluno/')) return 'aluno';
  if (arquivo.startsWith('./treinador/') || arquivo.startsWith('./montador/')) return 'treinador';
  return 'publicas';
}

const PRIMEIRO_TRECHO: Record<string, Area | null> = {
  aluno: 'aluno',
  treinador: 'treinador',
  montador: 'treinador',
};

/**
 * Área que o endereço aberto deve pedir, para o download começar junto com o app. Na raiz e nas telas de entrada (o app
 * instalado abre em `/entrar`) vale a última usada neste aparelho; sem nenhuma, o pedaço vem depois de a tela aparecer.
 */
export function areaDoEndereco(caminho: string, ultima: Area | null): Area | null {
  const [primeiro = '', segundo = ''] = caminho.split('/').filter(Boolean);
  if (primeiro === '' || primeiro === 'entrar' || segundo === 'entrar') return ultima;
  return PRIMEIRO_TRECHO[primeiro] ?? 'publicas';
}
