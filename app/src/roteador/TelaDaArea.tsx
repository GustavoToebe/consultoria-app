import { useEffect, type ComponentType } from 'react';

import { Botao } from '../ui/Botao';
import { Bloqueado, Carregando } from '../ui/Estados';
import { Tela } from '../ui/Tela';
import type { Area } from './areaDaRota';
import { carregarArea, marcarEspera, telasDaArea, useEstadoDaArea } from './areas';
import { recarregarPorFalha } from './recarregarPorFalha';

/** Componente de uma rota cuja área é baixada à parte: espera a área e, com ela pronta, é a própria tela. */
export function telaDaArea(area: Area, arquivo: string): ComponentType<object> {
  let Pronta: ComponentType<object> | undefined;
  return function TelaDaArea(props: object) {
    const estado = useEstadoDaArea(area);
    useEffect(() => {
      if (estado === 'parada') void carregarArea(area);
      // Quase sempre é versão nova publicada com a página aberta: o arquivo antigo não existe mais no servidor.
      if (estado === 'falhou') recarregarPorFalha();
      return estado === 'parada' || estado === 'carregando' ? marcarEspera() : undefined;
    }, [estado]);
    Pronta ??= telasDaArea(area)?.(arquivo).default;
    if (Pronta) return <Pronta {...props} />;
    return <Tela>{estado === 'falhou' ? <FalhaDaArea area={area} /> : <Carregando />}</Tela>;
  };
}

function FalhaDaArea({ area }: { area: Area }) {
  return (
    <Bloqueado
      titulo="Não deu para abrir esta tela"
      texto="Confira a internet e tente de novo."
      acao={<Botao tipo="secundario" rotulo="Tentar de novo" aoTocar={() => void carregarArea(area)} />}
    />
  );
}
