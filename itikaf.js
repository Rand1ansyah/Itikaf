// =========================================================
// KONFIGURASI SUPABASE & KONSTANTA MASJID AL-FALAH GDC
// =========================================================
const SUPABASE_URL = "https://hthqbbdghgntvlypmslh.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh0aHFiYmRnaGdudHZseXBtc2xoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwMTg0NzksImV4cCI6MjExMTU5NDQ3OX0.oF9LXnGh2wNKtG795GSKoKyDCQtzalembr2_BAWvUNQ";
const WA_ADMIN_ALFALAH = "628567994100"; // 08567994100
const PIN_ADMIN = "1447";
const LOGO_STRUK = "1797254211174.png";

let db = null;

if (window.supabase) {
  try {
    db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } catch (err) {
    console.error("Gagal menginisialisasi Supabase:", err);
  }
} else {
  console.error(
    "Library Supabase tidak dimuat. Periksa koneksi CDN atau blokir skrip.",
  );
}

function pesanErrorSupabase(error) {
  if (!error) return "Terjadi kesalahan yang tidak diketahui.";
  if (error.code === "42501") {
    return "Akses ditolak RLS/permission Supabase. Aktifkan policy dan GRANT untuk role anon.";
  }
  return error.message || "Terjadi kesalahan Supabase.";
}

function pesanGagalPendaftaran(error, kodeReg) {
  const pesan = pesanErrorSupabase(error);
  if (/failed to fetch|network|load failed/i.test(pesan)) {
    return `Koneksi terputus saat menyimpan. Status pendaftaran belum dapat dipastikan. Sebelum mencoba lagi, minta admin memeriksa kode ${kodeReg} di daftar jama'ah.`;
  }
  return `Gagal menyimpan pendaftaran: ${pesan}`;
}

async function simpanMasterJamaah(data) {
  try {
    const { error } = await db
      .from("master_jamaah")
      .upsert(data, { onConflict: "nik_atau_hp" });
    if (error) throw error;
    return true;
  } catch (error) {
    console.error("Gagal menyimpan master alumni:", error);
    alert(
      "Pendaftaran berhasil disimpan, tetapi data alumni belum tersimpan. Jangan mendaftar ulang; hubungi admin.",
    );
    return false;
  }
}

// State Aplikasi
let daftarAnggota = [];
let dataPendaftaranRealtime = [];
let statusDataPendaftaran = "memuat";
let tanggalMalam21Rekap = null;
let statusJadwalRekap = "memuat";
let malamRekapTerakhir = null;
let batasWaktuAktif = null;
let hargaPerOrang = 0;
let hargaInfakTersedia = false;
let terakhirRegistrasi = null;
let jumlahNotifBaru = 0;
let streamKameraScan = null;
let permintaanKameraScan = 0;
let frameScanKamera = null;
let waktuFrameScanTerakhir = 0;
let canvasScanKamera = null;
let contextScanKamera = null;
let audioScan = null;
let verifikasiScanBerjalan = false;
let printerBluetooth = null;
let printerSedangMencetak = false;
let dataTiketCetak = null;
let idPendaftaranCetak = null;
let dataEditRekap = null;
let nominalManualEditRekap = "";
let dataEditPeserta = null;
const pendaftaranSedangDikelola = new Set();
const KATEGORI_PESERTA = ["Dewasa", "Remaja", "Anak-anak"];
const WILAYAH_PENDAFTARAN = [
  "Cluster Anggrek 3",
  "Cluster Anggrek 2",
  "Cluster New Anggrek 3",
  "Luar Anggrek 2 dan 3",
];
const WILAYAH_ANGGREK_LAMA = "Anggrek 2 dan 3";

function namaWilayahRekap(wilayah) {
  if (wilayah === "Luar Anggrek 2 dan 3") return "Jama'ah";
  return WILAYAH_PENDAFTARAN.includes(wilayah) ? wilayah : "Belum diketahui";
}

function escapeTeksHtml(teks) {
  return String(teks).replace(
    /[&<>"']/g,
    (karakter) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[karakter],
  );
}

// Kumpulan Kata-kata Penyemangat Lailatul Qadar
const KATA_PENYEMANGAT = [
  '"Carilah Lailatul Qadar pada sepuluh malam terakhir di bulan Ramadhan." (HR. Bukhari & Muslim)',
  '"Barangsiapa melaksanakan shalat pada malam Lailatul Qadar karena iman dan mengharap pahala, diampuni dosa-dosanya yang telah lalu." (HR. Bukhari)',
  '"Malam kemuliaan itu lebih baik dari seribu bulan." (QS. Al-Qadr: 3)',
  "\"Perbanyaklah doa: Allahumma innaka 'afuwwun tuhibbul 'afwa fa'fu 'anni.\"",
  '"Jaga niat ikhlas I\'tikaf di Masjid Al-Falah GDC, semoga Allah mempertemukan kita dengan Lailatul Qadar."',
];

// =========================================================
// INISIALISASI SAAT HALAMAN DIMUAT
// =========================================================
document.addEventListener("DOMContentLoaded", () => {
  void muatPrinterBluetooth();
  initJamRealtime();
  initKataPenyemangat();
  setTanggalPengisianOtomatis();
  muatPengaturanBatasWaktu();
  muatDataPendaftaran();
  subscribeRealtimeSupabase();
  document
    .getElementById("pilihMalamRekap")
    .addEventListener("change", renderRekapMalam);

  // Sinkronkan nama PJ ke list peserta jika dicentang
  document.getElementById("namaPj").addEventListener("input", syncPjKePeserta);
  document.getElementById("jkPj").addEventListener("change", syncPjKePeserta);
  document
    .getElementById("kategoriPj")
    .addEventListener("change", syncPjKePeserta);
  document
    .getElementById("malamCheckboxes")
    .addEventListener("change", updateRingkasanPembayaran);
  [
    "nominalInfak",
    "infakTambahan",
    "setHargaPerOrang",
    "admNominal",
    "admShadaqah",
    "editNominal",
    "editShadaqah",
  ].forEach((id) => {
    const input = document.getElementById(id);
    input.addEventListener("focus", () => {
      if (!input.readOnly && input.value === "0") {
        input.value = "";
        if (id === "nominalInfak" || id === "infakTambahan")
          updateRingkasanPembayaran();
      }
    });
    input.addEventListener("input", () => {
      formatInputRupiah(input);
      if (id === "nominalInfak" || id === "infakTambahan")
        updateRingkasanPembayaran();
      if (id === "editNominal" && !input.readOnly)
        nominalManualEditRekap = input.value;
      if (id === "editShadaqah") updateNominalEditMalam();
    });
  });
  document
    .getElementById("editMalamRekap")
    .addEventListener("change", updateNominalEditMalam);
  const qrisModal = document.getElementById("qrisModal");
  document
    .getElementById("qrisPreviewButton")
    .addEventListener("click", () => qrisModal.showModal());
  document
    .getElementById("closeQrisModal")
    .addEventListener("click", () => qrisModal.close());
  qrisModal.addEventListener("click", (event) => {
    if (event.target === qrisModal) qrisModal.close();
  });
  const modalHasilScan = document.getElementById("modalHasilScan");
  document
    .getElementById("tutupHasilScan")
    .addEventListener("click", () => modalHasilScan.close());
  modalHasilScan.addEventListener("close", () => {
    document.getElementById("inputScanKode").focus();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && qrisModal.open) {
      event.preventDefault();
      qrisModal.close();
    }
  });
  document
    .getElementById("btnMulaiScanKamera")
    .addEventListener("click", mulaiScanKamera);
  document
    .getElementById("btnStopScanKamera")
    .addEventListener("click", () => hentikanScanKamera());
  document.getElementById("metodeScan").addEventListener("change", (event) => {
    const bluetooth = event.target.value === "bluetooth";
    document.getElementById("kontrolScanKamera").hidden = bluetooth;
    document.getElementById("panduanScannerBluetooth").hidden = !bluetooth;
    if (bluetooth) {
      hentikanScanKamera();
      document.getElementById("inputScanKode").focus();
    }
  });
  document.getElementById("kameraScanSelect").addEventListener("change", () => {
    if (streamKameraScan) void mulaiScanKamera();
  });
  document
    .getElementById("formLoginAdmin")
    .addEventListener("submit", (event) => {
      event.preventDefault();
      loginAdmin();
    });
  document
    .getElementById("formScanKode")
    .addEventListener("submit", (event) => {
      event.preventDefault();
      void verifikasiTiketNasi();
    });
  document
    .getElementById("formResetJamaah")
    .addEventListener("submit", (event) => {
      event.preventDefault();
      void resetDataJamaah();
    });
  document.getElementById("tbodyJamaah").addEventListener("click", (event) => {
    const tombolPeserta = event.target.closest("[data-aksi-peserta]");
    if (tombolPeserta) {
      const reg =
        dataPendaftaranRealtime[Number(tombolPeserta.dataset.regIndex)];
      const peserta =
        reg?.peserta?.[Number(tombolPeserta.dataset.pesertaIndex)];
      if (reg && peserta) {
        if (tombolPeserta.dataset.aksiPeserta === "edit") {
          bukaEditPeserta(reg, peserta);
        } else if (tombolPeserta.dataset.aksiPeserta === "hapus") {
          void hapusPeserta(reg, peserta);
        }
      }
      return;
    }
    const tombolHapusRombongan = event.target.closest("[data-hapus-rombongan]");
    if (tombolHapusRombongan) {
      const reg =
        dataPendaftaranRealtime[Number(tombolHapusRombongan.dataset.regIndex)];
      if (reg) void hapusDataJamaah(reg.id, reg.nama_pj);
      return;
    }
    const tombolEdit = event.target.closest("[data-edit-rekap]");
    if (tombolEdit) {
      const reg = dataPendaftaranRealtime[Number(tombolEdit.dataset.regIndex)];
      if (reg) bukaEditRekap(reg);
      return;
    }
    const tombol = event.target.closest("[data-verifikasi-lama]");
    if (!tombol) return;
    const reg = dataPendaftaranRealtime[Number(tombol.dataset.regIndex)];
    const peserta = reg?.peserta?.[Number(tombol.dataset.pesertaIndex)];
    if (peserta) void verifikasiTiketLama(reg, peserta);
  });
  document
    .getElementById("formEditRekap")
    .addEventListener("submit", (event) => {
      event.preventDefault();
      void simpanEditRekap();
    });
  document.getElementById("batalEditRekap").addEventListener("click", () => {
    document.getElementById("editRekapModal").close();
  });
  document
    .getElementById("formEditPeserta")
    .addEventListener("submit", (event) => {
      event.preventDefault();
      void simpanEditPeserta();
    });
  document.getElementById("batalEditPeserta").addEventListener("click", () => {
    document.getElementById("editPesertaModal").close();
  });
  document.getElementById("batalCetakPeserta").addEventListener("click", () => {
    document.getElementById("cetakPesertaModal").close();
  });
  const daftarCetak = document.getElementById("daftarCetakPeserta");
  const pilihSemuaCetak = document.getElementById("pilihSemuaCetakPeserta");
  pilihSemuaCetak.addEventListener("change", () => {
    daftarCetak.querySelectorAll('input[type="checkbox"]').forEach((input) => {
      input.checked = pilihSemuaCetak.checked;
    });
  });
  daftarCetak.addEventListener("change", () => {
    const pilihan = [...daftarCetak.querySelectorAll('input[type="checkbox"]')];
    const jumlahDipilih = pilihan.filter((input) => input.checked).length;
    pilihSemuaCetak.checked = jumlahDipilih === pilihan.length;
    pilihSemuaCetak.indeterminate =
      jumlahDipilih > 0 && jumlahDipilih < pilihan.length;
  });
  document
    .getElementById("formCetakPeserta")
    .addEventListener("submit", (event) => {
      event.preventDefault();
      cetakPesertaTerpilih();
    });
  document
    .getElementById("inputScanKode")
    .addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        verifikasiTiketNasi();
      }
    });
  ["cariKodePendaftaran", "cariWaPj"].forEach((id) => {
    document.getElementById(id).addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        cariBarcodePendaftaran();
      }
    });
  });
  syncPjKePeserta();
  updateRingkasanPembayaran();
});

async function cariBarcodePendaftaran() {
  const kode = document
    .getElementById("cariKodePendaftaran")
    .value.trim()
    .toUpperCase();
  const noWa = document.getElementById("cariWaPj").value.trim();
  const status = document.getElementById("statusCariBarcodePendaftaran");
  const tombol = document.getElementById("btnCariBarcodePendaftaran");

  status.classList.remove("hidden", "lookup-status-error");
  if (!kode || !noWa) {
    status.textContent =
      "Masukkan kode pendaftaran dan nomor WhatsApp PJ terlebih dahulu.";
    status.classList.add("lookup-status-error");
    return;
  }
  if (!db) {
    status.textContent =
      "Database belum terhubung. Barcode tidak dapat dimuat saat ini.";
    status.classList.add("lookup-status-error");
    return;
  }

  tombol.disabled = true;
  status.textContent = "Mencari data pendaftaran...";

  try {
    const { data, error } = await db
      .from("pendaftaran_itikaf")
      .select(
        "kode_registrasi, tanggal_daftar, nama_pj, malam_ke, peserta, metode_bayar, nominal_infak, infak_tambahan",
      )
      .eq("kode_registrasi", kode)
      .eq("no_wa_pj", noWa)
      .maybeSingle();

    if (error) {
      console.error("Gagal mencari barcode pendaftaran:", error);
      status.textContent =
        "Gagal memuat barcode. Silakan coba kembali atau hubungi admin.";
      status.classList.add("lookup-status-error");
      return;
    }
    if (!data) {
      status.textContent =
        "Data tidak ditemukan. Periksa kembali kode pendaftaran dan nomor WhatsApp PJ.";
      status.classList.add("lookup-status-error");
      return;
    }
    if (!Array.isArray(data.peserta) || !Array.isArray(data.malam_ke)) {
      status.textContent =
        "Data barcode pada pendaftaran ini tidak lengkap. Silakan hubungi admin.";
      status.classList.add("lookup-status-error");
      return;
    }

    status.textContent = `Pendaftaran ${data.kode_registrasi} ditemukan. Barcode ditampilkan di atas.`;
    tampilkanKartuBarcode(data);
  } catch (error) {
    console.error("Gagal mencari barcode pendaftaran:", error);
    status.textContent =
      "Terjadi kesalahan saat mencari barcode. Silakan coba kembali.";
    status.classList.add("lookup-status-error");
  } finally {
    tombol.disabled = false;
  }
}

// =========================================================
// JAM REALTIME & KATA PENYEMANGAT DI BAGIAN BAWAH
// =========================================================
function initJamRealtime() {
  const updateClock = () => {
    const now = new Date();
    const opsi = {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    };
    document.getElementById("realtimeClock").textContent =
      now.toLocaleDateString("id-ID", opsi) + " WIB";

    updateCountdownBatasWaktu(now);
    if (malamAktifRekap(now) !== malamRekapTerakhir) renderRekapMalam();
  };
  updateClock();
  renderRekapMalam();
  setInterval(updateClock, 1000);
}

function initKataPenyemangat() {
  let idx = 0;
  setInterval(() => {
    idx = (idx + 1) % KATA_PENYEMANGAT.length;
    document.getElementById("motivasiText").textContent = KATA_PENYEMANGAT[idx];
  }, 9000);
}

function setTanggalPengisianOtomatis() {
  const now = new Date();
  document.getElementById("autoTanggalIsi").textContent =
    now.toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }) + " WIB";
}

function formatRupiah(nominal) {
  const nilai = Number(nominal);
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(nilai) ? nilai : 0);
}

function formatInputRupiah(input) {
  const posisiAwal = input.selectionStart ?? input.value.length;
  const jumlahDigitSebelumKursor = input.value
    .slice(0, posisiAwal)
    .replace(/\D/g, "").length;
  const digit = input.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  const nilaiFormat = digit ? BigInt(digit).toLocaleString("id-ID") : "";
  input.value = nilaiFormat;

  let posisiBaru = 0;
  let jumlahDigit = 0;
  while (
    posisiBaru < nilaiFormat.length &&
    jumlahDigit < jumlahDigitSebelumKursor
  ) {
    if (/\d/.test(nilaiFormat[posisiBaru])) jumlahDigit++;
    posisiBaru++;
  }
  input.setSelectionRange(posisiBaru, posisiBaru);
}

function parseNominalRupiah(nilai) {
  return Number(String(nilai).replace(/\D/g, "")) || 0;
}

function setInputRupiah(input, nominal) {
  const nilai = Number(nominal) || 0;
  input.value = nilai > 0 ? nilai.toLocaleString("id-ID") : "";
}

function perbaruiHargaInfak(nilai) {
  const harga = Number(nilai);
  hargaInfakTersedia =
    nilai !== null &&
    nilai !== undefined &&
    Number.isSafeInteger(harga) &&
    harga >= 0;
  hargaPerOrang = hargaInfakTersedia ? harga : 0;
}

function updateRingkasanPembayaran() {
  const jumlahPeserta = daftarAnggota.length;
  const jumlahMalam = document.querySelectorAll(
    "#malamCheckboxes input:checked",
  ).length;

  document.getElementById("displayHargaPerOrang").textContent =
    formatRupiah(hargaPerOrang);
  document.getElementById("jumlahPesertaPembayaran").textContent =
    jumlahPeserta;
  document.getElementById("jumlahMalamPembayaran").textContent = jumlahMalam;
  const infakPeserta = hargaPerOrang * jumlahPeserta * jumlahMalam;
  const tambahan = parseNominalRupiah(
    document.getElementById("infakTambahan").value,
  );
  const total = infakPeserta + tambahan;
  document.getElementById("displayInfakPeserta").textContent =
    Number.isSafeInteger(infakPeserta)
      ? formatRupiah(infakPeserta)
      : "Tidak tersedia";
  document.getElementById("displayInfakTambahan").textContent =
    Number.isSafeInteger(tambahan) ? formatRupiah(tambahan) : "Tidak tersedia";
  document.getElementById("displayTotalInfak").textContent =
    Number.isSafeInteger(total) ? formatRupiah(total) : "Tidak tersedia";

  const input = document.getElementById("nominalInfak");
  const status = document.getElementById("statusNominalInfak");
  input.classList.remove("payment-match", "payment-mismatch");
  input.removeAttribute("aria-invalid");
  status.className = "payment-status";

  if (!hargaInfakTersedia || !Number.isSafeInteger(total)) {
    status.textContent =
      "Tarif atau jumlah infak tidak valid; nominal belum dapat dibandingkan.";
  } else if (!input.value.trim()) {
    status.textContent =
      "Masukkan nominal pembayaran untuk membandingkannya dengan total pembayaran.";
  } else if (!jumlahPeserta || !jumlahMalam) {
    status.textContent =
      "Pilih malam dan tambahkan peserta untuk membandingkan nominal.";
  } else {
    const nominal = parseNominalRupiah(input.value);
    if (!Number.isSafeInteger(nominal)) {
      input.classList.add("payment-mismatch");
      input.setAttribute("aria-invalid", "true");
      status.classList.add("payment-status-mismatch");
      status.textContent = "Nominal terlalu besar untuk dibandingkan.";
    } else if (nominal === total) {
      input.classList.add("payment-match");
      status.classList.add("payment-status-match");
      status.textContent =
        "Nominal sesuai dengan total pembayaran. Pembayaran tetap perlu dikonfirmasi.";
    } else {
      input.classList.add("payment-mismatch");
      input.setAttribute("aria-invalid", "true");
      status.classList.add("payment-status-mismatch");
      const selisih = formatRupiah(Math.abs(total - nominal));
      status.textContent =
        nominal < total
          ? `Nominal kurang ${selisih} dari total pembayaran.`
          : `Nominal lebih ${selisih} dari total pembayaran.`;
    }
  }
}

// =========================================================
// NAVIGASI 2 MENU (JAMA'AH & ADMIN)
// =========================================================
function switchMenu(menu) {
  document
    .getElementById("viewJamaah")
    .classList.toggle("active", menu === "jamaah");
  document
    .getElementById("viewAdmin")
    .classList.toggle("active", menu === "admin");
  document
    .getElementById("btnMenuJamaah")
    .classList.toggle("active", menu === "jamaah");
  document
    .getElementById("btnMenuAdmin")
    .classList.toggle("active", menu === "admin");

  if (menu === "admin") {
    jumlahNotifBaru = 0;
    document.getElementById("notifBadge").classList.add("hidden");
  }
}

// =========================================================
// PENGATURAN BATAS WAKTU PENDAFTARAN REALTIME
// =========================================================
async function muatPengaturanBatasWaktu() {
  if (!db) {
    document.getElementById("displayBatasWaktu").textContent =
      "Supabase tidak terhubung";
    perbaruiJadwalRekap(null, "gagal");
    return;
  }

  let hasil;
  try {
    hasil = await db.from("pengaturan_itikaf").select("*").eq("id", 1).single();
  } catch (error) {
    console.error("Gagal memuat pengaturan batas waktu:", error);
    document.getElementById("displayBatasWaktu").textContent =
      "Gagal memuat jadwal";
    perbaruiJadwalRekap(null, "gagal");
    return;
  }
  const { data, error } = hasil;

  if (error) {
    console.error("Gagal memuat pengaturan batas waktu:", error);
    document.getElementById("displayBatasWaktu").textContent =
      "Gagal memuat jadwal";
    perbaruiJadwalRekap(null, "gagal");
    return;
  }
  perbaruiHargaInfak(data?.harga_per_orang);
  document.getElementById("tanggalMalam21").value =
    data?.tanggal_malam_21 || "";
  perbaruiJadwalRekap(data?.tanggal_malam_21, "siap");
  setInputRupiah(document.getElementById("setHargaPerOrang"), hargaPerOrang);
  updateRingkasanPembayaran();

  if (data && data.batas_waktu) {
    batasWaktuAktif = new Date(data.batas_waktu);
    tampilkanInfoBatasWaktu();

    // Isi input datetime-local di panel admin
    const localIso = new Date(
      batasWaktuAktif.getTime() - batasWaktuAktif.getTimezoneOffset() * 60000,
    )
      .toISOString()
      .slice(0, 16);
    document.getElementById("setBatasWaktu").value = localIso;
  } else {
    batasWaktuAktif = null;
    document.getElementById("setBatasWaktu").value = "";
    document.getElementById("displayBatasWaktu").textContent = "Belum dibatasi";
    document.getElementById("countdownPendaftaran").textContent =
      "Tanpa batas waktu";
    document.getElementById("formItikaf").classList.remove("hidden");
    document.getElementById("formClosedNotice").classList.add("hidden");
  }
}

function tampilkanInfoBatasWaktu() {
  if (!batasWaktuAktif) {
    document.getElementById("displayBatasWaktu").textContent = "Belum dibatasi";
    return;
  }
  document.getElementById("displayBatasWaktu").textContent =
    batasWaktuAktif.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }) + " WIB";
}

function updateCountdownBatasWaktu(now) {
  if (!batasWaktuAktif) {
    document.getElementById("countdownPendaftaran").textContent =
      "Tanpa batas waktu";
    document.getElementById("formItikaf").classList.remove("hidden");
    document.getElementById("formClosedNotice").classList.add("hidden");
    return;
  }
  const selisih = batasWaktuAktif - now;
  const elCount = document.getElementById("countdownPendaftaran");
  const formEl = document.getElementById("formItikaf");
  const closedEl = document.getElementById("formClosedNotice");

  if (selisih <= 0) {
    elCount.textContent = "PENDAFTARAN DITUTUP";
    formEl.classList.add("hidden");
    closedEl.classList.remove("hidden");
  } else {
    const hari = Math.floor(selisih / (1000 * 60 * 60 * 24));
    const jam = Math.floor((selisih / (1000 * 60 * 60)) % 24);
    const menit = Math.floor((selisih / 1000 / 60) % 60);
    const detik = Math.floor((selisih / 1000) % 60);
    elCount.textContent = `Sisa ${hari}h ${jam}j ${menit}m ${detik}d`;
    formEl.classList.remove("hidden");
    closedEl.classList.add("hidden");
  }
}

async function simpanBatasWaktu() {
  if (!db) return alert("Supabase belum terhubung.");

  const val = document.getElementById("setBatasWaktu").value;
  if (!val) return alert("Pilih tanggal dan jam terlebih dahulu.");
  const isoDate = new Date(val).toISOString();

  const { error } = await db
    .from("pengaturan_itikaf")
    .upsert({ id: 1, batas_waktu: isoDate });

  if (error) {
    alert("Gagal menyimpan batas waktu: " + error.message);
  } else {
    batasWaktuAktif = new Date(isoDate);
    tampilkanInfoBatasWaktu();
    alert("Batas waktu pendaftaran berhasil diperbarui secara realtime!");
  }
}

async function tutupPendaftaran() {
  if (!db) return alert("Supabase belum terhubung.");
  if (!confirm("Tutup pendaftaran langsung dari sekarang?")) return;

  const isoDate = new Date().toISOString();
  const { error } = await db
    .from("pengaturan_itikaf")
    .upsert({ id: 1, batas_waktu: isoDate });

  if (error) {
    alert("Gagal menutup pendaftaran: " + pesanErrorSupabase(error));
    return;
  }

  batasWaktuAktif = new Date(isoDate);
  const localIso = new Date(
    batasWaktuAktif.getTime() - batasWaktuAktif.getTimezoneOffset() * 60000,
  )
    .toISOString()
    .slice(0, 16);
  document.getElementById("setBatasWaktu").value = localIso;
  tampilkanInfoBatasWaktu();
  updateCountdownBatasWaktu(new Date());
  alert("Pendaftaran berhasil ditutup.");
}

async function simpanHargaPerOrang() {
  if (!db) return alert("Supabase belum terhubung.");

  const input = document.getElementById("setHargaPerOrang");
  const harga = parseNominalRupiah(input.value);
  if (!Number.isSafeInteger(harga) || harga < 0) {
    return alert("Masukkan harga per orang berupa bilangan Rupiah yang valid.");
  }

  const { data, error } = await db
    .from("pengaturan_itikaf")
    .update({ harga_per_orang: harga })
    .eq("id", 1)
    .select("id")
    .maybeSingle();

  if (error) {
    alert("Gagal menyimpan harga infak: " + pesanErrorSupabase(error));
    return;
  }
  if (!data) {
    alert(
      "Pengaturan jadwal belum tersedia. Simpan batas waktu pendaftaran terlebih dahulu.",
    );
    return;
  }

  perbaruiHargaInfak(harga);
  setInputRupiah(input, harga);
  updateRingkasanPembayaran();
  alert("Harga infak per orang berhasil diperbarui.");
}

async function simpanJadwalMalam() {
  if (!db) return alert("Supabase belum terhubung.");
  const tanggal = document.getElementById("tanggalMalam21").value;
  if (!tanggal) return alert("Pilih tanggal mulai Malam 21.");
  if (
    !confirm(
      `Jadikan ${tanggal} sebagai tanggal mulai Malam 21 pukul 18.00 WIB?`,
    )
  )
    return;

  const { data, error } = await db
    .from("pengaturan_itikaf")
    .update({ tanggal_malam_21: tanggal })
    .eq("id", 1)
    .select("id")
    .maybeSingle();
  if (error)
    return alert("Gagal menyimpan jadwal malam: " + pesanErrorSupabase(error));
  if (!data)
    return alert(
      "Pengaturan belum tersedia. Simpan batas waktu pendaftaran terlebih dahulu.",
    );
  perbaruiJadwalRekap(tanggal, "siap");
  alert("Jadwal malam berhasil disimpan.");
}

// =========================================================
// AUTO-FILL DATA ALUMNI TAHUN SEBELUMNYA
// =========================================================
async function cekDataAlumni() {
  const noWa = document.getElementById("noWaPj").value.trim();
  if (!noWa) return alert("Masukkan Nomor WhatsApp terlebih dahulu.");

  const { data } = await db
    .from("master_jamaah")
    .select("*")
    .eq("nik_atau_hp", noWa)
    .single();

  if (data) {
    document.getElementById("namaPj").value = data.nama_lengkap;
    document.getElementById("jkPj").value = data.jenis_kelamin || "Laki-laki";
    document.getElementById("alamatJamaah").value = data.alamat || "";
    syncPjKePeserta();
    alert(
      `Alhamdulillah, data a.n. ${data.nama_lengkap} ditemukan dan terisi otomatis!`,
    );
  } else {
    alert("Data tahun sebelumnya belum ditemukan. Silakan isi formulir baru.");
  }
}

// =========================================================
// MANAJEMEN ROMBONGAN & BARCODE INDIVIDUAL
// =========================================================
function syncPjKePeserta() {
  const ikut = document.getElementById("ikutSertaPj").checked;
  const namaPj = document.getElementById("namaPj").value.trim();
  const jkPj = document.getElementById("jkPj").value;
  const kategoriPj = document.getElementById("kategoriPj");
  kategoriPj.disabled = !ikut;
  kategoriPj.required = ikut;

  daftarAnggota = daftarAnggota.filter((item) => !item.isPj);
  if (ikut && namaPj) {
    daftarAnggota.unshift({
      nama: namaPj,
      jk: jkPj,
      kategori: kategoriPj.value,
      isPj: true,
    });
  }
  renderDaftarAnggota();
}

function tambahAnggotaRombongan() {
  const inputNama = document.getElementById("inputNamaAnggota");
  const inputJk = document.getElementById("inputJkAnggota");
  const inputKategori = document.getElementById("inputKategoriAnggota");
  const nama = inputNama.value.trim();
  if (!nama) return alert("Masukkan nama peserta terlebih dahulu.");
  if (!KATEGORI_PESERTA.includes(inputKategori.value)) {
    return alert("Pilih kategori peserta terlebih dahulu.");
  }

  daftarAnggota.push({
    nama,
    jk: inputJk.value,
    kategori: inputKategori.value,
    isPj: false,
  });
  inputNama.value = "";
  inputKategori.value = "";
  renderDaftarAnggota();
}

function hapusAnggota(index) {
  const item = daftarAnggota[index];
  if (item && item.isPj) {
    document.getElementById("ikutSertaPj").checked = false;
  }
  daftarAnggota.splice(index, 1);
  renderDaftarAnggota();
}

function renderDaftarAnggota() {
  const container = document.getElementById("listPesertaContainer");
  updateRingkasanPembayaran();
  if (daftarAnggota.length === 0) {
    container.innerHTML =
      '<p class="sub-info">Belum ada nama peserta ditambahkan.</p>';
    return;
  }

  container.innerHTML = daftarAnggota
    .map(
      (p, idx) => `
      <div class="peserta-item">
        <div>
          <strong>${idx + 1}. ${p.nama}</strong>
          <span style="color:var(--text-muted); font-size:0.82rem;"> (${p.jk}, ${p.kategori || "kategori belum dipilih"}) ${p.isPj ? "• PJ" : ""}</span>
        </div>
        <button type="button" class="btn-danger-sm" onclick="hapusAnggota(${idx})">Hapus</button>
      </div>
    `,
    )
    .join("");
}

// =========================================================
// PEMBAYARAN & SUBMIT PENDAFTARAN JAMA'AH
// =========================================================
function toggleInfoPembayaran() {
  const metode = document.getElementById("metodeBayar").value;
  document
    .getElementById("boxInfoQris")
    .classList.toggle("hidden", metode !== "QRIS");
  document
    .getElementById("boxInfoTransfer")
    .classList.toggle("hidden", metode !== "Transfer BSI");
  document
    .getElementById("boxInfoTunai")
    .classList.toggle("hidden", metode !== "Tunai");
}

document.getElementById("formItikaf").addEventListener("submit", async (e) => {
  e.preventDefault();

  const malamDipilih = Array.from(
    document.querySelectorAll("#malamCheckboxes input:checked"),
  ).map((cb) => cb.value);

  if (malamDipilih.length === 0) {
    return alert("Pilih minimal 1 malam I'tikaf.");
  }
  if (daftarAnggota.length === 0) {
    return alert("Minimal harus ada 1 nama peserta I'tikaf.");
  }
  if (
    daftarAnggota.some(
      (peserta) => !KATEGORI_PESERTA.includes(peserta.kategori),
    )
  ) {
    return alert("Pilih kategori untuk setiap peserta.");
  }
  const wilayah = document.getElementById("wilayahJamaah").value;
  if (!WILAYAH_PENDAFTARAN.includes(wilayah)) {
    return alert("Pilih area domisili peserta / rombongan.");
  }
  const infakTambahan = parseNominalRupiah(
    document.getElementById("infakTambahan").value,
  );
  if (!Number.isSafeInteger(infakTambahan)) {
    return alert(
      "Nominal Shadaqah Sahur Untuk Sahabat Muslim terlalu besar. Periksa kembali jumlahnya.",
    );
  }

  const metodeBayar = document.getElementById("metodeBayar").value;
  const fileInput = document.getElementById("fileBuktiBayar");
  if (metodeBayar !== "Tunai" && fileInput.files.length === 0) {
    return alert(
      "Mohon upload bukti pembayaran QRIS / Transfer terlebih dahulu.",
    );
  }
  if (!db) {
    return alert("Supabase tidak terhubung. Muat ulang halaman dan coba lagi.");
  }

  const btnSubmit = document.getElementById("btnSubmitDaftar");
  btnSubmit.disabled = true;
  btnSubmit.textContent = "Menyimpan pendaftaran...";

  let kodeReg = "";
  let menyimpanPendaftaran = false;
  let pendaftaranTersimpan = false;
  let mengunggahBukti = false;
  try {
    let buktiUrl = "";
    if (fileInput.files.length > 0) {
      const file = fileInput.files[0];
      const fileName = `bukti_${Date.now()}_${file.name.replace(/\s+/g, "_")}`;
      mengunggahBukti = true;
      const { error: uploadErr } = await db.storage
        .from("bukti_itikaf")
        .upload(fileName, file);
      if (uploadErr) throw uploadErr;
      mengunggahBukti = false;

      const { data: pubData } = db.storage
        .from("bukti_itikaf")
        .getPublicUrl(fileName);
      buktiUrl = pubData.publicUrl;
    }

    kodeReg = "ALF-" + Math.floor(100000 + Math.random() * 900000);
    const namaPj = document.getElementById("namaPj").value.trim();
    const noWaPj = document.getElementById("noWaPj").value.trim();
    const jkPj = document.getElementById("jkPj").value;
    const alamat = document.getElementById("alamatJamaah").value.trim();
    const nominal = parseNominalRupiah(
      document.getElementById("nominalInfak").value,
    );

    // Generate Kode Tiket & Barcode unik untuk setiap nama peserta
    const pesertaDenganTiket = daftarAnggota.map((p, i) => ({
      id_tiket: `${kodeReg}-P${i + 1}`,
      nama: p.nama,
      jk: p.jk,
      kategori: p.kategori,
      sudah_ambil_nasi: false,
    }));

    const payload = {
      kode_registrasi: kodeReg,
      tanggal_daftar: new Date().toISOString(),
      nama_pj: namaPj,
      jenis_kelamin_pj: jkPj,
      no_wa_pj: noWaPj,
      alamat,
      wilayah_pendaftaran: wilayah,
      malam_ke: malamDipilih,
      peserta: pesertaDenganTiket,
      metode_bayar: metodeBayar,
      nominal_infak: nominal,
      infak_tambahan: infakTambahan,
      bukti_bayar_url: buktiUrl,
    };

    menyimpanPendaftaran = true;
    const { error: insertErr } = await db
      .from("pendaftaran_itikaf")
      .insert([payload]);
    if (insertErr) throw insertErr;
    menyimpanPendaftaran = false;
    pendaftaranTersimpan = true;

    terakhirRegistrasi = payload;
    tampilkanKartuBarcode(payload);

    await simpanMasterJamaah({
      nik_atau_hp: noWaPj,
      nama_lengkap: namaPj,
      no_wa: noWaPj,
      jenis_kelamin: jkPj,
      alamat,
    });
  } catch (err) {
    console.error("Gagal memproses pendaftaran:", err);
    alert(
      pendaftaranTersimpan
        ? `Pendaftaran dengan kode ${kodeReg} sudah tersimpan, tetapi proses berikutnya gagal. Jangan mendaftar ulang; hubungi admin untuk mendapatkan barcode.`
        : menyimpanPendaftaran
          ? pesanGagalPendaftaran(err, kodeReg)
          : mengunggahBukti
            ? "Gagal mengunggah bukti pembayaran; pendaftaran belum dikirim. Periksa koneksi dan coba lagi. Detail: " +
              pesanErrorSupabase(err)
            : "Gagal memproses pendaftaran: " + pesanErrorSupabase(err),
    );
  } finally {
    btnSubmit.disabled = false;
    btnSubmit.textContent = "✨ Daftar I'tikaf & Buat Barcode Tiket Nasi";
  }
});

// =========================================================
// RENDER BARCODE INDIVIDUAL, PRINT BLUETOOTH & WA ADMIN
// =========================================================
const JUDUL_KUPON_KONSUMSI = "KUPON KONSUMSI I'TIKAF";

function kategoriKupon(peserta) {
  return KATEGORI_PESERTA.includes(peserta.kategori)
    ? peserta.kategori
    : "Belum diketahui";
}

function tampilkanKartuBarcode(data, gulirKeTiket = true) {
  const section = document.getElementById("hasilTiketSection");
  const grid = document.getElementById("areaKartuBarcode");
  const printArea = document.getElementById("printArea");
  const waktuDaftar = new Date(data.tanggal_daftar);
  const teksWaktuDaftar = Number.isNaN(waktuDaftar.getTime())
    ? "Tidak tersedia"
    : `${waktuDaftar.toLocaleString("id-ID", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })} WIB`;
  const logoMasjid = document.getElementById("masjidLogo").src;
  dataTiketCetak = { data, teksWaktuDaftar };
  section.classList.remove("hidden");

  grid.innerHTML = "";
  printArea.innerHTML = "";

  data.peserta.forEach((p, idx) => {
    // Card di layar HP/Laptop
    const card = document.createElement("div");
    card.className = "barcode-card";
    card.innerHTML = `
      <img class="ticket-mosque-logo" src="${logoMasjid}" alt="Logo Masjid Al-Falah" />
      <small style="color:#059669; font-weight:700;">MASJID AL-FALAH GDC</small>
      <p class="ticket-title">${JUDUL_KUPON_KONSUMSI}</p>
      <h4>${escapeTeksHtml(p.nama)}</h4>
      <span style="font-size:0.78rem; color:#475569;">${p.jk} • PJ: ${escapeTeksHtml(data.nama_pj)}</span>
      <p class="ticket-category">Kategori: ${kategoriKupon(p)}</p>
      <div id="qr-${idx}" class="qr-box"></div>
      <div class="ticket-code">${p.id_tiket}</div>
      <p style="font-size:0.74rem; margin-top:6px; color:#334155;">
        Malam: ${data.malam_ke.join(", ")}
      </p>
      <p class="ticket-registration-time">Terdaftar: ${teksWaktuDaftar}</p>
    `;
    grid.appendChild(card);

    new QRCode(document.getElementById(`qr-${idx}`), {
      text: p.id_tiket,
      width: 130,
      height: 130,
    });

    // Layout Struk Thermal Bluetooth 58mm
    const struk = document.createElement("div");
    struk.className = "thermal-ticket";
    struk.innerHTML = `
      <img class="thermal-mosque-logo" src="${LOGO_STRUK}" alt="Logo Masjid Al-Falah" />
      <strong>MASJID AL-FALAH GDC</strong><br/>
      ${JUDUL_KUPON_KONSUMSI}<br/>
      ------------------------<br/>
      Daftar: ${teksWaktuDaftar}<br/>
      Nama: <strong>${escapeTeksHtml(p.nama)}</strong> (${p.jk === "Laki-laki" ? "L" : "P"})<br/>
      Kategori: ${kategoriKupon(p)}<br/>
      PJ: ${escapeTeksHtml(data.nama_pj)}<br/>
      Kode: ${p.id_tiket}<br/>
      Malam: ${data.malam_ke.join(", ")}<br/>
      <div id="qr-print-${idx}" style="display:flex; justify-content:center; margin:6px 0;"></div>
      <strong>PERHATIAN<br/>KUPON SAHUR JANGAN<br/>SAMPAI HILANG</strong><br/>
      Tunjukkan saat ambil nasi sahur
    `;
    printArea.appendChild(struk);

    new QRCode(document.getElementById(`qr-print-${idx}`), {
      text: p.id_tiket,
      width: 110,
      height: 110,
    });

    const tombolUnduh = document.createElement("button");
    tombolUnduh.type = "button";
    tombolUnduh.className = "btn-gold btn-download-ticket";
    tombolUnduh.textContent = "Unduh Barcode PNG";
    tombolUnduh.setAttribute("aria-label", `Unduh barcode ${p.nama}`);
    tombolUnduh.addEventListener("click", () => {
      void unduhBarcodePeserta(p, data, teksWaktuDaftar, card, tombolUnduh);
    });
    card.appendChild(tombolUnduh);
  });

  // Link Konfirmasi langsung ke WA Admin Al-Falah (08567994100)
  const daftarNamaTeks = data.peserta
    .map((x, i) => `${i + 1}. ${x.nama} (${x.id_tiket})`)
    .join("%0A");
  const pesanWa =
    `Assalamu'alaikum Admin I'tikaf Masjid Al-Falah GDC,%0A%0A` +
    `Saya telah mendaftar I'tikaf:%0A` +
    `• Kode Reg: *${data.kode_registrasi}*%0A` +
    `• Nama PJ: *${data.nama_pj}*%0A` +
    `• Malam: ${data.malam_ke.join(", ")}%0A` +
    `• Pembayaran: ${data.metode_bayar} (${formatRupiah(data.nominal_infak)})%0A` +
    `• Shadaqah Sahur Untuk Sahabat Muslim: ${formatRupiah(data.infak_tambahan || 0)}%0A` +
    `• Peserta:%0A${daftarNamaTeks}%0A%0A` +
    `Mohon konfirmasinya. Jazakumullahu khairan.`;

  document.getElementById("btnWaAdminAlFalah").href =
    `https://wa.me/${WA_ADMIN_ALFALAH}?text=${pesanWa}`;

  if (gulirKeTiket) section.scrollIntoView({ behavior: "smooth" });
}

function buatGambarKartuPeserta(peserta, data, waktu, qr, logo) {
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Gambar kartu tidak dapat disiapkan.");

  const lebarTeks = 640;
  const font = '"Plus Jakarta Sans", sans-serif';
  function pisahkanTeks(teks, jenisFont) {
    ctx.font = jenisFont;
    const hasil = [];
    let baris = "";
    for (const kata of teks.trim().split(/\s+/)) {
      const gabungan = baris ? `${baris} ${kata}` : kata;
      if (ctx.measureText(gabungan).width <= lebarTeks) {
        baris = gabungan;
        continue;
      }
      if (baris) hasil.push(baris);
      baris = "";
      for (const huruf of kata) {
        if (baris && ctx.measureText(baris + huruf).width > lebarTeks) {
          hasil.push(baris);
          baris = "";
        }
        baris += huruf;
      }
    }
    if (baris) hasil.push(baris);
    return hasil.length ? hasil : [""];
  }

  const judul = pisahkanTeks(JUDUL_KUPON_KONSUMSI, `700 22px ${font}`);
  const nama = pisahkanTeks(peserta.nama, `700 34px ${font}`);
  const detail = pisahkanTeks(
    `${peserta.jk} • PJ: ${data.nama_pj}`,
    `24px ${font}`,
  );
  const kategori = pisahkanTeks(
    `Kategori: ${kategoriKupon(peserta)}`,
    `24px ${font}`,
  );
  const kode = pisahkanTeks(peserta.id_tiket, "700 26px monospace");
  const malam = pisahkanTeks(
    `Malam: ${data.malam_ke.join(", ")}`,
    `23px ${font}`,
  );
  const tanggal = pisahkanTeks(`Terdaftar: ${waktu}`, `21px ${font}`);
  const tinggiKode = kode.length * 34 + 20;
  canvas.height =
    225 +
    judul.length * 30 +
    nama.length * 44 +
    detail.length * 34 +
    kategori.length * 34 +
    300 +
    24 +
    tinggiKode +
    20 +
    malam.length * 32 +
    12 +
    tanggal.length * 30 +
    36;

  function kotakBulat(x, y, lebar, tinggi, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + lebar, y, x + lebar, y + tinggi, radius);
    ctx.arcTo(x + lebar, y + tinggi, x, y + tinggi, radius);
    ctx.arcTo(x, y + tinggi, x, y, radius);
    ctx.arcTo(x, y, x + lebar, y, radius);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#d49b27";
  kotakBulat(0, 0, canvas.width, canvas.height, 24);
  ctx.fillStyle = "#fff";
  kotakBulat(0, 10, canvas.width, canvas.height - 10, 24);

  const skalaLogo = Math.min(160 / logo.naturalWidth, 100 / logo.naturalHeight);
  const lebarLogo = logo.naturalWidth * skalaLogo;
  const tinggiLogo = logo.naturalHeight * skalaLogo;
  ctx.drawImage(logo, (720 - lebarLogo) / 2, 40, lebarLogo, tinggiLogo);
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#059669";
  ctx.font = `700 25px ${font}`;
  ctx.fillText("MASJID AL-FALAH GDC", 360, 155);

  let y = 195;
  function tulisBaris(baris, jenisFont, warna, tinggiBaris) {
    ctx.font = jenisFont;
    ctx.fillStyle = warna;
    for (const teks of baris) {
      ctx.fillText(teks, 360, y);
      y += tinggiBaris;
    }
  }
  tulisBaris(judul, `700 22px ${font}`, "#059669", 30);
  tulisBaris(nama, `700 34px ${font}`, "#0f172a", 44);
  tulisBaris(detail, `24px ${font}`, "#475569", 34);
  tulisBaris(kategori, `24px ${font}`, "#475569", 34);
  y += 20;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qr, 210, y, 300, 300);
  ctx.imageSmoothingEnabled = true;
  y += 324;
  ctx.fillStyle = "#f1f5f9";
  kotakBulat(32, y, 656, tinggiKode, 12);
  y += 10;
  tulisBaris(kode, "700 26px monospace", "#0f172a", 34);
  y += 20;
  tulisBaris(malam, `23px ${font}`, "#334155", 32);
  y += 12;
  tulisBaris(tanggal, `21px ${font}`, "#64748b", 30);
  return canvas;
}

async function unduhBarcodePeserta(peserta, data, waktu, card, tombol) {
  tombol.disabled = true;
  try {
    const logo = card.querySelector(".ticket-mosque-logo");
    const qr = card.querySelector(".qr-box canvas, .qr-box img");
    if (!logo || !qr || !peserta.id_tiket) {
      throw new Error("Gambar atau kode tiket tidak tersedia.");
    }
    await logo.decode();
    if (qr instanceof HTMLImageElement) await qr.decode();
    if (document.fonts) await document.fonts.ready;
    const canvas = buatGambarKartuPeserta(peserta, data, waktu, qr, logo);
    const gambar = canvas.toDataURL("image/png");
    if (!gambar.startsWith("data:image/png;base64,")) {
      throw new Error("Gambar PNG tidak dapat dibuat.");
    }
    const link = document.createElement("a");
    link.href = gambar;
    link.download = `Tiket-${peserta.id_tiket.replace(/[^a-zA-Z0-9_-]/g, "-")}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch (error) {
    console.error("Gagal mengunduh barcode:", error);
    alert("Gagal mengunduh barcode. Periksa gambar tiket dan coba kembali.");
  } finally {
    tombol.disabled = false;
  }
}

async function muatPrinterBluetooth() {
  const status = document.getElementById("statusPrinter");
  if (!("serial" in navigator)) {
    status.textContent =
      "Cetak Bluetooth langsung tidak tersedia. Gunakan Chrome Android terbaru melalui HTTPS atau dialog cetak browser.";
    document.getElementById("btnPilihPrinter").disabled = true;
    return;
  }
  try {
    const ports = await navigator.serial.getPorts();
    const bluetoothPorts = ports.filter(
      (port) => port.getInfo().bluetoothServiceClassId,
    );
    if (bluetoothPorts.length === 1 && !printerBluetooth) {
      printerBluetooth = bluetoothPorts[0];
      status.textContent =
        "Printer Bluetooth tersimpan; koneksi akan dibuka saat mencetak.";
    } else if (bluetoothPorts.length > 1 && !printerBluetooth) {
      status.textContent =
        "Ada beberapa printer tersimpan. Pilih printer yang akan digunakan.";
    }
  } catch (err) {
    console.error("Gagal memuat printer Bluetooth:", err);
    status.textContent =
      "Gagal memuat printer tersimpan. Pilih printer kembali.";
  }
}

async function pilihPrinterBluetooth() {
  if (printerSedangMencetak) {
    alert("Tunggu sampai proses cetak selesai.");
    return;
  }
  if (!("serial" in navigator)) {
    alert(
      "Cetak Bluetooth langsung memerlukan Chrome Android terbaru dan HTTPS.",
    );
    return;
  }
  try {
    const port = await navigator.serial.requestPort({
      filters: [{ bluetoothServiceClassId: 0x1101 }],
    });
    printerBluetooth = port;
    document.getElementById("statusPrinter").textContent =
      "Printer Bluetooth dipilih; koneksi akan dibuka saat mencetak.";
  } catch (err) {
    if (err.name === "NotFoundError") {
      document.getElementById("statusPrinter").textContent = printerBluetooth
        ? "Pemilihan dibatalkan atau printer tidak ditemukan; printer sebelumnya tetap dipilih."
        : "Pemilihan dibatalkan atau printer tidak ditemukan. Pastikan printer sudah dipasangkan di Android.";
      return;
    }
    console.error("Gagal memilih printer Bluetooth:", err);
    alert("Gagal memilih printer Bluetooth: " + err.message);
  }
}

function buatGambarTiketThermal(peserta, data, waktu, qr, logo) {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  const ctx = canvas.getContext("2d");
  if (!ctx || !qr) throw new Error("Gambar QR tiket tidak tersedia.");
  const lines = [];
  ctx.font = "22px sans-serif";
  const teks = [
    "MASJID AL-FALAH GDC",
    JUDUL_KUPON_KONSUMSI,
    "------------------------",
    `Daftar: ${waktu}`,
    `Nama: ${peserta.nama} (${peserta.jk === "Laki-laki" ? "L" : "P"})`,
    `Kategori: ${kategoriKupon(peserta)}`,
    `PJ: ${data.nama_pj}`,
    `Kode: ${peserta.id_tiket}`,
    `Malam: ${data.malam_ke.join(", ")}`,
  ];
  for (const text of teks) {
    let line = "";
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > 360 && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
  }
  const batasLogo = 180;
  const awalTeks = batasLogo + 18;
  canvas.height = lines.length * 30 + awalTeks + 356;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const logoHeight = Math.min(
    batasLogo,
    (batasLogo * logo.naturalHeight) / logo.naturalWidth,
  );
  const logoWidth = (logoHeight * logo.naturalWidth) / logo.naturalHeight;
  ctx.drawImage(logo, (384 - logoWidth) / 2, 8, logoWidth, logoHeight);
  ctx.fillStyle = "#000";
  ctx.font = "22px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  lines.forEach((line, index) =>
    ctx.fillText(line, 192, awalTeks + index * 30, 360),
  );
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qr, 82, lines.length * 30 + awalTeks + 10, 220, 220);
  ctx.font = "bold 22px sans-serif";
  ["PERHATIAN", "KUPON SAHUR JANGAN", "SAMPAI HILANG"].forEach((line, index) =>
    ctx.fillText(
      line,
      192,
      lines.length * 30 + awalTeks + 240 + index * 28,
      360,
    ),
  );
  ctx.font = "22px sans-serif";
  ctx.fillText(
    "Tunjukkan saat ambil nasi sahur",
    192,
    lines.length * 30 + awalTeks + 324,
    360,
  );
  return canvas;
}

async function kirimGambarThermal(writer, canvas) {
  const ctx = canvas.getContext("2d");
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const bytesPerRow = canvas.width / 8;
  for (let start = 0; start < canvas.height; start += 128) {
    const height = Math.min(128, canvas.height - start);
    const data = new Uint8Array(8 + bytesPerRow * height);
    data.set([0x1d, 0x76, 0x30, 0, bytesPerRow, 0, height, 0]);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const pixel = ((start + y) * canvas.width + x) * 4;
        if (
          pixels[pixel] * 0.299 +
            pixels[pixel + 1] * 0.587 +
            pixels[pixel + 2] * 0.114 <
          180
        ) {
          data[8 + y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
        }
      }
    }
    await writer.write(data);
  }
}

async function printThermalBluetooth() {
  if (!printerBluetooth) {
    await cetakMelaluiBrowser();
    return;
  }
  if (printerSedangMencetak) {
    alert("Tunggu sampai proses cetak selesai.");
    return;
  }
  printerSedangMencetak = true;
  const status = document.getElementById("statusPrinter");
  const port = printerBluetooth;
  let writer;
  let opened = false;
  try {
    if (!dataTiketCetak || !dataTiketCetak.data.peserta.length) {
      throw new Error("Tidak ada tiket untuk dicetak.");
    }
    const logo = document.querySelector("#printArea .thermal-mosque-logo");
    if (!logo) throw new Error("Logo struk tidak tersedia.");
    await logo.decode();
    const { data, teksWaktuDaftar } = dataTiketCetak;
    const images = data.peserta.map((peserta, index) =>
      buatGambarTiketThermal(
        peserta,
        data,
        teksWaktuDaftar,
        document.querySelector(
          `#qr-print-${index} canvas, #qr-print-${index} img`,
        ),
        logo,
      ),
    );
    status.textContent = "Menghubungkan printer Bluetooth...";
    await port.open({ baudRate: 9600 });
    opened = true;
    writer = port.writable.getWriter();
    await writer.write(new Uint8Array([0x1b, 0x40]));
    for (const image of images) {
      await kirimGambarThermal(writer, image);
      await writer.write(new Uint8Array([0x0a, 0x0a, 0x0a]));
    }
    status.textContent = "Data cetak telah dikirim ke printer Bluetooth.";
  } catch (err) {
    console.error("Gagal mencetak melalui Bluetooth:", err);
    status.textContent =
      "Cetak gagal. Periksa printer, koneksi Bluetooth, dan kertas.";
    alert("Gagal mencetak melalui Bluetooth: " + err.message);
  } finally {
    if (writer) writer.releaseLock();
    if (opened) {
      try {
        await port.close();
      } catch (err) {
        console.error("Gagal menutup koneksi printer:", err);
        status.textContent =
          "Data mungkin telah dikirim, tetapi koneksi printer gagal ditutup. Muat ulang halaman.";
      }
    }
    printerSedangMencetak = false;
  }
}

async function cetakMelaluiBrowser() {
  try {
    const logo = document.querySelector("#printArea .thermal-mosque-logo");
    if (!logo) throw new Error("Logo struk tidak tersedia.");
    await logo.decode();
    window.print();
  } catch (err) {
    console.error("Gagal menyiapkan cetak browser:", err);
    alert("Gagal menyiapkan cetak browser: " + err.message);
  }
}

function cetakBarcodeUlang(id) {
  const pendaftaran = dataPendaftaranRealtime.find(
    (item) => String(item.id) === String(id),
  );
  if (!pendaftaran) {
    return alert(
      "Data pendaftaran tidak ditemukan. Muat ulang daftar jama'ah.",
    );
  }
  if (!Array.isArray(pendaftaran.peserta) || pendaftaran.peserta.length === 0) {
    return alert("Pendaftaran ini belum memiliki data peserta untuk dicetak.");
  }

  const kodePeserta = pendaftaran.peserta.map((peserta) => peserta.id_tiket);
  if (
    kodePeserta.some((kode) => typeof kode !== "string" || !kode.trim()) ||
    new Set(kodePeserta).size !== kodePeserta.length
  ) {
    return alert(
      "Kode tiket peserta tidak lengkap atau duplikat. Periksa data pendaftaran.",
    );
  }

  idPendaftaranCetak = id;
  document.getElementById("cetakPesertaInfo").textContent =
    `Pendaftaran ${pendaftaran.kode_registrasi} — pilih peserta yang akan dicetak.`;
  const daftar = document.getElementById("daftarCetakPeserta");
  daftar.replaceChildren();
  pendaftaran.peserta.forEach((peserta) => {
    const label = document.createElement("label");
    label.className = "checkbox-inline";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = peserta.id_tiket;
    const nama = document.createElement("span");
    nama.textContent = peserta.nama;
    const kode = document.createElement("small");
    kode.textContent = `(${peserta.id_tiket})`;
    label.append(checkbox, nama, kode);
    daftar.appendChild(label);
  });
  const pilihSemua = document.getElementById("pilihSemuaCetakPeserta");
  pilihSemua.checked = false;
  pilihSemua.indeterminate = false;
  document.getElementById("statusCetakPeserta").textContent = "";
  document.getElementById("cetakPesertaModal").showModal();
}

function cetakPesertaTerpilih() {
  const status = document.getElementById("statusCetakPeserta");
  if (printerSedangMencetak) {
    status.textContent = "Tunggu sampai proses cetak selesai.";
    return;
  }
  const pilihan = [
    ...document.querySelectorAll(
      '#daftarCetakPeserta input[type="checkbox"]:checked',
    ),
  ].map((input) => input.value);
  if (!pilihan.length) {
    status.textContent = "Pilih minimal satu peserta untuk dicetak.";
    return;
  }

  const pendaftaran = dataPendaftaranRealtime.find(
    (item) => String(item.id) === String(idPendaftaranCetak),
  );
  const peserta = Array.isArray(pendaftaran?.peserta)
    ? pendaftaran.peserta.filter((item) => pilihan.includes(item.id_tiket))
    : [];
  if (
    peserta.length !== pilihan.length ||
    new Set(peserta.map((item) => item.id_tiket)).size !== pilihan.length
  ) {
    status.textContent =
      "Data peserta berubah. Tutup dan buka kembali pilihan cetak.";
    return;
  }

  tampilkanKartuBarcode({ ...pendaftaran, peserta }, false);
  document.getElementById("cetakPesertaModal").close();
  void printThermalBluetooth();
}

// =========================================================
// FUNGSI MENU ADMIN & REALTIME SUPABASE
// =========================================================
function loginAdmin() {
  const pin = document.getElementById("inputPinAdmin").value;
  if (pin === PIN_ADMIN) {
    document.getElementById("adminLoginBox").classList.add("hidden");
    document.getElementById("adminDashboard").classList.remove("hidden");
    renderTabelAdmin();
  } else {
    alert("PIN Admin salah!");
  }
}

async function resetDataJamaah() {
  const status = document.getElementById("statusResetJamaah");
  const tombol = document.getElementById("btnResetJamaah");
  const email = document.getElementById("emailResetJamaah").value.trim();
  const passwordInput = document.getElementById("passwordResetJamaah");
  const password = passwordInput.value;

  if (!email || !password) {
    status.textContent = "Masukkan email dan password admin Supabase.";
    return;
  }
  if (!window.supabase) {
    status.textContent = "Supabase tidak tersedia. Muat ulang halaman.";
    return;
  }
  const konfirmasi = prompt(
    "Seluruh pendaftaran dan data alumni akan dihapus permanen. " +
      "File bukti pembayaran tidak dihapus. Ketik HAPUS SEMUA untuk melanjutkan.",
  );
  if (konfirmasi !== "HAPUS SEMUA") {
    passwordInput.value = "";
    status.textContent = "Reset dibatalkan; tidak ada data yang dihapus.";
    return;
  }

  passwordInput.value = "";
  tombol.disabled = true;
  status.textContent = "Memverifikasi akun admin...";
  let clientReset = null;
  let sudahLogin = false;
  try {
    clientReset = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_ANON_KEY,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      },
    );
    const { error: errorLogin } = await clientReset.auth.signInWithPassword({
      email,
      password,
    });
    if (errorLogin) {
      console.error("Login admin untuk reset gagal:", errorLogin);
      status.textContent =
        "Login admin gagal. Periksa akun Supabase dan coba kembali.";
      return;
    }
    sudahLogin = true;
    status.textContent = "Menghapus data jama'ah...";
    const { data, error } = await clientReset.rpc("reset_data_jamaah");
    if (error) {
      console.error("Reset data jama'ah gagal:", error);
      status.textContent =
        error.code === "42501"
          ? "Akun ini tidak memiliki izin reset. Periksa pengaturan admin di Supabase."
          : `Reset gagal atau statusnya belum dapat dipastikan: ${pesanErrorSupabase(error)} Periksa data sebelum mencoba lagi.`;
      return;
    }
    if (
      !data ||
      !Number.isInteger(data.pendaftaran) ||
      !Number.isInteger(data.alumni)
    ) {
      status.textContent =
        "Respons reset tidak dikenal; status belum dapat dipastikan. Periksa data sebelum mencoba lagi.";
      return;
    }
    status.textContent = `Reset berhasil: ${data.pendaftaran} pendaftaran dan ${data.alumni} data alumni dihapus. File bukti pembayaran tetap disimpan.`;
    try {
      if (!(await muatDataPendaftaran())) {
        status.textContent += " Gagal memuat ulang daftar; muat ulang halaman.";
      }
    } catch (error) {
      console.error("Gagal memuat ulang daftar setelah reset:", error);
      status.textContent += " Gagal memuat ulang daftar; muat ulang halaman.";
    }
  } catch (error) {
    console.error("Gagal menjalankan reset data jama'ah:", error);
    status.textContent =
      "Reset gagal atau statusnya belum dapat dipastikan. Periksa koneksi dan data sebelum mencoba lagi.";
  } finally {
    if (clientReset && sudahLogin) {
      try {
        const { error } = await clientReset.auth.signOut({ scope: "local" });
        if (error) throw error;
      } catch (error) {
        console.error("Gagal menutup sesi admin reset:", error);
        status.textContent += " Sesi reset gagal ditutup; tutup halaman ini.";
      }
    }
    tombol.disabled = false;
  }
}

async function muatDataPendaftaran() {
  try {
    if (!db) throw new Error("Supabase belum terhubung.");
    const { data, error } = await db
      .from("pendaftaran_itikaf")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    if (!Array.isArray(data))
      throw new Error("Respons daftar pendaftaran tidak valid.");
    dataPendaftaranRealtime = data;
    statusDataPendaftaran = "siap";
    renderTabelAdmin();
    return true;
  } catch (error) {
    console.error("Gagal memuat pendaftaran:", error);
    statusDataPendaftaran = "gagal";
    renderTabelAdmin();
    const tbody = document.getElementById("tbodyJamaah");
    const sel = document.createElement("td");
    sel.colSpan = 7;
    sel.className = "admin-table-message admin-table-error";
    sel.textContent = `Gagal memuat data: ${pesanErrorSupabase(error)}`;
    const baris = document.createElement("tr");
    baris.appendChild(sel);
    tbody.replaceChildren(baris);
    return false;
  }
}

function subscribeRealtimeSupabase() {
  db.channel("itikaf-realtime-channel")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "pendaftaran_itikaf" },
      (payload) => {
        muatDataPendaftaran();
        if (payload.eventType === "INSERT") {
          jumlahNotifBaru++;
          const badge = document.getElementById("notifBadge");
          badge.textContent = jumlahNotifBaru;
          badge.classList.remove("hidden");

          const banner = document.getElementById("realtimeNotifBanner");
          document.getElementById("realtimeNotifText").textContent =
            `🔔 Pendaftaran Baru: ${payload.new.nama_pj} (${payload.new.peserta.length} peserta) - ${payload.new.metode_bayar}`;
          banner.classList.remove("hidden");
        }
      },
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "pengaturan_itikaf" },
      (payload) => {
        if (payload.new) {
          document.getElementById("tanggalMalam21").value =
            payload.new.tanggal_malam_21 || "";
          perbaruiJadwalRekap(payload.new.tanggal_malam_21, "siap");
          perbaruiHargaInfak(payload.new.harga_per_orang);
          setInputRupiah(
            document.getElementById("setHargaPerOrang"),
            hargaPerOrang,
          );
          updateRingkasanPembayaran();
          batasWaktuAktif = payload.new.batas_waktu
            ? new Date(payload.new.batas_waktu)
            : null;
          document.getElementById("setBatasWaktu").value = batasWaktuAktif
            ? new Date(
                batasWaktuAktif.getTime() -
                  batasWaktuAktif.getTimezoneOffset() * 60000,
              )
                .toISOString()
                .slice(0, 16)
            : "";
          tampilkanInfoBatasWaktu();
          updateCountdownBatasWaktu(new Date());
        }
      },
    )
    .subscribe();
}

function bacaNominalRekap(nilai) {
  if (nilai === null || nilai === undefined || !/^\d+$/.test(String(nilai)))
    return null;
  const angka = Number(nilai);
  return Number.isSafeInteger(angka) && angka >= 0 ? angka : null;
}

function nominalRekapValid(reg) {
  const nominal = bacaNominalRekap(reg.nominal_infak);
  const shadaqah = bacaNominalRekap(reg.infak_tambahan);
  return nominal !== null && shadaqah !== null && nominal >= shadaqah;
}

function malamAktifRekap(sekarang = new Date()) {
  const mulai = mulaiJadwalRekap();
  if (mulai === null) return null;
  const nomor = Math.floor((sekarang.getTime() - mulai) / 86400000) + 21;
  return nomor >= 21 && nomor <= 30 ? `Malam ${nomor}` : null;
}

function mulaiJadwalRekap() {
  if (statusJadwalRekap !== "siap" || !tanggalMalam21Rekap) return null;
  const mulai = Date.parse(`${tanggalMalam21Rekap}T18:00:00+07:00`);
  return Number.isFinite(mulai) ? mulai : null;
}

function malamWaktuPendaftaran(reg) {
  const mulai = mulaiJadwalRekap();
  const waktu = reg.created_at ?? reg.tanggal_daftar;
  if (mulai === null || typeof waktu !== "string" || !waktu.trim()) return null;
  const tanggal = Date.parse(waktu);
  if (!Number.isFinite(tanggal)) return null;
  const nomor = Math.max(21, Math.floor((tanggal - mulai) / 86400000) + 21);
  return nomor <= 30 ? `Malam ${nomor}` : null;
}

function malamDipilihRekap() {
  const pilihan = document.getElementById("pilihMalamRekap").value;
  return pilihan || malamAktifRekap();
}

function perbaruiJadwalRekap(tanggal, status) {
  tanggalMalam21Rekap = tanggal || null;
  statusJadwalRekap = status;
  renderRekapMalam();
}

function malamPendaftaranValid(reg) {
  return (
    Array.isArray(reg.malam_ke) &&
    reg.malam_ke.length > 0 &&
    reg.malam_ke.every((malam) => /^Malam (2[1-9]|30)$/.test(malam)) &&
    new Set(reg.malam_ke).size === reg.malam_ke.length
  );
}

function siapkanDataRekapMalam(malam) {
  return dataPendaftaranRealtime
    .filter((reg) => {
      const ikut = Array.isArray(reg.malam_ke) && reg.malam_ke.includes(malam);
      const adaShadaqah = bacaNominalRekap(reg.infak_tambahan) !== 0;
      return ikut || (adaShadaqah && malamWaktuPendaftaran(reg) === malam);
    })
    .map((reg) => {
      const ikutMalam =
        Array.isArray(reg.malam_ke) && reg.malam_ke.includes(malam);
      const shadaqahMalam =
        bacaNominalRekap(reg.infak_tambahan) !== 0 &&
        malamWaktuPendaftaran(reg) === malam;
      let alokasiInfak = null;
      let alokasiShadaqah = null;
      if (ikutMalam && malamPendaftaranValid(reg) && nominalRekapValid(reg)) {
        const malamTerurut = [...reg.malam_ke].sort();
        const terakhir = malam === malamTerurut[malamTerurut.length - 1];
        const infak =
          bacaNominalRekap(reg.nominal_infak) -
          bacaNominalRekap(reg.infak_tambahan);
        alokasiInfak =
          Math.floor(infak / malamTerurut.length) +
          (terakhir ? infak % malamTerurut.length : 0);
      }
      if (shadaqahMalam && nominalRekapValid(reg)) {
        alokasiShadaqah = bacaNominalRekap(reg.infak_tambahan);
      }
      return {
        ...reg,
        ikutMalam,
        shadaqahMalam,
        alokasiInfak,
        alokasiShadaqah,
      };
    });
}

function jumlahDataMalamBermasalah() {
  return dataPendaftaranRealtime.filter(
    (reg) => !Array.isArray(reg.peserta) || !malamPendaftaranValid(reg),
  ).length;
}

function jumlahShadaqahTanpaMalam() {
  return dataPendaftaranRealtime.filter(
    (reg) =>
      bacaNominalRekap(reg.infak_tambahan) !== 0 &&
      malamWaktuPendaftaran(reg) === null,
  ).length;
}

function hitungRekap(pendaftaran) {
  const hasil = {
    totalPeserta: 0,
    kategori: { Dewasa: 0, Remaja: 0, "Anak-anak": 0 },
    kategoriUnknown: 0,
    wilayah: { anggrek3: 0, anggrek2: 0, newAnggrek3: 0, luar: 0, unknown: 0 },
    uangPendaftaran: 0,
    uangShadaqah: 0,
    uangTotal: 0,
    uangMetode: { Tunai: 0, QRIS: 0, "Transfer BSI": 0 },
    metodeTidakDiketahui: 0,
    uangMetodeTidakDiketahui: 0,
    uangAman: true,
    perluPeriksa: 0,
  };
  pendaftaran.forEach((reg) => {
    const peserta = Array.isArray(reg.peserta) ? reg.peserta : [];
    hasil.totalPeserta += peserta.length;
    peserta.forEach((p) => {
      if (KATEGORI_PESERTA.includes(p.kategori)) hasil.kategori[p.kategori]++;
      else hasil.kategoriUnknown++;
    });
    if (reg.wilayah_pendaftaran === "Cluster Anggrek 3")
      hasil.wilayah.anggrek3 += peserta.length;
    else if (reg.wilayah_pendaftaran === "Cluster Anggrek 2")
      hasil.wilayah.anggrek2 += peserta.length;
    else if (reg.wilayah_pendaftaran === "Cluster New Anggrek 3")
      hasil.wilayah.newAnggrek3 += peserta.length;
    else if (reg.wilayah_pendaftaran === "Luar Anggrek 2 dan 3")
      hasil.wilayah.luar += peserta.length;
    else hasil.wilayah.unknown += peserta.length;

    if (!nominalRekapValid(reg)) {
      hasil.perluPeriksa++;
      return;
    }
    const nominal = bacaNominalRekap(reg.nominal_infak);
    const shadaqah = bacaNominalRekap(reg.infak_tambahan);
    hasil.uangPendaftaran += nominal - shadaqah;
    hasil.uangShadaqah += shadaqah;
    hasil.uangTotal += nominal;
    if (
      Object.prototype.hasOwnProperty.call(hasil.uangMetode, reg.metode_bayar)
    ) {
      hasil.uangMetode[reg.metode_bayar] += nominal;
    } else {
      hasil.metodeTidakDiketahui++;
      hasil.uangMetodeTidakDiketahui += nominal;
    }
    if (
      ![hasil.uangPendaftaran, hasil.uangShadaqah, hasil.uangTotal].every(
        Number.isSafeInteger,
      )
    ) {
      hasil.uangAman = false;
    }
  });
  return hasil;
}

function hitungRekapMalam(data) {
  const peserta = data.filter((reg) => reg.ikutMalam);
  const donasi = data.filter((reg) => reg.shadaqahMalam);
  const rekap = hitungRekap(
    peserta.map((reg) => ({
      ...reg,
      nominal_infak: reg.alokasiInfak,
      infak_tambahan: 0,
    })),
  );
  const rekapDonasi = hitungRekap(
    donasi.map((reg) => ({
      ...reg,
      peserta: [],
      nominal_infak: reg.alokasiShadaqah,
      infak_tambahan: reg.alokasiShadaqah,
    })),
  );
  rekap.uangShadaqah = rekapDonasi.uangShadaqah;
  rekap.uangTotal += rekapDonasi.uangTotal;
  Object.keys(rekap.uangMetode).forEach((metode) => {
    rekap.uangMetode[metode] += rekapDonasi.uangMetode[metode];
  });
  rekap.metodeTidakDiketahui += rekapDonasi.metodeTidakDiketahui;
  rekap.uangMetodeTidakDiketahui += rekapDonasi.uangMetodeTidakDiketahui;
  rekap.perluPeriksa += rekapDonasi.perluPeriksa;
  rekap.uangAman =
    rekap.uangAman &&
    rekapDonasi.uangAman &&
    [
      rekap.uangTotal,
      rekap.uangMetodeTidakDiketahui,
      ...Object.values(rekap.uangMetode),
    ].every(Number.isSafeInteger);
  return rekap;
}

function formatPersentase(jumlah, total) {
  return (total ? (jumlah * 100) / total : 0).toLocaleString("id-ID", {
    maximumFractionDigits: 1,
  });
}

function formatTotalRekap(rekap, nominal) {
  return rekap.uangAman ? formatRupiah(nominal) : "Tidak tersedia";
}

function renderRekapMalam() {
  const aktif = malamAktifRekap();
  const pilihan = document.getElementById("pilihMalamRekap").value;
  const malam = pilihan || aktif;
  malamRekapTerakhir = aktif;
  const status = document.getElementById("statusRekapMalam");
  const ids = [
    "malamTotalRombongan",
    "malamTotalPeserta",
    "malamDewasa",
    "malamRemaja",
    "malamAnak",
    "malamAnggrek3",
    "malamAnggrek2",
    "malamNewAnggrek3",
    "malamLuar",
    "malamUangPendaftaran",
    "malamUangShadaqah",
    "malamUangTotal",
    "malamUangTunai",
    "malamUangQris",
    "malamUangTransfer",
  ];
  if (
    statusDataPendaftaran !== "siap" ||
    mulaiJadwalRekap() === null ||
    !malam
  ) {
    ids.forEach((id) => {
      document.getElementById(id).textContent = "-";
    });
    document.getElementById("statusNominalMalam").textContent = "";
    if (statusDataPendaftaran === "gagal") {
      status.textContent = "Data pendaftaran gagal dimuat. Muat ulang halaman.";
    } else if (
      statusDataPendaftaran === "memuat" ||
      statusJadwalRekap === "memuat"
    ) {
      status.textContent = "Memuat data dan jadwal malam...";
    } else if (statusJadwalRekap === "gagal") {
      status.textContent = "Jadwal malam gagal dimuat. Muat ulang halaman.";
    } else if (!tanggalMalam21Rekap) {
      status.textContent =
        "Atur tanggal mulai Malam 21 untuk menampilkan rekap.";
    } else if (mulaiJadwalRekap() === null) {
      status.textContent = "Jadwal Malam 21 tidak valid. Periksa pengaturan.";
    } else {
      status.textContent = "Saat ini di luar jadwal Malam 21 sampai Malam 30.";
    }
    return;
  }
  const data = siapkanDataRekapMalam(malam);
  const rekap = hitungRekapMalam(data);
  const bermasalah = jumlahDataMalamBermasalah();
  const shadaqahTanpaMalam = jumlahShadaqahTanpaMalam();
  const infoAktif = aktif
    ? `Malam aktif: ${aktif}.`
    : statusJadwalRekap === "gagal"
      ? "Jadwal malam gagal dimuat."
      : statusJadwalRekap === "memuat"
        ? "Jadwal malam sedang dimuat."
        : !tanggalMalam21Rekap
          ? "Jadwal Malam 21 belum diatur."
          : "Saat ini tidak ada malam aktif.";
  status.textContent = `${
    pilihan
      ? `Rekap ${malam} (dipilih manual). ${infoAktif}`
      : `Rekap ${malam} (malam aktif, 18.00 WIB hingga sebelum 18.00 WIB hari berikutnya).`
  }${
    bermasalah
      ? ` ${bermasalah} pendaftaran memiliki data malam atau peserta tidak valid dan perlu diperiksa.`
      : ""
  }${
    shadaqahTanpaMalam
      ? ` ${shadaqahTanpaMalam} pendaftaran memiliki shadaqah yang belum dapat dialokasikan karena waktu pendaftaran tidak valid atau di luar jadwal.`
      : ""
  }`;
  const kategori = (jumlah) =>
    `${jumlah} (${formatPersentase(jumlah, rekap.totalPeserta)}%)`;
  const nilai = {
    malamTotalRombongan: data.filter((reg) => reg.ikutMalam).length,
    malamTotalPeserta: rekap.totalPeserta,
    malamDewasa: kategori(rekap.kategori.Dewasa),
    malamRemaja: kategori(rekap.kategori.Remaja),
    malamAnak: kategori(rekap.kategori["Anak-anak"]),
    malamAnggrek3: rekap.wilayah.anggrek3,
    malamAnggrek2: rekap.wilayah.anggrek2,
    malamNewAnggrek3: rekap.wilayah.newAnggrek3,
    malamLuar: rekap.wilayah.luar,
    malamUangPendaftaran: formatTotalRekap(rekap, rekap.uangPendaftaran),
    malamUangShadaqah: formatTotalRekap(rekap, rekap.uangShadaqah),
    malamUangTotal: formatTotalRekap(rekap, rekap.uangTotal),
    malamUangTunai: formatTotalRekap(rekap, rekap.uangMetode.Tunai),
    malamUangQris: formatTotalRekap(rekap, rekap.uangMetode.QRIS),
    malamUangTransfer: formatTotalRekap(
      rekap,
      rekap.uangMetode["Transfer BSI"],
    ),
  };
  Object.entries(nilai).forEach(([id, isi]) => {
    document.getElementById(id).textContent = isi;
  });
  document.getElementById("statusNominalMalam").textContent = rekap.uangAman
    ? `${rekap.perluPeriksa} alokasi dengan nominal atau malam tidak valid tidak termasuk dalam total.${
        rekap.metodeTidakDiketahui
          ? ` ${rekap.metodeTidakDiketahui} alokasi memiliki metode tidak diketahui dan tidak termasuk dalam total per metode.`
          : ""
      }`
    : "Total nominal terlalu besar untuk dihitung dengan aman.";
}

function renderTabelAdmin() {
  const tbody = document.getElementById("tbodyJamaah");
  renderRekapMalam();
  if (statusDataPendaftaran !== "siap") {
    [
      "statTotalRombongan",
      "statTotalPeserta",
      "statDewasa",
      "statRemaja",
      "statAnak",
      "statAnggrek3",
      "statAnggrek2",
      "statNewAnggrek3",
      "statLuar",
      "statUangPendaftaran",
      "statUangShadaqah",
      "statUangTotal",
      "statUangTunai",
      "statUangQris",
      "statUangTransfer",
    ].forEach((id) => {
      document.getElementById(id).textContent = "-";
    });
    document.getElementById("statUangPeriksa").textContent =
      statusDataPendaftaran === "memuat"
        ? "Data pendaftaran sedang dimuat."
        : "Data pendaftaran tidak tersedia. Periksa koneksi dan muat ulang halaman.";
    return;
  }
  const keyword = (
    document.getElementById("searchJamaah")?.value || ""
  ).toLowerCase();

  const rekap = hitungRekap(dataPendaftaranRealtime);

  document.getElementById("statTotalRombongan").textContent =
    dataPendaftaranRealtime.length;
  document.getElementById("statTotalPeserta").textContent = rekap.totalPeserta;
  const tampilKategori = (jumlah) =>
    `${jumlah} (${formatPersentase(jumlah, rekap.totalPeserta)}%)`;
  document.getElementById("statDewasa").textContent = tampilKategori(
    rekap.kategori.Dewasa,
  );
  document.getElementById("statRemaja").textContent = tampilKategori(
    rekap.kategori.Remaja,
  );
  document.getElementById("statAnak").textContent = tampilKategori(
    rekap.kategori["Anak-anak"],
  );
  document.getElementById("statAnggrek3").textContent = rekap.wilayah.anggrek3;
  document.getElementById("statAnggrek2").textContent = rekap.wilayah.anggrek2;
  document.getElementById("statNewAnggrek3").textContent =
    rekap.wilayah.newAnggrek3;
  document.getElementById("statLuar").textContent = rekap.wilayah.luar;
  document.getElementById("statUangPendaftaran").textContent = formatTotalRekap(
    rekap,
    rekap.uangPendaftaran,
  );
  document.getElementById("statUangShadaqah").textContent = formatTotalRekap(
    rekap,
    rekap.uangShadaqah,
  );
  document.getElementById("statUangTotal").textContent = formatTotalRekap(
    rekap,
    rekap.uangTotal,
  );
  document.getElementById("statUangTunai").textContent = formatTotalRekap(
    rekap,
    rekap.uangMetode.Tunai,
  );
  document.getElementById("statUangQris").textContent = formatTotalRekap(
    rekap,
    rekap.uangMetode.QRIS,
  );
  document.getElementById("statUangTransfer").textContent = formatTotalRekap(
    rekap,
    rekap.uangMetode["Transfer BSI"],
  );
  document.getElementById("statUangPeriksa").textContent = rekap.uangAman
    ? `${rekap.perluPeriksa} pendaftaran perlu diperiksa.${rekap.metodeTidakDiketahui ? ` ${rekap.metodeTidakDiketahui} pendaftaran (${formatRupiah(rekap.uangMetodeTidakDiketahui)}) memiliki metode pembayaran yang belum diketahui dan tidak termasuk dalam total per metode.` : ""}`
    : "Total nominal terlalu besar untuk dihitung dengan aman.";
  const filtered = dataPendaftaranRealtime.filter((item) => {
    const namaPesertaGabung = (item.peserta || [])
      .map((p) => p.nama)
      .join(" ")
      .toLowerCase();
    return (
      item.nama_pj.toLowerCase().includes(keyword) ||
      item.kode_registrasi.toLowerCase().includes(keyword) ||
      item.no_wa_pj.includes(keyword) ||
      namaPesertaGabung.includes(keyword)
    );
  });

  if (filtered.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="7" class="admin-table-message">Belum ada data jama\'ah.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map((row) => {
      const tgl = new Date(row.tanggal_daftar).toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });

      const peserta = row.peserta || [];
      const listPesertaHtml = peserta
        .map(
          (p, index) => `
          <div class="admin-participant">
            • <strong>${escapeTeksHtml(p.nama)}</strong> (${p.jk === "Laki-laki" ? "L" : "P"})
            <small>${KATEGORI_PESERTA.includes(p.kategori) ? p.kategori : "Kategori belum diketahui"}</small>
            <span class="admin-participant-ticket">[${p.id_tiket}]</span>
            <div class="admin-participant-actions">
              <button type="button" class="btn-secondary-sm" data-aksi-peserta="edit" data-reg-index="${dataPendaftaranRealtime.indexOf(row)}" data-peserta-index="${index}">Edit</button>
              <button type="button" class="btn-danger-sm" data-aksi-peserta="hapus" data-reg-index="${dataPendaftaranRealtime.indexOf(row)}" data-peserta-index="${index}">Hapus</button>
            </div>
          </div>
        `,
        )
        .join("");
      const pesertaSudahAmbil = peserta.filter(
        (p) => p.sudah_ambil_nasi || p.malam_ambil_nasi?.length,
      );
      const listSudahAmbilHtml = pesertaSudahAmbil.length
        ? pesertaSudahAmbil
            .map(
              (p) => `
                <div class="nasi-taken-item">
                  ✅ <strong>${escapeTeksHtml(p.nama)}</strong>
                  <small>${p.id_tiket}</small>
                  <small>${statusNasi(p)}</small>
                  ${
                    p.sudah_ambil_nasi && p.malam_ambil_nasi == null
                      ? `<button type="button" class="btn-secondary-sm" data-verifikasi-lama data-reg-index="${dataPendaftaranRealtime.indexOf(row)}" data-peserta-index="${peserta.indexOf(p)}">Verifikasi tiket lama</button>`
                      : ""
                  }
                </div>
              `,
            )
            .join("")
        : '<span class="nasi-not-taken">Belum ada</span>';

      const waTujuan = row.no_wa_pj.replace(/^0/, "62");
      const teksKonfirmasiAdmin = encodeURIComponent(
        `Assalamu'alaikum Bapak/Ibu *${row.nama_pj}*,\n` +
          `Pendaftaran I'tikaf Anda di *Masjid Al-Falah Grand Depok City* (Kode: *${row.kode_registrasi}*) telah kami terima & terverifikasi.\n` +
          `Simpan barcode tiket untuk pengambilan konsumsi sahur. Barakallahu fiikum.`,
      );

      const buktiHtml = row.bukti_bayar_url
        ? `<br/><a class="admin-proof-link" href="${row.bukti_bayar_url}" target="_blank" download>
             📥 Lihat / Download Bukti
           </a>`
        : '<br/><small class="admin-proof-missing">Tanpa lampiran</small>';

      return `
        <tr>
          <td>
            <strong>${row.kode_registrasi}</strong><br />
            <small>${tgl}</small>
          </td>
          <td>
            <strong>${escapeTeksHtml(row.nama_pj)}</strong><br />
            <small>${row.no_wa_pj}</small><br />
            <small>${row.alamat || "-"}</small><br />
            <small>${namaWilayahRekap(row.wilayah_pendaftaran)}</small>
          </td>
          <td>${listPesertaHtml}</td>
          <td>${listSudahAmbilHtml}</td>
          <td>${(row.malam_ke || []).join(", ")}</td>
          <td>
            <strong>${row.metode_bayar}</strong><br />
            Pembayaran: ${formatRupiah(row.nominal_infak || 0)}<br />
            Shadaqah Sahur Untuk Sahabat Muslim: ${formatRupiah(row.infak_tambahan || 0)}
            ${nominalRekapValid(row) ? "" : '<br/><small class="admin-table-error">Nominal perlu diperiksa</small>'}
            ${buktiHtml}
          </td>
          <td>
            <div class="admin-row-actions">
              <a
                href="https://wa.me/${waTujuan}?text=${teksKonfirmasiAdmin}"
                target="_blank"
                class="btn-wa"
              >
                💬 Konfirmasi WA
              </a>
              <button
                type="button"
                class="btn-gold"
                onclick="cetakBarcodeUlang('${row.id}')"
              >
                🖨️ Cetak Ulang Barcode
              </button>
              <button type="button" class="btn-secondary-sm" data-edit-rekap data-reg-index="${dataPendaftaranRealtime.indexOf(row)}">
                ✏️ Perbaiki Data Rekap
              </button>
              <button
                type="button"
                class="btn-danger-sm"
                data-hapus-rombongan data-reg-index="${dataPendaftaranRealtime.indexOf(row)}"
              >
                🗑️ Hapus (Batal Hadir)
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function statusNasi(peserta) {
  if (Array.isArray(peserta.malam_ambil_nasi)) {
    return peserta.malam_ambil_nasi.length
      ? `Sudah ambil: ${peserta.malam_ambil_nasi.join(", ")}`
      : "Belum ambil";
  }
  return peserta.sudah_ambil_nasi
    ? "Tiket lama: malam penggunaan perlu diverifikasi"
    : "Belum ambil";
}

function bukaEditPeserta(reg, peserta) {
  if (!peserta.id_tiket) {
    return alert(
      "Kode tiket peserta tidak tersedia. Periksa data pendaftaran.",
    );
  }
  dataEditPeserta = {
    reg: JSON.parse(JSON.stringify(reg)),
    kode: peserta.id_tiket,
  };
  document.getElementById("editPesertaKode").textContent =
    `Kode tiket: ${peserta.id_tiket}`;
  document.getElementById("editNamaPeserta").value = peserta.nama || "";
  document.getElementById("editKategoriSatu").value = KATEGORI_PESERTA.includes(
    peserta.kategori,
  )
    ? peserta.kategori
    : "";
  document.getElementById("editNamaPjJuga").checked = false;
  document.getElementById("statusEditPeserta").textContent = "";
  document.getElementById("editPesertaModal").showModal();
}

function nominalSetelahHapusPeserta(reg) {
  if (!Array.isArray(reg.peserta) || reg.peserta.length <= 1) return null;
  const nominal = bacaNominalRekap(reg.nominal_infak);
  const shadaqah = bacaNominalRekap(reg.infak_tambahan);
  if (nominal === null || shadaqah === null || nominal < shadaqah) return null;
  const jumlah = BigInt(reg.peserta.length);
  const bagian = BigInt(nominal - shadaqah);
  const sisa = (bagian * (jumlah - 1n) + jumlah / 2n) / jumlah;
  return Number(BigInt(shadaqah) + sisa);
}

async function kelolaPeserta(reg, kode, tindakan, nama, kategori, ubahPj) {
  const id = String(reg.id);
  if (!db)
    return {
      berhasil: false,
      pesan: "Supabase tidak terhubung. Muat ulang halaman.",
    };
  if (pendaftaranSedangDikelola.has(id)) {
    return {
      berhasil: false,
      pesan: "Perubahan pada pendaftaran ini masih diproses.",
    };
  }
  pendaftaranSedangDikelola.add(id);
  try {
    const { data, error } = await db.rpc("kelola_peserta_itikaf", {
      p_id: id,
      p_peserta_lama: reg.peserta,
      p_nama_pj_lama: reg.nama_pj ?? null,
      p_nominal_lama: reg.nominal_infak ?? null,
      p_shadaqah_lama: reg.infak_tambahan ?? null,
      p_kode_tiket: kode,
      p_tindakan: tindakan,
      p_nama_baru: nama,
      p_kategori_baru: kategori,
      p_ubah_pj: ubahPj,
    });
    if (error) throw error;
    if (data?.status === "berhasil") {
      const dimuat = await muatDataPendaftaran();
      return {
        berhasil: true,
        pesan: dimuat
          ? ""
          : "Perubahan tersimpan, tetapi daftar gagal dimuat ulang. Muat ulang halaman.",
      };
    }
    if (data?.status === "berubah") {
      await muatDataPendaftaran();
      return {
        berhasil: false,
        pesan:
          "Data berubah di perangkat lain. Buka kembali data terbaru sebelum mencoba lagi.",
      };
    }
    const pesan = {
      tidak_ditemukan: "Pendaftaran tidak ditemukan. Muat ulang daftar.",
      tiket_tidak_valid:
        "Kode tiket tidak ditemukan atau tidak unik. Periksa data pendaftaran.",
      peserta_terakhir: "Peserta terakhir tidak dapat dihapus satu per satu.",
      nominal_tidak_valid:
        "Nominal belum valid. Perbaiki data rekap sebelum menghapus peserta.",
      data_tidak_valid: "Data peserta atau kode tiket tidak valid.",
      input_tidak_valid: "Nama atau kategori peserta tidak valid.",
    };
    return {
      berhasil: false,
      pesan:
        pesan[data?.status] ||
        "Respons penyimpanan tidak dikenal. Periksa data sebelum mencoba lagi.",
    };
  } catch (error) {
    console.error("Gagal mengelola peserta:", error);
    return {
      berhasil: false,
      pesan: `Perubahan gagal atau statusnya belum dapat dipastikan: ${pesanErrorSupabase(error)} Periksa daftar sebelum mencoba lagi.`,
    };
  } finally {
    pendaftaranSedangDikelola.delete(id);
  }
}

async function simpanEditPeserta() {
  const status = document.getElementById("statusEditPeserta");
  const tombol = document.getElementById("simpanEditPeserta");
  if (!dataEditPeserta || tombol.disabled) return;
  const nama = document.getElementById("editNamaPeserta").value.trim();
  const kategori = document.getElementById("editKategoriSatu").value;
  if (!nama || !KATEGORI_PESERTA.includes(kategori)) {
    status.textContent = "Isi nama dan pilih kategori peserta.";
    return;
  }
  tombol.disabled = true;
  status.textContent = "Menyimpan perubahan...";
  try {
    const hasil = await kelolaPeserta(
      dataEditPeserta.reg,
      dataEditPeserta.kode,
      "edit",
      nama,
      kategori,
      document.getElementById("editNamaPjJuga").checked,
    );
    if (!hasil.berhasil) {
      status.textContent = hasil.pesan;
      return;
    }
    document.getElementById("editPesertaModal").close();
    dataEditPeserta = null;
    alert(hasil.pesan || "Data peserta berhasil diperbarui.");
  } finally {
    tombol.disabled = false;
  }
}

async function hapusPeserta(reg, peserta) {
  if (!Array.isArray(reg.peserta) || reg.peserta.length <= 1) {
    return alert(
      "Peserta terakhir tidak dapat dihapus satu per satu. Gunakan hapus rombongan jika seluruh pendaftaran dibatalkan.",
    );
  }
  if (!peserta.id_tiket) {
    return alert(
      "Kode tiket peserta tidak tersedia. Periksa data pendaftaran.",
    );
  }
  const nominalBaru = nominalSetelahHapusPeserta(reg);
  if (nominalBaru === null) {
    return alert(
      "Nominal pembayaran atau shadaqah tidak valid. Perbaiki data rekap sebelum menghapus peserta.",
    );
  }
  const sudahAmbil =
    peserta.sudah_ambil_nasi || peserta.malam_ambil_nasi?.length;
  if (
    !confirm(
      `Hapus peserta ${peserta.nama} (${peserta.id_tiket})?\n\n` +
        `Pembayaran tercatat: ${formatRupiah(reg.nominal_infak)} menjadi ${formatRupiah(nominalBaru)}. ` +
        "Bagian selain shadaqah dihitung proporsional dan dibulatkan ke rupiah terdekat; shadaqah tetap.\n\n" +
        "Perubahan angka bukan bukti pengembalian uang. Barcode peserta ini tidak dapat digunakan lagi." +
        (sudahAmbil
          ? " Riwayat pengambilan nasi peserta ini juga akan terhapus."
          : ""),
    )
  )
    return;
  const hasil = await kelolaPeserta(
    reg,
    peserta.id_tiket,
    "hapus",
    null,
    null,
    false,
  );
  alert(hasil.pesan || "Peserta berhasil dihapus dan nominal diperbarui.");
}

function bukaEditRekap(reg) {
  if (!Array.isArray(reg.peserta)) {
    return alert("Data peserta tidak valid. Periksa pendaftaran di Supabase.");
  }
  if (
    [reg.nominal_infak, reg.infak_tambahan].some(
      (nilai) => nilai != null && bacaNominalRekap(nilai) === null,
    )
  ) {
    return alert(
      "Nominal pendaftaran tidak valid atau terlalu besar. Periksa data di Supabase.",
    );
  }
  if (
    !Array.isArray(reg.malam_ke) ||
    reg.malam_ke.some((malam) => !/^Malam (2[1-9]|30)$/.test(malam)) ||
    new Set(reg.malam_ke).size !== reg.malam_ke.length
  ) {
    return alert(
      "Data malam pendaftaran tidak valid. Periksa data di Supabase.",
    );
  }
  dataEditRekap = JSON.parse(JSON.stringify(reg));
  document.getElementById("editNamaPj").value = reg.nama_pj || "";
  document.getElementById("editJkPj").value = [
    "Laki-laki",
    "Perempuan",
  ].includes(reg.jenis_kelamin_pj)
    ? reg.jenis_kelamin_pj
    : "";
  document.getElementById("editAlamatPj").value = reg.alamat || "";
  const pilihanPesertaPj = document.getElementById("editPesertaPj");
  pilihanPesertaPj.replaceChildren(
    new Option("Jangan ubah nama / jenis kelamin peserta", ""),
  );
  reg.peserta.forEach((peserta, index) => {
    pilihanPesertaPj.add(
      new Option(
        `${peserta.nama} (${peserta.id_tiket || "tanpa kode"})`,
        String(index),
      ),
    );
  });
  const pilihanMalam = document.getElementById("editMalamRekap");
  pilihanMalam.replaceChildren(
    ...Array.from(
      document.querySelectorAll("#malamCheckboxes .malam-chip"),
      (label) => label.cloneNode(true),
    ),
  );
  pilihanMalam.querySelectorAll("input").forEach((input) => {
    input.checked = reg.malam_ke.includes(input.value);
  });
  [
    ["editNominal", reg.nominal_infak],
    ["editShadaqah", reg.infak_tambahan],
  ].forEach(([id, nilai]) => {
    const input = document.getElementById(id);
    input.value = nilai === null || nilai === undefined ? "" : String(nilai);
    if (input.value) formatInputRupiah(input);
  });
  const inputNominal = document.getElementById("editNominal");
  inputNominal.readOnly = false;
  nominalManualEditRekap = inputNominal.value;
  updateNominalEditMalam();
  document.getElementById("statusEditRekap").textContent = "";
  document.getElementById("editRekapModal").showModal();
}

function malamEditRekap() {
  return Array.from(
    document.querySelectorAll("#editMalamRekap input:checked"),
    (input) => input.value,
  );
}

function malamRekapBerubah(reg, malam) {
  return (
    reg.malam_ke.length !== malam.length ||
    malam.some((item) => !reg.malam_ke.includes(item))
  );
}

function updateNominalEditMalam() {
  if (!dataEditRekap) return;
  const input = document.getElementById("editNominal");
  const info = document.getElementById("infoNominalMalam");
  const malam = malamEditRekap();
  if (!malamRekapBerubah(dataEditRekap, malam)) {
    if (input.readOnly) input.value = nominalManualEditRekap;
    input.readOnly = false;
    info.textContent = "";
    return;
  }
  if (!input.readOnly) nominalManualEditRekap = input.value;
  input.readOnly = true;
  const nominalLama = bacaNominalRekap(dataEditRekap.nominal_infak);
  const shadaqahLama = bacaNominalRekap(dataEditRekap.infak_tambahan);
  const inputShadaqah = document.getElementById("editShadaqah").value.trim();
  const shadaqah = inputShadaqah ? parseNominalRupiah(inputShadaqah) : null;
  if (
    !malam.length ||
    !dataEditRekap.malam_ke.length ||
    nominalLama === null ||
    shadaqahLama === null ||
    nominalLama < shadaqahLama ||
    !Number.isSafeInteger(shadaqah)
  ) {
    input.value = "";
    info.textContent =
      "Pilih malam dan pastikan nominal lama serta shadaqah valid sebelum menghitung ulang.";
    return;
  }
  const jumlahLama = BigInt(dataEditRekap.malam_ke.length);
  const bagian = BigInt(nominalLama - shadaqahLama);
  const nominalBaru =
    BigInt(shadaqah) +
    (bagian * BigInt(malam.length) + jumlahLama / 2n) / jumlahLama;
  if (nominalBaru > BigInt(Number.MAX_SAFE_INTEGER)) {
    input.value = "";
    info.textContent = "Nominal hasil perhitungan terlalu besar.";
    return;
  }
  input.value = Number(nominalBaru).toLocaleString("id-ID");
  info.textContent =
    "Nominal selain shadaqah dihitung proporsional dan dibulatkan ke rupiah terdekat. Perubahan ini bukan bukti pembayaran atau pengembalian uang.";
}

async function simpanEditRekap() {
  const status = document.getElementById("statusEditRekap");
  const tombol = document.getElementById("simpanEditRekap");
  if (!db || !dataEditRekap) {
    status.textContent = "Data atau koneksi Supabase tidak tersedia.";
    return;
  }
  const reg = dataEditRekap;
  const namaPj = document.getElementById("editNamaPj").value.trim();
  const jkPj = document.getElementById("editJkPj").value || null;
  const alamat = document.getElementById("editAlamatPj").value.trim();
  const malam = malamEditRekap();
  const indexPj = document.getElementById("editPesertaPj").value;
  if (!namaPj || !malam.length) {
    status.textContent = "Isi nama PJ dan pilih minimal satu malam I'tikaf.";
    return;
  }
  const inputNominal = document.getElementById("editNominal").value.trim();
  const inputShadaqah = document.getElementById("editShadaqah").value.trim();
  const nominal = inputNominal ? parseNominalRupiah(inputNominal) : null;
  const shadaqah = inputShadaqah ? parseNominalRupiah(inputShadaqah) : null;
  if (shadaqah === null) {
    status.textContent = "Masukkan nominal shadaqah; isi 0 jika tidak ada.";
    return;
  }
  if (
    (nominal !== null && !Number.isSafeInteger(nominal)) ||
    (shadaqah !== null && !Number.isSafeInteger(shadaqah))
  ) {
    status.textContent = "Nominal terlalu besar. Periksa kembali jumlahnya.";
    return;
  }
  if (malamRekapBerubah(reg, malam) && nominal === null) {
    status.textContent =
      "Nominal belum dapat dihitung. Periksa data pembayaran dan malam.";
    return;
  }
  if (
    malamRekapBerubah(reg, malam) &&
    !confirm(
      `Malam I'tikaf diubah. Pembayaran tercatat menjadi ${formatRupiah(nominal)}. ` +
        "Ini bukan bukti pembayaran atau pengembalian uang. Lanjutkan?",
    )
  )
    return;
  tombol.disabled = true;
  status.textContent = "Menyimpan perubahan...";
  try {
    const { data, error } = await db.rpc("perbaiki_data_pendaftaran", {
      p_id: String(reg.id),
      p_snapshot: {
        peserta: reg.peserta,
        nama_pj: reg.nama_pj ?? null,
        jenis_kelamin_pj: reg.jenis_kelamin_pj ?? null,
        alamat: reg.alamat ?? null,
        malam_ke: reg.malam_ke,
        wilayah_pendaftaran: reg.wilayah_pendaftaran ?? null,
        nominal_infak: reg.nominal_infak ?? null,
        infak_tambahan: reg.infak_tambahan ?? null,
      },
      p_perubahan: {
        nama_pj: namaPj,
        jenis_kelamin_pj: jkPj,
        alamat,
        malam_ke: malam,
        index_pj: indexPj === "" ? null : Number(indexPj),
        nominal,
        shadaqah,
      },
    });
    if (error) throw error;
    if (data === "berubah") {
      status.textContent =
        "Data berubah di perangkat lain. Tutup dan buka kembali setelah daftar diperbarui.";
      await muatDataPendaftaran();
      return;
    }
    if (data !== "berhasil") {
      const pesan = {
        tidak_ditemukan: "Pendaftaran tidak ditemukan. Muat ulang daftar.",
        input_tidak_valid:
          "Data pendaftaran tidak valid. Periksa kembali isian.",
        malam_tidak_valid: "Pilih malam I'tikaf yang valid.",
        malam_sudah_digunakan:
          "Malam yang sudah digunakan untuk mengambil nasi tidak dapat dihapus.",
        riwayat_perlu_diperiksa:
          "Riwayat tiket lama perlu diverifikasi sebelum menghapus malam.",
        nominal_tidak_valid:
          "Nominal belum valid untuk dihitung ulang. Perbaiki nominal terlebih dahulu.",
      };
      status.textContent =
        pesan[data] ||
        "Respons penyimpanan tidak dikenal. Periksa data sebelum mencoba kembali.";
      return;
    }
    document.getElementById("editRekapModal").close();
    dataEditRekap = null;
    const dimuat = await muatDataPendaftaran();
    alert(
      dimuat
        ? "Data rekap berhasil diperbarui."
        : "Data rekap disimpan, tetapi daftar gagal dimuat ulang. Periksa koneksi dan muat ulang halaman.",
    );
  } catch (error) {
    console.error("Gagal menyimpan data rekap:", error);
    status.textContent = `Gagal menyimpan data rekap: ${pesanErrorSupabase(error)}`;
  } finally {
    tombol.disabled = false;
  }
}

async function verifikasiTiketLama(reg, peserta) {
  const malamTerdaftar = Array.isArray(reg.malam_ke) ? reg.malam_ke : [];
  const malam = prompt(
    `Pastikan malam saat ${peserta.nama} sudah mengambil nasi, lalu masukkan persis salah satu malam berikut:\n${malamTerdaftar.join(", ")}`,
  );
  if (malam === null) return;
  const pilihan = malam.trim();
  if (!malamTerdaftar.includes(pilihan)) {
    alert("Malam tidak sesuai dengan pendaftaran. Verifikasi dibatalkan.");
    return;
  }
  if (!confirm(`Catat ${peserta.nama} sudah mengambil nasi pada ${pilihan}?`))
    return;
  try {
    const { data, error } = await db.rpc("proses_tiket_nasi", {
      p_kode: peserta.id_tiket,
      p_malam_verifikasi: pilihan,
    });
    if (error) throw error;
    if (data?.status !== "terverifikasi") {
      alert(
        data?.pesan ||
          "Verifikasi tiket lama gagal. Periksa data dan coba lagi.",
      );
      return;
    }
    alert(`Tiket lama berhasil diverifikasi untuk ${data.malam}.`);
    await muatDataPendaftaran();
  } catch (error) {
    console.error("Gagal memverifikasi tiket lama:", error);
    alert("Verifikasi tiket lama gagal: " + pesanErrorSupabase(error));
  }
}

// Hapus Jama'ah jika berhalangan hadir
async function hapusDataJamaah(id, nama) {
  if (!confirm(`Hapus data pendaftaran a.n. ${nama} karena berhalangan hadir?`))
    return;
  const { error } = await db.from("pendaftaran_itikaf").delete().eq("id", id);
  if (error) {
    alert("Gagal menghapus: " + error.message);
  } else {
    muatDataPendaftaran();
  }
}

// Input Manual oleh Admin + Simpan ke Master Alumni
async function cariMasterAlumniAdmin() {
  const wa = document.getElementById("admWa").value.trim();
  if (!wa) return alert("Isi nomor WA terlebih dahulu.");
  const { data } = await db
    .from("master_jamaah")
    .select("*")
    .eq("nik_atau_hp", wa)
    .single();
  if (data) {
    document.getElementById("admNama").value = data.nama_lengkap;
    document.getElementById("admJk").value = data.jenis_kelamin || "Laki-laki";
    document.getElementById("admAlamat").value = data.alamat || "";
    alert("Data alumni ditemukan!");
  } else {
    alert("Belum ada di database alumni.");
  }
}

async function simpanDariAdmin() {
  const noWa = document.getElementById("admWa").value.trim();
  const nama = document.getElementById("admNama").value.trim();
  const jk = document.getElementById("admJk").value;
  const alamat = document.getElementById("admAlamat").value.trim();
  const wilayah = document.getElementById("admWilayah").value;
  const kategori = document.getElementById("admKategori").value;
  const malamStr = document.getElementById("admMalam").value;
  const metode = document.getElementById("admMetode").value;
  const nominal = parseNominalRupiah(
    document.getElementById("admNominal").value,
  );
  const shadaqah = parseNominalRupiah(
    document.getElementById("admShadaqah").value,
  );

  if (!noWa || !nama) return alert("Nomor WA dan Nama wajib diisi.");
  if (
    !WILAYAH_PENDAFTARAN.includes(wilayah) ||
    !KATEGORI_PESERTA.includes(kategori)
  ) {
    return alert("Pilih wilayah dan kategori peserta.");
  }
  if (!Number.isSafeInteger(nominal) || !Number.isSafeInteger(shadaqah)) {
    return alert("Nominal pembayaran atau shadaqah terlalu besar.");
  }

  const kodeReg = "ALF-" + Math.floor(100000 + Math.random() * 900000);
  const malamArr = malamStr
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (
    malamArr.length === 0 ||
    malamArr.some((malam) => !/^Malam (2[1-9]|30)$/.test(malam))
  ) {
    return alert(
      "Isi malam dengan format Malam 21 sampai Malam 30, dipisahkan koma.",
    );
  }
  if (!db) {
    return alert("Supabase tidak terhubung. Muat ulang halaman dan coba lagi.");
  }

  const tombol = document.getElementById("btnSimpanAdmin");
  if (tombol.disabled) return;
  tombol.disabled = true;
  try {
    const { error } = await db.from("pendaftaran_itikaf").insert([
      {
        kode_registrasi: kodeReg,
        nama_pj: nama,
        jenis_kelamin_pj: jk,
        no_wa_pj: noWa,
        alamat,
        wilayah_pendaftaran: wilayah,
        malam_ke: malamArr,
        peserta: [
          {
            id_tiket: `${kodeReg}-P1`,
            nama,
            jk,
            kategori,
            sudah_ambil_nasi: false,
          },
        ],
        metode_bayar: metode,
        nominal_infak: nominal,
        infak_tambahan: shadaqah,
      },
    ]);

    if (error) throw error;
    [
      "admNama",
      "admKategori",
      "admWilayah",
      "admNominal",
      "admShadaqah",
    ].forEach((id) => {
      document.getElementById(id).value = "";
    });
    muatDataPendaftaran();
    const masterTersimpan = await simpanMasterJamaah({
      nik_atau_hp: noWa,
      nama_lengkap: nama,
      no_wa: noWa,
      jenis_kelamin: jk,
      alamat,
    });
    if (masterTersimpan) {
      alert(
        "Data berhasil disimpan ke daftar hadir & master tahun berikutnya!",
      );
    }
  } catch (error) {
    console.error("Gagal menyimpan pendaftaran admin:", error);
    alert(pesanGagalPendaftaran(error, kodeReg));
  } finally {
    tombol.disabled = false;
  }
}

async function mulaiScanKamera() {
  void siapkanSuaraScan();
  const status = document.getElementById("statusScanKamera");
  if (!navigator.mediaDevices?.getUserMedia) {
    status.textContent =
      "Kamera tidak tersedia. Buka aplikasi melalui HTTPS dan izinkan akses kamera.";
    return;
  }
  if (typeof window.jsQR !== "function") {
    status.textContent =
      "Pemindai QR tidak berhasil dimuat. Periksa koneksi internet, lalu muat ulang halaman.";
    return;
  }
  if (!canvasScanKamera) {
    canvasScanKamera = document.createElement("canvas");
    contextScanKamera = canvasScanKamera.getContext("2d", {
      willReadFrequently: true,
    });
  }
  if (!contextScanKamera) {
    status.textContent = "Tidak dapat menyiapkan pemindai kamera.";
    return;
  }

  hentikanScanKamera("");
  const permintaan = permintaanKameraScan;
  status.textContent = "Meminta izin kamera...";

  const video = document.getElementById("previewKameraScan");
  const tombolMulai = document.getElementById("btnMulaiScanKamera");
  const tombolStop = document.getElementById("btnStopScanKamera");

  tombolMulai.disabled = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: {
          ideal: document.getElementById("kameraScanSelect").value,
        },
      },
      audio: false,
    });

    if (permintaan !== permintaanKameraScan) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    streamKameraScan = stream;
    video.srcObject = streamKameraScan;
    video.hidden = false;
    tombolMulai.hidden = true;
    tombolStop.hidden = false;
    await video.play();

    if (permintaan !== permintaanKameraScan) return;
    status.textContent = "Kamera aktif. Arahkan QR tiket ke kamera.";
    waktuFrameScanTerakhir = 0;
    frameScanKamera = requestAnimationFrame(prosesFrameScanKamera);
  } catch (error) {
    if (permintaan !== permintaanKameraScan) return;
    console.error("Gagal memulai pemindaian kamera:", error);
    hentikanScanKamera("");
    status.textContent =
      error.name === "NotAllowedError"
        ? "Akses kamera ditolak. Izinkan kamera melalui pengaturan browser."
        : error.name === "NotFoundError"
          ? "Kamera tidak ditemukan pada perangkat ini."
          : `Kamera gagal dimulai: ${error.message}`;
  }
}

function prosesFrameScanKamera(waktuFrame) {
  if (!streamKameraScan) return;

  const video = document.getElementById("previewKameraScan");
  if (
    video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA &&
    waktuFrame - waktuFrameScanTerakhir >= 120
  ) {
    waktuFrameScanTerakhir = waktuFrame;
    const skala = Math.min(1, 900 / video.videoWidth);
    canvasScanKamera.width = Math.round(video.videoWidth * skala);
    canvasScanKamera.height = Math.round(video.videoHeight * skala);

    contextScanKamera.drawImage(
      video,
      0,
      0,
      canvasScanKamera.width,
      canvasScanKamera.height,
    );
    const gambar = contextScanKamera.getImageData(
      0,
      0,
      canvasScanKamera.width,
      canvasScanKamera.height,
    );
    const hasil = window.jsQR(gambar.data, gambar.width, gambar.height, {
      inversionAttempts: "attemptBoth",
    });

    if (hasil?.data) {
      document.getElementById("inputScanKode").value = hasil.data
        .trim()
        .toUpperCase();
      hentikanScanKamera("QR tiket terbaca. Sedang memverifikasi...");
      void verifikasiTiketNasi();
      return;
    }
  }

  frameScanKamera = requestAnimationFrame(prosesFrameScanKamera);
}

function hentikanScanKamera(pesanStatus = "Pemindaian kamera dihentikan.") {
  permintaanKameraScan++;
  if (frameScanKamera !== null) {
    cancelAnimationFrame(frameScanKamera);
    frameScanKamera = null;
  }
  if (streamKameraScan) {
    streamKameraScan.getTracks().forEach((track) => track.stop());
    streamKameraScan = null;
  }

  const video = document.getElementById("previewKameraScan");
  video.pause();
  video.srcObject = null;
  video.hidden = true;
  const tombolMulai = document.getElementById("btnMulaiScanKamera");
  tombolMulai.hidden = false;
  tombolMulai.disabled = false;
  document.getElementById("btnStopScanKamera").hidden = true;
  if (pesanStatus) {
    document.getElementById("statusScanKamera").textContent = pesanStatus;
  }
}

async function siapkanSuaraScan() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) throw new Error("AudioContext tidak didukung browser.");
    if (!audioScan) audioScan = new AudioContext();
    if (audioScan.state === "suspended") await audioScan.resume();
    return audioScan.state === "running";
  } catch (error) {
    console.warn("Suara scan tidak dapat disiapkan:", error);
    return false;
  }
}

async function bunyikanHasilScan(sukses, suaraSiap) {
  const status = document.getElementById("statusSuaraScan");
  try {
    if (!(await suaraSiap)) throw new Error("Audio browser tidak aktif.");
    const awal = audioScan.currentTime;
    const frekuensi = sukses ? [660, 784, 988] : [440, 330, 330];
    frekuensi.forEach((hz, index) => {
      const oscillator = audioScan.createOscillator();
      const volume = audioScan.createGain();
      const mulai = awal + index * 0.42;
      oscillator.type = "triangle";
      oscillator.frequency.value = hz;
      volume.gain.setValueAtTime(0.0001, mulai);
      volume.gain.exponentialRampToValueAtTime(0.32, mulai + 0.03);
      volume.gain.setValueAtTime(0.32, mulai + 0.25);
      volume.gain.exponentialRampToValueAtTime(0.0001, mulai + 0.34);
      oscillator.connect(volume);
      volume.connect(audioScan.destination);
      oscillator.onended = () => {
        oscillator.disconnect();
        volume.disconnect();
      };
      oscillator.start(mulai);
      oscillator.stop(mulai + 0.35);
    });
  } catch (error) {
    console.warn("Suara hasil scan tidak dapat diputar:", error);
    status.textContent =
      "Suara tidak tersedia. Periksa izin dan volume perangkat.";
  }
}

function tampilkanHasilScan(sukses, judul, pesan, detail, suaraSiap) {
  const box = document.getElementById("hasilScanNasi");
  box.classList.remove("hidden");
  box.classList.toggle("lookup-status-error", !sukses);
  box.textContent = `${judul} ${pesan} ${detail}`;

  const modal = document.getElementById("modalHasilScan");
  modal.classList.toggle("scan-modal-error", !sukses);
  document.getElementById("ikonHasilScan").textContent = sukses ? "✅" : "⚠️";
  document.getElementById("judulHasilScan").textContent = judul;
  document.getElementById("pesanHasilScan").textContent = pesan;
  document.getElementById("detailHasilScan").textContent = detail;
  document.getElementById("statusSuaraScan").textContent = "";
  if (!modal.open) modal.showModal();
  void bunyikanHasilScan(sukses, suaraSiap);
}

// Verifikasi Scan Barcode Pengambilan Nasi
async function verifikasiTiketNasi() {
  const kode = document
    .getElementById("inputScanKode")
    .value.trim()
    .toUpperCase();
  if (!kode || verifikasiScanBerjalan) return;
  const suaraSiap = siapkanSuaraScan();
  if (!db) {
    tampilkanHasilScan(
      false,
      "Verifikasi Belum Berhasil",
      "Mohon maaf, tiket belum dapat diverifikasi.",
      "Supabase belum terhubung. Silakan periksa koneksi dan coba kembali.",
      suaraSiap,
    );
    return;
  }

  verifikasiScanBerjalan = true;
  try {
    const { data, error } = await db.rpc("proses_tiket_nasi", { p_kode: kode });
    if (error) throw error;
    if (!data || typeof data.status !== "string") {
      throw new Error("Respons verifikasi tidak dikenal.");
    }
    if (data.status !== "berhasil") {
      tampilkanHasilScan(
        false,
        data.status === "sudah_digunakan"
          ? "Tiket Sudah Digunakan"
          : "Tiket Belum Dapat Digunakan",
        data.pesan || "Verifikasi tiket gagal. Periksa data dan coba kembali.",
        data.malam ? `Malam aktif: ${data.malam}` : `Kode tiket: ${kode}`,
        suaraSiap,
      );
      document.getElementById("inputScanKode").value = "";
      return;
    }
    tampilkanHasilScan(
      true,
      "Alhamdulillah, Tiket Valid!",
      "Silakan menikmati nasi sahur. Semoga ibadah dan sahurnya penuh keberkahan.",
      `Atas nama: ${data.nama} (${data.jk}). ${data.malam}: sudah diambil.`,
      suaraSiap,
    );
    document.getElementById("inputScanKode").value = "";
    void muatDataPendaftaran();
  } catch (err) {
    console.error("Gagal memverifikasi tiket:", err);
    tampilkanHasilScan(
      false,
      "Verifikasi Belum Berhasil",
      "Mohon maaf, status tiket belum dapat dipastikan.",
      `Periksa koneksi, pemasangan SQL tiket per malam, dan status tiket sebelum mencoba kembali. ${pesanErrorSupabase(err)}`,
      suaraSiap,
    );
  } finally {
    verifikasiScanBerjalan = false;
  }
}

// =========================================================
// EXPORT REKAP UNTUK LAPTOP & HP
// =========================================================
async function downloadRekapPdf(perMalam = false) {
  const malam = perMalam ? malamDipilihRekap() : null;
  if (statusDataPendaftaran !== "siap") {
    return alert(
      "Data pendaftaran belum berhasil dimuat. Periksa koneksi dan muat ulang halaman.",
    );
  }
  if (perMalam && (!malam || mulaiJadwalRekap() === null)) {
    return alert(
      "Rekap malam tidak tersedia. Pilih malam dan periksa jadwal Malam 21.",
    );
  }
  if (!perMalam && dataPendaftaranRealtime.length === 0) {
    return alert("Belum ada data jama'ah untuk diunduh.");
  }
  if (!window.jspdf?.jsPDF) {
    return alert(
      "Library PDF belum tersedia. Periksa koneksi internet dan muat ulang halaman.",
    );
  }

  try {
    const logo = document.getElementById("masjidLogo");
    if (!logo) throw new Error("Logo masjid tidak tersedia.");
    await logo.decode();

    const pdf = new window.jspdf.jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });
    if (typeof pdf.autoTable !== "function") {
      throw new Error(
        "Library tabel PDF belum tersedia. Periksa koneksi internet dan muat ulang halaman.",
      );
    }

    if (
      perMalam &&
      (statusDataPendaftaran !== "siap" ||
        !malam ||
        mulaiJadwalRekap() === null)
    ) {
      throw new Error("Data atau jadwal rekap malam tidak tersedia.");
    }
    const dataPdf = perMalam
      ? siapkanDataRekapMalam(malam)
      : dataPendaftaranRealtime;
    const rekap = perMalam ? hitungRekapMalam(dataPdf) : hitungRekap(dataPdf);
    const kategoriTeks = (jumlah) =>
      `${jumlah} (${formatPersentase(jumlah, rekap.totalPeserta)}%)`;
    const kotakRingkasan = [
      {
        judul: "PESERTA & KATEGORI",
        baris: [
          `Pendaftaran: ${perMalam ? dataPdf.filter((reg) => reg.ikutMalam).length : dataPdf.length}`,
          `Total peserta: ${rekap.totalPeserta}`,
          `Dewasa: ${kategoriTeks(rekap.kategori.Dewasa)}`,
          `Remaja: ${kategoriTeks(rekap.kategori.Remaja)}`,
          `Anak-anak: ${kategoriTeks(rekap.kategori["Anak-anak"])}`,
          `Belum diketahui: ${kategoriTeks(rekap.kategoriUnknown)}`,
        ],
      },
      {
        judul: "AREA DOMISILI (SESUAI PJ)",
        baris: [
          `Cluster Anggrek 3: ${rekap.wilayah.anggrek3}`,
          `Cluster Anggrek 2: ${rekap.wilayah.anggrek2}`,
          `Cluster New Anggrek 3: ${rekap.wilayah.newAnggrek3}`,
          `Jama'ah: ${rekap.wilayah.luar}`,
          `Belum diketahui: ${rekap.wilayah.unknown}`,
        ],
      },
      {
        judul: "NOMINAL TERCATAT",
        baris: perMalam
          ? [
              `Pendaftaran I'tikaf: ${formatTotalRekap(rekap, rekap.uangPendaftaran)}`,
              `Shadaqah: ${formatTotalRekap(rekap, rekap.uangShadaqah)}`,
              `Total malam terpilih: ${formatTotalRekap(rekap, rekap.uangTotal)}`,
            ]
          : [
              `Pendaftaran I'tikaf: ${formatTotalRekap(rekap, rekap.uangPendaftaran)}`,
              `Shadaqah: ${formatTotalRekap(rekap, rekap.uangShadaqah)}`,
              `Total keseluruhan: ${formatTotalRekap(rekap, rekap.uangTotal)}`,
            ],
      },
      {
        judul: perMalam ? "ALOKASI PER METODE" : "PEMASUKAN PER METODE",
        baris: [
          "Termasuk shadaqah",
          `Tunai: ${formatTotalRekap(rekap, rekap.uangMetode.Tunai)}`,
          `QRIS: ${formatTotalRekap(rekap, rekap.uangMetode.QRIS)}`,
          `Transfer: ${formatTotalRekap(rekap, rekap.uangMetode["Transfer BSI"])}`,
        ],
      },
    ];
    const catatanRingkasan = [
      ...(perMalam
        ? [
            "Berdasarkan data pendaftaran saat ini, bukan arsip atau kehadiran. Infak dibagi sesuai malam terdaftar; shadaqah dicatat pada malam waktu pendaftaran disimpan. Sebelum Malam 21 dicatat pada Malam 21.",
            ...(jumlahDataMalamBermasalah()
              ? [
                  `${jumlahDataMalamBermasalah()} pendaftaran memiliki data malam atau peserta tidak valid dan perlu diperiksa.`,
                ]
              : []),
            ...(jumlahShadaqahTanpaMalam()
              ? [
                  `${jumlahShadaqahTanpaMalam()} pendaftaran memiliki shadaqah yang belum dapat dialokasikan karena waktu pendaftaran tidak valid atau di luar jadwal.`,
                ]
              : []),
          ]
        : []),
      `${rekap.perluPeriksa} ${perMalam ? "alokasi" : "pendaftaran"} dengan nominal${perMalam ? " atau malam" : ""} bermasalah tidak termasuk dalam total. Nominal belum tentu telah diterima.`,
      ...(rekap.metodeTidakDiketahui
        ? [
            `${rekap.metodeTidakDiketahui} ${perMalam ? "alokasi" : "pendaftaran"} (${formatTotalRekap(rekap, rekap.uangMetodeTidakDiketahui)}) memiliki metode pembayaran yang belum diketahui dan tidak termasuk dalam total per metode.`,
          ]
        : []),
    ];
    const lebarHalaman = pdf.internal.pageSize.getWidth();
    const jarakKotak = 3;
    const lebarKotak = (lebarHalaman - 24 - jarakKotak * 3) / 4;
    const atasKotak = 28;
    const ukuranFontRingkasan = 8.5;
    const tinggiBaris = 4;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(ukuranFontRingkasan);
    kotakRingkasan.forEach((kotak) => {
      kotak.barisTerbungkus = kotak.baris.flatMap((baris) =>
        pdf.splitTextToSize(baris, lebarKotak - 6),
      );
    });
    const tinggiKotak =
      10 +
      Math.max(...kotakRingkasan.map((kotak) => kotak.barisTerbungkus.length)) *
        tinggiBaris;
    const barisCatatan = catatanRingkasan.flatMap((baris) =>
      pdf.splitTextToSize(baris, lebarHalaman - 24),
    );
    const atasCatatan = atasKotak + tinggiKotak + 4;
    const awalTabel = atasCatatan + barisCatatan.length * tinggiBaris + 4;
    const waktuCetak = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());
    const baris = dataPdf.map((reg, index) => {
      const peserta =
        (!perMalam || reg.ikutMalam) && Array.isArray(reg.peserta)
          ? reg.peserta
          : [];
      const waktuDaftar = perMalam
        ? (reg.created_at ?? reg.tanggal_daftar)
        : reg.tanggal_daftar;
      const tanggal = new Date(waktuDaftar || NaN);
      const infak = reg.ikutMalam ? reg.alokasiInfak : 0;
      const shadaqah = reg.shadaqahMalam ? reg.alokasiShadaqah : 0;
      const tanggalDaftar = Number.isNaN(tanggal.getTime())
        ? "Tanggal tidak tersedia"
        : new Intl.DateTimeFormat("id-ID", {
            timeZone: "Asia/Jakarta",
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }).format(tanggal) + " WIB";
      return [
        String(index + 1),
        `${reg.kode_registrasi || "-"}\n${tanggalDaftar}`,
        `PJ: ${reg.nama_pj || "-"}\nHP PJ: ${reg.no_wa_pj || "-"}\nAlamat PJ: ${reg.alamat || "-"}\nWilayah: ${namaWilayahRekap(reg.wilayah_pendaftaran)}`,
        peserta
          .map(
            (p) =>
              `${p.nama} (${p.jk || "-"}, ${KATEGORI_PESERTA.includes(p.kategori) ? p.kategori : "kategori belum diketahui"})\n${p.id_tiket || "-"}`,
          )
          .join("\n\n") ||
          (perMalam && !reg.ikutMalam
            ? "Shadaqah saja; peserta tidak terdaftar pada malam ini."
            : "-"),
        Array.isArray(reg.malam_ke) ? reg.malam_ke.join("\n") : "-",
        peserta.map((p) => `${p.nama}: ${statusNasi(p)}`).join("\n\n") || "-",
        perMalam
          ? `${reg.metode_bayar || "-"}\nPendaftaran: ${infak === null ? "Perlu diperiksa" : formatRupiah(infak)}\nShadaqah: ${shadaqah === null ? "Perlu diperiksa" : formatRupiah(shadaqah)}\n${infak === null || shadaqah === null ? "Nominal perlu diperiksa" : `Total: ${formatRupiah(infak + shadaqah)}`}`
          : `${reg.metode_bayar || "-"}\nPembayaran: ${formatRupiah(reg.nominal_infak || 0)}\nShadaqah Sahur Untuk Sahabat Muslim: ${formatRupiah(reg.infak_tambahan || 0)}${nominalRekapValid(reg) ? "" : "\nNominal perlu diperiksa"}`,
      ];
    });

    pdf.autoTable({
      head: [
        [
          "No.",
          "Kode / Tanggal",
          "Penanggung Jawab / HP / Alamat",
          "Peserta / Kode Tiket",
          "Malam",
          "Status Nasi Sahur",
          "Pembayaran",
        ],
      ],
      body: baris,
      startY: awalTabel,
      margin: { top: 29, right: 12, bottom: 14, left: 12 },
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: 7,
        cellPadding: 2,
        overflow: "linebreak",
        valign: "top",
        textColor: [30, 41, 59],
        lineColor: [220, 226, 232],
      },
      headStyles: {
        fillColor: [6, 95, 70],
        textColor: [255, 255, 255],
        fontStyle: "bold",
      },
      alternateRowStyles: { fillColor: [242, 248, 246] },
      columnStyles: {
        0: { cellWidth: 8 },
        1: { cellWidth: 29 },
        2: { cellWidth: 38 },
        3: { cellWidth: 56 },
        4: { cellWidth: 25 },
        5: { cellWidth: 54 },
        6: { cellWidth: 63 },
      },
      rowPageBreak: "avoid",
      didParseCell: (data) => {
        if (data.section !== "body") return;
        if (
          data.column.index === 5 &&
          data.cell.raw.includes("perlu diverifikasi")
        ) {
          data.cell.styles.fillColor = [255, 247, 220];
        } else if (
          data.column.index === 5 &&
          data.cell.raw.includes("Sudah ambil")
        ) {
          data.cell.styles.fillColor = [224, 245, 232];
        } else if (
          data.column.index === 6 &&
          data.cell.raw.includes("Nominal perlu diperiksa")
        ) {
          data.cell.styles.fillColor = [255, 247, 220];
        } else if (data.column.index === 6) {
          data.cell.styles.fillColor = [235, 243, 255];
        }
      },
      didDrawPage: (data) => {
        const lebar = pdf.internal.pageSize.getWidth();
        const tinggi = pdf.internal.pageSize.getHeight();
        pdf.setFillColor(6, 78, 59);
        pdf.rect(0, 0, lebar, 24, "F");
        const tinggiLogo = 16;
        const lebarLogo = (tinggiLogo * logo.naturalWidth) / logo.naturalHeight;
        pdf.addImage(logo, "JPEG", 12, 4, lebarLogo, tinggiLogo, "logo-masjid");
        pdf.setTextColor(255, 255, 255);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(15);
        pdf.text(
          `REKAP PENDAFTARAN I'TIKAF${perMalam ? ` - ${malam.toUpperCase()}` : ""}`,
          12 + lebarLogo + 4,
          10,
        );
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(9);
        pdf.text("Masjid Al-Falah Grand Depok City", 12 + lebarLogo + 4, 17);
        pdf.text(`Dicetak: ${waktuCetak} WIB`, lebar - 12, 17, {
          align: "right",
        });
        if (data.pageNumber === 1) {
          kotakRingkasan.forEach((kotak, index) => {
            const x = 12 + index * (lebarKotak + jarakKotak);
            pdf.setFillColor(245, 250, 247);
            pdf.setDrawColor(205, 225, 215);
            pdf.roundedRect(
              x,
              atasKotak,
              lebarKotak,
              tinggiKotak,
              1.5,
              1.5,
              "FD",
            );
            pdf.setTextColor(6, 95, 70);
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(ukuranFontRingkasan);
            pdf.text(kotak.judul, x + 3, atasKotak + 5);
            pdf.setTextColor(30, 41, 59);
            pdf.setFont("helvetica", "normal");
            pdf.text(kotak.barisTerbungkus, x + 3, atasKotak + 10, {
              lineHeightFactor: tinggiBaris / (ukuranFontRingkasan * 0.352778),
            });
          });
          pdf.setTextColor(71, 85, 105);
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(ukuranFontRingkasan);
          pdf.text(barisCatatan, 12, atasCatatan, {
            lineHeightFactor: tinggiBaris / (ukuranFontRingkasan * 0.352778),
          });
        }
        pdf.setTextColor(100, 116, 139);
        pdf.setFontSize(8);
        pdf.text(
          "Nominal pembayaran dicatat sesuai isian jama'ah; perlu konfirmasi panitia.",
          12,
          tinggi - 7,
        );
        pdf.text(`Halaman ${data.pageNumber}`, lebar - 12, tinggi - 7, {
          align: "right",
        });
      },
    });
    const mulaiJadwal = Date.parse(`${tanggalMalam21Rekap}T00:00:00Z`);
    const tanggalPdf = perMalam
      ? statusJadwalRekap === "siap" && Number.isFinite(mulaiJadwal)
        ? `_${new Date(mulaiJadwal + (Number(malam.slice(6)) - 21) * 86400000).toISOString().slice(0, 10)}`
        : ""
      : `_${new Date().toISOString().slice(0, 10)}`;
    pdf.save(
      perMalam
        ? `Rekap_Itikaf_${malam.replace(" ", "_")}${tanggalPdf}.pdf`
        : `Rekap_Itikaf_Masjid_AlFalah${tanggalPdf}.pdf`,
    );
  } catch (error) {
    console.error("Gagal membuat rekap PDF:", error);
    alert("Gagal membuat rekap PDF: " + error.message);
  }
}

function downloadExcelRapi() {
  if (statusDataPendaftaran !== "siap") {
    return alert(
      "Data pendaftaran belum berhasil dimuat. Periksa koneksi dan muat ulang halaman.",
    );
  }
  if (dataPendaftaranRealtime.length === 0) {
    return alert("Belum ada data jama'ah untuk diunduh.");
  }

  const rows = [];
  let no = 1;

  dataPendaftaranRealtime.forEach((reg) => {
    const tglFormat = new Date(reg.tanggal_daftar).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    (reg.peserta || []).forEach((p) => {
      rows.push({
        No: no++,
        "Kode Registrasi": reg.kode_registrasi,
        "Kode Tiket Barcode": p.id_tiket,
        "Tanggal Daftar": tglFormat,
        "Nama Peserta I'tikaf": p.nama,
        "Jenis Kelamin": p.jk,
        "Kategori Peserta": KATEGORI_PESERTA.includes(p.kategori)
          ? p.kategori
          : "Belum diketahui",
        "Penanggung Jawab": reg.nama_pj,
        "No. WhatsApp": reg.no_wa_pj,
        "Alamat / Cluster": reg.alamat || "-",
        "Wilayah Rombongan": namaWilayahRekap(reg.wilayah_pendaftaran),
        "Malam I'tikaf": (reg.malam_ke || []).join(", "),
        "Metode Bayar": reg.metode_bayar,
        "Nominal Infak (Rp)": Number(reg.nominal_infak || 0),
        "Shadaqah Sahur Untuk Sahabat Muslim per Pendaftaran (Rp)": Number(
          reg.infak_tambahan || 0,
        ),
        "Status Nasi": statusNasi(p),
      });
    });
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);

  // Atur lebar kolom otomatis agar rapi dibuka di Excel Laptop maupun HP
  worksheet["!cols"] = [
    { wch: 5 }, // No
    { wch: 16 }, // Kode Reg
    { wch: 19 }, // Kode Tiket
    { wch: 18 }, // Tgl Daftar
    { wch: 26 }, // Nama Peserta
    { wch: 14 }, // JK
    { wch: 20 }, // Kategori
    { wch: 24 }, // PJ
    { wch: 16 }, // WA
    { wch: 28 }, // Alamat
    { wch: 24 }, // Wilayah
    { wch: 30 }, // Malam
    { wch: 15 }, // Metode
    { wch: 18 }, // Nominal
    { wch: 50 }, // Shadaqah per pendaftaran
    { wch: 40 }, // Status Nasi
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Jamaah Itikaf Al-Falah");

  const tglFile = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `Data_Itikaf_Masjid_AlFalah_GDC_${tglFile}.xlsx`);
}
