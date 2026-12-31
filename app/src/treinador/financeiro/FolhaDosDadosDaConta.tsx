import { useState } from 'react';

import type { ContaFinanceira } from '../../api/financeiroTipos';
import { dadosDaConta } from '../../api/rotas';
import { linhasDosDados, textoDosDados } from '../../dominio/contaBancaria';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { LinhaDeDado, ListaDeDados } from '../../ui/ListaDeDados';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { copiarTexto } from './comum';

/**
 * "Copiar dados": busca os dados inteiros (a API audita) e os mostra para conferir antes de copiar. O botão copia já com eles em
 * mãos: copiar depois de esperar a rede é recusado no navegador do iPhone. Os dados vivem só nesta folha.
 */
export function FolhaDosDadosDaConta({ conta, aoFechar }: { conta: ContaFinanceira; aoFechar: () => void }) {
  const { avisar } = useAviso();
  const { dados, erro, recarregar } = useCarregar(conta.id, dadosDaConta);
  const [falhou, setFalhou] = useState(false);
  const linhas = dados ? linhasDosDados(dados, conta.bancoCodigo) : [];
  const copiar = () => {
    void copiarTexto(textoDosDados(linhas)).then((ok) => {
      if (!ok) return setFalhou(true);
      avisar('Dados copiados.', 'sucesso');
      aoFechar();
    });
  };
  return (
    <Folha visivel titulo={`Dados de ${conta.nome}`} aoFechar={aoFechar}
      rodape={dados ? <><Botao rotulo="Fechar" tipo="secundario" aoTocar={aoFechar} /><Botao rotulo="Copiar dados" aoTocar={copiar} /></> : undefined}>
      {dados ? (
        <>
          <ListaDeDados>{linhas.map((l) => <LinhaDeDado key={l.rotulo} rotulo={l.rotulo} valor={l.valor} numerico />)}</ListaDeDados>
          {falhou ? <MensagemErro texto="O navegador não deixou copiar. Selecione os dados acima e copie à mão." /> : <Texto variante="suave">Confira antes de mandar a quem vai pagar.</Texto>}
        </>
      ) : erro ? (
        <MensagemErro erro={erro} tentarDeNovo={recarregar}
          texto={codigoApi(erro) === 'PAGAMENTOS_CIFRA_INDISPONIVEL' ? 'Não foi possível ler os dados guardados desta conta agora. Tente de novo mais tarde.' : textoDoErro(erro)} />
      ) : <Esqueleto texto="Buscando os dados da conta" cartoes={1} />}
    </Folha>
  );
}
