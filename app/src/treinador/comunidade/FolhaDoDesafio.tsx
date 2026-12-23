import { useState } from 'react';

import { alterarDesafio, criarDesafio } from '../../api/comunidade';
import type { Desafio, PodResumo } from '../../api/comunidadeTipos';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import {
  type CampoDoDesafio, CRITERIO_DO_DESAFIO, DESAFIO_DESCRICAO_MAXIMA, DESAFIO_TEXTO_MAXIMO, DESAFIO_TITULO_MAXIMO, errosDoDesafio,
  pedidoDoDesafio, rascunhoDoDesafio,
} from '../../dominio/desafios';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoData } from '../../ui/Campos';
import { separarErros } from '../../ui/erros';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';

const CAMPOS: CampoDoDesafio[] = ['titulo', 'descricao', 'inicio', 'fim', 'podId', 'premio', 'empate'];

/** Criar ou editar o rascunho de um desafio. Monta a cada abertura; publicar é no cartão, com confirmação. */
export function FolhaDoDesafio({ original, grupos, aoFechar, aoSalvar }: {
  original?: Desafio;
  grupos: readonly PodResumo[];
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const [inicial] = useState(() => rascunhoDoDesafio(original));
  const [r, setR] = useState(inicial);
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [errosApi, setErrosApi] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const { fechar, aviso } = useFecharComAviso(true, JSON.stringify(r) !== JSON.stringify(inicial), aoFechar);

  const erros = errosDoDesafio(r);
  const erroDe = (c: CampoDoDesafio) => (tentou ? erros[c] : undefined) ?? errosApi[c];
  const mudar = (campo: CampoDoDesafio) => (valor: string) => {
    setR((atual) => ({ ...atual, [campo]: valor }));
    setErrosApi({});
  };

  const salvar = async () => {
    setTentou(true);
    if (salvando || Object.keys(erros).length) return;
    setSalvando(true);
    setErroGeral(null);
    try {
      const corpo = pedidoDoDesafio(r);
      if (original) await alterarDesafio(original.id, corpo);
      else await criarDesafio(corpo);
      aoSalvar();
    } catch (e) {
      const { campos, geral } = separarErros(e, CAMPOS);
      setErrosApi(campos);
      setErroGeral(geral);
      setSalvando(false);
    }
  };

  return (
    <Folha visivel titulo={original ? 'Editar desafio' : 'Novo desafio'} aoFechar={fechar}
      statusDoRodape={erroGeral ? <MensagemErro texto={erroGeral} /> : undefined}
      rodape={(
        <LinhaDeAcoes>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
          <Botao rotulo="Salvar rascunho" tipo="primario" carregando={salvando} aoTocar={() => void salvar()} />
        </LinhaDeAcoes>
      )}>
      <Texto variante="suave">{`${CRITERIO_DO_DESAFIO} Depois de publicar, o desafio não muda mais.`}</Texto>
      <Campo rotulo="Título" valor={r.titulo} aoMudar={mudar('titulo')} erro={erroDe('titulo')} maxLength={DESAFIO_TITULO_MAXIMO} />
      <Campo rotulo="Descrição (opcional)" valor={r.descricao} aoMudar={mudar('descricao')} erro={erroDe('descricao')} linhas={3}
        maxLength={DESAFIO_DESCRICAO_MAXIMA} />
      <CampoData rotulo="Início" valor={r.inicio} aoMudar={mudar('inicio')} erro={erroDe('inicio')} />
      <CampoData rotulo="Término" valor={r.fim} aoMudar={mudar('fim')} erro={erroDe('fim')} />
      {grupos.length ? (
        <EscolhaSuspensa rotulo="Quem pode participar" valor={r.podId} aoMudar={mudar('podId')}
          opcoes={[{ valor: '', rotulo: 'Todos os alunos' }, ...grupos.map((g) => ({ valor: g.id, rotulo: g.nome }))]} />
      ) : null}
      <Campo rotulo="Prêmio" valor={r.premio} aoMudar={mudar('premio')} erro={erroDe('premio')} linhas={2} maxLength={DESAFIO_TEXTO_MAXIMO}
        ajuda="Só o texto: o app não paga nem cobra nada." />
      <Campo rotulo="No empate" valor={r.empate} aoMudar={mudar('empate')} erro={erroDe('empate')} linhas={2} maxLength={DESAFIO_TEXTO_MAXIMO}
        ajuda="Como o prêmio é dividido entre quem empatar." />
      {aviso}
    </Folha>
  );
}
