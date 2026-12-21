import { alterarAlimento, catalogoAlimentosPorIds, salvarMedidasDoCatalogo } from '../../api/rotas';
import type { Alimento, AlimentoRequest } from '../../api/tipos';
import { medidasComANova } from '../../dominio/medidaCaseira';
import { alimentoDaTaco, chaveDoItemDaTaco, ehDaTaco } from '../../dominio/taco';
import { aoConfirmarNaSessao, esquecerDaSessao, gravarNaSessao, lerDaSessao } from '../../ui/cacheDaSessao';
import { CHAVE_DOS_ALIMENTOS, CHAVE_DOS_SUPLEMENTOS } from '../plano/cacheDosPlanos';

/**
 * "Salvar esta medida no alimento" da janela da medida caseira (19/12): acrescenta a medida às do alimento para ela voltar
 * em outras dietas. Item da TACO: ajuste da consultoria (`PUT /catalogo/alimentos/{id}/medidas`), sem mexer na base, com a
 * lista e a versão lidas agora (as do editor podem estar velhas: versão errada = 409 `MEDIDAS_DESATUALIZADAS`). Alimento da
 * biblioteca: o `PUT /alimentos/{id}` inteiro (é substituição: todo campo gravado volta no corpo). O cache da sessão é
 * atualizado com a resposta, sem derrubar os outros itens da TACO que o editor usa.
 */
export async function salvarMedidaNoAlimento(alimento: Alimento, nome: string, peso: number): Promise<void> {
  if (ehDaTaco(alimento)) {
    const [atual] = await catalogoAlimentosPorIds([alimento.id]);
    if (!atual) throw new Error('Este alimento não está mais na TACO.');
    const salvo = await salvarMedidasDoCatalogo(alimento.id, {
      medidas: medidasComANova(atual.medidasCaseiras ?? [], nome, peso), versao: atual.versaoDasMedidas ?? null,
    });
    aoConfirmarNaSessao(() => {
      gravarNaSessao(chaveDoItemDaTaco(alimento.id), alimentoDaTaco(salvo));
      esquecerDaSessao('taco:busca:');
    })(undefined);
    return;
  }
  const salvo = await alterarAlimento(alimento.id, pedidoDoAlimento(alimento, medidasComANova(alimento.medidasCaseiras ?? [], nome, peso)));
  aoConfirmarNaSessao(() => {
    for (const chave of [CHAVE_DOS_ALIMENTOS, CHAVE_DOS_SUPLEMENTOS]) {
      const lista = lerDaSessao<Alimento[]>(chave);
      if (lista?.some((a) => a.id === salvo.id)) gravarNaSessao(chave, lista.map((a) => (a.id === salvo.id ? salvo : a)));
    }
  })(undefined);
}

/** O alimento como veio da API, com as medidas novas: sem id, origem e as marcas que só a resposta traz. */
function pedidoDoAlimento(alimento: Alimento, medidasCaseiras: AlimentoRequest['medidasCaseiras']): AlimentoRequest {
  const { id: _id, origem: _origem, criadoNaMontagem: _criado, estadoPreparo: _estado, ...resto } = alimento;
  return { ...resto, medidasCaseiras };
}
