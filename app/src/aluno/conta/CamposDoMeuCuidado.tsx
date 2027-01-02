import type { CuidadoInformado } from '../../api/tipos';
import {
  alergenosDoTipo, camposDoTipo, LADOS, LIMITE_DA_REGIAO, LIMITE_DO_NOME_DO_ALIMENTO, LIMITE_DO_QUE, REGIOES, temLado, TIPOS,
} from '../../dominio/cuidados';
import { regiaoSemAviso } from '../../dominio/minhaSaude';
import { novoUid } from '../../dominio/uid';
import { Campo } from '../../ui/Campo';
import { CampoData } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { Texto } from '../../ui/Texto';

/** Um cuidado novo, com a chave que impede o reenvio de duplicar. */
export const cuidadoEmBranco = (): CuidadoInformado =>
  ({ tipo: 'ALERGIA_ALIMENTAR', nomeDoAlimento: '', oQue: '', regiaoTexto: '', gravidadeInformada: '', inicio: '', pedidoId: novoUid() });

/** Os campos do cuidado que o aluno informa ("Minha saúde" e a pergunta da anamnese). `inicio` é o digitado (dd/mm/aaaa). */
export function CamposDoMeuCuidado({ form, mudar }: { form: CuidadoInformado; mudar: (parte: Partial<CuidadoInformado>) => void }) {
  const campos = camposDoTipo(form.tipo);
  return (
    <>
      <Escolha rotulo="O que é" chips valor={form.tipo} opcoes={TIPOS.map((t) => ({ valor: t.valor, rotulo: t.rotulo }))}
        aoMudar={(tipo) => mudar({ tipo, codigo: null })} />
      {campos.regiao ? (
        <>
          <Escolha rotulo="Região" chips valor={form.regiao ?? null} opcoes={REGIOES.map((r) => ({ valor: r.valor, rotulo: r.rotulo }))}
            aoMudar={(regiao) => mudar({ regiao })} />
          {form.regiao === 'OUTRA' ? <Campo rotulo="Qual região?" valor={form.regiaoTexto ?? ''} aoMudar={(regiaoTexto) => mudar({ regiaoTexto })} maxLength={LIMITE_DA_REGIAO} /> : null}
          {form.regiao && temLado(form.regiao) ? (
            <Escolha rotulo="Lado" chips limpavel valor={form.lado ?? null} opcoes={LADOS.map((l) => ({ valor: l.valor, rotulo: l.rotulo }))}
              aoMudar={(lado) => mudar({ lado })} />
          ) : null}
          {regiaoSemAviso(form.regiao) ? <Texto variante="pequeno">Este cuidado não gera aviso automático no treino.</Texto> : null}
        </>
      ) : null}
      {campos.alimento ? (
        <>
          <Escolha rotulo="Da lista" chips limpavel valor={form.codigo ?? null} opcoes={alergenosDoTipo(form.tipo)} aoMudar={(codigo) => mudar({ codigo })} />
          {!form.codigo ? <Campo rotulo="Ou escreva o alimento" valor={form.nomeDoAlimento ?? ''} aoMudar={(nomeDoAlimento) => mudar({ nomeDoAlimento })}
            maxLength={LIMITE_DO_NOME_DO_ALIMENTO} ajuda="Alimento escrito não gera aviso automático" /> : null}
        </>
      ) : null}
      <Campo rotulo="Detalhe" valor={form.oQue ?? ''} aoMudar={(oQue) => mudar({ oQue })} maxLength={LIMITE_DO_QUE} linhas={3} />
      <CampoData rotulo="Desde (opcional)" nome="Início do cuidado" regra="REGISTRO" valor={form.inicio ?? ''} aoMudar={(v) => mudar({ inicio: v })} />
    </>
  );
}
