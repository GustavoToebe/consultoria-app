import { falhaDoArquivo, mimeDoArquivo, problemaDoArquivo, tamanhoDoArquivo } from './midiaDaConversa';

const MB = 1024 * 1024;

describe('arquivo na conversa do WhatsApp', () => {
  it('usa o tipo informado quando o WhatsApp aceita, sem parâmetros; senão o do nome', () => {
    expect(mimeDoArquivo('nota.ogg', 'Audio/OGG; codecs=opus')).toBe('audio/ogg');
    expect(mimeDoArquivo('plano.PDF', 'application/octet-stream')).toBe('application/pdf');
    expect(mimeDoArquivo('planilha.xlsx', undefined)).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(mimeDoArquivo('foto.jpeg', null)).toBe('image/jpeg');
  });

  it('não adivinha o que o WhatsApp não aceita', () => {
    expect(mimeDoArquivo('video.mov', 'video/quicktime')).toBeNull();
    expect(mimeDoArquivo('pacote.zip', 'application/zip')).toBeNull();
    expect(mimeDoArquivo('sem-extensao', '')).toBeNull();
  });

  it('recusa vazio, grande demais e tipo fora da lista, dizendo por quê', () => {
    expect(problemaDoArquivo(null, 10)).toBe('O WhatsApp não aceita este tipo de arquivo.');
    expect(problemaDoArquivo('application/pdf', 0)).toBe('O arquivo está vazio.');
    expect(problemaDoArquivo('image/jpeg', 5 * MB)).toBeNull();
    expect(problemaDoArquivo('image/jpeg', 5 * MB + 1)).toBe('O arquivo é grande demais: até 5 MB.');
    expect(problemaDoArquivo('video/mp4', 17 * MB)).toBe('O arquivo é grande demais: até 16 MB.');
    expect(problemaDoArquivo('application/pdf', 26 * MB)).toBe('O arquivo é grande demais: até 25 MB.');
  });

  it('diz o tamanho como se lê', () => {
    expect(tamanhoDoArquivo(900)).toBe('1 KB');
    expect(tamanhoDoArquivo(300 * 1024)).toBe('300 KB');
    expect(tamanhoDoArquivo(1.25 * MB)).toBe('1,3 MB');
  });

  it('explica a falha do arquivo, que não se reenvia', () => {
    expect(falhaDoArquivo({ situacao: 'NAO_ENVIADA', motivo: 'SEM_ARQUIVO' })).toBe('O arquivo não chegou ao servidor. Envie de novo.');
    expect(falhaDoArquivo({ situacao: 'NAO_ENVIADA', motivo: 'ARQUIVO_INVALIDO' })).toBe('O arquivo não é do tipo informado e não foi enviado.');
    expect(falhaDoArquivo({ situacao: 'NAO_ENVIADA', motivo: 'META_131047' })).toBeNull();
    expect(falhaDoArquivo({ situacao: 'ENVIADA', motivo: null })).toBeNull();
  });
});
