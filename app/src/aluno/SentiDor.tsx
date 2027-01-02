import { CircleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { LadoDoCorpo, RegiaoDoCorpo } from '../api/tipos';
import { LADOS, LIMITE_DA_REGIAO, REGIOES, temLado } from '../dominio/cuidados';
import { novoUid } from '../dominio/uid';
import { useAluno } from '../offline/AlunoProvider';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Campo } from '../ui/Campo';
import { Escolha } from '../ui/Escolha';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { Texto } from '../ui/Texto';
import { ESTREITO } from './PartesDaSerie';

const INTENSIDADES = Array.from({ length: 11 }, (_, n) => ({ valor: String(n), rotulo: String(n) }));

/**
 * "Senti dor" no exercício (`docs/planos/cuidados-de-saude.md`, A2). Vai para a fila do aparelho, então vale sem internet. O app
 * só guarda o que o aluno informou: a frase de dor forte é fixa e não depende da resposta.
 */
export function SentiDor({ exercicioId, exercicio, data }: { exercicioId: string | null; exercicio: string; data: string }) {
  const { relatarDor } = useAluno();
  const [aberto, setAberto] = useState(false);
  const [pedidoId, setPedidoId] = useState('');
  const [regiao, setRegiao] = useState<RegiaoDoCorpo | null>(null);
  const [regiaoTexto, setRegiaoTexto] = useState('');
  const [lado, setLado] = useState<LadoDoCorpo | null>(null);
  const [intensidade, setIntensidade] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [falha, setFalha] = useState<unknown>(null);

  const abrir = () => {
    setPedidoId(novoUid());
    setRegiao(null);
    setRegiaoTexto('');
    setLado(null);
    setIntensidade(null);
    setGuardado(false);
    setFalha(null);
    setAberto(true);
  };

  const motivo = !regiao ? 'Escolha a região do corpo' : regiao === 'OUTRA' && !regiaoTexto.trim() ? 'Escreva qual é a região'
    : intensidade === null ? 'Escolha a intensidade' : null;

  const salvar = () => {
    if (motivo) return;
    setEnviando(true);
    relatarDor({
      pedidoId, regiao: regiao!, regiaoTexto: regiao === 'OUTRA' ? regiaoTexto.trim() : null,
      lado: temLado(regiao) ? lado : null, intensidade: Number(intensidade), data, exercicioId,
    }).then(
      () => { setEnviando(false); setGuardado(true); },
      (e: unknown) => { setEnviando(false); setFalha(e); },
    );
  };

  return (
    <>
      <Botao rotulo="Senti dor" Icone={CircleAlert} rotuloAcessivel={`Senti dor em ${exercicio}`} tipo="secundario" cheio style={ESTREITO} aoTocar={abrir} />
      {aberto ? (
        <Folha visivel titulo="Senti dor" aoFechar={() => setAberto(false)}
          statusDoRodape={falha ? <MensagemErro texto={textoDoErro(falha)} /> : undefined}
          rodape={(
            <View style={estilos.acoes}>
              {guardado ? <Botao rotulo="Fechar" aoTocar={() => setAberto(false)} /> : (
                <Botao rotulo="Registrar" aoTocar={salvar} carregando={enviando} desabilitado={!!motivo} motivo={motivo ?? undefined} />
              )}
            </View>
          )}>
          <View testID="senti-dor" style={estilos.bloco}>
            <Texto variante="subtitulo">Dor forte? Pare o treino e procure atendimento.</Texto>
            {guardado ? <Texto>Relato registrado. Sua equipe vê assim que ele for enviado.</Texto> : (
              <>
                <Escolha rotulo="Onde doeu" chips valor={regiao} opcoes={REGIOES.map((r) => ({ valor: r.valor, rotulo: r.rotulo }))} aoMudar={setRegiao} />
                {regiao === 'OUTRA' ? <Campo rotulo="Qual região?" valor={regiaoTexto} aoMudar={setRegiaoTexto} maxLength={LIMITE_DA_REGIAO} /> : null}
                {regiao && temLado(regiao) ? (
                  <Escolha rotulo="Lado" chips limpavel valor={lado} opcoes={LADOS.map((l) => ({ valor: l.valor, rotulo: l.rotulo }))} aoMudar={setLado} />
                ) : null}
                <Escolha rotulo="Intensidade (0 a 10)" chips valor={intensidade} opcoes={INTENSIDADES} aoMudar={setIntensidade} />
                <Texto variante="suave">Sua equipe vê este relato.</Texto>
              </>
            )}
          </View>
        </Folha>
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(2) },
  acoes: { flexDirection: 'row', justifyContent: 'flex-end' },
});
