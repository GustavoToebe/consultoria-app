import { useState } from 'react';
import { Platform } from 'react-native';

import { diaDaVersao, textoDaVersaoEmUso } from '../dominio/versaoDoApp';
import { ehDesktop } from '../plataforma/ambiente';
import { motivosDeOcupacao } from '../plataforma/ocupado';
import { procurarAtualizacao } from '../plataforma/procurarAtualizacao';
import { versaoDoCliente } from '../plataforma/versaoDoCliente';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { LinhaDeConfiguracao } from '../ui/LinhaDeConfiguracao';
import { useCarregar } from '../ui/useCarregar';
import { useAtualizar } from './BarraAtualizacaoPwa';

/** Dia da versão em execução; nulo = sem linha (computador, que tem a própria tela, e desenvolvimento). */
export function useDiaDaVersao(): string | null {
  return ehDesktop() ? null : diaDaVersao(versaoDoCliente());
}

/**
 * "Versão do app" em Aparência e preferências (aluno e treinador): o dia da versão, se está atualizada e "Procurar
 * atualização". Na web, achou uma nova, troca pela mesma guarda do "Atualizar" da barra, e nunca com algo em andamento;
 * no celular só baixa.
 */
export function LinhaDaVersao({ dia }: { dia: string }) {
  const { avisar } = useAviso();
  const conferida = useCarregar('versao-do-app', procurarAtualizacao);
  const [procurada, setProcurada] = useState<'atual' | 'nova' | null>(null);
  const [procurando, setProcurando] = useState(false);
  const { atualizando, atualizar } = useAtualizar();

  const procurar = async () => {
    setProcurando(true);
    const achada = await procurarAtualizacao();
    setProcurando(false);
    if (!achada) {
      avisar('Não foi possível procurar agora. Confira a internet e tente de novo.', 'perigo');
      return;
    }
    setProcurada(achada.situacao);
    if (achada.situacao === 'atual') avisar('Você já está na versão mais nova.', 'sucesso');
    else if (Platform.OS !== 'web') avisar('A versão nova foi baixada. Ela entra quando você abrir o app de novo.', 'sucesso');
    else if (motivosDeOcupacao().length > 0) avisar('Há algo em andamento. A versão nova entra quando terminar.');
    else atualizar(achada.versao);
  };

  return (
    <LinhaDeConfiguracao nome="Versão do app" descricao={textoDaVersaoEmUso(dia, procurada ?? conferida.dados?.situacao ?? null)}>
      <Botao rotulo="Procurar atualização" tipo="secundario" tamanho="pequeno" carregando={procurando || atualizando} aoTocar={() => void procurar()} />
    </LinhaDeConfiguracao>
  );
}
