/**
 * Os bytes de um `Blob`. No celular o `fetch().blob()` do Expo devolve o `Blob` do React Native, que não tem `arrayBuffer()`:
 * lê pelo `FileReader`.
 */
export function bytesDoBlob(blob: Pick<Blob, 'arrayBuffer'>): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  return new Promise((resolver, falhar) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(leitor.result as ArrayBuffer);
    leitor.onerror = () => falhar(leitor.error ?? new Error('Não foi possível ler o arquivo.'));
    leitor.readAsArrayBuffer(blob as Blob);
  });
}
