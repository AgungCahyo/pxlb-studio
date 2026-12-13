import type { StudioLocale } from '../locale'
import type { VideoExportMessageId } from './enSubCatalogs'
export { VIDEO_EXPORT_EN, type VideoExportMessageId } from './enSubCatalogs'

export const VIDEO_EXPORT_CATALOGS: Record<
  Exclude<StudioLocale, 'en'>,
  Record<VideoExportMessageId, string>
> = {
  nl: {
    'export.extra.animFmtWebm': 'WebM (.webm)',
    'export.extra.animFmtMp4': 'MP4 (.mp4)',
    'export.extra.webmNote':
      'WebM-video gecodeerd via MediaRecorder. Speelt direct af in moderne browsers en video-editors.',
    'export.extra.mp4Note':
      'MP4-video gecodeerd via MediaRecorder indien ondersteund door deze browser. Ideaal voor delen en mobiel.',
    'export.extra.videoUnsupportedNote':
      'Deze browser ondersteunt geen {format}-opname via MediaRecorder. Probeer WebM, MOV, APNG of GIF.',
    'export.downloadWebm': 'WebM downloaden',
    'export.downloadMp4': 'MP4 downloaden',
    'export.extra.tlFmtWebm': 'WebM (.webm · 24fps-video)',
    'export.extra.tlFmtMp4': 'MP4 (.mp4 · 24fps-video)',
  },
  fr: {
    'export.extra.animFmtWebm': 'WebM (.webm)',
    'export.extra.animFmtMp4': 'MP4 (.mp4)',
    'export.extra.webmNote':
      'Vidéo WebM encodée via MediaRecorder. Lisible directement dans les navigateurs modernes et éditeurs vidéo.',
    'export.extra.mp4Note':
      'Vidéo MP4 encodée via MediaRecorder si ce navigateur le prend en charge. Idéal pour le partage et mobile.',
    'export.extra.videoUnsupportedNote':
      'Ce navigateur ne prend pas en charge l’enregistrement {format} via MediaRecorder. Essayez WebM, MOV, APNG ou GIF.',
    'export.downloadWebm': 'Télécharger WebM',
    'export.downloadMp4': 'Télécharger MP4',
    'export.extra.tlFmtWebm': 'WebM (.webm · Vidéo 24 ips)',
    'export.extra.tlFmtMp4': 'MP4 (.mp4 · Vidéo 24 ips)',
  },
  de: {
    'export.extra.animFmtWebm': 'WebM (.webm)',
    'export.extra.animFmtMp4': 'MP4 (.mp4)',
    'export.extra.webmNote':
      'WebM-Video über MediaRecorder kodiert. Läuft direkt in modernen Browsern und Video-Editoren.',
    'export.extra.mp4Note':
      'MP4-Video über MediaRecorder kodiert, sofern vom Browser unterstützt. Ideal zum Teilen und für Mobilgeräte.',
    'export.extra.videoUnsupportedNote':
      'Dieser Browser unterstützt keine {format}-Aufnahme über MediaRecorder. Versuchen Sie WebM, MOV, APNG oder GIF.',
    'export.downloadWebm': 'WebM herunterladen',
    'export.downloadMp4': 'MP4 herunterladen',
    'export.extra.tlFmtWebm': 'WebM (.webm · 24fps-Video)',
    'export.extra.tlFmtMp4': 'MP4 (.mp4 · 24fps-Video)',
  },
  id: {
    'export.extra.animFmtWebm': 'WebM (.webm)',
    'export.extra.animFmtMp4': 'MP4 (.mp4)',
    'export.extra.webmNote':
      'Video WebM dikodekan lewat MediaRecorder. Dapat diputar langsung di browser modern dan editor video.',
    'export.extra.mp4Note':
      'Video MP4 dikodekan lewat MediaRecorder bila didukung browser ini. Cocok untuk berbagi dan perangkat seluler.',
    'export.extra.videoUnsupportedNote':
      'Browser ini tidak mendukung perekaman {format} lewat MediaRecorder. Coba WebM, MOV, APNG, atau GIF.',
    'export.downloadWebm': 'Unduh WebM',
    'export.downloadMp4': 'Unduh MP4',
    'export.extra.tlFmtWebm': 'WebM (.webm · Video 24fps)',
    'export.extra.tlFmtMp4': 'MP4 (.mp4 · Video 24fps)',
  },
  it: {
    'export.extra.animFmtWebm': 'WebM (.webm)',
    'export.extra.animFmtMp4': 'MP4 (.mp4)',
    'export.extra.webmNote':
      'Video WebM codificato tramite MediaRecorder. Riproducibile direttamente nei browser moderni e negli editor video.',
    'export.extra.mp4Note':
      'Video MP4 codificato tramite MediaRecorder se supportato da questo browser. Ideale per condivisione e mobile.',
    'export.extra.videoUnsupportedNote':
      'Questo browser non supporta la registrazione {format} tramite MediaRecorder. Prova WebM, MOV, APNG o GIF.',
    'export.downloadWebm': 'Scarica WebM',
    'export.downloadMp4': 'Scarica MP4',
    'export.extra.tlFmtWebm': 'WebM (.webm · Video 24fps)',
    'export.extra.tlFmtMp4': 'MP4 (.mp4 · Video 24fps)',
  },
  ja: {
    'export.extra.animFmtWebm': 'WebM (.webm)',
    'export.extra.animFmtMp4': 'MP4 (.mp4)',
    'export.extra.webmNote':
      'MediaRecorder でエンコードされた WebM 動画です。モダンブラウザや動画編集ソフトで直接再生できます。',
    'export.extra.mp4Note':
      'ブラウザが対応している場合、MediaRecorder で MP4 動画を書き出します。共有やモバイル再生に最適です。',
    'export.extra.videoUnsupportedNote':
      'このブラウザは MediaRecorder での {format} 録画に対応していません。WebM、MOV、APNG、または GIF をお試しください。',
    'export.downloadWebm': 'WebM をダウンロード',
    'export.downloadMp4': 'MP4 をダウンロード',
    'export.extra.tlFmtWebm': 'WebM (.webm · 24fps 動画)',
    'export.extra.tlFmtMp4': 'MP4 (.mp4 · 24fps 動画)',
  },
  ko: {
    'export.extra.animFmtWebm': 'WebM (.webm)',
    'export.extra.animFmtMp4': 'MP4 (.mp4)',
    'export.extra.webmNote':
      'MediaRecorder로 인코딩된 WebM 동영상입니다. 최신 브라우저와 동영상 편집기에서 바로 재생됩니다.',
    'export.extra.mp4Note':
      '브라우저가 지원하는 경우 MediaRecorder로 MP4 동영상을 인코딩합니다. 공유 및 모바일 재생에 적합합니다.',
    'export.extra.videoUnsupportedNote':
      '이 브라우저는 MediaRecorder를 통한 {format} 녹화를 지원하지 않습니다. WebM, MOV, APNG 또는 GIF를 사용해 보세요.',
    'export.downloadWebm': 'WebM 다운로드',
    'export.downloadMp4': 'MP4 다운로드',
    'export.extra.tlFmtWebm': 'WebM (.webm · 24fps 동영상)',
    'export.extra.tlFmtMp4': 'MP4 (.mp4 · 24fps 동영상)',
  },
  pl: {
    'export.extra.animFmtWebm': 'WebM (.webm)',
    'export.extra.animFmtMp4': 'MP4 (.mp4)',
    'export.extra.webmNote':
      'Wideo WebM zakodowane przez MediaRecorder. Odtwarza się bezpośrednio w nowoczesnych przeglądarkach i edytorach wideo.',
    'export.extra.mp4Note':
      'Wideo MP4 zakodowane przez MediaRecorder, jeśli przeglądarka je obsługuje. Najlepsze do udostępniania i na urządzenia mobilne.',
    'export.extra.videoUnsupportedNote':
      'Ta przeglądarka nie obsługuje nagrywania {format} przez MediaRecorder. Wypróbuj WebM, MOV, APNG lub GIF.',
    'export.downloadWebm': 'Pobierz WebM',
    'export.downloadMp4': 'Pobierz MP4',
    'export.extra.tlFmtWebm': 'WebM (.webm · Wideo 24 kl./s)',
    'export.extra.tlFmtMp4': 'MP4 (.mp4 · Wideo 24 kl./s)',
  },
  pt: {
    'export.extra.animFmtWebm': 'WebM (.webm)',
    'export.extra.animFmtMp4': 'MP4 (.mp4)',
    'export.extra.webmNote':
      'Vídeo WebM codificado via MediaRecorder. Reproduz diretamente em navegadores modernos e editores de vídeo.',
    'export.extra.mp4Note':
      'Vídeo MP4 codificado via MediaRecorder quando suportado pelo navegador. Ideal para compartilhar e dispositivos móveis.',
    'export.extra.videoUnsupportedNote':
      'Este navegador não oferece suporte à gravação {format} via MediaRecorder. Tente WebM, MOV, APNG ou GIF.',
    'export.downloadWebm': 'Baixar WebM',
    'export.downloadMp4': 'Baixar MP4',
    'export.extra.tlFmtWebm': 'WebM (.webm · Vídeo 24fps)',
    'export.extra.tlFmtMp4': 'MP4 (.mp4 · Vídeo 24fps)',
  },
  'zh-Hans': {
    'export.extra.animFmtWebm': 'WebM (.webm)',
    'export.extra.animFmtMp4': 'MP4 (.mp4)',
    'export.extra.webmNote':
      '通过 MediaRecorder 编码的 WebM 视频，可在现代浏览器和视频编辑器中直接播放。',
    'export.extra.mp4Note':
      '在浏览器支持时通过 MediaRecorder 编码 MP4 视频，适合分享和移动端播放。',
    'export.extra.videoUnsupportedNote':
      '当前浏览器不支持通过 MediaRecorder 录制 {format}。请尝试 WebM、MOV、APNG 或 GIF。',
    'export.downloadWebm': '下载 WebM',
    'export.downloadMp4': '下载 MP4',
    'export.extra.tlFmtWebm': 'WebM (.webm · 24fps 视频)',
    'export.extra.tlFmtMp4': 'MP4 (.mp4 · 24fps 视频)',
  },
  es: {
    'export.extra.animFmtWebm': 'WebM (.webm)',
    'export.extra.animFmtMp4': 'MP4 (.mp4)',
    'export.extra.webmNote':
      'Vídeo WebM codificado mediante MediaRecorder. Se reproduce directamente en navegadores modernos y editores de vídeo.',
    'export.extra.mp4Note':
      'Vídeo MP4 codificado mediante MediaRecorder cuando el navegador lo admite. Ideal para compartir y móviles.',
    'export.extra.videoUnsupportedNote':
      'Este navegador no admite la grabación {format} mediante MediaRecorder. Prueba WebM, MOV, APNG o GIF.',
    'export.downloadWebm': 'Descargar WebM',
    'export.downloadMp4': 'Descargar MP4',
    'export.extra.tlFmtWebm': 'WebM (.webm · Vídeo 24fps)',
    'export.extra.tlFmtMp4': 'MP4 (.mp4 · Vídeo 24fps)',
  },
  th: {
    'export.extra.animFmtWebm': 'WebM (.webm)',
    'export.extra.animFmtMp4': 'MP4 (.mp4)',
    'export.extra.webmNote':
      'วิดีโอ WebM ที่เข้ารหัสผ่าน MediaRecorder เล่นได้โดยตรงในเบราว์เซอร์สมัยใหม่และโปรแกรมตัดต่อวิดีโอ',
    'export.extra.mp4Note':
      'วิดีโอ MP4 ที่เข้ารหัสผ่าน MediaRecorder เมื่อเบราว์เซอร์รองรับ เหมาะสำหรับการแชร์และมือถือ',
    'export.extra.videoUnsupportedNote':
      'เบราว์เซอร์นี้ไม่รองรับการบันทึก {format} ผ่าน MediaRecorder กรุณาลอง WebM, MOV, APNG หรือ GIF',
    'export.downloadWebm': 'ดาวน์โหลด WebM',
    'export.downloadMp4': 'ดาวน์โหลด MP4',
    'export.extra.tlFmtWebm': 'WebM (.webm · วิดีโอ 24fps)',
    'export.extra.tlFmtMp4': 'MP4 (.mp4 · วิดีโอ 24fps)',
  },
  'zh-Hant': {
    'export.extra.animFmtWebm': 'WebM (.webm)',
    'export.extra.animFmtMp4': 'MP4 (.mp4)',
    'export.extra.webmNote':
      '透過 MediaRecorder 編碼的 WebM 影片，可在現代瀏覽器與影片剪輯軟體中直接播放。',
    'export.extra.mp4Note':
      '當瀏覽器支援時透過 MediaRecorder 編碼 MP4 影片，適合分享與行動裝置播放。',
    'export.extra.videoUnsupportedNote':
      '此瀏覽器不支援透過 MediaRecorder 錄製 {format}。請改用 WebM、MOV、APNG 或 GIF。',
    'export.downloadWebm': '下載 WebM',
    'export.downloadMp4': '下載 MP4',
    'export.extra.tlFmtWebm': 'WebM (.webm · 24fps 影片)',
    'export.extra.tlFmtMp4': 'MP4 (.mp4 · 24fps 影片)',
  },
}
