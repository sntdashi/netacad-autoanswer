# NetAcad Copilot v3.0

Browser extension (Chrome Manifest V3) untuk Cisco Networking Academy (NetAcad) dengan **1-Click Smart Auto-Pilot**, **Multi-Provider AI + Auto-Failover**, **Vision Screenshot AI**, **Live Model Auto-Detect & Search**, dan **3-Level Waterfall Course Completer**.

## Fitur Utama

- **▶ 1-Click Smart Auto-Pilot**:
  - Otomatis mendeteksi apakah halaman saat ini adalah **Quiz / Checkpoint Exam** atau **Modul Materi**, lalu menjalankan mode yang tepat hingga selesai.
  - Dilengkapi **Background Watchdog** yang otomatis membangunkan ulang automation jika NetAcad me-reload iframe antar soal atau sub-modul.
- **Multi-Provider AI + Cross-Provider Auto-Failover**:
  - Mendukung **Google Gemini**, **Groq**, **OpenAI**, **Anthropic Claude**, dan **OpenRouter**.
  - **🔍 Live Model Auto-Detect & Search**: otomatis membaca daftar model aktif langsung dari API key kamu + kotak pencarian real-time (termasuk label `[FREE]` di OpenRouter).
  - **Auto-Failover & Cooldown**: jika satu model/provider terkena `429` (kuota habis), `503` (high demand), atau `404`, otomatis pindah ke model/provider cadangan yang sudah tersimpan tanpa berhenti.
  - **Background Proxy Fetch**: semua request API dilewatkan service worker dengan timeout ketat agar bebas blokir CSP/CORS dan tidak pernah hang.
- **Vision Screenshot AI & Quiz Solver**:
  - Menangkap screenshot layar tab (`chrome.tabs.captureVisibleTab`) untuk soal bertopologi/exhibit, otomatis memindahkan tab `Question N Topology`, dan mengirim gambar ke Vision AI.
  - Mendukung **Single Choice**, **Multi-Select (`Choose two/three`)**, **Object-Matching (`A/B/C/D` auto-connect)**, dan **Fill-in-the-Blank**.
  - Otomatis menyelamatkan soal belum terjawab di halaman `Submit My Assessment`, mencentang konfirmasi, dan **Auto-Reset (hingga 2x)** jika kuis belum lulus.
- **3-Level Waterfall Course Completer**:
  - Mengalir otomatis dari **Module (`< 100%`) → Section (`X < Y`) → Sub-topik belum centang hijau**, melewati module yang sudah `100%` dan melewati Final Exam / Survey.
  - Otomatis menyelesaikan **Video** (mute → play → seek ke akhir), **Lab / Packet Tracer PDF** (otomatis menutup tab PDF yang muncul agar fokus tidak terganggu), dan **Activity interaktif**.
- **Live HUD, Session Stats & 1-Click Debug Log**:
  - Menampilkan status fase aktif secara live, penghitung soal/section terselesaikan, serta tombol **📋 Copy Log** & **🗑 Clear** untuk debugging instan.

## Cara Install

1. Clone repo ini:
   ```bash
   git clone https://github.com/sntdashi/netacad-autoanswer.git
   ```
2. Buka `chrome://extensions/` → aktifkan **Developer mode**.
3. Klik **Load unpacked** → pilih folder `netacad-autoanswer`.
4. Klik icon **NetAcad Copilot** → buka **⚙ AI & Settings** → pilih provider (disarankan **Groq** `openai/gpt-oss-120b` / `qwen/qwen3.8-27b` atau **Gemini** `gemini-3.5-flash`) → masukkan API key → klik **🔍 Detect Models** → **Save Settings**.
5. Buka halaman kursus/quiz NetAcad lalu klik **▶ Smart Auto-Pilot**.

## License

MIT License. See [LICENSE](LICENSE).
