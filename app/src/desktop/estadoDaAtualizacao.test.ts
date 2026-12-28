import {
  avisoDaFaixa,
  textoDaFalha,
  textoDaSituacao,
  type EstadoAtualizacao,
  type RetratoAtualizacao,
} from './estadoDaAtualizacao';

function retrato(estado: Partial<EstadoAtualizacao> | null, resto: Partial<RetratoAtualizacao> = {}): RetratoAtualizacao {
  return {
    estado: estado && { fase: 'ociosa', versaoAtual: '0.2.0', canal: 'estavel', instalarAoSair: false, ...estado },
    principal: true,
    bloqueada: false,
    procurando: false,
    procurou: false,
    dispensada: null,
    bancoMaisNovo: false,
    ...resto,
  };
}

describe('desktop/estadoDaAtualizacao: o que a faixa e a tela Sobre dizem', () => {
  it('nada enquanto baixa; aparece pronta; "Depois" some só para aquela versão', () => {
    expect(avisoDaFaixa(retrato({ fase: 'baixando', novaVersao: '0.3.0' }))).toBeNull();
    const pronta = { fase: 'pronta', novaVersao: '0.3.0' } as const;
    expect(avisoDaFaixa(retrato(pronta))).toMatchObject({ atencao: false, rotuloAdiar: 'Depois' });
    expect(avisoDaFaixa(retrato(pronta, { dispensada: '0.3.0' }))).toBeNull();
    expect(avisoDaFaixa(retrato({ ...pronta, novaVersao: '0.4.0' }, { dispensada: '0.3.0' }))).not.toBeNull();
  });

  it('falha ao instalar volta a aparecer mesmo depois do "Depois", com as janelas pelo nome', () => {
    const adiada = retrato(
      { fase: 'pronta', novaVersao: '0.3.0', adiadaPor: ['Overtraining', 'Overtraining — Dieta', 'Overtraining — Dieta'] },
      { dispensada: '0.3.0' },
    );
    expect(avisoDaFaixa(adiada)).toMatchObject({
      atencao: true,
      texto: 'A atualização não começou. Salve ou feche o que está aberto em: janela principal e Dieta. Depois, tente de novo.',
    });
  });

  it('falta de internet e instalação sem chave só aparecem quando a pessoa pediu', () => {
    for (const codigo of ['VERIFICACAO_FALHOU', 'ATUALIZADOR_SEM_CHAVE']) {
      const erro = { fase: 'erro', erro: { codigo } } as const;
      expect(textoDaFalha(retrato(erro))).toBeNull();
      expect(textoDaFalha(retrato(erro, { procurou: true }))).toBeTruthy();
      expect(avisoDaFaixa(retrato(erro, { procurou: true }))).toBeNull();
    }
  });

  it('nenhum código vai para a tela, nem o desconhecido', () => {
    for (const codigo of [
      'ENDERECO_RECUSADO', 'DOWNLOAD_FALHOU', 'ASSINATURA_INVALIDA', 'BACKUP_FALHOU', 'DADOS_SO_NA_MEMORIA',
      'MARCADOR_FALHOU', 'INSTALACAO_FALHOU', 'ATUALIZACAO_NAO_CONCLUIDA', 'CODIGO_DO_FUTURO',
    ]) {
      expect(textoDaFalha(retrato({ fase: 'erro', erro: { codigo } }))).not.toMatch(/[A-Z]+_[A-Z]+/);
    }
  });

  it('atualização não concluída, versão mínima e banco mais novo ficam na faixa; os dois últimos não se dispensam', () => {
    expect(avisoDaFaixa(retrato({ erro: { codigo: 'ATUALIZACAO_NAO_CONCLUIDA' } }))).toMatchObject({ rotuloAdiar: 'Dispensar' });
    const minima = { fase: 'pronta', novaVersao: '0.3.0', versaoMinima: '0.3.0' } as const;
    expect(avisoDaFaixa(retrato(minima, { dispensada: '0.3.0' }))).toMatchObject({ atencao: true, rotuloAdiar: null });
    expect(avisoDaFaixa(retrato(null, { principal: false, bancoMaisNovo: true }))).toMatchObject({
      detalhe: 'Atualize pela janela principal.',
      rotuloAdiar: null,
    });
  });

  it('janela auxiliar recebe os eventos mas não mostra o aviso', () => {
    expect(avisoDaFaixa(retrato({ fase: 'pronta', novaVersao: '0.3.0' }, { principal: false }))).toBeNull();
  });

  it('progresso em MB e resultado da procura', () => {
    const baixando = { fase: 'baixando', novaVersao: '0.3.0' } as const;
    expect(textoDaSituacao(retrato({ ...baixando, progresso: { baixado: 3_355_443, total: 8_703_180 } }))).toBe('Baixando a versão 0.3.0: 3,2 de 8,3 MB');
    expect(textoDaSituacao(retrato({ ...baixando, progresso: { baixado: 3_355_443 } }))).toBe('Baixando a versão 0.3.0: 3,2 MB');
    expect(textoDaSituacao(retrato({}, { procurando: true }))).toBe('Procurando atualizações…');
    expect(textoDaSituacao(retrato({}, { procurou: true }))).toBe('Nenhuma versão nova. Você está na 0.2.0.');
  });
});
