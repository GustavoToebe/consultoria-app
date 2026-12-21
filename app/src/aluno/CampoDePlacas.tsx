import { CampoNumericoGrande } from '../ui/Campos';

/**
 * Campo de placas da série em placas (máquina sem o peso escrito, `docs/planos/placas-no-aluno.md`): inteiro, com "placas"
 * no canto direito da caixa ("12 placas"), como o "kg" do campo de carga na linha da série (15/12; de 02 a 14/12 vinha colada ao número). Sem − e + (D17, 01/12): o aluno
 * digita. A sugestão aparece apagada no campo vazio.
 */
export function CampoDePlacas({ numero, valor, sugestao, aoMudar, aoValidade, ajuda }: {
  numero: number;
  valor: number | null;
  /** Placas que a sugestão em kg pede (`placasDaSugestao`); só aparece apagada no campo vazio. */
  sugestao: number | null;
  aoMudar: (placas: number | null) => void;
  aoValidade: (valido: boolean) => void;
  ajuda?: string;
}) {
  return (
    <CampoNumericoGrande
      rotulo="Placas"
      rotuloOculto
      rotuloAcessivel={`Placas da série ${numero}`}
      inteiro
      sufixo={(valor ?? sugestao) === 1 ? 'placa' : 'placas'}
      valor={valor}
      aoMudar={aoMudar}
      aoValidade={aoValidade}
      placeholder={valor == null && sugestao != null ? String(sugestao) : undefined}
      ajuda={ajuda}
    />
  );
}
