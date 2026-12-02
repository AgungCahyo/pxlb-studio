import { translate, type MessageId, type StudioLocale } from '../../locale'
import type { LegalRouteId } from '../../routing'

export const LEGAL_EFFECTIVE_DATE = 'December 1, 2026'
export const LEGAL_REVISION_DATE = 'December 1, 2026'

export interface LegalSection {
  readonly heading: string
  readonly paragraphs: readonly string[]
  readonly bullets?: readonly string[]
}

export interface LegalDocumentContent {
  readonly title: string
  readonly subtitle: string
  readonly effectiveLabel: string
  readonly sections: readonly LegalSection[]
}

export function formatProjectTimestamp(
  isoString: string,
  locale: StudioLocale,
  t: (id: MessageId, vars?: Record<string, string | number>) => string,
): string {
  const ts = Date.parse(isoString)
  if (!Number.isFinite(ts)) return isoString
  const diffMs = Date.now() - ts
  if (diffMs >= 0 && diffMs < 60_000) {
    return t('dashboard.time.justNow')
  }
  const diffMins = Math.floor(diffMs / 60_000)
  if (diffMins >= 1 && diffMins < 60) {
    return t('dashboard.time.minsAgo', { count: diffMins })
  }
  const diffHours = Math.floor(diffMins / 60)
  if (diffHours >= 1 && diffHours < 24) {
    return t('dashboard.time.hoursAgo', { count: diffHours })
  }
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays >= 1 && diffDays < 7) {
    return t('dashboard.time.daysAgo', { count: diffDays })
  }
  try {
    return new Intl.DateTimeFormat(locale === 'zh-Hans' ? 'zh-CN' : locale === 'zh-Hant' ? 'zh-TW' : locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(ts))
  } catch {
    return new Date(ts).toISOString().slice(0, 10)
  }
}

type LocaleLegalPack = Record<LegalRouteId, LegalDocumentContent>

const EN_LEGAL: LocaleLegalPack = {
  about: {
    title: 'About PXLB Studio',
    subtitle: 'Browser-first pixel art & animation workspace connected to the PXLB creative ecosystem.',
    effectiveLabel: `Effective ${LEGAL_EFFECTIVE_DATE} · Last Revised ${LEGAL_REVISION_DATE}`,
    sections: [
      {
        heading: 'What PXLB Studio Is',
        paragraphs: [
          'PXLB Studio (studio.pxlb.fun) is the companion pixel art, tilemap, and sprite animation editor for PXLB (pxlb.fun). You can sketch sprites, organize folders, configure indexed or RGBA canvases, animate frame-by-frame timelines, and export production formats directly inside your browser.',
        ],
      },
      {
        heading: 'Storage & Community Integration',
        paragraphs: [
          'Every project stays on your device in IndexedDB by default, with optional user-initiated Google Drive sync (drive.file scope) and direct cover-image publishing when you sign in with your PXLB account.',
        ],
        bullets: [
          'Zero forced cloud lock-in: create and export locally with or without an account.',
          'Export PNGs, animated GIFs, sprite sheets, .px / .pxlb.json native files, Aseprite (.ase/.aseprite), PSD, and .pxtl timelapse streams.',
          'Touch, stylus, mouse, and customizable keyboard shortcut workflows built for desktop and mobile browsers.',
        ],
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'Accurate disclosure of how studio.pxlb.fun handles local artwork, optional Google Drive sync, and PXLB Community authentication.',
    effectiveLabel: `Effective ${LEGAL_EFFECTIVE_DATE} · Last Revised ${LEGAL_REVISION_DATE}`,
    sections: [
      {
        heading: '1. Data Stored Locally on Your Device',
        paragraphs: [
          'By default, PXLB Studio stores artwork documents, project thumbnails, folders, trash items, auto-backups, crash recovery snapshots, and recorded timelapse frames in your browser’s IndexedDB database (pxlb-studio-db). Workspace preferences, onboarding completion, custom brushes, palettes, and shortcuts are stored in browser localStorage.',
        ],
      },
      {
        heading: '2. PXLB Community Authentication (pxlb.fun)',
        paragraphs: [
          'Signing in with PXLB redirects you to pxlb.fun and returns a single-use nonce in the URL fragment (#pxlb_nonce=...). Studio immediately strips the fragment from browser history and exchanges the nonce with pxlb.fun to store your session token and public profile metadata (user ID, username, display name, avatar URL) inside sessionStorage for the active browser session.',
        ],
      },
      {
        heading: '3. Optional Google Drive Synchronization',
        paragraphs: [
          'Google Drive sync is strictly opt-in and never triggered automatically on page load. When you connect Google Drive, PXLB Studio requests the Google Drive drive.file scope so it can read and write PXLB project files in your Drive. Your Google OAuth access token is held strictly in volatile in-memory JavaScript state and is cleared on page reload or sign-out — never persisted to localStorage, sessionStorage, or project files.',
        ],
      },
      {
        heading: '4. Publishing & External Requests',
        paragraphs: [
          'When you publish to PXLB Community, only the flattened PNG cover image, title, caption, project ID, and session epoch are uploaded to pxlb.fun. Editable layers, cels, frames, and palettes remain private on your device or Drive. Fetching a Lospec palette sends a read request to lospec.com only when you explicitly invoke a Lospec slug.',
        ],
      },
      {
        heading: '5. Your Controls & Deletion Rights',
        paragraphs: [
          'You can delete individual artworks, empty Trash, clear timelapse recordings, sign out of PXLB, revoke Google Drive access, or request Community account deletion at any time. See the Data Deletion page for exact steps.',
        ],
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    subtitle: 'Terms governing use of PXLB Studio at studio.pxlb.fun.',
    effectiveLabel: `Effective ${LEGAL_EFFECTIVE_DATE} · Last Revised ${LEGAL_REVISION_DATE}`,
    sections: [
      {
        heading: '1. Acceptance & Acceptable Use',
        paragraphs: [
          'By using PXLB Studio, you agree to comply with applicable laws, refrain from disrupting studio.pxlb.fun or pxlb.fun services, and respect third-party intellectual property when exporting or publishing content.',
        ],
      },
      {
        heading: '2. Intellectual Property & Published Covers',
        paragraphs: [
          'You retain full ownership of the artwork and project files you create in PXLB Studio. Publishing a flattened PNG cover to pxlb.fun grants PXLB permission to host and display that published post in accordance with pxlb.fun community rules.',
        ],
      },
      {
        heading: '3. Local Persistence Notice',
        paragraphs: [
          'Browser storage (IndexedDB and localStorage) can be evicted by clearing site data or under device storage pressure. Maintain periodic file exports (.px / .pxlb.json) or opt-in Google Drive backups for critical work.',
        ],
      },
      {
        heading: '4. Disclaimer of Warranties',
        paragraphs: [
          'PXLB Studio is provided on an "as-is" and "as-available" basis without implied warranties of uninterrupted uptime or fitness for a particular purpose.',
        ],
      },
    ],
  },
  cookies: {
    title: 'Cookie & Browser Storage Policy',
    subtitle: 'How studio.pxlb.fun uses browser storage instead of third-party ad cookies.',
    effectiveLabel: `Effective ${LEGAL_EFFECTIVE_DATE} · Last Revised ${LEGAL_REVISION_DATE}`,
    sections: [
      {
        heading: 'Essential Browser Storage Used by Studio',
        paragraphs: [
          'PXLB Studio does not deploy third-party advertising trackers. To save your pixel art and workspace configuration locally, Studio relies on:',
        ],
        bullets: [
          'IndexedDB (pxlb-studio-db): saved projects, folders, trash, auto-backup versions, crash-recovery snapshots, and timelapse frames.',
          'localStorage: workspace settings, UI theme/language, onboarding completion status, custom brushes/objects/themes, and storage mode preference.',
          'sessionStorage: PXLB Community session credentials (when signed in) and temporary active project draft recovery across page reloads.',
          'In-Memory JavaScript State: Google Drive OAuth access tokens (never stored on disk or web storage).',
        ],
      },
    ],
  },
  'community-guidelines': {
    title: 'Community Guidelines',
    subtitle: 'Expectations when publishing pixel art from Studio to pxlb.fun.',
    effectiveLabel: `Effective ${LEGAL_EFFECTIVE_DATE} · Last Revised ${LEGAL_REVISION_DATE}`,
    sections: [
      {
        heading: 'Respect Creators and the Commons',
        paragraphs: [
          'Artwork published from PXLB Studio appears on the public PXLB Community platform (pxlb.fun). All publishers must follow these baseline rules:',
        ],
        bullets: [
          'Share original pixel art or works you have explicit permission and attribution to publish.',
          'Do not publish hate speech, harassment, illegal material, sexually explicit content, malware links, or automated spam.',
          'Provide honest titles and captions without impersonating other artists.',
        ],
      },
    ],
  },
  copyright: {
    title: 'Copyright & Intellectual Property Policy',
    subtitle: 'Creator rights and copyright takedown reporting for PXLB.',
    effectiveLabel: `Effective ${LEGAL_EFFECTIVE_DATE} · Last Revised ${LEGAL_REVISION_DATE}`,
    sections: [
      {
        heading: 'Respecting Intellectual Property',
        paragraphs: [
          'PXLB Studio users create and own their original works locally. If you believe a public post on pxlb.fun infringes your copyright, please submit a takedown notice via our Contact page identifying the specific post URL, the copyrighted work, and your contact information.',
        ],
      },
    ],
  },
  'data-deletion': {
    title: 'Account & Data Deletion',
    subtitle: 'Clear instructions to delete local artwork data, disconnect Google Drive, or remove your PXLB Community account.',
    effectiveLabel: `Effective ${LEGAL_EFFECTIVE_DATE} · Last Revised ${LEGAL_REVISION_DATE}`,
    sections: [
      {
        heading: '1. Delete Local Studio Data',
        paragraphs: [
          'In the PXLB Studio Dashboard, delete individual artworks and use Empty Trash to permanently remove local projects and timelapse frames, or use Clear Timelapse Storage. To wipe all Studio IndexedDB and localStorage entries at once, clear Site Data for studio.pxlb.fun in your browser settings.',
        ],
      },
      {
        heading: '2. Disconnect & Revoke Google Drive Access',
        paragraphs: [
          'Click Sign Out in the Studio Dashboard or Settings storage section to clear the active in-memory Drive session. You may also revoke app access permanently in your Google Account Security -> Third-party apps & services settings.',
        ],
      },
      {
        heading: '3. Delete Your PXLB Community Account (pxlb.fun)',
        paragraphs: [
          'Your Community identity and published covers are hosted by pxlb.fun. Request account deletion inside pxlb.fun account settings or email support@pxlb.fun from the email address associated with your account.',
        ],
      },
    ],
  },
  contact: {
    title: 'Contact & Support',
    subtitle: 'How to reach the PXLB team for support, privacy questions, and copyright inquiries.',
    effectiveLabel: `Updated ${LEGAL_REVISION_DATE}`,
    sections: [
      {
        heading: 'Support Channels',
        paragraphs: [
          'For Studio bug reports, privacy or data-deletion requests, or copyright notices, contact us using the details below:',
        ],
        bullets: [
          'Support & Privacy Email: support@pxlb.fun',
          'Community Platform: https://pxlb.fun',
          'Web Studio: https://studio.pxlb.fun',
        ],
      },
    ],
  },
}

const ID_LEGAL: LocaleLegalPack = {
  about: {
    title: 'Tentang PXLB Studio',
    subtitle: 'Editor pixel art & animasi berbasis peramban untuk ekosistem PXLB.',
    effectiveLabel: `Berlaku sejak ${LEGAL_EFFECTIVE_DATE} · Revisi ${LEGAL_REVISION_DATE}`,
    sections: [
      {
        heading: 'Apa itu PXLB & PXLB Studio',
        paragraphs: [
          'PXLB terdiri dari komunitas publik pxlb.fun dan studio kreatif berbasis web studio.pxlb.fun. PXLB Studio dirancang agar Anda dapat menggambar, menganimasikan sprite, menyusun tileset, dan mengekspor aset produksi secara lokal langsung dari peramban.',
        ],
      },
      {
        heading: 'Arsitektur Privasi & Penyimpanan Proyek',
        paragraphs: [
          'Secara bawaan, seluruh proyek disimpan di peramban Anda menggunakan IndexedDB (pxlb-studio-db) serta preferensi di localStorage. Jika Anda memilih untuk menghubungkan Google Drive secara sadar, berkas proyek dapat disinkronkan ke folder Google Drive Anda melalui cakupan akses terbatas (drive.file).',
        ],
        bullets: [
          'Berjalan di desktop, tablet, dan layar sentuh ponsel.',
          'Mendukung ekspor PNG, GIF, sprite sheet, .px/.pxlb.json, Aseprite (.ase/.aseprite), dan PSD.',
          'Publikasi ke Komunitas PXLB (pxlb.fun) hanya mengunggah gambar sampul PNG hasil render, judul, dan keterangan — bukan lapisan mentah proyek Anda.',
        ],
      },
    ],
  },
  privacy: {
    title: 'Kebijakan Privasi',
    subtitle: 'Penjelasan transparan mengenai data yang diproses di studio.pxlb.fun dan integrasinya dengan pxlb.fun.',
    effectiveLabel: `Berlaku sejak ${LEGAL_EFFECTIVE_DATE} · Revisi ${LEGAL_REVISION_DATE}`,
    sections: [
      {
        heading: '1. Data yang Disimpan di Perangkat Anda',
        paragraphs: [
          'Saat Anda menggunakan PXLB Studio dalam mode perangkat lokal, proyek kanvas, lapisan, bingkai animasi, riwayat cadangan (backup), snapshot pemulihan crash, serta frame rekaman timelapse disimpan secara lokal di IndexedDB peramban Anda (pxlb-studio-db). Preferensi antarmuka dan status onboarding disimpan di localStorage.',
        ],
      },
      {
        heading: '2. Akun Komunitas PXLB (pxlb.fun)',
        paragraphs: [
          'Jika Anda masuk menggunakan akun PXLB (pxlb.fun), Studio menerima nonce sekali pakai melalui fragmen URL (#pxlb_nonce=...) dan menukarnya langsung dengan pxlb.fun untuk menyimpan token sesi dan profil dasar Anda (ID pengguna, nama tampilan, nama pengguna, dan URL avatar) di sessionStorage selama sesi tab aktif.',
        ],
      },
      {
        heading: '3. Sinkronisasi Google Drive (Opsional)',
        paragraphs: [
          'Integrasi Google Drive sepenuhnya opsional dan tidak pernah diminta secara otomatis saat membuka situs. Jika diaktifkan, Studio meminta izin Google OAuth (drive.file) hanya untuk membaca dan menulis proyek PXLB yang dibuat atau dipilih untuk aplikasi ini. Token akses OAuth hanya disimpan di memori JavaScript sementara (RAM) selama halaman dibuka dan tidak ditulis ke localStorage, sessionStorage, maupun berkas proyek.',
        ],
      },
      {
        heading: '4. Layanan Eksternal & Publikasi',
        paragraphs: [
          'Saat Anda memilih "Publish to PXLB", hanya gambar PNG hasil gabungan (cover), judul, keterangan, ID proyek, dan epoch sesi yang dikirim ke pxlb.fun. Fitur pemuatan palet Lospec melakukan permintaan ke lospec.com hanya bila Anda memilih atau menautkan slug palet.',
        ],
      },
      {
        heading: '5. Retensi & Penghapusan Data',
        paragraphs: [
          'Anda memiliki kendali penuh atas data lokal Anda dan dapat menghapus proyek, membersihkan penyimpanan timelapse, keluar dari Google Drive atau PXLB kapan saja. Lihat halaman Penghapusan Data untuk langkah lengkap.',
        ],
      },
    ],
  },
  terms: {
    title: 'Syarat & Ketentuan Layanan',
    subtitle: 'Ketentuan penggunaan aplikasi web PXLB Studio (studio.pxlb.fun).',
    effectiveLabel: `Berlaku sejak ${LEGAL_EFFECTIVE_DATE} · Revisi ${LEGAL_REVISION_DATE}`,
    sections: [
      {
        heading: '1. Penggunaan Layanan',
        paragraphs: [
          'Dengan mengakses PXLB Studio, Anda setuju untuk menggunakan editor secara sah dan tidak menyalahgunakan infrastruktur pxlb.fun maupun layanan autentikasi pihak ketiga yang terhubung.',
        ],
      },
      {
        heading: '2. Kepemilikan Karya',
        paragraphs: [
          'Anda tetap menjadi pemilik penuh atas seluruh karya pixel art, animasi, palet, dan file sumber yang Anda buat menggunakan PXLB Studio. Mengunggah gambar sampul PNG ke Komunitas PXLB memberikan izin kepada pxlb.fun untuk menampilkan karya tersebut sesuai ketentuan komunitas PXLB.',
        ],
      },
      {
        heading: '3. Tanggung Jawab Penyimpanan',
        paragraphs: [
          'Proyek lokal disimpan di IndexedDB peramban Anda. Menghapus data situs peramban tanpa cadangan eksternal atau sinkronisasi Google Drive akan menghapus data lokal tersebut secara permanen. Kami menyarankan ekspor berkala untuk proyek penting.',
        ],
      },
      {
        heading: '4. Layanan Sebagaimana Adanya',
        paragraphs: [
          'PXLB Studio disediakan "sebagaimana adanya" tanpa jaminan bebas gangguan terus-menerus atau kecocokan untuk tujuan tertentu di luar kemampuan teknis peramban Anda.',
        ],
      },
    ],
  },
  cookies: {
    title: 'Kebijakan Cookie & Penyimpanan Peramban',
    subtitle: 'Detail teknis tentang penyimpanan lokal yang digunakan oleh studio.pxlb.fun.',
    effectiveLabel: `Berlaku sejak ${LEGAL_EFFECTIVE_DATE} · Revisi ${LEGAL_REVISION_DATE}`,
    sections: [
      {
        heading: 'Cookie vs Penyimpanan Peramban',
        paragraphs: [
          'PXLB Studio (studio.pxlb.fun) tidak menggunakan cookie pelacakan iklan. Operasi utama studio menggunakan penyimpanan peramban standar yang esensial agar editor dapat bekerja:',
        ],
        bullets: [
          'IndexedDB (pxlb-studio-db): proyek artwork, folder, trash, snapshot pemulihan crash, cadangan otomatis, dan rekaman frame timelapse.',
          'localStorage: preferensi workspace (tema, bahasa UI, tata letak dock, status selesai onboarding, preferensi penyimpanan perangkat vs Google Drive).',
          'sessionStorage: sesi autentikasi Komunitas PXLB sementara saat Anda masuk serta draf proyek aktif sebelum disimpan ke galeri.',
          'Memori JavaScript (RAM): token akses Google Drive saat diaktifkan (hilang otomatis saat tab ditutup atau muat ulang).',
        ],
      },
    ],
  },
  'community-guidelines': {
    title: 'Pedoman Komunitas',
    subtitle: 'Standar bersama saat memublikasikan karya dari Studio ke Komunitas PXLB (pxlb.fun).',
    effectiveLabel: `Berlaku sejak ${LEGAL_EFFECTIVE_DATE} · Revisi ${LEGAL_REVISION_DATE}`,
    sections: [
      {
        heading: 'Menjaga Komunitas Tetap Aman dan Kreatif',
        paragraphs: [
          'Karya yang dikirim dari PXLB Studio ke pxlb.fun tampil di komunitas publik. Mohon patuhi standar berikut:',
        ],
        bullets: [
          'Publikasikan karya orisinal atau karya dengan izin/atribusi yang jelas.',
          'Dilarang mengunggah konten ujaran kebencian, pelecehan, ancaman kekerasan, konten seksual eksplisit, atau spam otomatis.',
          'Gunakan judul dan keterangan yang akurat dan sopan.',
        ],
      },
    ],
  },
  copyright: {
    title: 'Kebijakan Hak Cipta & Kekayaan Intelektual',
    subtitle: 'Perlindungan hak cipta kreator dan prosedur laporan pelanggaran.',
    effectiveLabel: `Berlaku sejak ${LEGAL_EFFECTIVE_DATE} · Revisi ${LEGAL_REVISION_DATE}`,
    sections: [
      {
        heading: 'Hak Cipta Kreator & Permintaan Penghapusan',
        paragraphs: [
          'Kreator memegang hak atas karya orisinal yang dibuat di PXLB Studio. Jika Anda menemukan karya di komunitas pxlb.fun yang melanggar hak cipta Anda, silakan kirimkan pemberitahuan tertulis dengan tautan karya terkait, bukti kepemilikan, dan informasi kontak melalui halaman Kontak kami.',
        ],
      },
    ],
  },
  'data-deletion': {
    title: 'Penghapusan Akun & Data',
    subtitle: 'Panduan langkah demi langkah untuk menghapus data lokal, akses Google Drive, dan akun Komunitas PXLB.',
    effectiveLabel: `Berlaku sejak ${LEGAL_EFFECTIVE_DATE} · Revisi ${LEGAL_REVISION_DATE}`,
    sections: [
      {
        heading: '1. Menghapus Data Lokal Peramban',
        paragraphs: [
          'Di Dashboard PXLB Studio, Anda dapat memindahkan proyek ke Trash lalu memilih Empty Trash untuk menghapus proyek dan frame timelapse-nya, atau menekan Clear Timelapse Storage. Untuk menghapus seluruh data lokal studio.pxlb.fun sekaligus, bersihkan Site Data / IndexedDB / localStorage untuk studio.pxlb.fun di pengaturan peramban Anda.',
        ],
      },
      {
        heading: '2. Mencabut Akses Google Drive',
        paragraphs: [
          'Tekan Sign Out pada panel Google Drive di Dashboard atau Settings. Anda juga dapat mencabut izin PXLB Studio sepenuhnya melalui Pengaturan Akun Google -> Keamanan -> Koneksi pihak ketiga.',
        ],
      },
      {
        heading: '3. Menghapus Akun Komunitas PXLB (pxlb.fun)',
        paragraphs: [
          'Akun komunitas dikelola di pxlb.fun. Untuk meminta penghapusan akun beserta kiriman yang terhubung di pxlb.fun, kunjungi pengaturan akun di pxlb.fun atau hubungi support@pxlb.fun menggunakan alamat email akun terkait.',
        ],
      },
    ],
  },
  contact: {
    title: 'Kontak & Dukungan',
    subtitle: 'Saluran dukungan resmi untuk PXLB Studio dan ekosistem PXLB.',
    effectiveLabel: `Diperbarui ${LEGAL_REVISION_DATE}`,
    sections: [
      {
        heading: 'Hubungi Kami',
        paragraphs: [
          'Untuk pertanyaan privasi, laporan bug teknis di studio.pxlb.fun, permintaan penghapusan data, atau laporan hak cipta:',
        ],
        bullets: [
          'Email Dukungan & Privasi: support@pxlb.fun',
          'Portal Komunitas Utama: https://pxlb.fun',
          'Studio Aplikasi Web: https://studio.pxlb.fun',
        ],
      },
    ],
  },
}

interface LocalizedLegalSummary {
  readonly effectiveLabel: string
  readonly aboutTitle: string
  readonly aboutSubtitle: string
  readonly aboutIntro: string
  readonly aboutHeading: string
  readonly privacyTitle: string
  readonly privacySubtitle: string
  readonly privacyLocal: string
  readonly privacyAuth: string
  readonly privacyDrive: string
  readonly privacyPublish: string
  readonly privacyControl: string
  readonly termsTitle: string
  readonly termsSubtitle: string
  readonly termsUse: string
  readonly termsIp: string
  readonly termsLocal: string
  readonly termsWarranty: string
  readonly cookiesTitle: string
  readonly cookiesSubtitle: string
  readonly cookiesIntro: string
  readonly guidelinesTitle: string
  readonly guidelinesSubtitle: string
  readonly guidelinesIntro: string
  readonly copyrightTitle: string
  readonly copyrightSubtitle: string
  readonly copyrightBody: string
  readonly deletionTitle: string
  readonly deletionSubtitle: string
  readonly deletionLocal: string
  readonly deletionDrive: string
  readonly deletionAccount: string
  readonly contactTitle: string
  readonly contactSubtitle: string
  readonly contactBody: string
}

const LOCALE_LEGAL_SUMMARIES: Readonly<Partial<Record<StudioLocale, LocalizedLegalSummary>>> = {
  nl: {
    effectiveLabel: `Ingangsdatum ${LEGAL_EFFECTIVE_DATE} · Herzien ${LEGAL_REVISION_DATE}`,
    aboutTitle: 'Over PXLB Studio',
    aboutSubtitle: 'Browser-first pixel art- en animatiewerkruimte verbonden met het creatieve PXLB-ecosysteem.',
    aboutHeading: 'Wat is PXLB Studio',
    aboutIntro:
      'PXLB Studio (studio.pxlb.fun) is de pixel art-, tilemap- en sprite-animatie-editor voor PXLB (pxlb.fun). Projecten blijven standaard in IndexedDB op je apparaat, met optionele Google Drive-synchronisatie (drive.file) en directe omslagpublicatie.',
    privacyTitle: 'Privacybeleid',
    privacySubtitle: 'Transparant overzicht van hoe studio.pxlb.fun lokale werken, optionele Google Drive-sync en PXLB-authenticatie verwerkt.',
    privacyLocal: '1. Lokale opslag op apparaat: Canvasdocumenten, miniaturen, mappen, prullenbak en timelapses blijven in IndexedDB (pxlb-studio-db) en instellingen in localStorage.',
    privacyAuth: '2. PXLB Community-authenticatie: Bij inloggen op pxlb.fun wisselt Studio een eenmalige nonce (#pxlb_nonce=...) in en bewaart sessietoken en profiel tijdelijk in sessionStorage.',
    privacyDrive: '3. Optionele Google Drive-synchronisatie: Alleen op verzoek (drive.file-bereik). OAuth-tokens blijven uitsluitend in vluchtig RAM-geheugen en worden gewist bij herladen of uitloggen.',
    privacyPublish: '4. Publicatie: Alleen de samengevoegde PNG-omslag, titel, bijschrift en metagegevens worden geüpload naar pxlb.fun; bewerkbare lagen blijven privé.',
    privacyControl: '5. Verwijderingsrechten: Verwijder lokale werken, maak de prullenbak leeg, verbreek Google Drive of vraag verwijdering van je pxlb.fun-account aan via de pagina Gegevensverwijdering.',
    termsTitle: 'Servicevoorwaarden',
    termsSubtitle: 'Voorwaarden voor het gebruik van PXLB Studio (studio.pxlb.fun).',
    termsUse: '1. Aanvaardbaar gebruik: Gebruik studio.pxlb.fun en pxlb.fun rechtmatig en respecteer intellectuele eigendomsrechten van derden.',
    termsIp: '2. Eigendom van werken: Je behoudt het volledige eigendom van alle pixel art en bronbestanden; gepubliceerde PNG-omslagen mogen door pxlb.fun worden weergegeven volgens de communityregels.',
    termsLocal: '3. Lokale opslag: Browseropslag kan door de browser worden gewist; maak regelmatig back-ups of exporteer .px/.pxlb.json-bestanden.',
    termsWarranty: '4. Disclaimer: De dienst wordt geleverd zonder stilzwijgende garanties van ononderbroken beschikbaarheid.',
    cookiesTitle: 'Cookie- en browseropslagbeleid',
    cookiesSubtitle: 'Hoe studio.pxlb.fun essentiële browseropslag gebruikt in plaats van advertentiecookies.',
    cookiesIntro: 'PXLB Studio gebruikt geen advertentietrackers en gebruikt uitsluitend IndexedDB, localStorage, sessionStorage en tijdelijk JavaScript-geheugen voor werkruimtefunctionaliteit.',
    guidelinesTitle: 'Communityrichtlijnen',
    guidelinesSubtitle: 'Richtlijnen voor het publiceren vanaf PXLB Studio naar pxlb.fun.',
    guidelinesIntro: 'Deel origineel werk of werk met toestemming, vermijd haatzaaien, intimidatie, expliciete inhoud of spam, en geef eerlijke titels en bijschriften.',
    copyrightTitle: 'Auteursrecht- en IP-beleid',
    copyrightSubtitle: 'Rechten van makers en procedure voor verwijderingsverzoeken.',
    copyrightBody: 'Makers behouden het auteursrecht op hun lokale projecten. Stuur een melding via de contactpagina met de URL van het bericht en bewijs van eigendom bij inbreuk op pxlb.fun.',
    deletionTitle: 'Account- en gegevensverwijdering',
    deletionSubtitle: 'Stappen om lokale studiogegevens, Google Drive-toegang en je PXLB-account te verwijderen.',
    deletionLocal: '1. Verwijder projecten en leeg de prullenbak in het Studio-dashboard of wis sitegegevens voor studio.pxlb.fun in je browserinstellingen.',
    deletionDrive: '2. Klik op Uitloggen bij Google Drive in het Dashboard of Instellingen en trek de toegang eventueel in via Google-accountbeveiliging.',
    deletionAccount: '3. Verwijder je pxlb.fun-account via de accountinstellingen op pxlb.fun of mail naar support@pxlb.fun.',
    contactTitle: 'Contact en ondersteuning',
    contactSubtitle: 'Officiële kanalen voor ondersteuning, privacyvragen en auteursrechtmeldingen.',
    contactBody: 'Neem contact op via support@pxlb.fun voor bugmeldingen, privacy- of verwijderingsverzoeken (https://pxlb.fun · https://studio.pxlb.fun).',
  },
  fr: {
    effectiveLabel: `En vigueur le ${LEGAL_EFFECTIVE_DATE} · Révisé le ${LEGAL_REVISION_DATE}`,
    aboutTitle: 'À propos de PXLB Studio',
    aboutSubtitle: 'Espace de création pixel art et animation sur navigateur connecté à l’écosystème PXLB.',
    aboutHeading: 'Présentation de PXLB Studio',
    aboutIntro:
      'PXLB Studio (studio.pxlb.fun) est l’éditeur compagnon de pixel art, tileset et animation pour pxlb.fun. Les projets restent en local dans IndexedDB par défaut, avec synchronisation Google Drive (drive.file) facultative.',
    privacyTitle: 'Politique de confidentialité',
    privacySubtitle: 'Transparence sur la gestion des œuvres locales, de Google Drive et de l’authentification PXLB.',
    privacyLocal: '1. Stockage local : Projets, miniatures, dossiers, corbeille et timelapses sont enregistrés dans IndexedDB (pxlb-studio-db) et vos préférences dans localStorage.',
    privacyAuth: '2. Authentification PXLB : Lors de la connexion via pxlb.fun, le nonce unique (#pxlb_nonce=...) est échangé pour stocker la session et le profil public dans sessionStorage.',
    privacyDrive: '3. Google Drive (facultatif) : Uniquement sur demande explicite (portée drive.file). Le jeton OAuth reste en mémoire vive RAM et disparaît au rechargement.',
    privacyPublish: '4. Publication : Seule l’image de couverture PNG aplatie, le titre, la légende et les métadonnées sont envoyés sur pxlb.fun ; les calques restent privés.',
    privacyControl: '5. Contrôle et suppression : Supprimez vos œuvres locales, videz la corbeille, déconnectez Google Drive ou demandez la suppression du compte depuis la page Suppression des données.',
    termsTitle: 'Conditions d’utilisation',
    termsSubtitle: 'Conditions régissant l’utilisation de PXLB Studio sur studio.pxlb.fun.',
    termsUse: '1. Utilisation conforme : Respectez la loi applicable et les droits de propriété intellectuelle des tiers lors de l’exportation ou publication.',
    termsIp: '2. Propriété intellectuelle : Vous conservez l’entière propriété de vos créations. La publication d’une couverture PNG sur pxlb.fun autorise son affichage communautaire.',
    termsLocal: '3. Persistance locale : Exportez régulièrement vos fichiers (.px / .pxlb.json) ou activez Google Drive pour prévenir toute perte de données navigateur.',
    termsWarranty: '4. Exclusion de garantie : PXLB Studio est fourni « tel quel » sans garantie de disponibilité ininterrompue.',
    cookiesTitle: 'Politique relative aux cookies et au stockage',
    cookiesSubtitle: 'Utilisation du stockage navigateur essentiel sans traceurs publicitaires.',
    cookiesIntro: 'PXLB Studio n’utilise aucun cookie publicitaire tiers ; seuls IndexedDB, localStorage, sessionStorage et la RAM sont employés pour l’éditeur.',
    guidelinesTitle: 'Règles de la communauté',
    guidelinesSubtitle: 'Règles de publication depuis Studio vers pxlb.fun.',
    guidelinesIntro: 'Publiez uniquement des créations originales ou autorisées, sans harcèlement, discours haineux, contenu sexuellement explicite ni spam.',
    copyrightTitle: 'Politique de droit d’auteur',
    copyrightSubtitle: 'Droits des créateurs et procédure de signalement PXLB.',
    copyrightBody: 'Vous restez propriétaire de vos créations. Pour signaler une atteinte aux droits d’auteur sur pxlb.fun, écrivez via notre page Contact avec l’URL concernée.',
    deletionTitle: 'Suppression de compte et de données',
    deletionSubtitle: 'Instructions pour effacer les données locales, révoquer Google Drive ou supprimer votre compte PXLB.',
    deletionLocal: '1. Dans le tableau de bord PXLB Studio, supprimez les projets, videz la corbeille ou effacez les données du site studio.pxlb.fun dans le navigateur.',
    deletionDrive: '2. Cliquez sur Déconnexion Google Drive dans le tableau de bord ou Paramètres et révoquez l’accès dans votre compte Google.',
    deletionAccount: '3. Demandez la suppression de votre compte communautaire dans les réglages de pxlb.fun ou par courriel à support@pxlb.fun.',
    contactTitle: 'Contact et assistance',
    contactSubtitle: 'Contacter l’équipe PXLB pour le support technique, la confidentialité ou le droit d’auteur.',
    contactBody: 'Support et confidentialité : support@pxlb.fun · Communauté : https://pxlb.fun · Studio : https://studio.pxlb.fun.',
  },
  de: {
    effectiveLabel: `Gültig ab ${LEGAL_EFFECTIVE_DATE} · Überarbeitet am ${LEGAL_REVISION_DATE}`,
    aboutTitle: 'Über PXLB Studio',
    aboutSubtitle: 'Browserbasierter Pixel-Art- und Animations-Workspace für das PXLB-Ökosystem.',
    aboutHeading: 'Was PXLB Studio bietet',
    aboutIntro:
      'PXLB Studio (studio.pxlb.fun) ist der Pixel-Art-, Tilemap- und Sprite-Editor für pxlb.fun. Projekte bleiben standardmäßig lokal in IndexedDB, optional ergänzt durch Google-Drive-Sync (drive.file).',
    privacyTitle: 'Datenschutzerklärung',
    privacySubtitle: 'Informationen zur Verarbeitung lokaler Werke, Google Drive und der PXLB-Anmeldung.',
    privacyLocal: '1. Lokale Gerätespeicherung: Leinwanddokumente, Vorschaubilder, Ordner, Papierkorb und Timelapses liegen in IndexedDB (pxlb-studio-db), Einstellungen in localStorage.',
    privacyAuth: '2. PXLB-Anmeldung: Bei Anmeldung über pxlb.fun wird ein Einmal-Nonce (#pxlb_nonce=...) ausgetauscht und die Sitzung in sessionStorage gespeichert.',
    privacyDrive: '3. Optionaler Google Drive-Sync: Nur nach ausdrücklicher Aktivierung (Scope drive.file). OAuth-Tokens verbleiben ausschließlich im flüchtigen Arbeitsspeicher (RAM).',
    privacyPublish: '4. Veröffentlichung: Es werden nur das gerenderte PNG-Titelbild, Titel, Beschreibung und Metadaten übertragen; bearbeitbare Ebenen bleiben privat.',
    privacyControl: '5. Löschrechte: Löschen Sie lokale Projekte, leeren Sie den Papierkorb, trennen Sie Google Drive oder beantragen Sie die Kontolöschung auf der Seite Datenlöschung.',
    termsTitle: 'Nutzungsbedingungen',
    termsSubtitle: 'Bedingungen für die Nutzung von PXLB Studio auf studio.pxlb.fun.',
    termsUse: '1. Zulässige Nutzung: Nutzen Sie Studio im Rahmen geltender Gesetze und achten Sie Rechte Dritter.',
    termsIp: '2. Urheberrecht an Werken: Sie behalten alle Rechte an Ihren Dateien. Veröffentlichte PNG-Cover dürfen gemäß pxlb.fun-Regeln angezeigt werden.',
    termsLocal: '3. Lokale Speicherung: Sichern Sie wichtige Projekte regelmäßig über .px/.pxlb.json-Exporte oder Google Drive.',
    termsWarranty: '4. Gewährleistungsausschluss: PXLB Studio wird ohne Garantie ununterbrochener Verfügbarkeit „wie besehen“ bereitgestellt.',
    cookiesTitle: 'Cookie- & Browserspeicher-Richtlinie',
    cookiesSubtitle: 'Wie studio.pxlb.fun lokalen Browserspeicher statt Werbe-Cookies nutzt.',
    cookiesIntro: 'PXLB Studio setzt keine Werbe-Tracker ein. Nur IndexedDB, localStorage, sessionStorage und RAM werden für Editorfunktionen verwendet.',
    guidelinesTitle: 'Community-Richtlinien',
    guidelinesSubtitle: 'Verhaltensregeln beim Veröffentlichen auf pxlb.fun.',
    guidelinesIntro: 'Veröffentlichen Sie nur eigene oder autorisierte Pixel-Art, unterlassen Sie Belästigung, Hassrede, explizite Inhalte und Spam.',
    copyrightTitle: 'Urheberrechtsrichtlinie',
    copyrightSubtitle: 'Urheberrechte und Meldeverfahren für PXLB.',
    copyrightBody: 'Urheber behalten das Recht an ihren lokalen Werken. Melden Sie Urheberrechtsverletzungen auf pxlb.fun über unsere Kontaktseite mit URL und Eigentumsnachweis.',
    deletionTitle: 'Konto- & Datenlöschung',
    deletionSubtitle: 'Schritte zum Löschen lokaler Daten, Widerrufen von Google Drive und Entfernen des PXLB-Kontos.',
    deletionLocal: '1. Entfernen Sie Projekte im Dashboard und leeren Sie den Papierkorb oder löschen Sie die Websitedaten für studio.pxlb.fun im Browser.',
    deletionDrive: '2. Klicken Sie in Dashboard/Einstellungen auf Abmelden bei Google Drive und widerrufen Sie den Zugriff in Ihrem Google-Konto.',
    deletionAccount: '3. Beantragen Sie die Löschung Ihres pxlb.fun-Kontos in den dortigen Kontoeinstellungen oder per E-Mail an support@pxlb.fun.',
    contactTitle: 'Kontakt & Support',
    contactSubtitle: 'Offizielle Kontaktwege für Support, Datenschutz und Urheberrecht.',
    contactBody: 'Support & Datenschutz: support@pxlb.fun · Community: https://pxlb.fun · Studio: https://studio.pxlb.fun.',
  },
  it: {
    effectiveLabel: `In vigore dal ${LEGAL_EFFECTIVE_DATE} · Ultima revisione ${LEGAL_REVISION_DATE}`,
    aboutTitle: 'Informazioni su PXLB Studio',
    aboutSubtitle: 'Spazio di lavoro pixel art e animazione su browser collegato all’ecosistema PXLB.',
    aboutHeading: 'Cos’è PXLB Studio',
    aboutIntro:
      'PXLB Studio (studio.pxlb.fun) è l’editor pixel art, tilemap e animazione sprite per pxlb.fun. I progetti restano in IndexedDB sul dispositivo per impostazione predefinita, con sincronizzazione Google Drive (drive.file) facoltativa.',
    privacyTitle: 'Informativa sulla Privacy',
    privacySubtitle: 'Come studio.pxlb.fun gestisce le opere locali, Google Drive e l’autenticazione PXLB.',
    privacyLocal: '1. Dati salvati localmente: Progetti, miniature, cartelle, cestino e timelapse restano in IndexedDB (pxlb-studio-db) e le preferenze in localStorage.',
    privacyAuth: '2. Autenticazione PXLB: Con l’accesso su pxlb.fun, Studio scambia un nonce monouso (#pxlb_nonce=...) salvando sessione e profilo pubblico in sessionStorage.',
    privacyDrive: '3. Google Drive facoltativo: Attivato solo su tua richiesta (ambito drive.file). I token OAuth restano esclusivamente in RAM e si azzerano al ricaricamento.',
    privacyPublish: '4. Pubblicazione: Solo la copertina PNG unita, titolo, didascalia e metadati vengono caricati su pxlb.fun; i livelli modificabili restano privati.',
    privacyControl: '5. Controllo ed eliminazione: Puoi eliminare opere locali, svuotare il cestino, disconnettere Google Drive o chiedere la rimozione dell’account nella pagina Eliminazione Dati.',
    termsTitle: 'Termini di Servizio',
    termsSubtitle: 'Termini per l’utilizzo di PXLB Studio su studio.pxlb.fun.',
    termsUse: '1. Uso consentito: Utilizza il servizio nel rispetto delle leggi e della proprietà altrui.',
    termsIp: '2. Proprietà intellettuale: Conservi la piena proprietà delle opere create; le copertine PNG pubblicate possono essere mostrate su pxlb.fun.',
    termsLocal: '3. Persistenza locale: Esporta periodicamente i progetti (.px / .pxlb.json) o usa Google Drive per evitare perdite dovute alla pulizia del browser.',
    termsWarranty: '4. Esclusione di garanzie: Il servizio è fornito «così com’è» senza garanzie di disponibilità continua.',
    cookiesTitle: 'Informativa Cookie e Archiviazione',
    cookiesSubtitle: 'Archiviazione tecnica del browser senza cookie pubblicitari di terze parti.',
    cookiesIntro: 'PXLB Studio non usa traccianti pubblicitari: utilizza esclusivamente IndexedDB, localStorage, sessionStorage e RAM per far funzionare l’editor.',
    guidelinesTitle: 'Linee Guida della Community',
    guidelinesSubtitle: 'Standard per la pubblicazione da Studio a pxlb.fun.',
    guidelinesIntro: 'Pubblica solo opere originali o autorizzate ed evita molestie, incitamento all’odio, contenuti sessualmente espliciti o spam.',
    copyrightTitle: 'Politica sul Copyright',
    copyrightSubtitle: 'Diritti dei creatori e segnalazioni di violazione.',
    copyrightBody: 'I creatori mantengono i diritti sui propri lavori locali. Per segnalazioni su pxlb.fun scrivi tramite la pagina Contatti indicando URL e prova di proprietà.',
    deletionTitle: 'Eliminazione Account e Dati',
    deletionSubtitle: 'Come rimuovere dati locali, revocare Google Drive ed eliminare l’account PXLB.',
    deletionLocal: '1. Nella Dashboard di Studio elimina i progetti e svuota il cestino oppure cancella i dati del sito studio.pxlb.fun dalle impostazioni del browser.',
    deletionDrive: '2. Fai clic su Esci da Google Drive in Dashboard o Impostazioni e revoca l’accesso dalle impostazioni di sicurezza Google.',
    deletionAccount: '3. Richiedi la rimozione dell’account dalle impostazioni di pxlb.fun o scrivendo a support@pxlb.fun.',
    contactTitle: 'Contatti e Supporto',
    contactSubtitle: 'Canali ufficiali per supporto tecnico, privacy e richieste copyright.',
    contactBody: 'Email supporto e privacy: support@pxlb.fun · Community: https://pxlb.fun · Studio: https://studio.pxlb.fun.',
  },
  ja: {
    effectiveLabel: `発効日 ${LEGAL_EFFECTIVE_DATE} · 最終改定 ${LEGAL_REVISION_DATE}`,
    aboutTitle: 'PXLB Studio について',
    aboutSubtitle: 'PXLB クリエイティブエコシステムと連携するブラウザ向けドット絵＆アニメーションスタジオ。',
    aboutHeading: 'PXLB Studio とは',
    aboutIntro:
      'PXLB Studio (studio.pxlb.fun) は pxlb.fun の公式ドット絵・タイルマップ・スプライトアニメーションエディタです。作品は既定で端末の IndexedDB に保存され、希望時のみ Google Drive (drive.file) と同期できます。',
    privacyTitle: 'プライバシーポリシー',
    privacySubtitle: 'ローカル作品データ、任意の Google Drive 同期、および PXLB 認証の取り扱いについて説明します。',
    privacyLocal: '1. 端末内のローカル保存：キャンバス作品、サムネイル、フォルダ、ゴミ箱、タイムラプスはブラウザの IndexedDB (pxlb-studio-db) に、設定は localStorage に保存されます。',
    privacyAuth: '2. PXLB コミュニティ認証：pxlb.fun でのログイン時にワンタイム nonce (#pxlb_nonce=...) を交換し、セッション情報と公開プロフィールを sessionStorage に保持します。',
    privacyDrive: '3. Google Drive 同期（任意）：明示的に接続したときのみ drive.file スコープを使用します。OAuth トークンは揮発性メモリ (RAM) 内のみに保持され、ストレージに保存されません。',
    privacyPublish: '4. 公開時の送信：pxlb.fun へ投稿されるのは統合済み PNG カバー画像、タイトル、キャプション等のみで、編集可能なレイヤーは非公開のまま端末に保持されます。',
    privacyControl: '5. 管理と削除：ローカル作品の削除、ゴミ箱の空化、Google Drive 切断、またはコミュニティアカウント削除はデータ削除ページの案内に従っていつでも実行できます。',
    termsTitle: '利用規約',
    termsSubtitle: 'studio.pxlb.fun における PXLB Studio の利用条件。',
    termsUse: '1. 適正利用：適用法令を遵守し、他者の知的財産権を尊重してご利用ください。',
    termsIp: '2. 作品の権利：制作したドット絵とソースデータの権利はすべて作成者に帰属します。公開カバーは pxlb.fun の規約に基づき表示されます。',
    termsLocal: '3. ローカル保存の注意：ブラウザデータ消去によりローカル作品が消える場合があります。重要な作品は定期的に .px / .pxlb.json 書き出しまたは Drive バックアップを行ってください。',
    termsWarranty: '4. 免責事項：本スタジオは現状有姿で提供され、無停止稼働を保証するものではありません。',
    cookiesTitle: 'Cookie・ブラウザストレージ方針',
    cookiesSubtitle: '広告 Cookie を使わずに必須ブラウザストレージのみを使用する方針について。',
    cookiesIntro: 'PXLB Studio は広告トラッカーを使用せず、IndexedDB・localStorage・sessionStorage・メモリ上状態のみをエディタ動作のために利用します。',
    guidelinesTitle: 'コミュニティガイドライン',
    guidelinesSubtitle: 'Studio から pxlb.fun へ作品を公開する際の基準。',
    guidelinesIntro: 'オリジナル作品または許諾のある作品のみを公開し、嫌がらせ・ヘイト表現・露骨な性的表現・スパム投稿を行わないでください。',
    copyrightTitle: '著作権・知的財産ポリシー',
    copyrightSubtitle: 'クリエイターの権利と著作権侵害報告手続き。',
    copyrightBody: '作品権は制作者に帰属します。pxlb.fun 上の権利侵害の報告は、対象 URL と権利証明を添えてお問い合わせページよりご連絡ください。',
    deletionTitle: 'アカウントとデータの削除',
    deletionSubtitle: 'ローカルデータ削除・Google Drive 連携解除・PXLB アカウント削除の手順。',
    deletionLocal: '1. ダッシュボードから作品を削除してゴミ箱を空にするか、ブラウザ設定で studio.pxlb.fun のサイトデータを消去してください。',
    deletionDrive: '2. ダッシュボードまたは設定で Google Drive からログアウトし、必要に応じて Google アカウントのセキュリティ設定からアクセス権を取り消してください。',
    deletionAccount: '3. pxlb.fun のアカウント設定、または登録メールから support@pxlb.fun 宛てに削除をご依頼ください。',
    contactTitle: 'お問い合わせ・サポート',
    contactSubtitle: '不具合報告、プライバシー、著作権に関する公式窓口。',
    contactBody: 'サポート・プライバシー連絡先：support@pxlb.fun · コミュニティ：https://pxlb.fun · スタジオ：https://studio.pxlb.fun',
  },
  ko: {
    effectiveLabel: `시행일 ${LEGAL_EFFECTIVE_DATE} · 최종 개정 ${LEGAL_REVISION_DATE}`,
    aboutTitle: 'PXLB Studio 소개',
    aboutSubtitle: 'PXLB 크리에이티브 생태계와 연결된 브라우저 기반 픽셀 아트 & 애니메이션 작업 공간.',
    aboutHeading: 'PXLB Studio란',
    aboutIntro:
      'PXLB Studio (studio.pxlb.fun)는 pxlb.fun용 픽셀 아트, 타일맵, 스프라이트 애니메이션 에디터입니다. 프로젝트는 기본적으로 기기 내 IndexedDB에 저장되며 원할 경우 Google Drive (drive.file)와 동기화할 수 있습니다.',
    privacyTitle: '개인정보 처리방침',
    privacySubtitle: '로컬 작품 데이터, 선택적 Google Drive 동기화 및 PXLB 인증 처리 기준 안내.',
    privacyLocal: '1. 기기 내 로컬 저장: 캔버스 문서, 썸네일, 폴더, 휴지통, 타임랩스는 IndexedDB(pxlb-studio-db)에, 설정은 localStorage에 저장됩니다.',
    privacyAuth: '2. PXLB 커뮤니티 인증: pxlb.fun 로그인 시 일회용 nonce(#pxlb_nonce=...)를 교환하여 세션 토큰과 공개 프로필을 sessionStorage에 보관합니다.',
    privacyDrive: '3. 선택적 Google Drive 동기화: 사용자가 직접 연결한 경우에만 drive.file 범위를 사용하며 OAuth 토큰은 휘발성 RAM 메모리에만 유지됩니다.',
    privacyPublish: '4. 게시 및 외부 요청: pxlb.fun에는 병합된 PNG 커버 이미지와 제목/캡션만 전송되며 편집 가능한 레이어는 비공개로 유지됩니다.',
    privacyControl: '5. 관리 및 삭제 권리: 데이터 삭제 안내에 따라 언제든 로컬 작품 삭제, 휴지통 비우기, Google Drive 연결 해제 또는 계정 삭제를 진행할 수 있습니다.',
    termsTitle: '이용약관',
    termsSubtitle: 'studio.pxlb.fun에서 PXLB Studio 이용에 적용되는 약관입니다.',
    termsUse: '1. 서비스 이용: 관련 법령을 준수하고 타인의 지식재산권을 침해하지 않는 범위 내에서 이용해 주세요.',
    termsIp: '2. 작품 소유권: 제작한 픽셀 아트와 소스 파일의 모든 권리는 창작자에게 귀속됩니다.',
    termsLocal: '3. 로컬 저장 유의사항: 브라우저 사이트 데이터 초기화 시 데이터가 삭제될 수 있으므로 .px/.pxlb.json 내보내기 또는 Drive 백업을 권장합니다.',
    termsWarranty: '4. 보증 부인: 본 스튜디오는 있는 그대로 제공되며 무중단 운영을 보증하지 않습니다.',
    cookiesTitle: '쿠키 및 브라우저 저장소 정책',
    cookiesSubtitle: '광고 추적 쿠키 대신 필수 브라우저 저장소를 사용하는 방식 안내.',
    cookiesIntro: 'PXLB Studio는 광고 추적기를 사용하지 않으며 에디터 동작을 위해 IndexedDB, localStorage, sessionStorage 및 메모리 상태만 사용합니다.',
    guidelinesTitle: '커뮤니티 가이드라인',
    guidelinesSubtitle: '스튜디오에서 pxlb.fun으로 작품을 게시할 때의 기준입니다.',
    guidelinesIntro: '창작물 또는 허가된 작품만 게시하고 혐오 표현, 괴롭힘, 음란물, 스팸을 게시하지 마세요.',
    copyrightTitle: '저작권 및 지식재산권 정책',
    copyrightSubtitle: '창작자 권리 보호 및 저작권 침해 신고 절차.',
    copyrightBody: '창작자는 로컬 작품에 대한 권리를 보유합니다. pxlb.fun 게시물의 권리 침해 신고는 문의 페이지를 통해 URL과 증빙을 제출해 주세요.',
    deletionTitle: '계정 및 데이터 삭제',
    deletionSubtitle: '로컬 데이터 삭제, Google Drive 연결 해제 및 PXLB 계정 삭제 방법 안내.',
    deletionLocal: '1. 대시보드에서 작품을 삭제하고 휴지통을 비우거나 브라우저 설정에서 studio.pxlb.fun 사이트 데이터를 지우세요.',
    deletionDrive: '2. 대시보드 또는 설정에서 Google Drive 로그아웃을 누르고 Google 계정 보안 설정에서 권한을 철회하세요.',
    deletionAccount: '3. pxlb.fun 계정 설정에서 삭제를 요청하거나 support@pxlb.fun으로 문의해 주세요.',
    contactTitle: '문의 및 지원',
    contactSubtitle: '버그 신고, 개인정보 및 저작권 문의를 위한 공식 채널입니다.',
    contactBody: '지원 및 개인정보 이메일: support@pxlb.fun · 커뮤니티: https://pxlb.fun · 웹 스튜디오: https://studio.pxlb.fun',
  },
  pl: {
    effectiveLabel: `Obowiązuje od ${LEGAL_EFFECTIVE_DATE} · Aktualizacja ${LEGAL_REVISION_DATE}`,
    aboutTitle: 'O PXLB Studio',
    aboutSubtitle: 'Przeglądarkowe studio pixel artu i animacji połączone z ekosystemem PXLB.',
    aboutHeading: 'Czym jest PXLB Studio',
    aboutIntro:
      'PXLB Studio (studio.pxlb.fun) to edytor pixel artu, map kafelków i animacji sprite’ów dla pxlb.fun. Projekty domyślnie pozostają lokalnie w IndexedDB, z opcjonalną synchronizacją Google Drive (drive.file).',
    privacyTitle: 'Polityka prywatności',
    privacySubtitle: 'Zasady przetwarzania lokalnych prac, opcjonalnego Dysku Google i logowania PXLB.',
    privacyLocal: '1. Dane lokalne: Dokumenty płótna, miniatury, foldery, kosz i timelapsy są zapisywane w IndexedDB (pxlb-studio-db), a ustawienia w localStorage.',
    privacyAuth: '2. Logowanie PXLB: Po zalogowaniu przez pxlb.fun jednorazowy nonce (#pxlb_nonce=...) jest wymieniany na sesję zapisywaną w sessionStorage.',
    privacyDrive: '3. Opcjonalny Google Drive: Uruchamiany wyłącznie na żądanie (zakres drive.file). Tokeny OAuth pozostają tylko w pamięci RAM.',
    privacyPublish: '4. Publikacja: Do pxlb.fun wysyłana jest wyłącznie spłaszczona okładka PNG, tytuł i opis — warstwy edytowalne pozostają prywatne.',
    privacyControl: '5. Kontrola i usuwanie: Możesz usunąć lokalne prace, opróżnić kosz, odłączyć Google Drive lub usunąć konto zgodnie ze stroną Usuwanie danych.',
    termsTitle: 'Warunki korzystania',
    termsSubtitle: 'Zasady korzystania z aplikacji PXLB Studio pod adresem studio.pxlb.fun.',
    termsUse: '1. Dozwolone użycie: Korzystaj z edytora zgodnie z prawem i z poszanowaniem praw własności intelektualnej.',
    termsIp: '2. Prawa autorskie: Zachowujesz pełną własność utworzonych prac; publikacja okładki PNG zezwala na jej prezentację na pxlb.fun.',
    termsLocal: '3. Trwałość lokalna: Regularnie eksportuj pliki (.px / .pxlb.json) lub używaj Dysku Google, aby chronić dane przed czyszczeniem przeglądarki.',
    termsWarranty: '4. Wyłączenie rękojmi: Usługa świadczona jest „tak jak jest” bez gwarancji nieprzerwanej dostępności.',
    cookiesTitle: 'Polityka plików cookie i pamięci przeglądarki',
    cookiesSubtitle: 'Wykorzystanie niezbędnej pamięci przeglądarki zamiast plików reklamowych.',
    cookiesIntro: 'PXLB Studio nie stosuje trackerów reklamowych; do działania edytora używane są jedynie IndexedDB, localStorage, sessionStorage i pamięć RAM.',
    guidelinesTitle: 'Zasady społeczności',
    guidelinesSubtitle: 'Standardy publikacji z PXLB Studio do serwisu pxlb.fun.',
    guidelinesIntro: 'Udostępniaj własne lub autoryzowane prace, unikaj mowy nienawiści, nękania, treści jednoznacznie seksualnych i spamu.',
    copyrightTitle: 'Polityka praw autorskich',
    copyrightSubtitle: 'Ochrona praw twórców i procedura zgłoszeń naruszeń.',
    copyrightBody: 'Twórcy zachowują prawa do lokalnych dzieł. Naruszenia na pxlb.fun zgłaszaj przez stronę Kontakt z adresem URL i dowodem praw.',
    deletionTitle: 'Usuwanie konta i danych',
    deletionSubtitle: 'Instrukcja usunięcia danych lokalnych, odłączenia Dysku Google i usunięcia konta PXLB.',
    deletionLocal: '1. W panelu PXLB Studio usuń projekty i opróżnij kosz lub wyczyść dane witryny studio.pxlb.fun w przeglądarce.',
    deletionDrive: '2. Kliknij Wyloguj z Google Drive w panelu lub ustawieniach oraz cofnij dostęp na koncie Google.',
    deletionAccount: '3. Poproś o usunięcie konta w ustawieniach pxlb.fun lub napisz na adres support@pxlb.fun.',
    contactTitle: 'Kontakt i wsparcie',
    contactSubtitle: 'Oficjalny kontakt w sprawach technicznych, prywatności i praw autorskich.',
    contactBody: 'E-mail wsparcia i prywatności: support@pxlb.fun · Społeczność: https://pxlb.fun · Studio: https://studio.pxlb.fun',
  },
  pt: {
    effectiveLabel: `Em vigor em ${LEGAL_EFFECTIVE_DATE} · Revisão em ${LEGAL_REVISION_DATE}`,
    aboutTitle: 'Sobre o PXLB Studio',
    aboutSubtitle: 'Estúdio de pixel art e animação no navegador conectado ao ecossistema criativo PXLB.',
    aboutHeading: 'O que é o PXLB Studio',
    aboutIntro:
      'O PXLB Studio (studio.pxlb.fun) é o editor de pixel art, tilemap e sprites para pxlb.fun. Os projetos ficam no dispositivo via IndexedDB por padrão, com sincronização opcional via Google Drive (drive.file).',
    privacyTitle: 'Política de Privacidade',
    privacySubtitle: 'Como o studio.pxlb.fun trata artes locais, Google Drive opcional e autenticação PXLB.',
    privacyLocal: '1. Dados locais no dispositivo: Projetos, miniaturas, pastas, lixeira e timelapses ficam no IndexedDB (pxlb-studio-db) e preferências no localStorage.',
    privacyAuth: '2. Autenticação PXLB: Ao entrar no pxlb.fun, o Studio troca um nonce único (#pxlb_nonce=...) e guarda sessão e perfil público no sessionStorage.',
    privacyDrive: '3. Google Drive opcional: Somente quando ativado por você (escopo drive.file). Tokens OAuth ficam apenas na memória RAM e somem ao recarregar.',
    privacyPublish: '4. Publicação: Apenas a capa PNG achatada, título, legenda e metadados vão para o pxlb.fun; camadas editáveis permanecem privadas.',
    privacyControl: '5. Seus controles e exclusão: Exclua obras locais, esvazie a lixeira, desconecte o Google Drive ou solicite exclusão da conta na página Exclusão de Dados.',
    termsTitle: 'Termos de Uso',
    termsSubtitle: 'Termos aplicáveis ao uso do PXLB Studio em studio.pxlb.fun.',
    termsUse: '1. Uso aceitável: Cumpra a legislação aplicável e respeite direitos de terceiros ao exportar ou publicar obras.',
    termsIp: '2. Propriedade intelectual: Você mantém total propriedade sobre suas artes; publicar uma capa PNG autoriza exibição no pxlb.fun.',
    termsLocal: '3. Persistência local: Exporte cópias (.px / .pxlb.json) periodicamente ou use Google Drive para evitar perda ao limpar dados do navegador.',
    termsWarranty: '4. Isenção de garantias: O estúdio é oferecido no estado em que se encontra, sem garantia de disponibilidade ininterrupta.',
    cookiesTitle: 'Política de Cookies e Armazenamento',
    cookiesSubtitle: 'Armazenamento essencial do navegador em vez de cookies publicitários.',
    cookiesIntro: 'O PXLB Studio não utiliza rastreadores de anúncios; apenas IndexedDB, localStorage, sessionStorage e memória RAM sustentam o editor.',
    guidelinesTitle: 'Diretrizes da Comunidade',
    guidelinesSubtitle: 'Regras ao publicar arte do Studio para o pxlb.fun.',
    guidelinesIntro: 'Publique apenas pixel art original ou autorizada, sem assédio, discurso de ódio, conteúdo sexual explícito ou spam.',
    copyrightTitle: 'Política de Direitos Autorais',
    copyrightSubtitle: 'Direitos dos criadores e solicitações de remoção.',
    copyrightBody: 'Criadores mantêm direitos sobre obras locais. Para notificações de violação no pxlb.fun, envie URL e comprovação pela página Contato.',
    deletionTitle: 'Exclusão de Conta e Dados',
    deletionSubtitle: 'Passos para apagar dados locais, desconectar o Google Drive ou remover sua conta PXLB.',
    deletionLocal: '1. No Painel do Studio, exclua projetos e esvazie a lixeira ou limpe os dados do site studio.pxlb.fun no navegador.',
    deletionDrive: '2. Clique em Sair do Google Drive no Painel ou Configurações e revogue a permissão na segurança da conta Google.',
    deletionAccount: '3. Solicite a exclusão da conta nas configurações de pxlb.fun ou enviando e-mail para support@pxlb.fun.',
    contactTitle: 'Contato e Suporte',
    contactSubtitle: 'Canais oficiais para suporte, privacidade e direitos autorais.',
    contactBody: 'E-mail de suporte e privacidade: support@pxlb.fun · Comunidade: https://pxlb.fun · Studio: https://studio.pxlb.fun',
  },
  'zh-Hans': {
    effectiveLabel: `生效日期 ${LEGAL_EFFECTIVE_DATE} · 最后修订 ${LEGAL_REVISION_DATE}`,
    aboutTitle: '关于 PXLB Studio',
    aboutSubtitle: '连接 PXLB 创意生态系统的浏览器端像素画与动画工作区。',
    aboutHeading: '什么是 PXLB Studio',
    aboutIntro:
      'PXLB Studio (studio.pxlb.fun) 是面向 pxlb.fun 的像素画、瓦片地图与精灵动画编辑器。作品默认保存在本机 IndexedDB 中，并支持按需开启 Google Drive (drive.file) 同步与封面直发。',
    privacyTitle: '隐私政策',
    privacySubtitle: '说明 studio.pxlb.fun 如何处理本地作品数据、可选 Google Drive 同步及 PXLB 社区登录。',
    privacyLocal: '1. 本机存储数据：画布文档、缩略图、文件夹、回收站与延时帧均保存在浏览器 IndexedDB (pxlb-studio-db)，界面偏好保存在 localStorage。',
    privacyAuth: '2. PXLB 社区验证：通过 pxlb.fun 登录时，Studio 会交换一次性 nonce (#pxlb_nonce=...) 并将会话令牌与公开资料暂存于 sessionStorage。',
    privacyDrive: '3. 可选 Google Drive 同步：仅在您主动点击连接时请求 drive.file 权限；OAuth 令牌仅保留在内存 RAM 中，刷新或退出即清除。',
    privacyPublish: '4. 发布与外部请求：发布到 pxlb.fun 仅上传合并后的 PNG 封面图、标题、配文与必要元数据，可编辑图层始终保留在本地。',
    privacyControl: '5. 您的控制与删除权：您可随时删除本地作品、清空回收站、断开 Google Drive 或前往数据删除页面申请注销社区账户。',
    termsTitle: '服务条款',
    termsSubtitle: '适用于在 studio.pxlb.fun 使用 PXLB Studio 的条款。',
    termsUse: '1. 合法使用：请遵守适用法律法规并尊重第三方知识产权。',
    termsIp: '2. 作品版权：您对在 PXLB Studio 中创作的作品与源文件保留完整所有权；发布 PNG 封面即授权 pxlb.fun 依据社区规则展示。',
    termsLocal: '3. 本地存储提示：清除浏览器站点数据会清空本地作品，请定期导出 .px / .pxlb.json 或启用 Google Drive 备份。',
    termsWarranty: '4. 免责声明：本应用按“现状”提供，不作不间断运行保证。',
    cookiesTitle: 'Cookie 与浏览器存储政策',
    cookiesSubtitle: '说明 studio.pxlb.fun 如何使用必要浏览器存储而非广告追踪 Cookie。',
    cookiesIntro: 'PXLB Studio 不部署第三方广告追踪器，仅使用 IndexedDB、localStorage、sessionStorage 和内存状态以维持编辑器正常运行。',
    guidelinesTitle: '社区准则',
    guidelinesSubtitle: '从 Studio 向 pxlb.fun 发布像素画作品的行为规范。',
    guidelinesIntro: '仅发布原创或已获授权的作品，禁止骚扰、仇恨言论、色情露骨内容及垃圾刷屏，并使用真实准确的标题与描述。',
    copyrightTitle: '版权与知识产权政策',
    copyrightSubtitle: '创作者权益保护与侵权下架申报流程。',
    copyrightBody: '创作者对其本地创作拥有版权。如发现 pxlb.fun 上的公开内容侵权，请通过联系我们页面提交具体链接与权属证明。',
    deletionTitle: '账户与数据删除',
    deletionSubtitle: '删除本地工作室数据、撤销 Google Drive 授权或注销 PXLB 社区账户的分步指南。',
    deletionLocal: '1. 在工作室仪表盘删除作品并清空回收站，或在浏览器设置中清除 studio.pxlb.fun 的站点数据。',
    deletionDrive: '2. 在仪表盘或设置中退出 Google Drive，并可在 Google 账户安全设置中永久撤销访问权限。',
    deletionAccount: '3. 在 pxlb.fun 账户设置中提交注销，或使用关联邮箱发送请求至 support@pxlb.fun。',
    contactTitle: '联系与支持',
    contactSubtitle: '获取技术支持、咨询隐私问题或提交版权通知的官方渠道。',
    contactBody: '支持与隐私邮箱：support@pxlb.fun · 社区平台：https://pxlb.fun · 网页工作室：https://studio.pxlb.fun',
  },
  es: {
    effectiveLabel: `Vigente desde ${LEGAL_EFFECTIVE_DATE} · Última revisión ${LEGAL_REVISION_DATE}`,
    aboutTitle: 'Acerca de PXLB Studio',
    aboutSubtitle: 'Espacio de pixel art y animación en navegador conectado al ecosistema creativo PXLB.',
    aboutHeading: 'Qué es PXLB Studio',
    aboutIntro:
      'PXLB Studio (studio.pxlb.fun) es el editor de pixel art, tilemap y sprites para pxlb.fun. Los proyectos se guardan localmente en IndexedDB de forma predeterminada, con sincronización opcional de Google Drive (drive.file).',
    privacyTitle: 'Política de Privacidad',
    privacySubtitle: 'Cómo maneja studio.pxlb.fun las obras locales, Google Drive opcional y la autenticación de PXLB.',
    privacyLocal: '1. Datos en tu dispositivo: Proyectos, miniaturas, carpetas, papelera y timelapses se almacenan en IndexedDB (pxlb-studio-db) y preferencias en localStorage.',
    privacyAuth: '2. Autenticación en PXLB: Al iniciar sesión con pxlb.fun, Studio intercambia un nonce de un uso (#pxlb_nonce=...) y guarda sesión y perfil público en sessionStorage.',
    privacyDrive: '3. Google Drive opcional: Solo bajo solicitud expresa (ámbito drive.file). Los tokens OAuth viven únicamente en memoria RAM y se borran al recargar.',
    privacyPublish: '4. Publicación: Solo se sube la portada PNG acoplada, título, descripción y metadatos a pxlb.fun; las capas editables permanecen privadas.',
    privacyControl: '5. Tus controles y borrado: Puedes eliminar obras locales, vaciar la papelera, desconectar Google Drive o solicitar borrar tu cuenta en Eliminación de Datos.',
    termsTitle: 'Términos del Servicio',
    termsSubtitle: 'Condiciones de uso de PXLB Studio en studio.pxlb.fun.',
    termsUse: '1. Uso aceptable: Cumple la normativa vigente y respeta la propiedad intelectual de terceros.',
    termsIp: '2. Propiedad intelectual: Conservas todos los derechos de tus obras; publicar una portada PNG permite a pxlb.fun mostrarla según las normas comunitarias.',
    termsLocal: '3. Persistencia local: Exporta copias (.px / .pxlb.json) periódicamente o activa Google Drive para evitar pérdidas si borras datos del navegador.',
    termsWarranty: '4. Descargo de garantías: PXLB Studio se ofrece «tal cual», sin garantía de disponibilidad continua.',
    cookiesTitle: 'Política de Cookies y Almacenamiento',
    cookiesSubtitle: 'Cómo usa studio.pxlb.fun almacenamiento esencial en lugar de rastreadores publicitarios.',
    cookiesIntro: 'PXLB Studio no usa rastreadores de publicidad; solo utiliza IndexedDB, localStorage, sessionStorage y RAM para el editor.',
    guidelinesTitle: 'Normas de la Comunidad',
    guidelinesSubtitle: 'Estándares al publicar desde Studio en pxlb.fun.',
    guidelinesIntro: 'Comparte pixel art original o autorizado, evita acoso, discurso de odio, contenido sexual explícito o spam.',
    copyrightTitle: 'Política de Derechos de Autor',
    copyrightSubtitle: 'Derechos de los creadores y avisos de retirada.',
    copyrightBody: 'Los creadores conservan los derechos sobre sus obras locales. Reporta infracciones en pxlb.fun mediante la página Contacto con la URL y prueba.',
    deletionTitle: 'Eliminación de Cuenta y Datos',
    deletionSubtitle: 'Pasos para eliminar datos locales, desconectar Google Drive o borrar tu cuenta PXLB.',
    deletionLocal: '1. En el Panel de Studio elimina los proyectos y vacía la papelera, o borra los datos del sitio studio.pxlb.fun en tu navegador.',
    deletionDrive: '2. Pulsa Cerrar sesión de Google Drive en Panel o Ajustes y revoca el acceso desde tu cuenta de Google.',
    deletionAccount: '3. Solicita la eliminación de cuenta dentro de pxlb.fun o escribiendo a support@pxlb.fun.',
    contactTitle: 'Contacto y Soporte',
    contactSubtitle: 'Canales oficiales para soporte técnico, privacidad y derechos de autor.',
    contactBody: 'Correo de soporte y privacidad: support@pxlb.fun · Comunidad: https://pxlb.fun · Estudio: https://studio.pxlb.fun',
  },
  th: {
    effectiveLabel: `มีผลบังคับใช้ ${LEGAL_EFFECTIVE_DATE} · แก้ไขล่าสุด ${LEGAL_REVISION_DATE}`,
    aboutTitle: 'เกี่ยวกับ PXLB Studio',
    aboutSubtitle: 'พื้นที่ทำงานพิกเซลอาร์ตและแอนิเมชันบนเบราว์เซอร์ที่เชื่อมต่อกับระบบนิเวศ PXLB',
    aboutHeading: 'PXLB Studio คืออะไร',
    aboutIntro:
      'PXLB Studio (studio.pxlb.fun) คือเครื่องมือวาดพิกเซลอาร์ต ไทล์แมป และแอนิเมชันสไปรต์สำหรับ pxlb.fun โปรเจกต์ถูกบันทึกใน IndexedDB บนอุปกรณ์เป็นค่าเริ่มต้น พร้อมซิงก์ Google Drive (drive.file) แบบเลือกเปิดใช้ได้',
    privacyTitle: 'นโยบายความเป็นส่วนตัว',
    privacySubtitle: 'การจัดการผลงานในเครื่อง การซิงก์ Google Drive เสริม และการยืนยันตัวตน PXLB',
    privacyLocal: '1. ข้อมูลที่เก็บในอุปกรณ์: เอกสารงาน ภาพย่อ โฟลเดอร์ ถังขยะ และไทม์แลปส์ถูกเก็บใน IndexedDB (pxlb-studio-db) และการตั้งค่าใน localStorage',
    privacyAuth: '2. การยืนยันตัวตน PXLB: เมื่อเข้าสู่ระบบด้วย pxlb.fun ระบบจะแลกเปลี่ยน nonce แบบใช้ครั้งเดียว (#pxlb_nonce=...) และเก็บเซสชันไว้ใน sessionStorage',
    privacyDrive: '3. ซิงก์ Google Drive (ไม่บังคับ): เชื่อมต่อเมื่อคุณกดเลือกเท่านั้น (สิทธิ์ drive.file) โทเค็น OAuth อยู่ในหน่วยความจำ RAM ชั่วคราวเท่านั้น',
    privacyPublish: '4. การเผยแพร่: ส่งเฉพาะภาพปก PNG ชื่อเรื่อง คำอธิบาย และข้อมูลจำเป็นไปยัง pxlb.fun โดยเลเยอร์ที่แก้ไขได้ยังคงเป็นส่วนตัว',
    privacyControl: '5. การควบคุมและการลบข้อมูล: คุณสามารถลบงาน ล้างถังขยะ ยกเลิกเชื่อมต่อ Drive หรือขอลบบัญชีได้ทุกเมื่อที่หน้าการลบข้อมูล',
    termsTitle: 'ข้อกำหนดการใช้งาน',
    termsSubtitle: 'ข้อกำหนดสำหรับการใช้ PXLB Studio ที่ studio.pxlb.fun',
    termsUse: '1. การใช้งานที่เหมาะสม: ใช้งานอย่างถูกต้องตามกฎหมายและเคารพทรัพย์สินทางปัญญาของผู้อื่น',
    termsIp: '2. ลิขสิทธิ์ผลงาน: คุณยังคงเป็นเจ้าของผลงานและไฟล์ต้นฉบับทั้งหมดที่สร้างขึ้น',
    termsLocal: '3. การเก็บข้อมูลในเครื่อง: ควรส่งออกไฟล์ .px / .pxlb.json เป็นระยะหรือเปิดใช้ Google Drive เพื่อป้องกันการสูญหายจากการล้างข้อมูลเบราว์เซอร์',
    termsWarranty: '4. ข้อสงวนสิทธิ์: บริการนี้ให้บริการตามสภาพที่เป็นอยู่โดยไม่รับประกันการทำงานต่อเนื่องตลอดเวลา',
    cookiesTitle: 'นโยบายคุกกี้และการจัดเก็บบนเบราว์เซอร์',
    cookiesSubtitle: 'การใช้พื้นที่จัดเก็บที่จำเป็นของเบราว์เซอร์แทนคุกกี้ติดตามโฆษณา',
    cookiesIntro: 'PXLB Studio ไม่ใช้คุกกี้โฆษณา ใช้เพียง IndexedDB, localStorage, sessionStorage และ RAM เพื่อการทำงานของสตูดิโอเท่านั้น',
    guidelinesTitle: 'แนวทางชุมชน',
    guidelinesSubtitle: 'มาตรฐานเมื่อเผยแพร่ผลงานจากสตูดิโอไปยัง pxlb.fun',
    guidelinesIntro: 'แบ่งปันผลงานต้นฉบับหรือที่ได้รับอนุญาตเท่านั้น งดคุกคาม เหยียดหยาม เนื้อหาทางเพศที่โจ่งแจ้ง หรือสแปม',
    copyrightTitle: 'นโยบายลิขสิทธิ์และทรัพย์สินทางปัญญา',
    copyrightSubtitle: 'สิทธิ์ของครีเอเตอร์และขั้นตอนการแจ้งลบเนื้อหาละเมิดลิขสิทธิ์',
    copyrightBody: 'ผู้สร้างถือสิทธิ์ในผลงานของตน หากพบการละเมิดบน pxlb.fun กรุณาส่ง URL และหลักฐานผ่านหน้าติดต่อเรา',
    deletionTitle: 'การลบบัญชีและข้อมูล',
    deletionSubtitle: 'ขั้นตอนการลบข้อมูลในเครื่อง ยกเลิก Google Drive หรือลบบัญชีชุมชน PXLB',
    deletionLocal: '1. ในแดชบอร์ดสตูดิโอ ลบโปรเจกต์และล้างถังขยะ หรือล้างข้อมูลเว็บไซต์ studio.pxlb.fun ในการตั้งค่าเบราว์เซอร์',
    deletionDrive: '2. กดออกจากระบบ Google Drive ในแดชบอร์ดหรือการตั้งค่า และเพิกถอนสิทธิ์ได้ในการตั้งค่าความปลอดภัยบัญชี Google',
    deletionAccount: '3. ขอลบบัญชีภายในการตั้งค่า pxlb.fun หรือส่งอีเมลมาที่ support@pxlb.fun',
    contactTitle: 'ติดต่อและสนับสนุน',
    contactSubtitle: 'ช่องทางติดต่อทางการสำหรับปัญหาการใช้งาน ความเป็นส่วนตัว และลิขสิทธิ์',
    contactBody: 'อีเมลสนับสนุนและความเป็นส่วนตัว: support@pxlb.fun · ชุมชน: https://pxlb.fun · สตูดิโอ: https://studio.pxlb.fun',
  },
  'zh-Hant': {
    effectiveLabel: `生效日期 ${LEGAL_EFFECTIVE_DATE} · 最後修訂 ${LEGAL_REVISION_DATE}`,
    aboutTitle: '關於 PXLB Studio',
    aboutSubtitle: '連結 PXLB 創意生態系統的瀏覽器端像素畫與動畫工作區。',
    aboutHeading: '什麼是 PXLB Studio',
    aboutIntro:
      'PXLB Studio (studio.pxlb.fun) 是專為 pxlb.fun 打造的像素畫、圖塊地圖與精靈動畫編輯器。專案預設儲存在本機 IndexedDB，並可選用 Google Drive (drive.file) 同步與封面直發功能。',
    privacyTitle: '隱私權政策',
    privacySubtitle: '說明 studio.pxlb.fun 如何處理本機作品資料、選用 Google Drive 同步與 PXLB 社群登入。',
    privacyLocal: '1. 本機儲存資料：畫布文件、縮圖、資料夾、垃圾桶與縮時影格皆儲存於瀏覽器 IndexedDB (pxlb-studio-db)，設定儲存於 localStorage。',
    privacyAuth: '2. PXLB 社群驗證：透過 pxlb.fun 登入時，Studio 會交換一次性 nonce (#pxlb_nonce=...) 並將工作階段與公開個人資料暫存於 sessionStorage。',
    privacyDrive: '3. 選用 Google Drive 同步：僅於您主動連線時請求 drive.file 權限；OAuth 權杖僅保留於揮發性記憶體 RAM 中，重新整理或登出即清除。',
    privacyPublish: '4. 發佈與外部請求：發佈至 pxlb.fun 僅上傳平面化 PNG 封面圖、標題、說明與必要中繼資料，可編輯圖層永遠保留於本機。',
    privacyControl: '5. 您的控制與刪除權：您可隨時刪除本機作品、清空垃圾桶、中斷 Google Drive 連線，或於資料刪除頁面申請移除社群帳戶。',
    termsTitle: '服務條款',
    termsSubtitle: '適用於在 studio.pxlb.fun 使用 PXLB Studio 的條款。',
    termsUse: '1. 合法使用：請遵守相關法規並尊重第三方智慧財產權。',
    termsIp: '2. 作品版權：您對在 PXLB Studio 創作的作品與原始檔案保有完整所有權；發佈 PNG 封面即授權 pxlb.fun 依社群準則展示。',
    termsLocal: '3. 本機儲存提醒：清除瀏覽器網站資料可能會移除本機作品，建議定期匯出 .px / .pxlb.json 或啟用 Google Drive 備份。',
    termsWarranty: '4. 免責聲明：本工作室依「現況」提供，不保證服務永不中斷。',
    cookiesTitle: 'Cookie 與瀏覽器儲存政策',
    cookiesSubtitle: '說明 studio.pxlb.fun 如何使用必要瀏覽器儲存而非廣告追蹤 Cookie。',
    cookiesIntro: 'PXLB Studio 不部署第三方廣告追蹤器，僅使用 IndexedDB、localStorage、sessionStorage 與記憶體狀態維持編輯器運作。',
    guidelinesTitle: '社群準則',
    guidelinesSubtitle: '從 Studio 向 pxlb.fun 發佈像素畫作品之共同規範。',
    guidelinesIntro: '僅發佈原創或具明確授權之作品，禁止騷擾、仇恨言論、色情露骨內容與垃圾洗版，並請提供誠實準確的標題。',
    copyrightTitle: '版權與智慧財產權政策',
    copyrightSubtitle: '創作者權益保障與侵權下架申訴程序。',
    copyrightBody: '創作者保有本機原創作品的版權。如發現 pxlb.fun 上有侵權貼文，請透過聯絡我們頁面提供連結與權屬證明。',
    deletionTitle: '帳戶與資料刪除',
    deletionSubtitle: '刪除本機工作室資料、撤銷 Google Drive 存取權或移除 PXLB 社群帳戶之步驟。',
    deletionLocal: '1. 在工作室儀表板刪除作品並清空垃圾桶，或在瀏覽器設定中清除 studio.pxlb.fun 的網站資料。',
    deletionDrive: '2. 在儀表板或設定中登出 Google Drive，並可於 Google 帳戶安全性設定中永久撤銷權限。',
    deletionAccount: '3. 於 pxlb.fun 帳戶設定中提交刪除申請，或使用註冊信箱聯繫 support@pxlb.fun。',
    contactTitle: '聯絡與支援',
    contactSubtitle: '技術支援、隱私權疑問與版權通知之官方聯繫管道。',
    contactBody: '支援與隱私信箱：support@pxlb.fun · 社群平台：https://pxlb.fun · 網頁工作室：https://studio.pxlb.fun',
  },
}

function buildSummaryPack(s: LocalizedLegalSummary): LocaleLegalPack {
  const mk = (title: string, subtitle: string, heading: string, paragraphs: readonly string[]): LegalDocumentContent => ({
    title,
    subtitle,
    effectiveLabel: s.effectiveLabel,
    sections: [{ heading, paragraphs }],
  })
  return {
    about: mk(s.aboutTitle, s.aboutSubtitle, s.aboutHeading, [s.aboutIntro]),
    privacy: {
      title: s.privacyTitle,
      subtitle: s.privacySubtitle,
      effectiveLabel: s.effectiveLabel,
      sections: [
        {
          heading: s.privacyTitle,
          paragraphs: [s.privacyLocal, s.privacyAuth, s.privacyDrive, s.privacyPublish, s.privacyControl],
        },
      ],
    },
    terms: {
      title: s.termsTitle,
      subtitle: s.termsSubtitle,
      effectiveLabel: s.effectiveLabel,
      sections: [
        {
          heading: s.termsTitle,
          paragraphs: [s.termsUse, s.termsIp, s.termsLocal, s.termsWarranty],
        },
      ],
    },
    cookies: mk(s.cookiesTitle, s.cookiesSubtitle, s.cookiesTitle, [s.cookiesIntro]),
    'community-guidelines': mk(s.guidelinesTitle, s.guidelinesSubtitle, s.guidelinesTitle, [s.guidelinesIntro]),
    copyright: mk(s.copyrightTitle, s.copyrightSubtitle, s.copyrightTitle, [s.copyrightBody]),
    'data-deletion': {
      title: s.deletionTitle,
      subtitle: s.deletionSubtitle,
      effectiveLabel: s.effectiveLabel,
      sections: [
        {
          heading: s.deletionTitle,
          paragraphs: [s.deletionLocal, s.deletionDrive, s.deletionAccount],
        },
      ],
    },
    contact: mk(s.contactTitle, s.contactSubtitle, s.contactTitle, [s.contactBody]),
  }
}

export function getLegalDocument(
  route: LegalRouteId,
  locale: StudioLocale,
): LegalDocumentContent {
  if (locale === 'id') return ID_LEGAL[route]
  if (locale === 'en') return EN_LEGAL[route]
  const summary = LOCALE_LEGAL_SUMMARIES[locale]
  if (summary) {
    return buildSummaryPack(summary)[route]
  }
  return {
    ...EN_LEGAL[route],
    effectiveLabel: `${translate(locale, 'portal.legal.backHome')} · ${LEGAL_EFFECTIVE_DATE}`,
  }
}
