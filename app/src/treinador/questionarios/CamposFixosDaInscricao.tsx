import { EyeOff, Link, Lock } from 'lucide-react-native';
import { useState } from 'react';

import { ErroApi } from '../../api/cliente';
import { configuracaoInscricao, esconderCamposDaInscricao } from '../../api/rotas';
import type { CampoDaInscricao } from '../../api/inscricoesTipos';
import { colunasDe } from '../../dominio/grade';
import { alternarCampoOculto, CAMPOS_DA_INSCRICAO, SEM_FORMULARIO_PADRAO } from '../../dominio/inscricoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Interruptor } from '../../ui/Campos';
import { Cartao } from '../../ui/Cartao';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Esqueleto } from '../../ui/Esqueleto';
import { Grade } from '../../ui/Grade';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { MensagemErro } from '../../ui/Estados';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/**
 * Cada campo (nome, uso e interruptor) com 300 px ou mais; até 4 colunas (os 8 campos em duas linhas no ultrawide). 300 e
 * não 440: dentro de Configurações em 1280 e 1366 o cartão tem ~650 px, e numa coluna só o interruptor ficava a ~400 px do nome.
 */
const COLUNAS_DOS_CAMPOS = colunasDe(300, espaco(3), 4);

/** O que vale para os campos fixos, uma regra por item (14/12, lista com ícones; antes, a descrição do cartão). */
const SOBRE_OS_CAMPOS_FIXOS: readonly ItemComIcone[] = [
  { icone: Lock, texto: 'Nome, WhatsApp e a ciência do texto da consultoria sempre aparecem.' },
  { icone: EyeOff, texto: 'Os outros você pode esconder, e as suas perguntas entram embaixo deles.' },
  { icone: Link, texto: 'Os outros links se configuram no editor de cada formulário.' },
];

/**
 * Campos fixos da página "Quero ser aluno" (D4 de `docs/planos/inscricao-com-perguntas-proprias.md`), no topo da aba
 * Inscrição do Planejamento (link principal). Nome, WhatsApp e a ciência do texto nunca saem; os outros (o Instagram também,
 * D2) o treinador pode esconder, um a um.
 * A escolha mora na configuração do link (`INSCRICAO_LER` para ver, `INSCRICAO_ALTERAR` para mudar) e vale na hora,
 * com a versão da configuração: outra aba mudou antes = recarrega e avisa.
 */
export function CamposFixosDaInscricao() {
  const { pode } = useSessao();
  if (!pode('INSCRICAO_LER')) return null;
  return <Campos podeAlterar={pode('INSCRICAO_ALTERAR')} />;
}

function Campos({ podeAlterar }: { podeAlterar: boolean }) {
  const { avisar } = useAviso();
  const config = useCarregar('inscricao-configuracao', () => configuracaoInscricao());
  const [salvando, setSalvando] = useState(false);
  const ocultos = config.dados?.camposOcultos ?? [];

  const mudar = (campo: CampoDaInscricao, mostrar: boolean) => {
    if (!config.dados || salvando) return;
    setSalvando(true);
    esconderCamposDaInscricao(alternarCampoOculto(ocultos, campo, !mostrar), config.dados.versao)
      .then((nova) => config.definir(nova), (e: unknown) => {
        config.recarregar();
        if (codigoApi(e) === 'CONFLITO_EDICAO') avisar('Outra pessoa ou aba mudou a página de inscrição. Recarregamos para você conferir.', 'neutro');
        else avisar(textoDoErro(e), 'perigo');
      })
      .finally(() => setSalvando(false));
  };

  return <Cartao titulo="Campos fixos da página" descricao="Do link principal.">
    <ListaComIcones itens={SOBRE_OS_CAMPOS_FIXOS} />
    {config.erro instanceof ErroApi && config.erro.status === 404 ? <Texto variante="suave">{SEM_FORMULARIO_PADRAO}</Texto>
      : config.erro ? <MensagemErro texto={textoDoErro(config.erro)} erro={config.erro} tentarDeNovo={config.recarregar} /> : null}
    {!config.dados && config.carregando ? <Esqueleto /> : null}
    {/* Em colunas pela largura (08/12): numa coluna só, o interruptor ficava a mais de 700 px do nome do campo. */}
    {config.dados ? <Grade gap={espaco(3)} colunas={COLUNAS_DOS_CAMPOS}>{CAMPOS_DA_INSCRICAO.map((c) => podeAlterar
      ? <Interruptor key={c.valor} rotulo={`Mostrar "${c.rotulo}"`} ajuda={c.uso} valor={!ocultos.includes(c.valor)}
        aoMudar={(mostrar) => mudar(c.valor, mostrar)} />
      : <CampoLeitura key={c.valor} rotulo={c.rotulo} valor={ocultos.includes(c.valor) ? 'Escondido' : 'Aparece na página'} />)}</Grade> : null}
    {config.dados && !podeAlterar ? <Texto variante="pequeno">Só quem altera o link de inscrição muda estes campos.</Texto> : null}
  </Cartao>;
}
