import { examesDoProprioAluno } from '../../api/exames';
import { PainelDeExames } from '../../exames/PainelDeExames';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { TelaDoAluno } from '../TelaDoAluno';

/**
 * Meus exames (V169, `docs/planos/exames-de-sangue-21-12.md`, passo 3): o aluno envia o PDF ou a foto do laudo, digita os valores
 * e vê os próprios exames e o histórico por marcador. Corrige o que enviou até a equipe conferir; depois disso só a equipe
 * altera. Precisa de internet (nada fica guardado no aparelho: é dado de saúde). O app só organiza o que o laudo traz.
 */
export function TelaMeusExames() {
  return (
    <TelaDoAluno bordas={['top']}>
      <Cabecalho titulo="Meus exames" voltar="/aluno/conta"
        descricao="Envie os laudos dos seus exames de sangue e acompanhe os valores ao longo do tempo. Só você e a equipe que cuida de você veem." />
      <Cartao titulo="Exames de sangue">
        <PainelDeExames fonte={examesDoProprioAluno} podeAlterar />
      </Cartao>
    </TelaDoAluno>
  );
}
