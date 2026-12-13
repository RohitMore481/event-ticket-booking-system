-- Existing TIMESTAMP columns stored UTC wall-clock values under the application's
-- verified UTC database convention. Interpret those values as UTC before converting.
ALTER TABLE "events"
  ALTER COLUMN "dateTime" TYPE TIMESTAMPTZ(3)
  USING "dateTime" AT TIME ZONE 'UTC',
  ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3)
  USING "createdAt" AT TIME ZONE 'UTC',
  ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3)
  USING "updatedAt" AT TIME ZONE 'UTC';

ALTER TABLE "bookings"
  ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3)
  USING "createdAt" AT TIME ZONE 'UTC',
  ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3)
  USING "updatedAt" AT TIME ZONE 'UTC',
  ALTER COLUMN "cancelledAt" TYPE TIMESTAMPTZ(3)
  USING "cancelledAt" AT TIME ZONE 'UTC';

-- Preserve existing monetary values while converting binary floating-point values
-- to exact two-decimal NUMERIC values.
ALTER TABLE "events"
  ALTER COLUMN "ticketPrice" TYPE NUMERIC(12, 2)
  USING ROUND("ticketPrice"::NUMERIC, 2);

ALTER TABLE "bookings"
  ALTER COLUMN "priceSnapshot" TYPE NUMERIC(12, 2)
  USING ROUND("priceSnapshot"::NUMERIC, 2),
  ALTER COLUMN "totalPrice" TYPE NUMERIC(12, 2)
  USING ROUND("totalPrice"::NUMERIC, 2);
