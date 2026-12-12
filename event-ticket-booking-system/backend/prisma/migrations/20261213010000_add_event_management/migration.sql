CREATE TABLE "events" (
    "id" TEXT NOT NULL,
    "eventCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "venue" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "dateTime" TIMESTAMP(3) NOT NULL,
    "ticketPrice" DOUBLE PRECISION NOT NULL,
    "availableSeats" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "events_eventCode_key" ON "events"("eventCode");
CREATE INDEX "events_name_idx" ON "events"("name");
CREATE INDEX "events_venue_idx" ON "events"("venue");
CREATE INDEX "events_category_idx" ON "events"("category");
CREATE INDEX "events_dateTime_idx" ON "events"("dateTime");
CREATE INDEX "events_ticketPrice_idx" ON "events"("ticketPrice");
