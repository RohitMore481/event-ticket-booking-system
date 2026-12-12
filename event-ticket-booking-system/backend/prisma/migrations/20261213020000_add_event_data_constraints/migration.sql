ALTER TABLE "events"
  ADD CONSTRAINT "events_ticketPrice_nonnegative"
  CHECK ("ticketPrice" >= 0);

ALTER TABLE "events"
  ADD CONSTRAINT "events_availableSeats_nonnegative"
  CHECK ("availableSeats" >= 0);
