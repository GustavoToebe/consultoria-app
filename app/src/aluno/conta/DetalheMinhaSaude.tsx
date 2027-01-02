import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { alterarMeuCuidado, informarCuidado, meusCuidados, pedirCorrecaoDoCuidado } from '../../api/rotas';
import type { CuidadoDoAluno, CuidadoInformado } from '../../api/tipos';
import { rotuloDoTipo, textoDaRegiao, tituloDoCuidado } from '../../dominio/cuidados';
import { dataDaTelaNaFaixa } from '../../dominio/datasValidas';
import { dataParaTela } from '../../dominio/formatos';
import { analisarMeuCuidado, origemDoCuidado, podeEditarMeuCuidado, podePedirCorrecao, situacaoParaOAluno } from '../../dominio/minhaSaude';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { CamposDoMeuCuidado, cuidadoEmBranco } from './CamposDoMeuCuidado';

type Tela = { qual: 'lista' } | { qual: 'form'; cuidado: CuidadoDoAluno | null } | { qual: 'correcao'; cuidado: CuidadoDoAluno };

/** O que o formulário começa mostrando (edição) ou em branco (novo, com a chave que impede o reenvio de duplicar). */
const inicial = (c: CuidadoDoAluno | null): CuidadoInformado => c
  ? {
    tipo: c.tipo, codigo: c.codigo, nomeDoAlimento: c.codigo ? '' : c.nomeDoAlimento ?? '', oQue: c.oQue ?? '', regiao: c.regiao,
    regiaoTexto: c.regiaoTexto ?? '', lado: c.lado, gravidadeInformada: c.gravidadeInformada ?? '', inicio: dataParaTela(c.inicio), versao: c.versao,
  }
  : cuidadoEmBranco();

/**
 * "Minha saúde" (`docs/planos/cuidados-de-saude.md`, A2): o que está registrado sobre o aluno, com a situação, a orientação e
 * quem informou. Só com internet: dado de saúde não fica no aparelho. O app não diagnostica nem dá conselho.
 */
export function DetalheMinhaSaude({ online, aoFechar }: { online: boolean; aoFechar: () => void }) {
  const { dados, erro, recarregar } = useCarregar(online ? 'aluno-cuidados' : null, () => meusCuidados());
  const [tela, setTela] = useState<Tela>({ qual: 'lista' });
  const [form, setForm] = useState<CuidadoInformado>(() => inicial(null));
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [falha, setFalha] = useState<unknown>(null);

  const abrir = (proxima: Tela) => {
    setFalha(null);
    setTexto('');
    if (proxima.qual === 'form') setForm(inicial(proxima.cuidado));
    setTela(proxima);
  };
  const mudar = (parte: CuidadoInformado | Partial<CuidadoInformado>) => setForm((f) => ({ ...f, ...parte }));
  const enviar = (pedido: Promise<unknown>) => {
    setEnviando(true);
    setFalha(null);
    pedido.then(() => { setEnviando(false); setTela({ qual: 'lista' }); recarregar(); }, (e: unknown) => { setEnviando(false); setFalha(e); });
  };

  const inicio = dataDaTelaNaFaixa(form.inicio ?? '', 'REGISTRO');
  const { corpo, motivo } = analisarMeuCuidado({ ...form, inicio: inicio ?? null });
  const salvar = () => {
    if (!corpo || tela.qual !== 'form') return;
    enviar(tela.cuidado ? alterarMeuCuidado(tela.cuidado.id, corpo) : informarCuidado(corpo));
  };

  const voltar = <Botao rotulo="Voltar" tipo="fantasma" aoTocar={() => abrir({ qual: 'lista' })} />;
  const rodape = tela.qual === 'form' ? (
    <View style={estilos.acoes}>
      {voltar}
      <Botao rotulo="Salvar" aoTocar={salvar} carregando={enviando} desabilitado={!corpo || inicio === undefined || !online}
        motivo={!online ? 'Precisa de conexão' : inicio === undefined ? 'Corrija a data' : motivo ?? undefined} />
    </View>
  ) : tela.qual === 'correcao' ? (
    <View style={estilos.acoes}>
      {voltar}
      <Botao rotulo="Enviar pedido" aoTocar={() => enviar(pedirCorrecaoDoCuidado(tela.cuidado.id, texto.trim()))} carregando={enviando}
        desabilitado={!texto.trim() || !online} motivo={!online ? 'Precisa de conexão' : 'Escreva o que corrigir'} />
    </View>
  ) : undefined;

  return (
    <Folha visivel lateral detalhe titulo="Minha saúde" aoFechar={aoFechar} rodape={rodape}
      statusDoRodape={falha ? <MensagemErro texto={textoDoErro(falha)} /> : undefined}>
      <View testID="minha-saude" style={estilos.bloco}>
        {tela.qual === 'form' ? (
          <CamposDoMeuCuidado form={form} mudar={mudar} />
        ) : tela.qual === 'correcao' ? (
          <>
            <Texto variante="subtitulo">{tituloDoCuidado(tela.cuidado)}</Texto>
            <Campo rotulo="O que precisa ser corrigido?" valor={texto} aoMudar={setTexto} maxLength={500} linhas={4} />
          </>
        ) : (
          <>
            <Texto variante="suave">Sua equipe vê o que você registrar aqui.</Texto>
            {!online ? <Texto>Precisa de conexão.</Texto> : null}
            {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
            {online && !dados && !erro ? <Esqueleto cartoes={1} texto="Carregando sua saúde" /> : null}
            {dados?.length === 0 ? <Texto variante="suave">Nada registrado ainda.</Texto> : null}
            {dados?.map((c) => {
              const situacao = situacaoParaOAluno(c.situacao);
              const titulo = tituloDoCuidado(c);
              return (
                <View key={c.id} style={estilos.item}>
                  <Texto variante="subtitulo">{titulo}</Texto>
                  <Texto variante="suave">{[rotuloDoTipo(c.tipo), textoDaRegiao(c), c.nomeDoAlimento ? c.oQue : null].filter((t) => t && t !== titulo).join(' · ')}</Texto>
                  <View style={estilos.linha}><Selo texto={situacao.texto} tipo={situacao.tipo} /></View>
                  {c.orientacao ? <Texto variante="pequeno">Orientação: {c.orientacao}</Texto> : null}
                  <Texto variante="pequeno">{origemDoCuidado(c)}</Texto>
                  {c.correcaoPedida ? <Texto variante="pequeno">Pedido de correção enviado.</Texto> : null}
                  {podeEditarMeuCuidado(c) ? (
                    <View style={estilos.linha}><Botao rotulo="Editar" rotuloAcessivel={`Editar: ${titulo}`} tipo="secundario" tamanho="pequeno" aoTocar={() => abrir({ qual: 'form', cuidado: c })} /></View>
                  ) : null}
                  {podePedirCorrecao(c) ? (
                    <View style={estilos.linha}><Botao rotulo="Pedir correção" rotuloAcessivel={`Pedir correção: ${titulo}`} tipo="secundario" tamanho="pequeno" aoTocar={() => abrir({ qual: 'correcao', cuidado: c })} /></View>
                  ) : null}
                </View>
              );
            })}
            {online && dados ? <Botao rotulo="Adicionar" Icone={Plus} aoTocar={() => abrir({ qual: 'form', cuidado: null })} /> : null}
          </>
        )}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(2) },
  item: { gap: espaco(0.5) },
  linha: { flexDirection: 'row' },
  acoes: { flexDirection: 'row', justifyContent: 'flex-end', gap: espaco(1) },
});
