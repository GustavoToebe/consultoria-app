import { AppWindow } from 'lucide-react-native';

import { abrirPainel, rotuloDaJanela } from '../../desktop/painelFlutuante';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';

/** Abre o painel flutuante; só existe na janela principal do app de computador. */
export function BotaoDoPainel() {
  const { suporte } = useSessao();
  const { avisar } = useAviso();
  if (suporte || rotuloDaJanela() !== 'main') return null;
  return <Botao rotulo="Painel flutuante" tipo="secundario" Icone={AppWindow}
    aoTocar={() => void abrirPainel().catch(() => avisar('Não deu para abrir o painel flutuante.', 'perigo'))} />;
}
