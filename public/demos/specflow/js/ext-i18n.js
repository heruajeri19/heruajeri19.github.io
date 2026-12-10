/* ext-i18n.js — UI language switch (English / Bahasa Indonesia / 한국어).
 * PATCH 2026-10-27 (mps-update)
 *
 * Only STATIC interface text is translated (menus, page titles, buttons, table headers, placeholders).
 * MPS data — titles, descriptions, comments, names, statuses — is never touched.
 * How it works: every English string that is rendered exactly as a key below is swapped in place; the original
 * text is remembered per DOM node, so switching back to English restores it. Unknown strings stay English. */
"use strict";
(function () {
  const X = (window.MPSX = window.MPSX || {});

  // English -> [Bahasa Indonesia, 한국어]
  const D = {
    // shell / navigation
    "Overview": ["Ringkasan", "개요"], "Dashboard": ["Dasbor", "대시보드"], "All MPS": ["Semua MPS", "전체 MPS"],
    "Team To-Do": ["To-Do Tim", "팀 할 일"], "Feedback": ["Masukan", "피드백"], "Manual PIC": ["PIC Manual", "매뉴얼 담당자"],
    "Create MPS": ["Buat MPS", "MPS 생성"], "P/N List": ["Daftar P/N", "P/N 목록"], "Delegation": ["Delegasi", "위임"],
    "Export Report": ["Ekspor Laporan", "보고서 내보내기"], "My Work": ["Pekerjaan Saya", "내 업무"],
    "My Approvals": ["Persetujuan Saya", "내 승인"], "Final Approval": ["Persetujuan Akhir", "최종 승인"],
    "Urgent / Overdue": ["Mendesak / Terlambat", "긴급 / 지연"], "History": ["Riwayat", "이력"],
    "Notification Setting": ["Pengaturan Notifikasi", "알림 설정"], "Settings": ["Pengaturan", "설정"],
    "Admin": ["Admin", "관리자"], "Users & Departments": ["Pengguna & Departemen", "사용자 및 부서"], "Options": ["Opsi", "옵션"],
    "Manual Drawing Approval Portal": ["Portal Persetujuan Gambar Manual", "매뉴얼 도면 승인 포털"],
    "Dark": ["Gelap", "다크"], "Light": ["Terang", "라이트"], "Loading…": ["Memuat…", "불러오는 중…"],
    "online": ["online", "접속 중"], "Online now": ["Sedang online", "현재 접속자"],
    // dashboard
    "View dashboard for": ["Lihat dasbor untuk", "대시보드 보기 대상"],
    "All MPS (every PIC)": ["Semua MPS (setiap PIC)", "전체 MPS (모든 담당자)"],
    "Total": ["Total", "전체"], "Open": ["Terbuka", "오픈"], "Reflect": ["Reflect", "반영 필요"], "Resolved": ["Resolved", "해결됨"],
    "Closed": ["Selesai", "종료"], "Overdue": ["Terlambat", "기한 초과"], "This Month": ["Bulan Ini", "이번 달"],
    "Delayed": ["Terlambat", "지연"], "Working": ["Dikerjakan", "작업 중"], "Complete": ["Selesai", "완료"],
    "past due date": ["lewat jatuh tempo", "기한 초과"], "not closed yet": ["belum ditutup", "미종료"], "closed": ["ditutup", "종료됨"],
    "Aging — Pending Department Approvals": ["Umur — Persetujuan Departemen yang Menunggu", "경과 기간 — 부서 승인 대기"],
    "0–2 days": ["0–2 hari", "0–2일"], "3–5 days": ["3–5 hari", "3–5일"], "6+ days (critical)": ["6+ hari (kritis)", "6일 이상 (위험)"],
    "Progress per Role (department)": ["Progres per Role (departemen)", "역할(부서)별 진행"],
    "Progress per Team": ["Progres per Tim", "팀별 진행"],
    "Click a row to see exactly who hasn't approved yet.": ["Klik baris untuk melihat siapa yang belum menyetujui.", "행을 클릭하면 아직 승인하지 않은 사람을 볼 수 있습니다."],
    "Bottleneck — Longest Waiting": ["Hambatan — Menunggu Terlama", "병목 — 가장 오래 대기"],
    "Who currently holds the most / oldest pending approvals.": ["Siapa yang saat ini memegang persetujuan tertunda terbanyak / terlama.", "현재 대기 승인이 가장 많거나 오래된 담당자"],
    "Trend — This Week vs Last Week": ["Tren — Minggu Ini vs Minggu Lalu", "추이 — 이번 주 vs 지난주"],
    "Created": ["Dibuat", "생성"], "Revisions per Model": ["Revisi per Model", "모델별 리비전"], "Needs Attention": ["Perlu Perhatian", "확인 필요"],
    "PIC": ["PIC", "담당자"], "Role · Team": ["Role · Tim", "역할 · 팀"], "Pending": ["Menunggu", "대기"], "Oldest": ["Terlama", "최장"],
    "Average": ["Rata-rata", "평균"], "Model": ["Model", "모델"], "Tickets": ["Tiket", "티켓"], "Revisions": ["Revisi", "리비전"],
    "Ticket": ["Tiket", "티켓"], "Status": ["Status", "상태"], "Due": ["Jatuh Tempo", "기한"], "Pending Dept": ["Dept Menunggu", "대기 부서"],
    "Nothing needs attention.": ["Tidak ada yang perlu perhatian.", "확인이 필요한 항목이 없습니다."],
    // lists / filters
    "Department": ["Departemen", "부서"], "Search": ["Cari", "검색"], "Apply": ["Terapkan", "적용"], "All": ["Semua", "전체"],
    "MPS No": ["No. MPS", "MPS 번호"], "Title": ["Judul", "제목"], "Approved": ["Disetujui", "승인됨"], "Apprv Rev": ["Rev Persetujuan", "승인 Rev"],
    "No tickets found.": ["Tiket tidak ditemukan.", "티켓이 없습니다."], "Clear": ["Hapus", "지우기"],
    "Clear all column filters": ["Hapus semua filter kolom", "모든 열 필터 지우기"],
    "MPS no, P/N, model, ECO…": ["No. MPS, P/N, model, ECO…", "MPS 번호, P/N, 모델, ECO…"],
    // P/N list
    "Add P/N": ["Tambah P/N", "P/N 추가"], "Add P/N / import from Excel": ["Tambah P/N / impor dari Excel", "P/N 추가 / 엑셀 가져오기"],
    "Part No.": ["No. Part", "부품 번호"], "Technical Specification": ["Spesifikasi Teknis", "기술 사양"], "Year": ["Tahun", "연도"],
    "No MPS": ["Belum ada MPS", "MPS 없음"], "Completed / nothing running": ["Selesai / tidak ada yang berjalan", "완료 / 진행 중 없음"],
    "MPS running": ["MPS berjalan", "MPS 진행 중"],
    "Running & urgent (due ≤ 2 days)": ["Berjalan & mendesak (jatuh tempo ≤ 2 hari)", "진행 중 & 긴급 (기한 ≤ 2일)"],
    "Delay": ["Terlambat", "지연"], "Urgent": ["Mendesak", "긴급"],
    "Order: Delay → Urgent → Working → Complete → No MPS": ["Urutan: Terlambat → Mendesak → Dikerjakan → Selesai → Belum ada MPS", "순서: 지연 → 긴급 → 작업 중 → 완료 → MPS 없음"],
    "Filter by P/N, spec or year…": ["Filter menurut P/N, spesifikasi atau tahun…", "P/N, 사양, 연도로 필터…"],
    "Click a row to see its Dev MPS → MP MPS tree.": ["Klik baris untuk melihat pohon Dev MPS → MP MPS.", "행을 클릭하면 Dev MPS → MP MPS 트리를 볼 수 있습니다."],
    // common buttons
    "Save": ["Simpan", "저장"], "Cancel": ["Batal", "취소"], "Close": ["Tutup", "닫기"], "Confirm": ["Konfirmasi", "확인"],
    "Add": ["Tambah", "추가"], "Remove": ["Hapus", "제거"], "Edit": ["Ubah", "수정"], "Delete": ["Hapus", "삭제"],
    "Export": ["Ekspor", "내보내기"], "Notify": ["Ingatkan", "알림"], "Approve": ["Setujui", "승인"], "Reject": ["Tolak", "반려"],
    "Reassign": ["Tugaskan ulang", "재지정"], "Revoke": ["Tarik kembali", "철회"], "Details": ["Detail", "상세"], "View": ["Lihat", "보기"],
    "Save as Draft": ["Simpan sebagai Draf", "임시 저장"], "Submit for Approval": ["Ajukan untuk Persetujuan", "승인 요청"],
    "Save changes": ["Simpan perubahan", "변경 저장"], "Save & Create Revision": ["Simpan & Buat Revisi", "저장 후 리비전 생성"],
    "Save changes (no new revision)": ["Simpan perubahan (tanpa revisi baru)", "변경 저장 (새 리비전 없음)"],
    "More": ["Lainnya", "더보기"],
    // create MPS
    "Stage": ["Tahap", "단계"], "Manual Type": ["Tipe Manual", "매뉴얼 유형"], "Language": ["Bahasa", "언어"], "Region": ["Wilayah", "지역"],
    "ECO No.": ["No. ECO", "ECO 번호"], "Due Date": ["Tanggal Jatuh Tempo", "기한"], "Description": ["Deskripsi", "설명"],
    "Documents": ["Dokumen", "문서"], "Related MPS": ["MPS Terkait", "관련 MPS"], "Approval Assignment": ["Penugasan Persetujuan", "승인 지정"],
    // settings
    "Appearance": ["Tampilan", "화면"], "The whole app re-tints through its glass.": ["Seluruh aplikasi berubah warna mengikuti kaca.", "앱 전체가 유리 효과에 맞춰 색이 바뀝니다."],
    "Theme": ["Tema", "테마"], "Auto": ["Otomatis", "자동"], "Wallpaper": ["Wallpaper", "배경화면"], "Plain": ["Polos", "기본"],
    "Accent": ["Aksen", "강조색"], "Glass": ["Kaca", "글래스"], "Transparent": ["Transparan", "투명"], "Tinted": ["Berwarna", "틴트"],
    "Reduce transparency": ["Kurangi transparansi", "투명도 줄이기"],
    "Solid surfaces, no frost — faster on older PCs": ["Permukaan solid tanpa efek kaca — lebih cepat di PC lama", "불투명 배경, 블러 없음 — 오래된 PC에서 더 빠름"],
    "Saved to your account, so it follows you to other PCs. Wallpaper and glass show once a wallpaper other than Plain is chosen.": [
      "Disimpan di akun Anda, jadi ikut ke PC lain. Wallpaper dan kaca tampil setelah memilih wallpaper selain Polos.",
      "계정에 저장되어 다른 PC에서도 적용됩니다. 배경화면과 글래스는 '기본' 이외의 배경화면을 선택하면 표시됩니다."],
    "Translation covers menus, titles, buttons and table headers. MPS data (titles, descriptions, comments) stays as written.": [
      "Terjemahan mencakup menu, judul, tombol, dan header tabel. Data MPS (judul, deskripsi, komentar) tetap seperti aslinya.",
      "번역은 메뉴, 제목, 버튼, 표 머리글에 적용됩니다. MPS 데이터(제목, 설명, 코멘트)는 원문 그대로입니다."],
    "Profile": ["Profil", "프로필"], "Name": ["Nama", "이름"], "Roles": ["Role", "권한"],
    // feedback
    "Send feedback": ["Kirim masukan", "피드백 보내기"], "My feedback": ["Masukan saya", "내 피드백"], "Inbox": ["Kotak masuk", "수신함"],
    "FAQ Archive": ["Arsip FAQ", "FAQ 보관함"], "Category": ["Kategori", "분류"], "Subject": ["Subjek", "제목"], "Message": ["Pesan", "내용"],
    "Bug": ["Bug", "버그"], "Idea": ["Ide", "아이디어"], "Question": ["Pertanyaan", "질문"], "Other": ["Lainnya", "기타"],
    "Submit": ["Kirim", "보내기"], "Send reply": ["Kirim balasan", "답글 보내기"], "Reply": ["Balas", "답글"],
    "Mark as closed": ["Tandai selesai", "종료 처리"], "Reopen": ["Buka kembali", "다시 열기"], "Updated": ["Diperbarui", "수정일"],
    "Replies": ["Balasan", "답글"], "From": ["Dari", "보낸 사람"],
    "Tell us what to fix or improve. Paste a screenshot straight into the message box if it helps.": [
      "Beri tahu kami apa yang perlu diperbaiki atau ditingkatkan. Tempel screenshot langsung ke kotak pesan bila perlu.",
      "수정하거나 개선할 점을 알려 주세요. 필요하면 스크린샷을 메시지 칸에 바로 붙여넣을 수 있습니다."],
    "You have not sent any feedback yet.": ["Anda belum mengirim masukan.", "보낸 피드백이 없습니다."],
    "Old FAQ entries (read-only). New questions now go through Feedback.": ["Entri FAQ lama (hanya baca). Pertanyaan baru kini lewat Masukan.", "이전 FAQ 항목(읽기 전용). 새 질문은 이제 피드백으로 받습니다."],
    // team to-do
    "My queue": ["Antrean saya", "내 대기열"], "By person": ["Per orang", "담당자별"], "By MPS": ["Per MPS", "MPS별"],
    "Due within 3 days": ["Jatuh tempo ≤ 3 hari", "3일 이내 기한"], "Later": ["Berikutnya", "이후"], "Team": ["Tim", "팀"],
    "Only overdue": ["Hanya yang terlambat", "지연만"], "Search name or SSO…": ["Cari nama atau SSO…", "이름 또는 SSO 검색…"],
    "Search MPS, title or person…": ["Cari MPS, judul atau orang…", "MPS, 제목, 담당자 검색…"],
    "Nobody has a pending approval right now.": ["Saat ini tidak ada persetujuan yang menunggu.", "현재 대기 중인 승인이 없습니다."],
    "Nothing waiting for you. You're all caught up.": ["Tidak ada yang menunggu Anda. Semua beres.", "대기 중인 항목이 없습니다."],
    // misc
    "Share link": ["Salin tautan", "링크 복사"],
  };

  const RULES = [
    [/^(\d+) pending$/, "$1 menunggu", "$1 대기"], [/^(\d+) overdue$/, "$1 terlambat", "$1 지연"],
    [/^(\d+) ticket\(s\)$/, "$1 tiket", "$1건"], [/^(\d+) urgent \(due ≤ (\d+) days?\)$/, "$1 mendesak (jatuh tempo ≤ $2 hari)", "긴급 $1건 (기한 ≤ $2일)"],
    [/^(\d+) of (\d+) ticket\(s\) shown$/, "$1 dari $2 tiket ditampilkan", "$2건 중 $1건 표시"],
  ];

  const IDX = { id: 0, ko: 1 };
  let LANG = "en";
  const ORIG = new WeakMap();
  let observer = null;
  let scheduled = false;

  function translateCore(core) {
    const e = D[core];
    if (e) return e[IDX[LANG]] || null;
    for (const [re, id, ko] of RULES) {
      if (re.test(core)) return core.replace(re, LANG === "id" ? id : ko);
    }
    return null;
  }
  const SPLIT = /^([^\p{L}\p{N}]*)([\s\S]*?)(\s*)$/u;
  function translateString(s) {
    const m = SPLIT.exec(s);
    if (!m || !m[2]) return s;
    const t = translateCore(m[2]);
    return t ? m[1] + t + m[3] : s;
  }
  X.t = (s) => (LANG === "en" ? s : translateString(s));

  const SKIP_SEL = ".rte-area, .rich-view, .mono, code, pre, textarea, script, style, [data-no-i18n]";
  function skip(el) { return !el || !!(el.closest && el.closest(SKIP_SEL)); }

  function doText(node) {
    const cur = node.nodeValue;
    let rec = ORIG.get(node);
    if (!rec || rec.out !== cur) { rec = { orig: cur, out: cur, lang: null }; ORIG.set(node, rec); }
    const out = LANG === "en" ? rec.orig : translateString(rec.orig);
    if (out !== cur) node.nodeValue = out;
    rec.out = out;
    rec.lang = LANG;
  }
  const ATTRS = ["placeholder", "title"];
  function doAttrs(el) {
    for (const a of ATTRS) {
      if (!el.hasAttribute(a)) continue;
      const key = "i18n" + a;
      const cur = el.getAttribute(a);
      if (el.dataset[key + "out"] !== cur) { el.dataset[key] = cur; }
      const orig = el.dataset[key];
      const out = LANG === "en" ? orig : translateString(orig);
      if (out !== cur) el.setAttribute(a, out);
      el.dataset[key + "out"] = out;
    }
  }
  function translateTree(root) {
    root = root || document.body;
    if (!root) return;
    if (observer) observer.disconnect();
    try {
      const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = tw.nextNode())) {
        if (!n.nodeValue || !n.nodeValue.trim()) continue;
        const done = ORIG.get(n);
        if (done && done.lang === LANG && done.out === n.nodeValue) continue; // already handled in this language
        const p = n.parentNode;
        if (skip(p)) continue;
        if (p.tagName === "OPTION" && !p.hasAttribute("value")) continue; // option text doubles as the value
        doText(n);
      }
      if (root.querySelectorAll) {
        root.querySelectorAll("[placeholder],[title]").forEach((el) => { if (!skip(el)) doAttrs(el); });
      }
    } finally { arm(); }
  }
  function arm() {
    if (!observer) return;
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; if (LANG !== "en") translateTree(document.body); });
  }
  X.setLang = function (lang) {
    const next = IDX[lang] !== undefined ? lang : "en";
    const was = LANG;
    LANG = next;
    document.documentElement.setAttribute("lang", next);
    if (!observer && typeof MutationObserver !== "undefined" && document.body) observer = new MutationObserver(() => { if (LANG !== "en") schedule(); });
    if (next !== "en" || was !== "en") translateTree(document.body);
  };
  X.getLang = () => LANG;
  X.translateTree = translateTree;
})();
