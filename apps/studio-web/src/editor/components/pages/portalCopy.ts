import type { StudioLocale } from '../../locale'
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

export function usePortalLang(locale: StudioLocale): 'id' | 'en' {
  return locale === 'id' ? 'id' : 'en'
}

export function getLegalDocument(
  route: LegalRouteId,
  lang: 'en' | 'id',
): LegalDocumentContent {
  if (lang === 'id') {
    switch (route) {
      case 'about':
        return {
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
        }
      case 'privacy':
        return {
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
        }
      case 'terms':
        return {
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
        }
      case 'cookies':
        return {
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
        }
      case 'community-guidelines':
        return {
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
        }
      case 'copyright':
        return {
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
        }
      case 'data-deletion':
        return {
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
        }
      case 'contact':
        return {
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
        }
    }
  }

  switch (route) {
    case 'about':
      return {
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
      }
    case 'privacy':
      return {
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
      }
    case 'terms':
      return {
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
      }
    case 'cookies':
      return {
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
      }
    case 'community-guidelines':
      return {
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
      }
    case 'copyright':
      return {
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
      }
    case 'data-deletion':
      return {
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
      }
    case 'contact':
      return {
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
      }
  }
}
