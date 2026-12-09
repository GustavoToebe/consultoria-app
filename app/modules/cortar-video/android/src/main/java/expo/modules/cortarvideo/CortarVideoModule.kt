package expo.modules.cortarvideo

import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.UUID

/**
 * Corta [inicioMs, fimMs] de um vídeo local com o media3 Transformer e grava o resultado em `cacheDir/cortar-video`.
 *
 * Por que o corte é nosso (e não o `allowsEditing` do seletor): o app só aceita vídeo de até 25 MB e 30 s e precisa do mesmo
 * comportamento nas duas plataformas. Nenhuma permissão nova: lê só o arquivo que o seletor já entregou e grava no cache
 * do app (fora do backup).
 *
 * Transmux × reencode (função `precisaReencodar`): se o trecho estimado cabe em ~20 MB, só recorta, sem pedir encoder nem
 * efeitos (o Transformer faz transmux quando o ponto de corte permite). Se passar, reencoda em H.264, altura máxima de 720
 * e vídeo a 4 Mbps (30 s ficam em ~15 MB, abaixo dos 25 MB do app).
 */
@OptIn(UnstableApi::class)
class CortarVideoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CortarVideo")

    // Roda fora da thread principal (leitura dos metadados); o Transformer é disparado na principal, onde precisa de Looper.
    AsyncFunction("cortar") { uri: String, inicioMs: Double, fimMs: Double, promise: Promise ->
      cortar(uri, inicioMs, fimMs, promise)
    }

    AsyncFunction("apagar") { uri: String ->
      apagar(uri)
    }
  }

  private val contexto: Context?
    get() = appContext.reactContext?.applicationContext

  private fun pastaDeSaida(base: Context) = File(base.cacheDir, PASTA)

  private fun falhar(promise: Promise, mensagem: String, causa: Throwable? = null) {
    promise.reject("CORTE_FALHOU", mensagem, causa)
  }

  private fun cortar(uri: String, inicioDouble: Double, fimDouble: Double, promise: Promise) {
    val base = contexto
    if (base == null) {
      falhar(promise, "O app não está pronto para cortar o vídeo. Tente de novo.")
      return
    }
    if (!inicioDouble.isFinite() || !fimDouble.isFinite()) {
      falhar(promise, "O trecho escolhido é inválido.")
      return
    }
    val inicio = inicioDouble.toLong()
    val fim = fimDouble.toLong()
    if (inicio < 0 || fim <= inicio) {
      falhar(promise, "O trecho escolhido é inválido.")
      return
    }
    if (fim - inicio > MAX_TRECHO_MS) {
      falhar(promise, "O trecho do vídeo passa de 30 segundos.")
      return
    }
    val origem = arquivoDe(uri)
    if (origem == null || !origem.isFile) {
      falhar(promise, "Não foi possível abrir o vídeo escolhido.")
      return
    }

    try {
      val pasta = pastaDeSaida(base)
      pasta.mkdirs()
      limparAntigos(pasta)
      val saida = File(pasta, "${UUID.randomUUID()}.mp4")
      val info = lerInfo(origem)
      if (info.duracaoMs != null && inicio >= info.duracaoMs) {
        falhar(promise, "O início do trecho está depois do fim do vídeo.")
        return
      }
      val fimReal = if (info.duracaoMs != null) minOf(fim, info.duracaoMs) else fim
      val reencodar = precisaReencodar(origem, info, inicio, fimReal)

      Handler(Looper.getMainLooper()).post {
        iniciar(base, origem, saida, inicio, fimReal, reencodar, info.alturaExibida, promise)
      }
    } catch (e: Exception) {
      falhar(promise, "Não foi possível preparar o corte do vídeo.", e)
    }
  }

  /** Sempre na thread principal (o Transformer exige Looper); a Promise é resolvida nos callbacks dele. */
  private fun iniciar(
    base: Context,
    origem: File,
    saida: File,
    inicio: Long,
    fim: Long,
    reencodar: Boolean,
    alturaOrigem: Int?,
    promise: Promise,
  ) {
    try {
      val recorte = MediaItem.ClippingConfiguration.Builder()
        .setStartPositionMs(inicio)
        .setEndPositionMs(fim)
        .build()
      val item = MediaItem.Builder()
        .setUri(Uri.fromFile(origem))
        .setClippingConfiguration(recorte)
        .build()
      val editado = EditedMediaItem.Builder(item)
      // Só reduz, nunca amplia: com altura desconhecida ou já ≤ 720 não mexe na resolução.
      if (reencodar && alturaOrigem != null && alturaOrigem > ALTURA_MAXIMA) {
        editado.setEffects(Effects(emptyList(), listOf(Presentation.createForHeight(ALTURA_MAXIMA))))
      }

      val construtor = Transformer.Builder(base)
      if (reencodar) {
        val encoder = DefaultEncoderFactory.Builder(base)
          .setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(BITRATE_VIDEO).build())
          .build()
        construtor.setVideoMimeType(MimeTypes.VIDEO_H264).setEncoderFactory(encoder)
      }
      construtor.addListener(object : Transformer.Listener {
        override fun onCompleted(composition: Composition, exportResult: ExportResult) {
          val duracao = if (exportResult.durationMs != C.TIME_UNSET && exportResult.durationMs > 0) {
            exportResult.durationMs
          } else {
            fim - inicio
          }
          promise.resolve(
            mapOf(
              "uri" to Uri.fromFile(saida).toString(),
              "duracaoMs" to duracao,
              "tamanho" to saida.length(),
            ),
          )
        }

        override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
          saida.delete()
          falhar(promise, "Não foi possível cortar o vídeo. Tente outro vídeo.", exportException)
        }
      })
      construtor.build().start(editado.build(), saida.absolutePath)
    } catch (e: Exception) {
      saida.delete()
      falhar(promise, "Não foi possível cortar o vídeo.", e)
    }
  }

  private class InfoDoVideo(val duracaoMs: Long?, val alturaExibida: Int?)

  /** Duração e altura como o vídeo aparece (troca largura e altura quando a rotação é 90 ou 270). Falha vira "desconhecido". */
  private fun lerInfo(origem: File): InfoDoVideo {
    val leitor = MediaMetadataRetriever()
    return try {
      leitor.setDataSource(origem.absolutePath)
      fun numero(chave: Int) = leitor.extractMetadata(chave)?.toLongOrNull()
      val rotacao = numero(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION) ?: 0L
      val altura = numero(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
      val largura = numero(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)
      val exibida = if (rotacao == 90L || rotacao == 270L) largura else altura
      InfoDoVideo(numero(MediaMetadataRetriever.METADATA_KEY_DURATION)?.takeIf { it > 0 }, exibida?.toInt())
    } catch (e: Exception) {
      InfoDoVideo(null, null)
    } finally {
      leitor.release()
    }
  }

  /** Estimativa = tamanho da origem × (trecho ÷ duração total). Sem duração conhecida, reencoda (garante o tamanho). */
  private fun precisaReencodar(origem: File, info: InfoDoVideo, inicio: Long, fim: Long): Boolean {
    val total = info.duracaoMs ?: return true
    val estimado = origem.length().toDouble() * (fim - inicio).toDouble() / total.toDouble()
    return estimado > LIMITE_ESTIMADO_BYTES
  }

  /** Aceita `file://...` ou caminho absoluto; qualquer outro esquema (content://, http) é recusado. */
  private fun arquivoDe(uri: String): File? {
    val caminho = when {
      uri.startsWith("file://") -> Uri.parse(uri).path
      uri.startsWith("/") -> uri
      else -> null
    }
    return caminho?.let { File(it) }
  }

  private fun limparAntigos(pasta: File) {
    val limite = System.currentTimeMillis() - IDADE_MAXIMA_MS
    pasta.listFiles()?.forEach { if (it.isFile && it.lastModified() < limite) it.delete() }
  }

  /** Só apaga arquivo que esteja direto em `cacheDir/cortar-video` (caminho canônico, contra `..` e atalhos). */
  private fun apagar(uri: String): Boolean {
    return try {
      val base = contexto ?: return false
      val alvo = arquivoDe(uri)?.canonicalFile ?: return false
      alvo.parentFile == pastaDeSaida(base).canonicalFile && alvo.isFile && alvo.delete()
    } catch (e: Exception) {
      false
    }
  }

  private companion object {
    const val PASTA = "cortar-video"
    const val MAX_TRECHO_MS = 31_000L
    const val LIMITE_ESTIMADO_BYTES = 20L * 1024 * 1024
    const val IDADE_MAXIMA_MS = 24L * 60 * 60 * 1000
    const val ALTURA_MAXIMA = 720
    const val BITRATE_VIDEO = 4_000_000
  }
}
