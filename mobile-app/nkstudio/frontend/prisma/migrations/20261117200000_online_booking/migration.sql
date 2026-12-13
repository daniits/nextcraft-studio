-- Online booking: website bookings arrive as REQUEST until the studio confirms them.
CREATE TYPE "BookingStatus" AS ENUM ('REQUEST', 'CONFIRMED');

ALTER TABLE "Event" ADD COLUMN "bookingStatus" "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
ADD COLUMN "packageName" TEXT;
