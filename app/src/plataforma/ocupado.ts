/**
 * Sinal único de "ocupado": quem está no meio de algo que um recarregar estragaria se registra aqui, e a troca
 * automática da web (`pwa/useTrocaAutomatica`) só recarrega com tudo vazio. Não é o `pendenciasDaJanela`: aquele segura a
 * atualização do app de computador, e nada daqui muda o computador nem o celular.
 */
export type MotivoDeOcupacao = 'treino' | 'descanso' | 'cardio' | 'gravando' | 'envio' | 'arquivo-so-na-memoria' | 'alteracao';

/** Lida na hora da pergunta (o que depende do relógio não precisa redesenhar nada para vencer). */
type Marca = () => MotivoDeOcupacao | null;

const marcas = new Set<Marca>();

export function registrarOcupacao(marca: Marca): () => void {
  const propria: Marca = () => marca();
  marcas.add(propria);
  return () => {
    marcas.delete(propria);
  };
}

/** Ocupado até a promessa terminar (bem ou mal). Devolve a própria promessa. */
export function ocupadoAte<T>(motivo: MotivoDeOcupacao, promessa: Promise<T>): Promise<T> {
  const soltar = registrarOcupacao(() => motivo);
  promessa.then(soltar, soltar);
  return promessa;
}

export function motivosDeOcupacao(): MotivoDeOcupacao[] {
  return [...marcas].map((m) => m()).filter((m): m is MotivoDeOcupacao => m !== null);
}
