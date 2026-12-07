import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { salvarSatisfacao, type CodigoDaArea, type ConfiguracaoDaSatisfacao as Configuracao } from '../../api/satisfacao';
import { Switch } from '../../components/ui/switch';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Cartao } from '../../ui/Cartao';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { LinhaDeConfiguracao } from '../../ui/LinhaDeConfiguracao';
import { Texto } from '../../ui/Texto';
import { BarraDeSalvar } from '../financeiro/AjustesDaAba';
import { ehConflito } from '../financeiro/comum';

export const NOME_DO_INTERRUPTOR = 'Pesquisa de satisfação';
const DESCRICAO_LIGADA = 'Ligada: você pode pedir avaliações e o aluno convidado vê o convite no Início.';
const DESCRICAO_DESLIGADA = 'Desligada: o aluno não vê convite. As respostas já recebidas continuam aqui.';
export const MOTIVO_SEM_PERMISSAO = 'Só quem administra a consultoria muda a pesquisa e pede avaliações.';
export const AVISO_DE_CONFLITO = 'Outra pessoa alterou a pesquisa enquanto você editava. Recarregamos para você conferir.';

/**
 * A configuração da pesquisa (chave por consultoria, desligada por padrão): o interruptor geral e o liga/desliga de cada
 * área (os nomes vêm do servidor; criar e renomear ficam para depois). Sem `podeAlterar` os controles ficam à vista,
 * desabilitados, com um motivo só no topo do cartão. Salvar pela barra do rodapé do cartão (a das abas de ajustes do
 * Financeiro), com a versão: 409 `CONFLITO_EDICAO` avisa e recarrega (a tela remonta este formulário pela versão).
 * `aoAlterar` conta à tela se há rascunho, para o "Pedir avaliação" esperar o salvar.
 */
export function ConfiguracaoDaSatisfacao({ dados, podeAlterar, aoSalvar, aoRecarregar, aoAlterar }: {
  dados: Configuracao;
  podeAlterar: boolean;
  aoSalvar: (nova: Configuracao) => void;
  aoRecarregar: () => void;
  aoAlterar: (alterado: boolean) => void;
}) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const [ligada, setLigada] = useState(dados.ligada);
  const [ativas, setAtivas] = useState<Record<string, boolean>>(() => Object.fromEntries(dados.areas.map((a) => [a.codigo, a.ativa])));
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);

  const difere = (l: boolean, a: Record<string, boolean>) => l !== dados.ligada || dados.areas.some((x) => a[x.codigo] !== x.ativa);
  const mudou = podeAlterar && difere(ligada, ativas);
  useGuardaDeSaida(mudou);

  const mudarLigada = (v: boolean) => { setLigada(v); setErro(null); aoAlterar(difere(v, ativas)); };
  const mudarArea = (codigo: CodigoDaArea, v: boolean) => {
    const novas = { ...ativas, [codigo]: v };
    setAtivas(novas);
    setErro(null);
    aoAlterar(difere(ligada, novas));
  };
  const descartar = () => {
    setLigada(dados.ligada);
    setAtivas(Object.fromEntries(dados.areas.map((a) => [a.codigo, a.ativa])));
    setErro(null);
    aoAlterar(false);
  };

  const salvar = () => {
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    salvarSatisfacao({ ligada, areas: dados.areas.map((a) => ({ codigo: a.codigo, ativa: ativas[a.codigo] ?? a.ativa })), versao: dados.versao }).then(
      (nova) => {
        setEnviando(false);
        aoAlterar(false);
        avisar(nova.ligada ? 'Pesquisa salva e ligada.' : 'Pesquisa salva.', 'sucesso');
        aoSalvar(nova);
      },
      (e: unknown) => {
        setEnviando(false);
        if (ehConflito(e)) {
          aoAlterar(false);
          avisar(AVISO_DE_CONFLITO, 'neutro');
          aoRecarregar();
          return;
        }
        setErro(e);
      },
    );
  };

  const nenhumaArea = dados.areas.every((a) => !(ativas[a.codigo] ?? a.ativa));
  return (
    <Cartao titulo="Pesquisa" descricao={ligada ? DESCRICAO_LIGADA : DESCRICAO_DESLIGADA}
      rodape={podeAlterar ? (
        <BarraDeSalvar mudou={mudou} enviando={enviando} aoSalvar={salvar} aoDescartar={descartar} rotuloSalvar="Salvar pesquisa"
          erro={erro ? <MensagemErro texto={`Não foi possível salvar. ${textoDoErro(erro)}`} erro={erro} /> : null} />
      ) : undefined}>
      {!podeAlterar ? <Texto variante="suave" cor={cores.texto}>{MOTIVO_SEM_PERMISSAO}</Texto> : null}
      <View style={estilos.lista}>
        <View style={[estilos.linha, { borderBottomColor: cores.divisor }]}>
          <LinhaDeConfiguracao nome={NOME_DO_INTERRUPTOR} descricao="Notas de 0 a 6 e quem relatou problema entram em “Precisam de atenção”." forma="interruptor">
            <Switch checked={ligada} onCheckedChange={mudarLigada} disabled={!podeAlterar}
              accessibilityLabel={NOME_DO_INTERRUPTOR} accessibilityHint={podeAlterar ? undefined : MOTIVO_SEM_PERMISSAO} />
          </LinhaDeConfiguracao>
        </View>
        <View style={estilos.titulo}>
          <Texto variante="rotulo" nivel={3} cor={cores.texto}>Áreas avaliadas</Texto>
          <Texto variante="pequeno">{nenhumaArea ? 'Nenhuma área ligada: a pesquisa pula a etapa das áreas.' : 'O aluno dá uma nota a cada área ligada, ou marca “Não se aplica”.'}</Texto>
        </View>
        {dados.areas.map((a, i) => (
          <View key={a.codigo} style={i < dados.areas.length - 1 ? [estilos.linha, { borderBottomColor: cores.divisor }] : null}>
            <LinhaDeConfiguracao nome={a.nome ?? a.codigo} forma="interruptor">
              <Switch checked={ativas[a.codigo] ?? a.ativa} onCheckedChange={(v) => mudarArea(a.codigo, v)} disabled={!podeAlterar}
                accessibilityLabel={`Avaliar ${a.nome ?? a.codigo}`} accessibilityHint={podeAlterar ? undefined : MOTIVO_SEM_PERMISSAO} />
            </LinhaDeConfiguracao>
          </View>
        ))}
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  // O respiro da primeira e da última linha soma com o do cartão (como a `SecaoDeConfiguracao`).
  lista: { marginVertical: -espaco(1) },
  linha: { borderBottomWidth: 1 },
  titulo: { gap: 2, paddingTop: espaco(2), paddingBottom: espaco(0.5) },
});
