# Módulo local do app (Expo Modules API), iOS: corta um trecho de vídeo. Ver CortarVideoModule.swift.
Pod::Spec.new do |s|
  s.name           = 'CortarVideo'
  s.version        = '1.0.0'
  s.summary        = 'Corta um trecho de vídeo (AVFoundation)'
  s.description    = 'Recorta [início, fim] de um vídeo local e grava o resultado no cache do app.'
  s.license        = { :type => 'Proprietary' }
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '16.4'
  }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
