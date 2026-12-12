package parser

import (
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/maulana/perjadin-personal/internal/model"
)

type MonitaParseResult struct {
	Nama                  string                `json:"nama"`
	Tujuan                string                `json:"tujuan"`
	LokasiAcara           string                `json:"lokasi_acara"`
	TanggalMulai          string                `json:"tanggal_mulai"`
	TanggalSelesai        string                `json:"tanggal_selesai"`
	JenisDinas            string                `json:"jenis_dinas"`
	NomorST               string                `json:"nomor_st"`
	NomorSPD              string                `json:"nomor_spd"`
	NomorSPB              string                `json:"nomor_spb"`
	KodeAkun              string                `json:"kode_akun"`
	Components            []model.TripComponent `json:"components"`
	TotalSPB              int64                 `json:"total_spb"`
	EstimasiMasukRekening int64                 `json:"estimasi_masuk_rekening"`
}

var (
	reMultiSpace = regexp.MustCompile(`\s{2,}`)
	reRpToken    = regexp.MustCompile(`Rp\s*([0-9][0-9.]*)(?:,([0-9]{1,2}))?`)
)

// parseRpPair extracts (unitAmount, totalAmount) from strings like
// "Rp845.000,00 (Rp2.535.000,00)" or "Rp1.016.000,00".
func parseRpPair(val string) (int64, int64) {
	val = strings.TrimSpace(val)
	if val == "" || val == "-" {
		return 0, 0
	}

	// Check parenthesized total first
	var unitStr, totalStr string
	if openIdx := strings.Index(val, "("); openIdx != -1 {
		unitStr = strings.TrimSpace(val[:openIdx])
		if closeIdx := strings.Index(val[openIdx+1:], ")"); closeIdx != -1 {
			totalStr = strings.TrimSpace(val[openIdx+1 : openIdx+1+closeIdx])
		}
	} else {
		unitStr = val
	}

	unit := parseSingleRp(unitStr)
	if totalStr != "" {
		total := parseSingleRp(totalStr)
		if unit == 0 {
			unit = total
		}
		return unit, total
	}
	return unit, unit
}

func parseSingleRp(s string) int64 {
	m := reRpToken.FindStringSubmatch(s)
	if len(m) < 2 {
		return 0
	}
	digits := strings.ReplaceAll(m[1], ".", "")
	n, err := strconv.ParseInt(digits, 10, 64)
	if err != nil {
		return 0
	}
	return n
}

func parseDDMMYYYY(s string) string {
	s = strings.TrimSpace(s)
	if s == "" || s == "-" {
		return ""
	}
	t, err := time.Parse("02/01/2006", s)
	if err != nil {
		return ""
	}
	return t.Format("2006-01-02")
}

func isValidVal(s string) bool {
	s = strings.TrimSpace(s)
	return s != "" && s != "-"
}

// ParseMonitaText parses copy-pasted key-value table text from the office Monita system.
func ParseMonitaText(text string, knownLocations []string) MonitaParseResult {
	res := MonitaParseResult{
		JenisDinas: model.JenisDinasBiasa,
		Components: []model.TripComponent{},
	}

	kv := make(map[string]string)
	var kotaTujuanList []string

	for _, rawLine := range strings.Split(text, "\n") {
		line := strings.TrimSpace(rawLine)
		if line == "" {
			continue
		}

		var key, val string
		if idx := strings.Index(line, "\t"); idx != -1 {
			key = strings.TrimSpace(line[:idx])
			val = strings.TrimSpace(line[idx+1:])
		} else {
			parts := reMultiSpace.Split(line, 2)
			if len(parts) == 2 {
				key = strings.TrimSpace(parts[0])
				val = strings.TrimSpace(parts[1])
			} else {
				continue
			}
		}

		kLower := strings.ToLower(key)
		if kLower == "kota tujuan" {
			kotaTujuanList = append(kotaTujuanList, val)
		}
		if _, exists := kv[kLower]; !exists {
			kv[kLower] = val
		}
	}

	get := func(keys ...string) string {
		for _, k := range keys {
			if v, ok := kv[strings.ToLower(k)]; ok && isValidVal(v) {
				return v
			}
		}
		return ""
	}

	res.NomorST = get("Nomor Surat Tugas")
	res.NomorSPD = get("Nomor SPD")
	if spb := get("Nomor SPB"); spb != "" {
		res.NomorSPB = spb
	} else if spm := get("Nomor SPP/SPM"); spm != "" {
		res.NomorSPB = spm
	}

	res.KodeAkun = get("Kode")
	akunBelanja := strings.ToLower(get("Akun Belanja"))
	switch {
	case res.KodeAkun == "524119" || res.KodeAkun == "524114" || strings.Contains(akunBelanja, "paket meeting") || strings.Contains(akunBelanja, "fullboard"):
		res.JenisDinas = model.JenisDinasFullboard
	case res.KodeAkun == "524113" || strings.Contains(akunBelanja, "dalam kota"):
		res.JenisDinas = model.JenisDinasDalamKota
	default:
		res.JenisDinas = model.JenisDinasBiasa
	}

	if sub := get("Sub Komponen/ Nama Tim", "Sub Komponen / Nama Tim"); sub != "" {
		res.Nama = sub
	} else if komp := get("Komponen"); komp != "" {
		res.Nama = komp
	}

	res.TanggalMulai = parseDDMMYYYY(get("Tanggal Pelaksanaan Mulai"))
	res.TanggalSelesai = parseDDMMYYYY(get("Tanggal Pelaksanaan Akhir"))

	if hotel := get("Hotel/Penginapan", "Hotel / Penginapan"); hotel != "" {
		res.LokasiAcara = hotel
	}

	// Kota Tujuan appears twice (keberangkatan & kepulangan); pick the first non-Jakarta or first valid city
	var rawTujuan string
	for _, kt := range kotaTujuanList {
		if !isValidVal(kt) {
			continue
		}
		if rawTujuan == "" {
			rawTujuan = kt
		} else if strings.EqualFold(rawTujuan, "Jakarta") && !strings.EqualFold(kt, "Jakarta") {
			rawTujuan = kt
		}
	}
	if rawTujuan != "" {
		res.Tujuan = matchKnownLocation(rawTujuan, knownLocations)
	}

	sortOrder := 0
	addComponent := func(compType, label string, qty int, unit, total int64, payout string) {
		if total <= 0 {
			return
		}
		if qty <= 0 {
			qty = 1
		}
		if unit <= 0 {
			unit = total
		}
		res.Components = append(res.Components, model.TripComponent{
			ComponentType: compType,
			Label:         label,
			Qty:           qty,
			UnitAmount:    unit,
			TotalAmount:   total,
			PayoutTarget:  payout,
			Source:        model.SourceMonita,
			SortOrder:     sortOrder,
		})
		sortOrder++
		res.TotalSPB += total
		if payout == model.PayoutRekeningSaya {
			res.EstimasiMasukRekening += total
		}
	}

	// 1. Uang Harian & Rapat
	if v := get("Uang Harian & Rapat"); v != "" {
		unit, total := parseRpPair(v)
		qty := 1
		if unit > 0 && total >= unit && total%unit == 0 {
			qty = int(total / unit)
		}
		addComponent(model.ComponentUangHarian, "Uang Harian & Rapat", qty, unit, total, model.PayoutRekeningSaya)
	}

	// 2. Pengeluaran Riil (Taksi/tanpa bukti)
	if v := get("Pengeluaran Riil (Taksi/tanpa bukti)", "Pengeluaran Riil"); v != "" {
		unit, total := parseRpPair(v)
		addComponent(model.ComponentTaksiRiil, "Pengeluaran Riil (Taksi)", 1, unit, total, model.PayoutRekeningSaya)
	}

	// 3. Hotel/Penginapan
	if v := get("Biaya/Nominal Penginapan", "Biaya Penginapan"); v != "" {
		unit, total := parseRpPair(v)
		qty := 1
		if jmlHari := get("Jumlah Hari"); jmlHari != "" {
			if n, err := strconv.Atoi(jmlHari); err == nil && n > 0 {
				qty = n
			}
		}
		label := "Hotel / Penginapan"
		if res.LokasiAcara != "" {
			label = "Hotel: " + res.LokasiAcara
		}
		addComponent(model.ComponentHotel, label, qty, unit, total, model.PayoutKoperasi)
	}

	// 4. Transportasi Keberangkatan
	if v := get("Biaya Transportasi Keberangkatan"); v != "" {
		unit, total := parseRpPair(v)
		label := "Transportasi Berangkat"
		if maskapai := get("Maskapai Keberangkatan"); maskapai != "" {
			label += " (" + maskapai + ")"
		}
		addComponent(model.ComponentTransportBerangkat, label, 1, unit, total, model.PayoutKoperasi)
	}

	// 5. Transportasi Kepulangan
	if v := get("Biaya Transportasi Kepulangan"); v != "" {
		unit, total := parseRpPair(v)
		label := "Transportasi Pulang"
		if maskapai := get("Maskapai Kepulangan"); maskapai != "" {
			label += " (" + maskapai + ")"
		}
		addComponent(model.ComponentTransportPulang, label, 1, unit, total, model.PayoutKoperasi)
	}

	// 6. Uang Representasi & Pengeluaran Lain
	if v := get("Uang Representasi & Pengeluaran Lain"); v != "" {
		unit, total := parseRpPair(v)
		addComponent(model.ComponentLainnya, "Uang Representasi & Lainnya", 1, unit, total, model.PayoutRekeningSaya)
	}

	// 7. Biaya Sewa Kendaraan
	if v := get("Biaya Sewa Kendaraan"); v != "" {
		unit, total := parseRpPair(v)
		addComponent(model.ComponentLainnya, "Sewa Kendaraan", 1, unit, total, model.PayoutRekeningSaya)
	}

	return res
}
