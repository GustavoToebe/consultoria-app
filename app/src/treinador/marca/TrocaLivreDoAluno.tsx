import { consultoria } from '../../api/rotas';
import type { ConsultoriaResponse } from '../../api/tipos';
import { Switch } from '../../components/ui/switch';
import { useSessao } from '../../sessao/SessaoProvider';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { StyleSheet, View } from 'react-native';
import { espaco } from '../../tema/tokens';
import { LinhaDeConfiguracao } from '../../ui/LinhaDeConfiguracao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useSalvarConsultoria } from './useSalvarConsultoria';

const NOME = 'Aluno pode trocar por qualquer exercício do catálogo';
const DESCRICAO = 'Desligado, o aluno só troca pelas alternativas que você cadastrou no plano. Vale para a consultoria inteira.';
const SO_ADMINISTRADOR = 'Só um administrador da consultoria muda esta opção.';

/**
 * Opção da consultoria (D9, `docs/planos/placas-no-aluno.md`): a troca livre do aluno, ligada por padrão (ausente = ligada).
 * Mora na Metodologia, mas não é do modelo: lê `GET /consultoria` e grava na hora pelo `PUT /consultoria/marca` só com
 * `alunoTrocaLivre` por cima do gravado (`useSalvarConsultoria`: versão lida, 409 recarrega). O PUT exige `MARCA_ALTERAR` e
 * administrador; sem isso, o interruptor fica desabilitado com o motivo na descrição.
 */
export function TrocaLivreDoAluno() {
  const lida = useCarregar('consultoria:troca-livre', () => consultoria());
  if (lida.erro && !lida.dados) return <MensagemErro texto={textoDoErro(lida.erro)} erro={lida.erro} tentarDeNovo={lida.recarregar} />;
  if (!lida.dados) return <Esqueleto />;
  return <Interruptor consultoria={lida.dados} aoSalvar={(c) => lida.definir(c)} aoConflito={lida.recarregar} />;
}

function Interruptor({ consultoria: c, aoSalvar, aoConflito }: { consultoria: ConsultoriaResponse; aoSalvar: (c: ConsultoriaResponse) => void; aoConflito: () => void }) {
  const { pode, perfilEquipe } = useSessao();
  const ligado = c.alunoTrocaLivre !== false;
  const podeMudar = pode('MARCA_ALTERAR') && !!perfilEquipe?.acessoTotal;
  const { salvar, salvando, erro } = useSalvarConsultoria({
    consultoria: c, aoSalvar, aoConflito,
    sucesso: ligado ? 'Agora o aluno só troca pelas alternativas do plano.' : 'Agora o aluno pode trocar por qualquer exercício do catálogo.',
  });
  return (
    <View>
      {/* Dentro do cartão "Geral" do modelo: subtítulo com o selo, não outro cartão. O selo diz que não espera o "Salvar modelo". */}
      <View style={estilos.titulo}>
        <Texto variante="rotulo" nivel={3}>Troca de exercício pelo aluno</Texto>
        <Selo texto="Salva na hora" pilula />
      </View>
      <LinhaDeConfiguracao nome={NOME} descricao={podeMudar ? DESCRICAO : `${DESCRICAO} ${SO_ADMINISTRADOR}`} forma="interruptor">
        <Switch checked={ligado} disabled={!podeMudar || salvando} accessibilityLabel={NOME}
          onCheckedChange={(alunoTrocaLivre) => salvar({ alunoTrocaLivre })} />
      </LinhaDeConfiguracao>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  titulo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5) },
});
