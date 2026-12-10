ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS billing_type TEXT NOT NULL DEFAULT 'personal';
ALTER TABLE payment_methods DROP CONSTRAINT IF EXISTS payment_methods_billing_type_check;
ALTER TABLE payment_methods ADD CONSTRAINT payment_methods_billing_type_check CHECK (billing_type IN ('personal', 'talangan', 'koperasi'));
UPDATE payment_methods SET billing_type = 'koperasi' WHERE LOWER(nama) LIKE '%koperasi%';
UPDATE payment_methods SET billing_type = 'talangan' WHERE LOWER(nama) LIKE '%talangan%' AND billing_type = 'personal';
