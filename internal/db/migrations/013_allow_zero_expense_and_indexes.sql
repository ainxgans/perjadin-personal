-- Allow zero-amount expenses ("Nominal belum pasti" in ExpenseForm)
ALTER TABLE expenses DROP CONSTRAINT IF EXISTS expenses_jumlah_check;
ALTER TABLE expenses ADD CONSTRAINT expenses_jumlah_check CHECK (jumlah >= 0);

-- Optimize trip expense listing and dashboard cashflow aggregations
CREATE INDEX IF NOT EXISTS idx_expenses_trip_tanggal ON expenses(trip_id, tanggal DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trips_ws_status_dibayar ON trips(workspace_id, status, tanggal_dibayar);
