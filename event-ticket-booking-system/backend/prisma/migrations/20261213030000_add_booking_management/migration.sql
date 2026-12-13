CREATE TYPE "BookingStatus" AS ENUM ('CONFIRMED', 'CANCELLED');

CREATE TABLE "bookings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "priceSnapshot" DOUBLE PRECISION NOT NULL,
    "totalPrice" DOUBLE PRECISION NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_quantity_positive"
  CHECK ("quantity" >= 1);

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_priceSnapshot_nonnegative"
  CHECK ("priceSnapshot" >= 0);

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_totalPrice_nonnegative"
  CHECK ("totalPrice" >= 0);

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "events"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "bookings_userId_idx" ON "bookings"("userId");
CREATE INDEX "bookings_eventId_idx" ON "bookings"("eventId");
CREATE INDEX "bookings_status_idx" ON "bookings"("status");
