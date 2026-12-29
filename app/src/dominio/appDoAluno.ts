/**
 * Linha "App" da ficha (`GET /alunos/{id}` → `appDoAluno`) e a mensagem pronta de WhatsApp para sair do app antigo do
 * Android. Sem registro ou sem como afirmar, nada aparece. A mensagem não diz que o app parou: o bloqueio pode estar
 * desligado. O destino é o APK quando a API manda o endereço; senão, o navegador.
 */
import type { AlunoDetalhe } from '../api/tipos';
import { hojeEmBrasilia } from './agendaPresencial';
import { primeiroNome } from './inscricoes';
import { diaDoInstante } from './versaoDoApp';

export interface LinhaDoApp {
  texto: string;
  /** Cabe mandar a mensagem de migração. */
  migrar: boolean;
}

export function linhaDoApp(app: AlunoDetalhe['appDoAluno'], agora: Date = new Date()): LinhaDoApp | null {
  if (app?.situacao === 'ATUALIZADO') return { texto: 'Atualizado', migrar: false };
  if (app?.situacao === 'ANDROID_ANTIGO') return { texto: 'Android antigo, sem versão', migrar: true };
  if (app?.situacao !== 'DESATUALIZADO') return null;
  const dia = app.desde ? diaDoInstante(app.desde, hojeEmBrasilia(agora)) : null;
  return { texto: dia ? `Desatualizado desde ${dia}` : 'Desatualizado', migrar: true };
}

export function mensagemDeMigracao(nome: string, apkUrl?: string): string {
  const inicio = `Olá, ${primeiroNome(nome)}! O app do Overtraining no seu Android está numa versão antiga. `
    + 'Antes de trocar, abra o app atual com internet, para ele enviar o que ainda falta. ';
  return apkUrl
    ? `${inicio}Depois baixe a versão nova em ${apkUrl} e instale por cima. Não desinstale, para não perder treinos ainda não enviados.`
    : `${inicio}Depois abra overtraining.app no Chrome e entre com a mesma conta. `
      + 'Só desinstale o app antigo quando seus treinos aparecerem lá.';
}
