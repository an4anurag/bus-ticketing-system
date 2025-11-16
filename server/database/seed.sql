-- Sample Data for Testing

-- Insert Routes
INSERT INTO routes (route_id, route_name, source_city, destination_city, total_distance_km) VALUES
('11111111-1111-1111-1111-111111111111', 'Mumbai to Delhi', 'Mumbai', 'Delhi', 1400.00),
('22222222-2222-2222-2222-222222222222', 'Bangalore to Chennai', 'Bangalore', 'Chennai', 350.00);

-- Insert Route Stops for Mumbai-Delhi
INSERT INTO route_stops (route_id, stop_name, stop_order, distance_from_source_km) VALUES
('11111111-1111-1111-1111-111111111111', 'Mumbai', 1, 0.00),
('11111111-1111-1111-1111-111111111111', 'Pune', 2, 150.00),
('11111111-1111-1111-1111-111111111111', 'Nashik', 3, 180.00),
('11111111-1111-1111-1111-111111111111', 'Indore', 4, 600.00),
('11111111-1111-1111-1111-111111111111', 'Bhopal', 5, 800.00),
('11111111-1111-1111-1111-111111111111', 'Delhi', 6, 1400.00);

-- Insert Route Stops for Bangalore-Chennai
INSERT INTO route_stops (route_id, stop_name, stop_order, distance_from_source_km) VALUES
('22222222-2222-2222-2222-222222222222', 'Bangalore', 1, 0.00),
('22222222-2222-2222-2222-222222222222', 'Hosur', 2, 40.00),
('22222222-2222-2222-2222-222222222222', 'Vellore', 3, 150.00),
('22222222-2222-2222-2222-222222222222', 'Chennai', 4, 350.00);

-- Insert Buses
INSERT INTO buses (bus_id, bus_number, model, total_seats, seat_type, registration_number) VALUES
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'BUS-001', 'Volvo Multi-Axle', 40, 'seating', 'MH-01-AB-1234'),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'BUS-002', 'Mercedes Sleeper', 30, 'sleeper', 'KA-02-CD-5678'),
('cccccccc-cccc-cccc-cccc-cccccccccccc', 'BUS-003', 'Scania Mixed', 35, 'mixed', 'DL-03-EF-9012');

-- Insert Seats for BUS-001 (40 seating seats)
INSERT INTO seats (bus_id, seat_number, seat_type, row_number, column_number)
SELECT 
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    CASE 
        WHEN num <= 20 THEN 'A' || LPAD(num::text, 2, '0')
        ELSE 'B' || LPAD((num - 20)::text, 2, '0')
    END,
    'seating',
    CASE WHEN num <= 20 THEN 1 ELSE 2 END,
    CASE WHEN num <= 20 THEN num ELSE (num - 20) END
FROM generate_series(1, 40) AS num;

-- Insert Seats for BUS-002 (30 sleeper seats)
INSERT INTO seats (bus_id, seat_number, seat_type, row_number, column_number)
SELECT 
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    'S' || LPAD(num::text, 2, '0'),
    'sleeper',
    CEIL(num::numeric / 2),
    CASE WHEN num % 2 = 1 THEN 1 ELSE 2 END
FROM generate_series(1, 30) AS num;

-- Insert Seats for BUS-003 (20 seating + 15 sleeper)
INSERT INTO seats (bus_id, seat_number, seat_type, row_number, column_number)
SELECT 
    'cccccccc-cccc-cccc-cccc-cccccccccccc',
    'A' || LPAD(num::text, 2, '0'),
    'seating',
    CEIL(num::numeric / 2),
    CASE WHEN num % 2 = 1 THEN 1 ELSE 2 END
FROM generate_series(1, 20) AS num;

INSERT INTO seats (bus_id, seat_number, seat_type, row_number, column_number)
SELECT 
    'cccccccc-cccc-cccc-cccc-cccccccccccc',
    'S' || LPAD(num::text, 2, '0'),
    'sleeper',
    CEIL(num::numeric / 2),
    CASE WHEN num % 2 = 1 THEN 1 ELSE 2 END
FROM generate_series(1, 15) AS num;

-- Insert Trips
INSERT INTO trips (trip_id, route_id, bus_id, departure_date, departure_time, estimated_arrival_time, base_price) VALUES
('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 
 '2024-12-20', '06:00:00', '22:00:00', 1500.00),
('44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 
 '2024-12-20', '20:00:00', '12:00:00', 2000.00),
('55555555-5555-5555-5555-555555555555', '22222222-2222-2222-2222-222222222222', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 
 '2024-12-21', '08:00:00', '14:00:00', 800.00);

-- Insert Segment Pricing
INSERT INTO segment_pricing (route_id, from_stop_order, to_stop_order, price_per_km) VALUES
('11111111-1111-1111-1111-111111111111', 1, 2, 1.20),
('11111111-1111-1111-1111-111111111111', 2, 3, 1.15),
('11111111-1111-1111-1111-111111111111', 3, 4, 1.10),
('11111111-1111-1111-1111-111111111111', 4, 5, 1.10),
('11111111-1111-1111-1111-111111111111', 5, 6, 1.05),
('22222222-2222-2222-2222-222222222222', 1, 2, 1.50),
('22222222-2222-2222-2222-222222222222', 2, 3, 1.40),
('22222222-2222-2222-2222-222222222222', 3, 4, 1.35);

-- Insert Trip Seat Pricing (premium seats cost more)
INSERT INTO trip_seat_pricing (trip_id, seat_id, price_multiplier, additional_price)
SELECT 
    '33333333-3333-3333-3333-333333333333',
    seat_id,
    CASE 
        WHEN seat_number LIKE 'A01' OR seat_number LIKE 'A02' OR seat_number LIKE 'B01' OR seat_number LIKE 'B02' THEN 1.5
        WHEN seat_number LIKE 'A%' THEN 1.2
        ELSE 1.0
    END,
    CASE 
        WHEN seat_number LIKE 'A01' OR seat_number LIKE 'A02' OR seat_number LIKE 'B01' OR seat_number LIKE 'B02' THEN 200.00
        ELSE 0.00
    END
FROM seats
WHERE bus_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

