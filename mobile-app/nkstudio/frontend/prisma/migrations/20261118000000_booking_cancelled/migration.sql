-- Clients can cancel their booking on WhatsApp.
ALTER TYPE "BookingStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';
