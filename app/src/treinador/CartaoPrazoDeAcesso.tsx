import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../aluno/useDiaDeHoje';
import { acessoDoAlunoAte, definirPrazoDeAcesso } from '../api/rotas';
import type { AcessoDoAluno, AlunoDetalhe, OrigemDoPrazo } from '../api/tipos';
import { dataDaTela, dataParaTela } from '../dominio/formatos';
import { linhasDoAcesso, previaDoPrazo, textoDoBloqueio } from '../dominio/prazoDeAcesso';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { CampoData } from '../ui/Campos';
import { Cartao } from '../ui/Cartao';
import { Escolha } from '../ui/Escolha';
import { textoDoErro } from '../ui/erros';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro } from '../ui/Estados';
import { Folha } from '../ui/Folha';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { LinhaDeDado, ListaDeDados } from '../ui/ListaDeDados';
import { Texto } from '../ui/Texto';
import { useCarregarDaFicha } from './cacheDaFicha';

const ORIGENS: { valor: OrigemDoPrazo; rotulo: string }[] = [
  { valor: 'LIBERACAO', rotulo: 'Liberação por fora' },
  { valor: 'TESTE', rotulo: 'Teste' },
];

/** Ficha do aluno: "Como paga", "Até quando acessa" e "Quando renovar", com o motivo do bloqueio e o prazo de acesso. */
export function CartaoPrazoDeAcesso({ aluno }: { aluno: AlunoDetalhe }) {
  const { pode } = useSessao();
  const [editando, setEditando] = useState(false);
  // O motivo na chave: desativar ou pausar pelo cartão de cima troca o bloqueio mostrado aqui.
  const { dados, erro, recarregar } = useCarregarDaFicha(
    `prazo-de-acesso:${aluno.id}:${aluno.acessoDesativadoMotivo ?? ''}`, () => acessoDoAlunoAte(aluno.id));
  const podeMudar = pode('ALUNO_CONVITE') && aluno.ativo && !aluno.anonimizado;
  const linhas = dados ? linhasDoAcesso(dados) : null;
  const bloqueio = dados ? textoDoBloqueio(dados.motivoBloqueio) : null;

  return (
    <View accessibilityLabel="Prazo de acesso">
      <Cartao titulo="Prazo de acesso"
        acoes={podeMudar && dados ? <Botao rotulo="Definir data" rotuloAcessivel="Definir até quando o aluno acessa" tipo="secundario" tamanho="pequeno" aoTocar={() => setEditando(true)} /> : undefined}>
        {!dados ? (
          erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : <Esqueleto />
        ) : (
          <View style={estilos.bloco}>
            <ListaDeDados>
              {linhas!.comoPaga !== null ? <LinhaDeDado rotulo="Como paga" valor={linhas!.comoPaga} /> : null}
              <LinhaDeDado rotulo="Até quando acessa" valor={linhas!.ateQuando} />
              <LinhaDeDado rotulo="Quando renovar" valor={linhas!.quandoRenovar} numerico />
            </ListaDeDados>
            {bloqueio ? <Texto variante="suave">{bloqueio}</Texto> : null}
          </View>
        )}
      </Cartao>
      {dados && editando ? (
        <FolhaDoPrazo alunoId={aluno.id} atual={dados} aoFechar={() => setEditando(false)}
          aoSalvar={() => { setEditando(false); recarregar(); }} />
      ) : null}
    </View>
  );
}

function FolhaDoPrazo({ alunoId, atual, aoFechar, aoSalvar }: {
  alunoId: string; atual: AcessoDoAluno; aoFechar: () => void; aoSalvar: () => void;
}) {
  const hoje = useHojeEmBrasilia();
  const { avisar } = useAviso();
  const [data, setData] = useState(atual.ate ? dataParaTela(atual.ate) : '');
  const [origem, setOrigem] = useState<OrigemDoPrazo>(atual.origem ?? 'LIBERACAO');
  const [salvando, setSalvando] = useState<'salvar' | 'tirar' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const iso = dataDaTela(data);

  const gravar = (ate: string | null) => {
    setSalvando(ate === null ? 'tirar' : 'salvar');
    setErro(null);
    definirPrazoDeAcesso(alunoId, { ate, origem: ate === null ? null : origem }).then(
      () => { avisar(ate === null ? 'Prazo retirado.' : 'Prazo de acesso salvo.', 'sucesso'); aoSalvar(); },
      (e: unknown) => { setSalvando(null); setErro(textoDoErro(e)); },
    );
  };

  return (
    <Folha visivel titulo="Prazo de acesso" aoFechar={aoFechar}
      rodape={(
        <LinhaDeAcoes>
          {atual.ate ? <Botao rotulo="Tirar o prazo" tipo="secundario" carregando={salvando === 'tirar'} desabilitado={salvando !== null} aoTocar={() => gravar(null)} /> : null}
          <Botao rotulo="Salvar prazo" carregando={salvando === 'salvar'} desabilitado={!iso || salvando !== null} aoTocar={() => { if (iso) gravar(iso); }} />
        </LinhaDeAcoes>
      )}>
      <View style={estilos.bloco}>
        <CampoData rotulo="Último dia de acesso" valor={data} aoMudar={setData} />
        <Escolha rotulo="Motivo do prazo" opcoes={ORIGENS} valor={origem} aoMudar={setOrigem} />
        {/* O que muda, antes de salvar (sem data digitada, o que "Tirar o prazo" faria). */}
        <Texto variante="suave" accessibilityLiveRegion="polite" aria-live="polite">
          {previaDoPrazo(iso ?? null, hoje, atual)}
        </Texto>
        {erro ? <MensagemErro texto={erro} /> : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
});
