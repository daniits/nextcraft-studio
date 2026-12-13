-- Website bookings wait for the client to confirm on WhatsApp before reaching the studio.
ALTER TYPE "BookingStatus" ADD VALUE IF NOT EXISTS 'AWAITING_CLIENT' BEFORE 'REQUEST';
