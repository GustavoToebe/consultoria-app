import type { ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';

import { obterRegrasParaOAluno, obterResumoDaGamificacao } from '../../api/gamificacao';
import type { RegrasDaGamificacao, ResumoDaGamificacao } from '../../api/gamificacaoTipos';
import { espaco, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { useCarregar } from '../../ui/useCarregar';
import { ElosDoAluno } from './ElosDoAluno';

/**
 * Folha com as regras e o resumo do aluno, lidos juntos ao abrir: se a temporada virou com a tela aberta, o elo e as regras
 * são da mesma. Serve a "Elos" e a "Como funciona".
 */
export function FolhaDasRegras({ aberta, titulo, aoFechar, children }: {
  aberta: boolean; titulo: string; aoFechar: () => void;
  /** `largura`: a do corpo de um cartão dentro da folha. */
  children: (regras: RegrasDaGamificacao, resumo: ResumoDaGamificacao, largura: number) => ReactNode;
}) {
  const { width } = useWindowDimensions();
  const leitura = useCarregar(aberta ? 'regras-da-gamificacao' : null, () => Promise.all([obterRegrasParaOAluno(), obterResumoDaGamificacao()]));
  const corpo = () => {
    if (!leitura.dados) {
      return leitura.erro
        ? <MensagemErro texto={textoDoErro(leitura.erro)} erro={leitura.erro} tentarDeNovo={leitura.recarregar} />
        : <Esqueleto texto="Carregando a explicação" cartoes={2} />;
    }
    const [regras, resumo] = leitura.dados;
    // Desligada entre a leitura da tela e a abertura da folha: a API responde sem elos.
    if (!regras.patentes.length) return <Vazio texto="Sua consultoria não está usando as conquistas." />;
    return children(regras, resumo, Math.min(width, LARGURA_FOLHA_LARGA) - 2 * espaco(5));
  };
  return (
    <Folha visivel={aberta} titulo={titulo} aoFechar={aoFechar} largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular reservarBarra>
      {corpo()}
    </Folha>
  );
}

/** A tela "Elos" do aluno: abre pelo ranking, pelo cartão do Início e pelas Conquistas. */
export function FolhaDosElos({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  return (
    <FolhaDasRegras aberta={aberta} titulo="Elos" aoFechar={aoFechar}>
      {(regras, resumo, largura) => <ElosDoAluno regras={regras} meu={resumo} largura={largura} />}
    </FolhaDasRegras>
  );
}
