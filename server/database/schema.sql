-- Bus Booking System Database Schema
-- PostgreSQL Database

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- CORE ENTITIES
-- ============================================

-- Routes: Define paths between cities
CREATE TABLE routes (
    route_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    route_name VARCHAR(255) NOT NULL,
    source_city VARCHAR(100) NOT NULL,
    destination_city VARCHAR(100) NOT NULL,
    total_distance_km DECIMAL(10, 2) NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Route Stops: Intermediate stops along a route
CREATE TABLE route_stops (
    stop_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    route_id UUID NOT NULL REFERENCES routes(route_id) ON DELETE CASCADE,
    stop_name VARCHAR(100) NOT NULL,
    stop_order INTEGER NOT NULL, -- Order of stop in the route (1, 2, 3...)
    distance_from_source_km DECIMAL(10, 2) NOT NULL, -- Distance from source city
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(route_id, stop_order),
    CHECK (stop_order > 0)
);

-- Buses: Physical vehicles
CREATE TABLE buses (
    bus_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    bus_number VARCHAR(50) UNIQUE NOT NULL,
    model VARCHAR(100),
    total_seats INTEGER NOT NULL,
    seat_type VARCHAR(20) NOT NULL CHECK (seat_type IN ('seating', 'sleeper', 'mixed')),
    registration_number VARCHAR(50) UNIQUE NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Seats: Individual seats in a bus
CREATE TABLE seats (
    seat_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    bus_id UUID NOT NULL REFERENCES buses(bus_id) ON DELETE CASCADE,
    seat_number VARCHAR(10) NOT NULL, -- e.g., "A1", "B5", "S1" (S for sleeper)
    seat_type VARCHAR(20) NOT NULL CHECK (seat_type IN ('seating', 'sleeper')),
    row_number INTEGER,
    column_number INTEGER,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(bus_id, seat_number)
);

-- Trips: Bookable events (Route + Bus + Date/Time)
CREATE TABLE trips (
    trip_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    route_id UUID NOT NULL REFERENCES routes(route_id) ON DELETE CASCADE,
    bus_id UUID NOT NULL REFERENCES buses(bus_id) ON DELETE CASCADE,
    departure_date DATE NOT NULL,
    departure_time TIME NOT NULL,
    estimated_arrival_time TIME NOT NULL,
    base_price DECIMAL(10, 2) NOT NULL, -- Base price for the trip
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Trip Seat Pricing: Dynamic pricing for seats on specific trips
CREATE TABLE trip_seat_pricing (
    pricing_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    trip_id UUID NOT NULL REFERENCES trips(trip_id) ON DELETE CASCADE,
    seat_id UUID NOT NULL REFERENCES seats(seat_id) ON DELETE CASCADE,
    price_multiplier DECIMAL(5, 2) DEFAULT 1.00, -- Multiplier for base price (e.g., 1.5 = 150% of base)
    additional_price DECIMAL(10, 2) DEFAULT 0.00, -- Additional fixed amount
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(trip_id, seat_id)
);

-- Segment Pricing: Pricing for different segments of a route
CREATE TABLE segment_pricing (
    segment_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    route_id UUID NOT NULL REFERENCES routes(route_id) ON DELETE CASCADE,
    from_stop_order INTEGER NOT NULL,
    to_stop_order INTEGER NOT NULL,
    price_per_km DECIMAL(10, 4) NOT NULL, -- Price per kilometer for this segment
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CHECK (to_stop_order > from_stop_order)
);

-- ============================================
-- BOOKING & LOCKING
-- ============================================

-- Seat Locks: Pessimistic locking for seats during booking
CREATE TABLE seat_locks (
    lock_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    trip_id UUID NOT NULL REFERENCES trips(trip_id) ON DELETE CASCADE,
    seat_id UUID NOT NULL REFERENCES seats(seat_id) ON DELETE CASCADE,
    user_id UUID, -- Can be null for anonymous users
    session_id VARCHAR(255), -- Session identifier for anonymous users
    locked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP NOT NULL, -- When the lock expires
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(trip_id, seat_id, is_active) -- Only one active lock per trip-seat combination
);

-- Bookings: Confirmed ticket bookings
CREATE TABLE bookings (
    booking_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    trip_id UUID NOT NULL REFERENCES trips(trip_id) ON DELETE CASCADE,
    seat_id UUID NOT NULL REFERENCES seats(seat_id) ON DELETE CASCADE,
    user_id UUID, -- Can be null for guest bookings
    passenger_name VARCHAR(100) NOT NULL,
    passenger_email VARCHAR(255),
    passenger_phone VARCHAR(20) NOT NULL,
    from_stop_id UUID NOT NULL REFERENCES route_stops(stop_id),
    to_stop_id UUID NOT NULL REFERENCES route_stops(stop_id),
    booking_date DATE NOT NULL,
    booking_time TIME NOT NULL,
    fare_amount DECIMAL(10, 2) NOT NULL,
    booking_status VARCHAR(20) DEFAULT 'pending' CHECK (booking_status IN ('pending', 'confirmed', 'cancelled', 'completed')),
    payment_status VARCHAR(20) DEFAULT 'pending' CHECK (payment_status IN ('pending', 'completed', 'failed', 'refunded')),
    ticket_number VARCHAR(50) UNIQUE, -- Unique ticket number
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CHECK (to_stop_id != from_stop_id)
);

-- Users: For registered users (optional)
CREATE TABLE users (
    user_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    phone VARCHAR(20),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- INDEXES FOR PERFORMANCE
-- ============================================

CREATE INDEX idx_route_stops_route_id ON route_stops(route_id);
CREATE INDEX idx_seats_bus_id ON seats(bus_id);
CREATE INDEX idx_trips_route_id ON trips(route_id);
CREATE INDEX idx_trips_bus_id ON trips(bus_id);
CREATE INDEX idx_trips_departure_date ON trips(departure_date);
CREATE INDEX idx_trip_seat_pricing_trip_id ON trip_seat_pricing(trip_id);
CREATE INDEX idx_trip_seat_pricing_seat_id ON trip_seat_pricing(seat_id);
CREATE INDEX idx_seat_locks_trip_id ON seat_locks(trip_id);
CREATE INDEX idx_seat_locks_seat_id ON seat_locks(seat_id);
CREATE INDEX idx_seat_locks_expires_at ON seat_locks(expires_at) WHERE is_active = true;
CREATE INDEX idx_bookings_trip_id ON bookings(trip_id);
CREATE INDEX idx_bookings_seat_id ON bookings(seat_id);
CREATE INDEX idx_bookings_user_id ON bookings(user_id);
CREATE INDEX idx_bookings_booking_date ON bookings(booking_date);
CREATE INDEX idx_bookings_ticket_number ON bookings(ticket_number);
CREATE INDEX idx_payments_booking_id ON payments(booking_id);
CREATE INDEX idx_payments_transaction_id ON payments(transaction_id);

-- ============================================
-- FUNCTIONS & TRIGGERS
-- ============================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers for updated_at
CREATE TRIGGER update_routes_updated_at BEFORE UPDATE ON routes
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_buses_updated_at BEFORE UPDATE ON buses
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_trips_updated_at BEFORE UPDATE ON trips
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_bookings_updated_at BEFORE UPDATE ON bookings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_payments_updated_at BEFORE UPDATE ON payments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Function to automatically expire seat locks
CREATE OR REPLACE FUNCTION expire_seat_locks()
RETURNS void AS $$
BEGIN
    UPDATE seat_locks
    SET is_active = false
    WHERE expires_at < CURRENT_TIMESTAMP
    AND is_active = true;
END;
$$ language 'plpgsql';

