package model

import "time"

type User struct {
	ID        string    `json:"id"`
	GoogleID  string    `json:"google_id"`
	Email     string    `json:"email"`
	Name      string    `json:"name"`
	AvatarURL string    `json:"avatar_url"`
	Role      string    `json:"role"`
	CreatedAt time.Time `json:"created_at"`
}

type Category struct {
	ID        string    `json:"id"`
	Nama      string    `json:"nama"`
	CreatedAt time.Time `json:"created_at"`
}

const (
	BillingPersonal = "personal"
	BillingTalangan = "talangan"
	BillingKoperasi = "koperasi"
)

var ValidBillingTypes = map[string]bool{
	BillingPersonal: true,
	BillingTalangan: true,
	BillingKoperasi: true,
}

type PaymentMethod struct {
	ID          string    `json:"id"`
	Nama        string    `json:"nama"`
	BillingType string    `json:"billing_type"`
	CreatedAt   time.Time `json:"created_at"`
}

// Trip status flow: berlangsung → selesai → diajukan → lunas
// Matches Laravel perjadin_pribadi: ongoing → completed → claimed → paid
const (
	StatusBerlangsung = "berlangsung"
	StatusSelesai     = "selesai"
	StatusDiajukan    = "diajukan"
	StatusLunas       = "lunas"
)

var ValidStatuses = map[string]bool{
	StatusBerlangsung: true,
	StatusSelesai:     true,
	StatusDiajukan:    true,
	StatusLunas:       true,
}

const (
	JenisDinasBiasa     = "biasa"
	JenisDinasFullboard = "fullboard"
	JenisDinasDalamKota = "dalam_kota"
)

var ValidJenisDinas = map[string]bool{
	JenisDinasBiasa:     true,
	JenisDinasFullboard: true,
	JenisDinasDalamKota: true,
}

const (
	ComponentUangHarian         = "uang_harian"
	ComponentUangRapat          = "uang_rapat"
	ComponentTaksiRiil          = "taksi_riil"
	ComponentHotel              = "hotel"
	ComponentTransportBerangkat = "transport_berangkat"
	ComponentTransportPulang    = "transport_pulang"
	ComponentLainnya            = "lainnya"
)

var ValidComponentTypes = map[string]bool{
	ComponentUangHarian:         true,
	ComponentUangRapat:          true,
	ComponentTaksiRiil:          true,
	ComponentHotel:              true,
	ComponentTransportBerangkat: true,
	ComponentTransportPulang:    true,
	ComponentLainnya:            true,
}

const (
	PayoutRekeningSaya = "rekening_saya"
	PayoutKoperasi     = "koperasi"
)

var ValidPayoutTargets = map[string]bool{
	PayoutRekeningSaya: true,
	PayoutKoperasi:     true,
}

const (
	SourceAutoHistory = "auto_history"
	SourceAutoSBM     = "auto_sbm"
	SourceMonita      = "monita"
	SourceManual      = "manual"
)

var ValidComponentSources = map[string]bool{
	SourceAutoHistory: true,
	SourceAutoSBM:     true,
	SourceMonita:      true,
	SourceManual:      true,
}

type Trip struct {
	ID              string     `json:"id"`
	WorkspaceID     string     `json:"workspace_id"`
	UserID          string     `json:"user_id"`
	Nama            string     `json:"nama"`
	Tujuan          string     `json:"tujuan"`
	LokasiAcara     string     `json:"lokasi_acara"`
	TanggalMulai    time.Time  `json:"tanggal_mulai"`
	TanggalSelesai  time.Time  `json:"tanggal_selesai"`
	Status            string     `json:"status"`
	JenisDinas        string     `json:"jenis_dinas"`
	NomorST           string     `json:"nomor_st"`
	NomorSPD          string     `json:"nomor_spd"`
	NomorSPB          string     `json:"nomor_spb"`
	KodeAkun          string     `json:"kode_akun"`
	UangDinas         *int64     `json:"uang_dinas"`
	NominalMonita   *int64     `json:"nominal_monita"`
	EstimasiTransport *int64   `json:"estimasi_transport,omitempty"`
	DokumenURL      *string    `json:"dokumen_url,omitempty"`
	DokumenNama     *string    `json:"dokumen_nama,omitempty"`
	TanggalDibayar  *time.Time `json:"tanggal_dibayar"`
	Catatan         string     `json:"catatan"`
	LinkMonita      string     `json:"link_monita"`
	SettlementNote  string     `json:"settlement_note"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

type Workspace struct {
	ID          string    `json:"id"`
	Nama        string    `json:"nama"`
	OwnerID     string    `json:"owner_id"`
	JoinCode    string    `json:"join_code,omitempty"`
	Role        string    `json:"role,omitempty"`
	MemberCount int       `json:"member_count,omitempty"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type WorkspaceMember struct {
	ID          string    `json:"id"`
	WorkspaceID string    `json:"workspace_id"`
	UserID      string    `json:"user_id"`
	Name        string    `json:"name"`
	Email       string    `json:"email"`
	AvatarURL   string    `json:"avatar_url"`
	Role        string    `json:"role"`
	CreatedAt   time.Time `json:"created_at"`
}

type Expense struct {
	ID              string    `json:"id"`
	TripID          string    `json:"trip_id"`
	UserID          *string   `json:"user_id,omitempty"`
	CategoryID      string    `json:"category_id"`
	PaymentMethodID string    `json:"payment_method_id"`
	Deskripsi       string    `json:"deskripsi"`
	Jumlah          int64     `json:"jumlah"`
	Tanggal         time.Time `json:"tanggal"`
	CreatedAt       time.Time `json:"created_at"`
}

type SBMRate struct {
	ID                  string    `json:"id"`
	Provinsi            string    `json:"provinsi"`
	Ibukota             string    `json:"ibukota"`
	Kota                []string  `json:"kota"`
	UangHarian          int64     `json:"uang_harian"`
	UangHarianFullboard int64     `json:"uang_harian_fullboard"`
	UangHarianDalamKota int64     `json:"uang_harian_dalam_kota"`
	UangTransport       int64     `json:"uang_transport"`
	CreatedAt           time.Time `json:"created_at"`
	UpdatedAt           time.Time `json:"updated_at"`
}

type TripComponent struct {
	ID            string    `json:"id,omitempty"`
	TripID        string    `json:"trip_id,omitempty"`
	ComponentType string    `json:"component_type"`
	Label         string    `json:"label"`
	Qty           int       `json:"qty"`
	UnitAmount    int64     `json:"unit_amount"`
	TotalAmount   int64     `json:"total_amount"`
	PayoutTarget  string    `json:"payout_target"`
	Source        string    `json:"source"`
	SortOrder     int       `json:"sort_order"`
	CreatedAt     time.Time `json:"created_at,omitempty"`
	UpdatedAt     time.Time `json:"updated_at,omitempty"`
}

type TripMember struct {
	ID         string    `json:"id"`
	TripID     string    `json:"trip_id"`
	UserID     string    `json:"user_id"`
	Role       string    `json:"role"`
	UserName   string    `json:"user_name,omitempty"`
	UserEmail  string    `json:"user_email,omitempty"`
	UserAvatar string    `json:"user_avatar,omitempty"`
	CreatedAt  time.Time `json:"created_at"`
}
