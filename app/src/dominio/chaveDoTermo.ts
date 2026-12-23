import { chaveDoAlimento } from './importarDietaDeTexto';
import { chaveDeNome } from './importarTreinoDeTexto';

/** Os tipos do Dicionário da consultoria. */
export type TipoDoTermo = 'EXERCICIO' | 'ALIMENTO' | 'MOBILIDADE' | 'MARCADOR';

/**
 * A mesma comparação da API (`ChaveDoTermo.java`), com os casos de `chaveDoTermo.casos.json` rodando nos dois lados: sem
 * acento, caixa nem pontuação; alimento também ignora o plural.
 */
export const chaveDoTermo = (tipo: TipoDoTermo, termo: string): string => (tipo === 'ALIMENTO' ? chaveDoAlimento(termo) : chaveDeNome(termo));
