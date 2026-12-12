-- 1. Extend sbm_rates with Fullboard (Rapat Luar Kota) & Dalam Kota rates
ALTER TABLE sbm_rates
ADD COLUMN IF NOT EXISTS uang_harian_fullboard BIGINT NOT NULL DEFAULT 130000,
ADD COLUMN IF NOT EXISTS uang_harian_dalam_kota BIGINT NOT NULL DEFAULT 150000;

-- Update PMK SBM rates for all 38 provinces (Fullboard & Dalam Kota)
UPDATE sbm_rates SET uang_harian_fullboard = 120000, uang_harian_dalam_kota = 140000 WHERE LOWER(provinsi) = 'aceh';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'sumatera utara';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'riau';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'kepulauan riau';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'jambi';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'sumatera barat';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'sumatera selatan';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'lampung';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'bengkulu';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 160000 WHERE LOWER(provinsi) = 'bangka belitung';
UPDATE sbm_rates SET uang_harian_fullboard = 120000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'banten';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 170000 WHERE LOWER(provinsi) = 'jawa barat';
UPDATE sbm_rates SET uang_harian_fullboard = 180000, uang_harian_dalam_kota = 210000 WHERE LOWER(provinsi) = 'dki jakarta';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'jawa tengah';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 170000 WHERE LOWER(provinsi) = 'di yogyakarta';
UPDATE sbm_rates SET uang_harian_fullboard = 140000, uang_harian_dalam_kota = 160000 WHERE LOWER(provinsi) = 'jawa timur';
UPDATE sbm_rates SET uang_harian_fullboard = 160000, uang_harian_dalam_kota = 190000 WHERE LOWER(provinsi) = 'bali';
UPDATE sbm_rates SET uang_harian_fullboard = 150000, uang_harian_dalam_kota = 180000 WHERE LOWER(provinsi) = 'nusa tenggara barat';
UPDATE sbm_rates SET uang_harian_fullboard = 140000, uang_harian_dalam_kota = 170000 WHERE LOWER(provinsi) = 'nusa tenggara timur';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'kalimantan barat';
UPDATE sbm_rates SET uang_harian_fullboard = 120000, uang_harian_dalam_kota = 140000 WHERE LOWER(provinsi) = 'kalimantan tengah';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'kalimantan selatan';
UPDATE sbm_rates SET uang_harian_fullboard = 150000, uang_harian_dalam_kota = 170000 WHERE LOWER(provinsi) = 'kalimantan timur';
UPDATE sbm_rates SET uang_harian_fullboard = 150000, uang_harian_dalam_kota = 170000 WHERE LOWER(provinsi) = 'kalimantan utara';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'sulawesi utara';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'gorontalo';
UPDATE sbm_rates SET uang_harian_fullboard = 120000, uang_harian_dalam_kota = 140000 WHERE LOWER(provinsi) = 'sulawesi barat';
UPDATE sbm_rates SET uang_harian_fullboard = 150000, uang_harian_dalam_kota = 170000 WHERE LOWER(provinsi) = 'sulawesi selatan';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'sulawesi tengah';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'sulawesi tenggara';
UPDATE sbm_rates SET uang_harian_fullboard = 130000, uang_harian_dalam_kota = 150000 WHERE LOWER(provinsi) = 'maluku';
UPDATE sbm_rates SET uang_harian_fullboard = 150000, uang_harian_dalam_kota = 170000 WHERE LOWER(provinsi) = 'maluku utara';
UPDATE sbm_rates SET uang_harian_fullboard = 200000, uang_harian_dalam_kota = 230000 WHERE LOWER(provinsi) = 'papua';
UPDATE sbm_rates SET uang_harian_fullboard = 160000, uang_harian_dalam_kota = 190000 WHERE LOWER(provinsi) = 'papua barat';
UPDATE sbm_rates SET uang_harian_fullboard = 200000, uang_harian_dalam_kota = 230000 WHERE LOWER(provinsi) = 'papua selatan';
UPDATE sbm_rates SET uang_harian_fullboard = 200000, uang_harian_dalam_kota = 230000 WHERE LOWER(provinsi) = 'papua tengah';
UPDATE sbm_rates SET uang_harian_fullboard = 200000, uang_harian_dalam_kota = 230000 WHERE LOWER(provinsi) = 'papua pegunungan';
UPDATE sbm_rates SET uang_harian_fullboard = 160000, uang_harian_dalam_kota = 190000 WHERE LOWER(provinsi) = 'papua barat daya';

-- 2. Extend trips with jenis_dinas and administrative metadata
ALTER TABLE trips
ADD COLUMN IF NOT EXISTS jenis_dinas TEXT NOT NULL DEFAULT 'biasa',
ADD COLUMN IF NOT EXISTS nomor_st TEXT NOT NULL DEFAULT '',
ADD COLUMN IF NOT EXISTS nomor_spd TEXT NOT NULL DEFAULT '',
ADD COLUMN IF NOT EXISTS nomor_spb TEXT NOT NULL DEFAULT '',
ADD COLUMN IF NOT EXISTS kode_akun TEXT NOT NULL DEFAULT '';

ALTER TABLE trips DROP CONSTRAINT IF EXISTS trips_jenis_dinas_check;
ALTER TABLE trips ADD CONSTRAINT trips_jenis_dinas_check CHECK (jenis_dinas IN ('biasa', 'fullboard', 'dalam_kota'));

-- 3. Create trip_components table (3-layer financial architecture)
CREATE TABLE IF NOT EXISTS trip_components (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    component_type TEXT NOT NULL,
    label TEXT NOT NULL,
    qty INT NOT NULL DEFAULT 1,
    unit_amount BIGINT NOT NULL DEFAULT 0,
    total_amount BIGINT NOT NULL DEFAULT 0,
    payout_target TEXT NOT NULL DEFAULT 'rekening_saya',
    source TEXT NOT NULL DEFAULT 'manual',
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT trip_components_type_check CHECK (component_type IN ('uang_harian', 'uang_rapat', 'taksi_riil', 'hotel', 'transport_berangkat', 'transport_pulang', 'lainnya')),
    CONSTRAINT trip_components_payout_check CHECK (payout_target IN ('rekening_saya', 'koperasi')),
    CONSTRAINT trip_components_source_check CHECK (source IN ('auto_history', 'auto_sbm', 'monita', 'manual'))
);

CREATE INDEX IF NOT EXISTS idx_trip_components_trip_id ON trip_components (trip_id);

-- 4. Safe data backfill for existing rows
UPDATE trips
SET nomor_st = substring(catatan FROM '(?i)Surat Tugas No:\s*([^\s\n]+)')
WHERE nomor_st = ''
  AND catatan ~* 'Surat Tugas No:\s*([^\s\n]+)';

-- Backfill trip_components for existing trips with nominal_monita > 0 that have no components yet
INSERT INTO trip_components (trip_id, component_type, label, qty, unit_amount, total_amount, payout_target, source, sort_order)
SELECT
    t.id,
    'uang_harian',
    'Uang Harian',
    1,
    CASE
        WHEN t.estimasi_transport IS NOT NULL AND t.estimasi_transport > 0 AND t.nominal_monita >= t.estimasi_transport
        THEN t.nominal_monita - t.estimasi_transport
        ELSE t.nominal_monita
    END,
    CASE
        WHEN t.estimasi_transport IS NOT NULL AND t.estimasi_transport > 0 AND t.nominal_monita >= t.estimasi_transport
        THEN t.nominal_monita - t.estimasi_transport
        ELSE t.nominal_monita
    END,
    'rekening_saya',
    'manual',
    0
FROM trips t
WHERE t.nominal_monita IS NOT NULL
  AND t.nominal_monita > 0
  AND NOT EXISTS (SELECT 1 FROM trip_components tc WHERE tc.trip_id = t.id);

INSERT INTO trip_components (trip_id, component_type, label, qty, unit_amount, total_amount, payout_target, source, sort_order)
SELECT
    t.id,
    'taksi_riil',
    'Pengeluaran Riil (Taksi/Transport)',
    1,
    t.estimasi_transport,
    t.estimasi_transport,
    'rekening_saya',
    'manual',
    1
FROM trips t
WHERE t.nominal_monita IS NOT NULL
  AND t.nominal_monita > 0
  AND t.estimasi_transport IS NOT NULL
  AND t.estimasi_transport > 0
  AND t.nominal_monita >= t.estimasi_transport
  AND NOT EXISTS (SELECT 1 FROM trip_components tc WHERE tc.trip_id = t.id AND tc.component_type = 'taksi_riil');
