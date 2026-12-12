package parser

import (
	"testing"

	"github.com/maulana/perjadin-personal/internal/model"
)

func TestParseMonitaText_YogyakartaBiasa(t *testing.T) {
	input := `Nomor Surat Tugas 	3585/ST/SBPH/2026
Nomor Visum 	004
Tanggal Surat Tugas 	17/11/2026
Kode KRO 	6366.EBA.963.056.B
Komponen 	Layanan Data dan Informasi
Sub Komponen/ Nama Tim 	Melaksanakan Pengelolaan Sistem Data Informasi. Monitoring Implementasi Silvia
Kode 	524111
Akun Belanja 	Belanja Perjalanan Dinas Biasa
Nomor SPD 	004/SPD/PPK/6366.EBA.963.056.B.524111/2026
Nama Pelaksana 	Maulana
Golongan 	II/a
Jabatan 	Programmer IT Manage Service
Tanggal Pelaksanaan Mulai 	17/11/2026
Tanggal Pelaksanaan Akhir 	20/11/2026
Nomor SPB 	01394/PB/2026
Nomor SPP/SPM 	-
Uang Harian & Rapat 	Rp810.000,00 (Rp810.000,00)
Alokasi Uang Harian & Rapat 	1
Hotel/Penginapan 	New Saphir Yogyakarta
Nomor Kamar 	00
Biaya/Nominal Penginapan 	Rp845.000,00 (Rp2.535.000,00)
Jumlah Hari 	3
Uang Representasi & Pengeluaran Lain 	Rp0,00
Pengeluaran Riil (Taksi/tanpa bukti) 	Rp1.016.000,00
Biaya Sewa Kendaraan 	Rp0,00
Biaya Transportasi Keberangkatan 	Rp1.957.436,00
Biaya Transportasi Kepulangan 	Rp1.953.708,00
Maskapai Keberangkatan 	Fly Jaya
Kode Booking Keberangkatan 	-
Nomor Tiket Keberangkatan 	-
Kota Asal 	Jakarta
Kota Tujuan 	Yogyakarta
Tanggal Keberangkatan 	17/11/2026
Maskapai Kepulangan 	Citilink
Kode Booking Kepulangan 	-
Nomor Tiket Kepulangan 	-
Kota Asal 	Yogyakarta
Kota Tujuan 	Jakarta
Tanggal Kepulangan 	20/11/2026
Total Biaya Perjalanan Dinas (Rekap Riil Total) Pakai Rumus 	Rp8.272.144,00`

	knownLocs := []string{"Yogyakarta, DI Yogyakarta", "Bandung, Jawa Barat", "DKI Jakarta"}
	res := ParseMonitaText(input, knownLocs)

	if res.NomorST != "3585/ST/SBPH/2026" {
		t.Errorf("expected nomor_st 3585/ST/SBPH/2026, got %q", res.NomorST)
	}
	if res.NomorSPD != "004/SPD/PPK/6366.EBA.963.056.B.524111/2026" {
		t.Errorf("expected nomor_spd, got %q", res.NomorSPD)
	}
	if res.NomorSPB != "01394/PB/2026" {
		t.Errorf("expected nomor_spb 01394/PB/2026, got %q", res.NomorSPB)
	}
	if res.KodeAkun != "524111" {
		t.Errorf("expected kode_akun 524111, got %q", res.KodeAkun)
	}
	if res.JenisDinas != model.JenisDinasBiasa {
		t.Errorf("expected jenis_dinas biasa, got %q", res.JenisDinas)
	}
	if res.Tujuan != "Yogyakarta, DI Yogyakarta" {
		t.Errorf("expected tujuan Yogyakarta, DI Yogyakarta, got %q", res.Tujuan)
	}
	if res.LokasiAcara != "New Saphir Yogyakarta" {
		t.Errorf("expected lokasi_acara New Saphir Yogyakarta, got %q", res.LokasiAcara)
	}
	if res.TanggalMulai != "2026-11-17" || res.TanggalSelesai != "2026-11-20" {
		t.Errorf("expected 2026-11-17..2026-11-20, got %s..%s", res.TanggalMulai, res.TanggalSelesai)
	}
	if res.TotalSPB != 8272144 {
		t.Errorf("expected total_spb 8272144, got %d", res.TotalSPB)
	}
	if res.EstimasiMasukRekening != 1826000 {
		t.Errorf("expected estimasi_masuk_rekening 1826000, got %d", res.EstimasiMasukRekening)
	}
	if len(res.Components) != 5 {
		t.Fatalf("expected 5 non-zero components, got %d", len(res.Components))
	}

	byType := map[string]model.TripComponent{}
	for _, c := range res.Components {
		byType[c.ComponentType] = c
	}
	if c := byType[model.ComponentHotel]; c.TotalAmount != 2535000 || c.UnitAmount != 845000 || c.Qty != 3 || c.PayoutTarget != model.PayoutKoperasi {
		t.Errorf("unexpected hotel component: %+v", c)
	}
	if c := byType[model.ComponentTransportBerangkat]; c.TotalAmount != 1957436 || c.PayoutTarget != model.PayoutKoperasi {
		t.Errorf("unexpected transport_berangkat: %+v", c)
	}
	if c := byType[model.ComponentTransportPulang]; c.TotalAmount != 1953708 || c.PayoutTarget != model.PayoutKoperasi {
		t.Errorf("unexpected transport_pulang: %+v", c)
	}
}

func TestParseMonitaText_BekasiFullboard(t *testing.T) {
	input := `Nomor Surat Tugas 	3687/ST/SBPH/2026
Nomor Visum 	013
Tanggal Surat Tugas 	22/11/2026
Kode KRO 	6366.EBA.963.056.F
Komponen 	Layanan Data dan Informasi
Sub Komponen/ Nama Tim 	Melaksanakan Pengelolaan Sistem Data Informasi. Pemantauan dan Evaluasi Penerapan SPBE di Lingkungan BPH Migas
Kode 	524119
Akun Belanja 	Belanja Perjalanan Dinas Paket Meeting Luar Kota
Nomor SPD 	013/SPD/PPK/6366.EBA.963.056.F.524119/2026
Nama Pelaksana 	Maulana
Golongan 	II/a
Jabatan 	Programmer IT Manage Service
Tanggal Pelaksanaan Mulai 	23/11/2026
Tanggal Pelaksanaan Akhir 	25/11/2026
Nomor SPB 	-
Nomor SPP/SPM 	03620T/2026
Uang Harian & Rapat 	Rp690.000,00 (Rp690.000,00)
Alokasi Uang Harian & Rapat 	1
Hotel/Penginapan 	-
Nomor Kamar 	-
Biaya/Nominal Penginapan 	Rp0,00 (Rp0,00)
Jumlah Hari 	-
Uang Representasi & Pengeluaran Lain 	Rp0,00
Pengeluaran Riil (Taksi/tanpa bukti) 	Rp512.000,00
Biaya Sewa Kendaraan 	Rp0,00
Biaya Transportasi Keberangkatan 	Rp0,00
Biaya Transportasi Kepulangan 	Rp0,00
Total Biaya Perjalanan Dinas (Rekap Riil Total) Pakai Rumus 	Rp1.202.000,00`

	res := ParseMonitaText(input, nil)

	if res.NomorST != "3687/ST/SBPH/2026" {
		t.Errorf("expected nomor_st 3687/ST/SBPH/2026, got %q", res.NomorST)
	}
	if res.NomorSPB != "03620T/2026" {
		t.Errorf("expected nomor_spb fallback to SPP/SPM 03620T/2026, got %q", res.NomorSPB)
	}
	if res.JenisDinas != model.JenisDinasFullboard {
		t.Errorf("expected jenis_dinas fullboard, got %q", res.JenisDinas)
	}
	if res.TotalSPB != 1202000 {
		t.Errorf("expected total_spb 1202000, got %d", res.TotalSPB)
	}
	if res.EstimasiMasukRekening != 1202000 {
		t.Errorf("expected estimasi_masuk_rekening 1202000, got %d", res.EstimasiMasukRekening)
	}
	if len(res.Components) != 2 {
		t.Fatalf("expected 2 non-zero components, got %d", len(res.Components))
	}
}
