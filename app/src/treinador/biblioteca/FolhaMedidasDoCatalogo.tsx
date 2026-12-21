import { useState } from 'react';
import { View } from 'react-native';

import { restaurarMedidasDoCatalogo, salvarMedidasDoCatalogo } from '../../api/rotas';
import type { CatalogoAlimento, MedidaCaseira } from '../../api/tipos';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { aoConfirmarNaSessao, esquecerDaSessao } from '../../ui/cacheDaSessao';
import { Campo } from '../../ui/Campo';
import { CampoNumerico } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';

/** Ajustes só da consultoria. Não altera a base, as cópias importadas nem as dietas. */
export function FolhaMedidasDoCatalogo({ alimento, aoFechar, aoSalvar }: {
  alimento: CatalogoAlimento; aoFechar: () => void; aoSalvar: () => void;
}) {
  const [medidas, setMedidas] = useState<(Omit<MedidaCaseira, 'quantidade'> & { quantidade: number | null })[]>(alimento.medidasCaseiras ?? []);
  const [erro, setErro] = useState<unknown>(null);
  const [enviando, setEnviando] = useState(false);
  const mudar = (i: number, valores: Partial<(typeof medidas)[number]>) => setMedidas((anteriores) => anteriores.map((m, j) => j === i ? { ...m, ...valores } : m));
  const executar = async (restaurar: boolean) => {
    const recarregar = aoConfirmarNaSessao(() => {
      esquecerDaSessao('taco:');
      aoSalvar();
      aoFechar();
    });
    setEnviando(true);
    setErro(null);
    try {
      if (restaurar) await restaurarMedidasDoCatalogo(alimento.id, alimento.versaoDasMedidas);
      else await salvarMedidasDoCatalogo(alimento.id, {
        medidas: medidas.map((m) => ({ ...m, nome: m.nome.trim(), quantidade: m.quantidade ?? 0 })), versao: alimento.versaoDasMedidas,
      });
      recarregar(undefined);
    } catch (e) { setErro(e); }
    finally { setEnviando(false); }
  };
  const invalido = medidas.some((m) => !m.nome.trim() || m.nome.trim().length > 40 || m.quantidade === null || m.quantidade <= 0);
  return <Folha visivel titulo={`Medidas de ${alimento.nome}`} aoFechar={aoFechar}
    rodape={<><Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} desabilitado={enviando} />
      <Botao rotulo="Salvar medidas" aoTocar={() => void executar(false)} carregando={enviando} desabilitado={invalido}
        motivo={invalido ? 'Informe nome e peso de todas as medidas.' : undefined} /></>}>
    <View style={{ gap: espaco(2) }}>
      <Texto>As medidas valem só para sua consultoria. Dietas e cópias já salvas mantêm as medidas que tinham.</Texto>
      {medidas.map((m, i) => <View key={i} style={{ gap: espaco(1) }}>
        <Campo rotulo={`Medida ${i + 1}`} valor={m.nome} aoMudar={(nome) => mudar(i, { nome })} maxLength={40} />
        <CampoNumerico rotulo={`Peso da medida ${i + 1} (g)`} valor={m.quantidade} aoMudar={(quantidade) => mudar(i, { quantidade })} />
        {m.descricao ? <Texto variante="pequeno">Porção da fonte: {m.descricao}</Texto> : null}
        <Escolha rotulo={`Padrão da medida ${i + 1}`} valor={m.padrao ? 'SIM' : 'NAO'}
          opcoes={[{ valor: 'SIM', rotulo: 'Padrão' }, { valor: 'NAO', rotulo: 'Alternativa' }]}
          aoMudar={(v) => setMedidas((anteriores) => anteriores.map((a, j) => ({ ...a, padrao: v === 'SIM' ? j === i : j === i ? false : a.padrao })))} />
        <Botao rotulo={`Remover medida ${i + 1}`} tipo="fantasma" aoTocar={() => setMedidas((a) => a.filter((_, j) => j !== i))} />
      </View>)}
      {medidas.length < 12 ? <Botao rotulo="Adicionar medida" tipo="secundario" aoTocar={() => setMedidas((a) => [...a, { nome: '', quantidade: null }])} /> : null}
      {alimento.medidasAjustadas ? <Botao rotulo="Restaurar medidas da base" tipo="secundario" desabilitado={enviando} aoTocar={() => void executar(true)} /> : null}
      {erro ? <MensagemErro texto={textoDoErro(erro)} /> : null}
    </View>
  </Folha>;
}
