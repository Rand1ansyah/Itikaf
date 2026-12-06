// =========================================================
// KONFIGURASI SUPABASE & KONSTANTA MASJID AL-FALAH GDC
// =========================================================
const SUPABASE_URL = "https://hthqbbdghgntvlypmslh.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh0aHFiYmRnaGdudHZseXBtc2xoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwMTg0NzksImV4cCI6MjExMTU5NDQ3OX0.oF9LXnGh2wNKtG795GSKoKyDCQtzalembr2_BAWvUNQ";
const WA_ADMIN_ALFALAH = "628567994100"; // 08567994100
const PIN_ADMIN = "1447";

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

// State Aplikasi
let daftarAnggota = [];
let dataPendaftaranRealtime = [];
let batasWaktuAktif = null;
let terakhirRegistrasi = null;
let jumlahNotifBaru = 0;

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
  initJamRealtime();
  initKataPenyemangat();
  setTanggalPengisianOtomatis();
  muatPengaturanBatasWaktu();
  muatDataPendaftaran();
  subscribeRealtimeSupabase();

  // Sinkronkan nama PJ ke list peserta jika dicentang
  document.getElementById("namaPj").addEventListener("input", syncPjKePeserta);
  document.getElementById("jkPj").addEventListener("change", syncPjKePeserta);
  syncPjKePeserta();
});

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
  };
  updateClock();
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
    return;
  }

  const { data, error } = await db
    .from("pengaturan_itikaf")
    .select("*")
    .eq("id", 1)
    .single();

  if (error) {
    console.error("Gagal memuat pengaturan batas waktu:", error);
    document.getElementById("displayBatasWaktu").textContent =
      "Gagal memuat jadwal";
    return;
  }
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
    document.getElementById("displayBatasWaktu").textContent =
      "Belum dibatasi";
    document.getElementById("countdownPendaftaran").textContent =
      "Tanpa batas waktu";
    document.getElementById("formItikaf").classList.remove("hidden");
    document.getElementById("formClosedNotice").classList.add("hidden");
  }
}

function tampilkanInfoBatasWaktu() {
  if (!batasWaktuAktif) {
    document.getElementById("displayBatasWaktu").textContent =
      "Belum dibatasi";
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
  if (!confirm("Tutup pendaftaran langsung dari sekarang?"))
    return;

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

  daftarAnggota = daftarAnggota.filter((item) => !item.isPj);
  if (ikut && namaPj) {
    daftarAnggota.unshift({
      nama: namaPj,
      jk: jkPj,
      isPj: true,
    });
  }
  renderDaftarAnggota();
}

function tambahAnggotaRombongan() {
  const inputNama = document.getElementById("inputNamaAnggota");
  const inputJk = document.getElementById("inputJkAnggota");
  const nama = inputNama.value.trim();
  if (!nama) return alert("Masukkan nama peserta terlebih dahulu.");

  daftarAnggota.push({
    nama,
    jk: inputJk.value,
    isPj: false,
  });
  inputNama.value = "";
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
          <span style="color:var(--text-muted); font-size:0.82rem;"> (${p.jk}) ${p.isPj ? "• PJ" : ""}</span>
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

  const metodeBayar = document.getElementById("metodeBayar").value;
  const fileInput = document.getElementById("fileBuktiBayar");
  if (metodeBayar !== "Tunai" && fileInput.files.length === 0) {
    return alert(
      "Mohon upload bukti pembayaran QRIS / Transfer terlebih dahulu.",
    );
  }

  const btnSubmit = document.getElementById("btnSubmitDaftar");
  btnSubmit.disabled = true;
  btnSubmit.textContent = "Menyimpan pendaftaran...";

  try {
    let buktiUrl = "";
    if (fileInput.files.length > 0) {
      const file = fileInput.files[0];
      const fileName = `bukti_${Date.now()}_${file.name.replace(/\s+/g, "_")}`;
      const { error: uploadErr } = await db.storage
        .from("bukti_itikaf")
        .upload(fileName, file);
      if (uploadErr) throw uploadErr;

      const { data: pubData } = db.storage
        .from("bukti_itikaf")
        .getPublicUrl(fileName);
      buktiUrl = pubData.publicUrl;
    }

    const kodeReg = "ALF-" + Math.floor(100000 + Math.random() * 900000);
    const namaPj = document.getElementById("namaPj").value.trim();
    const noWaPj = document.getElementById("noWaPj").value.trim();
    const jkPj = document.getElementById("jkPj").value;
    const alamat = document.getElementById("alamatJamaah").value.trim();
    const nominal = Number(document.getElementById("nominalInfak").value) || 0;

    // Generate Kode Tiket & Barcode unik untuk setiap nama peserta
    const pesertaDenganTiket = daftarAnggota.map((p, i) => ({
      id_tiket: `${kodeReg}-P${i + 1}`,
      nama: p.nama,
      jk: p.jk,
      sudah_ambil_nasi: false,
    }));

    const payload = {
      kode_registrasi: kodeReg,
      tanggal_daftar: new Date().toISOString(),
      nama_pj: namaPj,
      no_wa_pj: noWaPj,
      alamat,
      malam_ke: malamDipilih,
      peserta: pesertaDenganTiket,
      metode_bayar: metodeBayar,
      nominal_infak: nominal,
      bukti_bayar_url: buktiUrl,
    };

    const { error: insertErr } = await db
      .from("pendaftaran_itikaf")
      .insert([payload]);
    if (insertErr) throw insertErr;

    // Simpan ke master_jamaah agar tahun depan otomatis terisi
    await db.from("master_jamaah").upsert({
      nik_atau_hp: noWaPj,
      nama_lengkap: namaPj,
      no_wa: noWaPj,
      jenis_kelamin: jkPj,
      alamat,
    });

    terakhirRegistrasi = payload;
    tampilkanKartuBarcode(payload);
  } catch (err) {
    alert("Terjadi kesalahan: " + err.message);
  } finally {
    btnSubmit.disabled = false;
    btnSubmit.textContent = "✨ Daftar I'tikaf & Buat Barcode Tiket Nasi";
  }
});

// =========================================================
// RENDER BARCODE INDIVIDUAL, PRINT BLUETOOTH & WA ADMIN
// =========================================================
function tampilkanKartuBarcode(data) {
  const section = document.getElementById("hasilTiketSection");
  const grid = document.getElementById("areaKartuBarcode");
  const printArea = document.getElementById("printArea");
  section.classList.remove("hidden");

  grid.innerHTML = "";
  printArea.innerHTML = "";

  data.peserta.forEach((p, idx) => {
    // Card di layar HP/Laptop
    const card = document.createElement("div");
    card.className = "barcode-card";
    card.innerHTML = `
      <small style="color:#059669; font-weight:700;">MASJID AL-FALAH GDC</small>
      <h4>${p.nama}</h4>
      <span style="font-size:0.78rem; color:#475569;">${p.jk} • PJ: ${data.nama_pj}</span>
      <div id="qr-${idx}" class="qr-box"></div>
      <div class="ticket-code">${p.id_tiket}</div>
      <p style="font-size:0.74rem; margin-top:6px; color:#334155;">
        Malam: ${data.malam_ke.join(", ")}
      </p>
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
      <strong>MASJID AL-FALAH GDC</strong><br/>
      TIKET KONSUMSI I'TIKAF<br/>
      ------------------------<br/>
      Nama: <strong>${p.nama}</strong> (${p.jk === "Laki-laki" ? "L" : "P"})<br/>
      PJ: ${data.nama_pj}<br/>
      Kode: ${p.id_tiket}<br/>
      Malam: ${data.malam_ke.join(", ")}<br/>
      <div id="qr-print-${idx}" style="display:flex; justify-content:center; margin:6px 0;"></div>
      Tunjukkan saat ambil nasi sahur
    `;
    printArea.appendChild(struk);

    new QRCode(document.getElementById(`qr-print-${idx}`), {
      text: p.id_tiket,
      width: 110,
      height: 110,
    });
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
    `• Pembayaran: ${data.metode_bayar} (Rp ${data.nominal_infak.toLocaleString("id-ID")})%0A` +
    `• Peserta:%0A${daftarNamaTeks}%0A%0A` +
    `Mohon konfirmasinya. Jazakumullahu khairan.`;

  document.getElementById("btnWaAdminAlFalah").href =
    `https://wa.me/${WA_ADMIN_ALFALAH}?text=${pesanWa}`;

  section.scrollIntoView({ behavior: "smooth" });
}

function printThermalBluetooth() {
  window.print();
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

async function muatDataPendaftaran() {
  if (!db) return;

  const { data, error } = await db
    .from("pendaftaran_itikaf")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Gagal memuat pendaftaran:", error);
    const tbody = document.getElementById("tbodyJamaah");
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#fca5a5;">Gagal memuat data: ${pesanErrorSupabase(error)}</td></tr>`;
    return;
  }

  dataPendaftaranRealtime = data || [];
  renderTabelAdmin();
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
      { event: "UPDATE", schema: "public", table: "pengaturan_itikaf" },
      (payload) => {
        if (payload.new) {
          batasWaktuAktif = payload.new.batas_waktu
            ? new Date(payload.new.batas_waktu)
            : null;
          document.getElementById("setBatasWaktu").value =
            batasWaktuAktif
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

function renderTabelAdmin() {
  const tbody = document.getElementById("tbodyJamaah");
  const keyword = (
    document.getElementById("searchJamaah")?.value || ""
  ).toLowerCase();

  let totalPeserta = 0;
  dataPendaftaranRealtime.forEach((r) => {
    totalPeserta += Array.isArray(r.peserta) ? r.peserta.length : 0;
  });

  document.getElementById("statTotalRombongan").textContent =
    dataPendaftaranRealtime.length;
  document.getElementById("statTotalPeserta").textContent = totalPeserta;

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
      '<tr><td colspan="6" style="text-align:center;">Belum ada data jama\'ah.</td></tr>';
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

      const listPesertaHtml = (row.peserta || [])
        .map(
          (p) => `
          <div style="margin-bottom:4px;">
            • <strong>${p.nama}</strong> (${p.jk === "Laki-laki" ? "L" : "P"})
            <span style="font-family:monospace; color:var(--gold); font-size:0.78rem;">[${p.id_tiket}]</span>
            ${p.sudah_ambil_nasi ? '<span style="color:#10b981;">✔ Nasi</span>' : ""}
          </div>
        `,
        )
        .join("");

      const waTujuan = row.no_wa_pj.replace(/^0/, "62");
      const teksKonfirmasiAdmin = encodeURIComponent(
        `Assalamu'alaikum Bapak/Ibu *${row.nama_pj}*,\n` +
          `Pendaftaran I'tikaf Anda di *Masjid Al-Falah Grand Depok City* (Kode: *${row.kode_registrasi}*) telah kami terima & terverifikasi.\n` +
          `Simpan barcode tiket untuk pengambilan konsumsi sahur. Barakallahu fiikum.`,
      );

      const buktiHtml = row.bukti_bayar_url
        ? `<br/><a href="${row.bukti_bayar_url}" target="_blank" download style="color:var(--gold); text-decoration:underline;">📥 Lihat / Download Bukti</a>`
        : '<br/><small style="color:var(--text-muted);">Tanpa lampiran</small>';

      return `
        <tr>
          <td><strong>${row.kode_registrasi}</strong><br/><small>${tgl}</small></td>
          <td><strong>${row.nama_pj}</strong><br/><small>${row.no_wa_pj}</small><br/><small>${row.alamat || "-"}</small></td>
          <td>${listPesertaHtml}</td>
          <td>${(row.malam_ke || []).join(", ")}</td>
          <td>
            <strong>${row.metode_bayar}</strong><br/>
            Rp ${Number(row.nominal_infak || 0).toLocaleString("id-ID")}
            ${buktiHtml}
          </td>
          <td>
            <div style="display:flex; flex-direction:column; gap:6px;">
              <a href="https://wa.me/${waTujuan}?text=${teksKonfirmasiAdmin}" target="_blank" class="btn-wa" style="padding:6px 10px; font-size:0.78rem; justify-content:center;">
                💬 Konfirmasi WA
              </a>
              <button type="button" class="btn-danger-sm" onclick="hapusDataJamaah('${row.id}', '${row.nama_pj}')">
                🗑️ Hapus (Batal Hadir)
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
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
  const malamStr = document.getElementById("admMalam").value;
  const metode = document.getElementById("admMetode").value;
  const nominal = Number(document.getElementById("admNominal").value) || 0;

  if (!noWa || !nama) return alert("Nomor WA dan Nama wajib diisi.");

  const kodeReg = "ALF-" + Math.floor(100000 + Math.random() * 900000);
  const malamArr = malamStr
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  await db.from("master_jamaah").upsert({
    nik_atau_hp: noWa,
    nama_lengkap: nama,
    no_wa: noWa,
    jenis_kelamin: jk,
    alamat,
  });

  const { error } = await db.from("pendaftaran_itikaf").insert([
    {
      kode_registrasi: kodeReg,
      nama_pj: nama,
      no_wa_pj: noWa,
      alamat,
      malam_ke: malamArr,
      peserta: [
        { id_tiket: `${kodeReg}-P1`, nama, jk, sudah_ambil_nasi: false },
      ],
      metode_bayar: metode,
      nominal_infak: nominal,
    },
  ]);

  if (error) {
    alert("Gagal menyimpan: " + error.message);
  } else {
    alert("Data berhasil disimpan ke daftar hadir & master tahun berikutnya!");
    document.getElementById("admNama").value = "";
    muatDataPendaftaran();
  }
}

// Verifikasi Scan Barcode Pengambilan Nasi
async function verifikasiTiketNasi() {
  const kode = document
    .getElementById("inputScanKode")
    .value.trim()
    .toUpperCase();
  const box = document.getElementById("hasilScanNasi");
  if (!kode) return;

  let ketemu = null;
  for (const reg of dataPendaftaranRealtime) {
    const idx = (reg.peserta || []).findIndex(
      (p) => p.id_tiket.toUpperCase() === kode,
    );
    if (idx !== -1) {
      ketemu = { reg, idx, peserta: reg.peserta[idx] };
      break;
    }
  }

  box.classList.remove("hidden");
  if (!ketemu) {
    box.innerHTML = `<span style="color:#fca5a5;">❌ Kode tiket <strong>${kode}</strong> tidak ditemukan!</span>`;
    return;
  }

  const pesertaBaru = [...ketemu.reg.peserta];
  pesertaBaru[ketemu.idx].sudah_ambil_nasi = true;

  await db
    .from("pendaftaran_itikaf")
    .update({ peserta: pesertaBaru })
    .eq("id", ketemu.reg.id);

  box.innerHTML = `✅ <strong>VALID!</strong> Tiket a.n. <strong>${ketemu.peserta.nama}</strong> (${ketemu.peserta.jk}) — Status pengambilan nasi ditandai SUDAH DIAMBIL.`;
  document.getElementById("inputScanKode").value = "";
  muatDataPendaftaran();
}

// =========================================================
// EXPORT EXCEL RAPI UNTUK LAPTOP & HP (.XLSX)
// =========================================================
function downloadExcelRapi() {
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
        "Penanggung Jawab": reg.nama_pj,
        "No. WhatsApp": reg.no_wa_pj,
        "Alamat / Cluster": reg.alamat || "-",
        "Malam I'tikaf": (reg.malam_ke || []).join(", "),
        "Metode Bayar": reg.metode_bayar,
        "Nominal Infak (Rp)": Number(reg.nominal_infak || 0),
        "Status Nasi": p.sudah_ambil_nasi ? "Sudah Ambil" : "Belum",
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
    { wch: 24 }, // PJ
    { wch: 16 }, // WA
    { wch: 28 }, // Alamat
    { wch: 30 }, // Malam
    { wch: 15 }, // Metode
    { wch: 18 }, // Nominal
    { wch: 14 }, // Status Nasi
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Jamaah Itikaf Al-Falah");

  const tglFile = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `Data_Itikaf_Masjid_AlFalah_GDC_${tglFile}.xlsx`);
}
