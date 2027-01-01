import { Mail } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import type { ResumoDaConta } from '../../api/assinatura';
import { avisoSemEmail } from '../../dominio/emailDeEntrada';
import { moedaParaTela } from '../../dominio/formatos';
import { fraseQueAtende, limitesDoPlanoDeVenda, linkParaContratar, PLANOS, planoQueAtende, type PlanoDeVenda } from '../../dominio/planos';
import { estadoDoPrazo, ultimoDiaDoTeste } from '../../dominio/prazoTeste';
import { CONTATO_DO_SUPORTE } from '../../dominio/produto';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { abrirEmailDoSuporte } from '../../ui/abrirEmailDoSuporte';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { EscolhaEmCartoes } from '../../ui/EscolhaEmCartoes';
import { IconeWhatsApp } from '../../ui/IconeWhatsApp';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';

/** Abaixo disto os botões empilham, cada um na largura toda. */
const LARGURA_DOS_BOTOES_LADO_A_LADO = 520;

export function BotaoDoSuporte({ cheio }: { cheio?: boolean }) {
  const { avisar } = useAviso();
  return <Botao rotulo="Falar com o suporte" Icone={Mail} tipo="secundario" cheio={cheio} aoTocar={() => {
    void abrirEmailDoSuporte().then((abriu) => {
      if (!abriu && CONTATO_DO_SUPORTE) avisar(avisoSemEmail(CONTATO_DO_SUPORTE), 'neutro');
    });
  }} />;
}

/**
 * Os planos para tocar e o "Contratar pelo WhatsApp", a mesma peça na tela do fim do teste e em Assinatura e faturas. Vem
 * escolhido o menor plano que comporta os alunos e a equipe de hoje (`resumo`); sem a contagem, ou se nenhum comporta, nada
 * vem escolhido nem leva o selo. Quem monta confere antes `pagarPermitidoNaPlataforma`.
 */
export function EscolhaDePlano({ resumo, outraAcao }: {
  resumo: ResumoDaConta | null;
  /** O botão ao lado do de contratar. */
  outraAcao?: (cheio: boolean) => ReactNode;
}) {
  const { marca, prazoTeste, testeEncerrado } = useSessao();
  const { avisar } = useAviso();
  const { largura, aoMedir } = useFaixaDeLargura();
  const [escolhido, setEscolhido] = useState<PlanoDeVenda['codigo'] | null>(null);
  // Sem os totais (trava "só os próprios alunos"), nenhum plano vem escolhido.
  const atende = resumo && resumo.alunos !== null && resumo.equipe !== null ? planoQueAtende(resumo.alunos, resumo.equipe) : null;
  const plano = PLANOS.find((p) => p.codigo === (escolhido ?? atende?.codigo)) ?? null;
  const cheio = largura < LARGURA_DOS_BOTOES_LADO_A_LADO;

  const contratar = () => {
    const link = linkParaContratar({
      plano, consultoria: marca?.nome,
      ultimoDia: prazoTeste ? ultimoDiaDoTeste(prazoTeste.fim) : null,
      // Pelo relógio do servidor, nunca o do aparelho.
      terminou: testeEncerrado || (!!prazoTeste && estadoDoPrazo(prazoTeste, performance.now()).dias === 0),
    });
    void Linking.openURL(link).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo'));
  };

  return (
    <View style={estilos.coluna} onLayout={aoMedir}>
      <EscolhaEmCartoes rotulo="Plano" emColunas valor={plano?.codigo ?? null} aoMudar={setEscolhido}
        opcoes={PLANOS.map((p) => ({
          valor: p.codigo,
          titulo: p.nome,
          destaque: { valor: moedaParaTela(p.mensal), sufixo: 'por mês' },
          descricao: limitesDoPlanoDeVenda(p),
          selo: p === atende && resumo?.alunos != null ? fraseQueAtende(resumo.alunos) ?? undefined : undefined,
        }))} />
      <View style={cheio ? estilos.botoesEmpilhados : estilos.botoes}>
        <Botao rotulo={plano ? `Contratar ${plano.nome} pelo WhatsApp` : 'Contratar pelo WhatsApp'} Icone={IconeWhatsApp}
          tipo="primario" cheio={cheio} aoTocar={contratar} />
        {outraAcao?.(cheio)}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(1) },
  botoesEmpilhados: { gap: espaco(1) },
});
