import AVFoundation
import ExpoModulesCore
import Foundation

/**
 * Corta [inicioMs, fimMs] de um vídeo local com o AVFoundation e grava o resultado em `Caches/cortar-video`.
 *
 * Por que o corte é nosso (e não o `allowsEditing` do seletor): o app só aceita vídeo de até 25 MB e 30 s e precisa do
 * mesmo comportamento nas duas plataformas. Nenhuma permissão nova: lê só o arquivo que o seletor já entregou e grava no
 * cache do app (o iOS não o inclui no backup).
 *
 * Qualidade: `AVAssetExportPresetMediumQuality` (o seletor do app já usa qualidade baixa no iOS; não subir o preset).
 * API clássica `exportAsynchronously` com checagem de `status`, que vale do iOS 16.4 em diante.
 */
public final class CortarVideoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CortarVideo")

    AsyncFunction("cortar") { (uri: String, inicioMs: Double, fimMs: Double, promise: Promise) in
      cortarVideo(uri: uri, inicioMs: inicioMs, fimMs: fimMs, promise: promise)
    }

    AsyncFunction("apagar") { (uri: String) -> Bool in
      return apagarVideo(uri)
    }
  }
}

private let maxTrechoMs = 31_000.0
private let idadeMaximaSegundos: TimeInterval = 24 * 60 * 60

private func pastaDeSaida() -> URL {
  let cache = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
  return cache.appendingPathComponent("cortar-video", isDirectory: true)
}

/** Aceita `file://...` ou caminho absoluto; qualquer outro esquema é recusado. */
private func urlDoArquivo(_ caminho: String) -> URL? {
  if caminho.hasPrefix("file://") {
    if let url = URL(string: caminho), url.isFileURL {
      return url
    }
    let semEsquema = String(caminho.dropFirst("file://".count))
    return URL(fileURLWithPath: semEsquema.removingPercentEncoding ?? semEsquema)
  }
  if caminho.hasPrefix("/") {
    return URL(fileURLWithPath: caminho)
  }
  return nil
}

/** Apaga o que tem mais de 24 h na pasta de saída. */
private func limparAntigos(_ pasta: URL) {
  let limite = Date().addingTimeInterval(-idadeMaximaSegundos)
  let itens = (try? FileManager.default.contentsOfDirectory(
    at: pasta, includingPropertiesForKeys: [.contentModificationDateKey])) ?? []
  for item in itens {
    let data = (try? item.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate
    if let data = data, data < limite {
      try? FileManager.default.removeItem(at: item)
    }
  }
}

private func falhar(_ promise: Promise, _ mensagem: String) {
  promise.reject("CORTE_FALHOU", mensagem)
}

private func cortarVideo(uri: String, inicioMs: Double, fimMs: Double, promise: Promise) {
  guard inicioMs.isFinite, fimMs.isFinite, inicioMs >= 0, fimMs > inicioMs else {
    falhar(promise, "O trecho escolhido é inválido.")
    return
  }
  guard fimMs - inicioMs <= maxTrechoMs else {
    falhar(promise, "O trecho do vídeo passa de 30 segundos.")
    return
  }
  guard let origem = urlDoArquivo(uri), FileManager.default.fileExists(atPath: origem.path) else {
    falhar(promise, "Não foi possível abrir o vídeo escolhido.")
    return
  }

  Task {
    do {
      let asset = AVURLAsset(url: origem)
      let duracao = try await asset.load(.duration)
      let totalMs = CMTimeGetSeconds(duracao) * 1000
      guard totalMs.isFinite, totalMs > 0 else {
        falhar(promise, "Não foi possível ler a duração do vídeo.")
        return
      }
      guard inicioMs < totalMs else {
        falhar(promise, "O início do trecho está depois do fim do vídeo.")
        return
      }
      let fimReal = min(fimMs, totalMs)

      guard let sessao = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetMediumQuality) else {
        falhar(promise, "Este vídeo não pode ser cortado neste aparelho.")
        return
      }
      // Prefere .mp4; se a origem não aceitar, usa o primeiro formato aceito.
      let tipo: AVFileType = sessao.supportedFileTypes.contains(.mp4) ? .mp4 : (sessao.supportedFileTypes.first ?? .mov)
      let extensao = tipo == .mp4 ? "mp4" : "mov"

      let pasta = pastaDeSaida()
      try FileManager.default.createDirectory(at: pasta, withIntermediateDirectories: true)
      limparAntigos(pasta)
      let saida = pasta.appendingPathComponent("\(UUID().uuidString).\(extensao)")

      sessao.outputURL = saida
      sessao.outputFileType = tipo
      sessao.shouldOptimizeForNetworkUse = true
      sessao.timeRange = CMTimeRange(
        start: CMTime(value: CMTimeValue(inicioMs), timescale: 1000),
        duration: CMTime(value: CMTimeValue(fimReal - inicioMs), timescale: 1000))

      sessao.exportAsynchronously {
        guard sessao.status == .completed else {
          try? FileManager.default.removeItem(at: saida)
          falhar(promise, "Não foi possível cortar o vídeo. Tente outro vídeo.")
          return
        }
        let atributos = try? FileManager.default.attributesOfItem(atPath: saida.path)
        let tamanho = (atributos?[.size] as? NSNumber)?.intValue ?? 0
        promise.resolve([
          "uri": saida.absoluteString,
          "duracaoMs": Int(fimReal - inicioMs),
          "tamanho": tamanho,
        ] as [String: Any])
      }
    } catch {
      falhar(promise, "Não foi possível cortar o vídeo.")
    }
  }
}

/** Só apaga arquivo que esteja direto em `Caches/cortar-video` (caminho resolvido, contra `..` e atalhos). */
private func apagarVideo(_ uri: String) -> Bool {
  guard let url = urlDoArquivo(uri) else {
    return false
  }
  let alvo = url.resolvingSymlinksInPath()
  let pasta = pastaDeSaida().resolvingSymlinksInPath()
  guard alvo.deletingLastPathComponent().path == pasta.path else {
    return false
  }
  return (try? FileManager.default.removeItem(at: alvo)) != nil
}
