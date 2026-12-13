import type { StudioLocale } from '../locale'

export const LINK_CEL_EN = {
  'celLinkConfirm.aria': 'Link cel confirmation',
  'celLinkConfirm.title': 'Link Cel?',
  'celLinkConfirm.body':
    'Replacing {layer} ({frame}) with a link to {sourceFrame} will discard its current pixels. You can undo this later.',
  'celLinkConfirm.confirm': 'Link & Replace',
  'celLinkConfirm.cancel': 'Cancel',
} as const

export type LinkCelMessageId = keyof typeof LINK_CEL_EN

export const LINK_CEL_CATALOGS: Record<
  Exclude<StudioLocale, 'en'>,
  Record<LinkCelMessageId, string>
> = {
  nl: {
    'celLinkConfirm.aria': 'Bevestiging cel koppelen',
    'celLinkConfirm.title': 'Cel koppelen?',
    'celLinkConfirm.body':
      'Het vervangen van {layer} ({frame}) door een koppeling naar {sourceFrame} verwijdert de huidige pixels. Je kunt dit later ongedaan maken.',
    'celLinkConfirm.confirm': 'Koppelen & vervangen',
    'celLinkConfirm.cancel': 'Annuleren',
  },
  fr: {
    'celLinkConfirm.aria': 'Confirmation de liaison de cellule',
    'celLinkConfirm.title': 'Lier la cellule ?',
    'celLinkConfirm.body':
      'Remplacer {layer} ({frame}) par un lien vers {sourceFrame} supprimera ses pixels actuels. Vous pourrez annuler cette action.',
    'celLinkConfirm.confirm': 'Lier et remplacer',
    'celLinkConfirm.cancel': 'Annuler',
  },
  de: {
    'celLinkConfirm.aria': 'Cel-Verknüpfung bestätigen',
    'celLinkConfirm.title': 'Cel verknüpfen?',
    'celLinkConfirm.body':
      'Das Ersetzen von {layer} ({frame}) durch eine Verknüpfung zu {sourceFrame} verwirft die aktuellen Pixel. Dies kann rückgängig gemacht werden.',
    'celLinkConfirm.confirm': 'Verknüpfen & ersetzen',
    'celLinkConfirm.cancel': 'Abbrechen',
  },
  id: {
    'celLinkConfirm.aria': 'Konfirmasi tautan cel',
    'celLinkConfirm.title': 'Tautkan Cel?',
    'celLinkConfirm.body':
      'Mengganti {layer} ({frame}) dengan tautan ke {sourceFrame} akan menimpa piksel yang ada saat ini. Tindakan ini dapat dibatalkan dengan Undo.',
    'celLinkConfirm.confirm': 'Tautkan & Ganti',
    'celLinkConfirm.cancel': 'Batal',
  },
  it: {
    'celLinkConfirm.aria': 'Conferma collegamento cel',
    'celLinkConfirm.title': 'Collegare la cel?',
    'celLinkConfirm.body':
      'Sostituire {layer} ({frame}) con un collegamento a {sourceFrame} eliminerà i pixel attuali. Potrai annullare in seguito.',
    'celLinkConfirm.confirm': 'Collega e sostituisci',
    'celLinkConfirm.cancel': 'Annulla',
  },
  ja: {
    'celLinkConfirm.aria': 'セルのリンク確認',
    'celLinkConfirm.title': 'セルをリンクしますか？',
    'celLinkConfirm.body':
      '{layer}（{frame}）を {sourceFrame} へのリンクに置き換えると、現在のピクセルは破棄されます。後で元に戻すことができます。',
    'celLinkConfirm.confirm': 'リンクして置換',
    'celLinkConfirm.cancel': 'キャンセル',
  },
  ko: {
    'celLinkConfirm.aria': '셀 연결 확인',
    'celLinkConfirm.title': '셀을 연결할까요?',
    'celLinkConfirm.body':
      '{layer}({frame})을(를) {sourceFrame}에 대한 링크로 바꾸면 현재 픽셀이 덮어씌워집니다. 나중에 실행 취소할 수 있습니다.',
    'celLinkConfirm.confirm': '연결 및 바꾸기',
    'celLinkConfirm.cancel': '취소',
  },
  pl: {
    'celLinkConfirm.aria': 'Potwierdzenie połączenia klatki',
    'celLinkConfirm.title': 'Połączyć klatkę?',
    'celLinkConfirm.body':
      'Zastąpienie {layer} ({frame}) łączem do {sourceFrame} spowoduje utratę bieżących pikseli. Możesz to później cofnąć.',
    'celLinkConfirm.confirm': 'Połącz i zastąp',
    'celLinkConfirm.cancel': 'Anuluj',
  },
  pt: {
    'celLinkConfirm.aria': 'Confirmação de vínculo de cel',
    'celLinkConfirm.title': 'Vincular cel?',
    'celLinkConfirm.body':
      'Substituir {layer} ({frame}) por um vínculo para {sourceFrame} descartará os pixels atuais. Você poderá desfazer depois.',
    'celLinkConfirm.confirm': 'Vincular e substituir',
    'celLinkConfirm.cancel': 'Cancelar',
  },
  'zh-Hans': {
    'celLinkConfirm.aria': '链接单元格确认',
    'celLinkConfirm.title': '链接单元格？',
    'celLinkConfirm.body':
      '将 {layer}（{frame}）替换为指向 {sourceFrame} 的链接会丢弃当前像素。之后可以撤销此操作。',
    'celLinkConfirm.confirm': '链接并替换',
    'celLinkConfirm.cancel': '取消',
  },
  es: {
    'celLinkConfirm.aria': 'Confirmación de vínculo de celda',
    'celLinkConfirm.title': '¿Vincular celda?',
    'celLinkConfirm.body':
      'Reemplazar {layer} ({frame}) con un vínculo a {sourceFrame} descartará sus píxeles actuales. Puedes deshacerlo después.',
    'celLinkConfirm.confirm': 'Vincular y reemplazar',
    'celLinkConfirm.cancel': 'Cancelar',
  },
  th: {
    'celLinkConfirm.aria': 'ยืนยันการเชื่อมโยงเซล',
    'celLinkConfirm.title': 'เชื่อมโยงเซลหรือไม่?',
    'celLinkConfirm.body':
      'การแทนที่ {layer} ({frame}) ด้วยการเชื่อมโยงไปยัง {sourceFrame} จะลบพิกเซลปัจจุบันออก คุณสามารถเลิกทำภายหลังได้',
    'celLinkConfirm.confirm': 'เชื่อมโยงและแทนที่',
    'celLinkConfirm.cancel': 'ยกเลิก',
  },
  'zh-Hant': {
    'celLinkConfirm.aria': '連結賽璐珞確認',
    'celLinkConfirm.title': '連結賽璐珞？',
    'celLinkConfirm.body':
      '將 {layer}（{frame}）替換為指向 {sourceFrame} 的連結會捨棄目前像素。之後可以復原此操作。',
    'celLinkConfirm.confirm': '連結並取代',
    'celLinkConfirm.cancel': '取消',
  },
}
