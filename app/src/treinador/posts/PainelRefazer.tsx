import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { consumoDaEscrita } from '../../api/posts';
import type { ForcaDoOver } from '../../api/tipos';
import { FORCAS_DO_OVER, NOME_DO_AGENTE, semCreditoNaForca } from '../../dominio/agente';
import { textosDoConsumo } from '../../dominio/post';
import { espaco } from '../../tema/tokens';
import { Escolha } from '../../ui/Escolha';
import { Alerta } from '../../ui/Estados';
import { errosPorCampo, textoDoErro } from '../../ui/erros';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { useCarregar } from '../../ui/useCarregar';
import { LinhaDosCreditos } from '../agente/LinhaDosCreditos';

/** Mostra quanto custa antes de pedir outro texto para uma página só. */
export function PainelRefazer({ visivel, numero, pedindo, erro, forcaDoPost, aoConfirmar, aoCancelar }: {
  visivel: boolean; numero: number; pedindo: boolean; erro: unknown;
  /** A que escreveu o post: é ela que vale enquanto a pessoa não trocar. */
  forcaDoPost?: ForcaDoOver;
  aoConfirmar: (forca?: ForcaDoOver) => void; aoCancelar: () => void;
}) {
  const [forca, setForca] = useState<ForcaDoOver | null>(null);
  const pedida = forca ?? forcaDoPost;
  const consumo = useCarregar(visivel ? `refazer-${pedida ?? ''}` : null, () => consumoDaEscrita(1, pedida));
  // Enquanto a conta da força nova não chega, a faixa anterior não vale.
  const saldo = consumo.dadosDeOutraChave ? undefined : consumo.dados;
  const semCredito = !!saldo && saldo.disponivel < saldo.minimo;
  const falha = erro ?? consumo.erro;
  const textos = saldo ? textosDoConsumo(saldo) : null;
  // O servidor aponta o campo da página ("Tire nome de aluno..."): aqui não há campo, então vai a frase dele.
  const porCampo = [...new Set(Object.values(errosPorCampo(falha)))].join(' ');
  return (
    <PainelConfirmacao visivel={visivel} titulo={`Refazer a página ${numero}?`} rotuloConfirmar="Refazer página" carregando={pedindo}
      desabilitado={!saldo || !!consumo.erro || semCredito} motivo={semCredito ? semCreditoNaForca(saldo.forca, 'Escolha uma força menor.') ?? 'Faltam créditos para este pedido.' : undefined}
      mensagem={`O ${NOME_DO_AGENTE} escreve outro texto para esta página, no mesmo tipo. A aparência e as outras páginas ficam.`} aoConfirmar={() => aoConfirmar(forca ?? undefined)} aoCancelar={aoCancelar}>
      <View style={estilos.corpo}>
        {consumo.dados ? <Escolha rotulo="Força" distribuida="larguraToda" valor={pedida ?? consumo.dados.forca} aoMudar={setForca} opcoes={FORCAS_DO_OVER.map((f) => ({ valor: f.valor, rotulo: f.rotulo }))} /> : null}
        {consumo.erro ? null : <LinhaDosCreditos principal={textos?.previsto ?? 'Conferindo os créditos…'} detalhe={textos?.saldo} />}
        {falha ? <Alerta tom="perigo" texto={porCampo || textoDoErro(falha)} /> : null}
      </View>
    </PainelConfirmacao>
  );
}

const estilos = StyleSheet.create({ corpo: { gap: espaco(1.5) } });
