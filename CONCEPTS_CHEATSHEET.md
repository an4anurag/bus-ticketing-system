# 🎯 Concepts Cheat Sheet - Quick Reference

## Core Entities

| Entity | Description | Analogy |
|--------|-------------|---------|
| **Route** | Path between cities (Mumbai-Delhi) | Movie Title |
| **Bus** | Physical vehicle with seats | Screen/Auditorium |
| **Trip** | Route + Bus + Date/Time | Show (what you book!) |
| **Seat** | Individual seat in bus | Seat in theater |
| **Booking** | Confirmed ticket | Ticket |

## Key Concepts

### 1. Pessimistic Locking
- **What**: Lock resource before modification
- **Why**: Prevent double booking
- **How**: Database lock with expiration (10 min)
- **When**: High contention scenarios

### 2. Intermediate Stop Booking
- **What**: Book between any two stops
- **Challenge**: Conflict detection
- **Solution**: Check stop order overlap
- **Formula**: `existing.from <= new.to AND existing.to >= new.from`

### 3. Dynamic Pricing
- **Components**: Base price + Segment pricing + Seat pricing
- **Formula**: `(Distance × PricePerKm × Multiplier) + Additional`
- **Factors**: Route segment, seat type, seat position

## Database Schema

### Key Tables
```
routes → route_stops (1:N)
routes → trips (1:N)
buses → seats (1:N)
buses → trips (1:N)
trips → bookings (1:N)
trips → seat_locks (1:N)
seats → bookings (1:N)
seats → seat_locks (1:N)
```

### Important Constraints
- `UNIQUE(trip_id, seat_id, is_active)` - Only one active lock
- `CHECK (seat_type IN ('seating', 'sleeper'))` - Valid types
- `CHECK (to_stop_order > from_stop_order)` - Valid sequence

## API Endpoints

### Routes
- `GET /api/routes` - All routes
- `GET /api/routes/:id` - Route with stops
- `GET /api/routes/search/:source/:destination` - Search

### Trips
- `GET /api/trips` - All trips
- `GET /api/trips/:id` - Trip details
- `GET /api/trips/search/:source/:destination/:date` - Search

### Seats
- `GET /api/seats/availability/:tripId` - Availability
- `POST /api/seats/lock` - Lock seat
- `POST /api/seats/unlock` - Release lock
- `POST /api/seats/calculate-fare` - Calculate fare

### Bookings
- `POST /api/bookings` - Create booking
- `GET /api/bookings/:id` - Get booking

## Booking Flow

```
1. Search Trips
   ↓
2. Select Trip
   ↓
3. Select Stops (From/To)
   ↓
4. View Seat Availability
   ↓
5. Click Seat → Lock Created (10 min)
   ↓
6. Fill Passenger Details
   ↓
7. Confirm Booking → Lock Released
```

## Seat Locking Flow

```
User selects seat
  ↓
Check existing lock/booking
  ↓
Create lock with expiration
  ↓
User fills form (within 10 min)
  ↓
Verify lock still valid
  ↓
Create booking
  ↓
Release lock
```

## Conflict Detection Logic

**Two bookings conflict if:**
```
existing.from_order <= new.to_order
AND
existing.to_order >= new.from_order
```

**Example:**
- Existing: Order 2 → 4
- New: Order 3 → 5
- **Conflict?** YES (overlap: 3-4)

## Pricing Calculation

```
1. Distance = to_distance - from_distance
2. Base Fare = Distance × PricePerKm
3. Seat Fare = Base Fare × Seat Multiplier
4. Final Fare = Seat Fare + Additional Price
```

## Interview Answers (Quick)

### Q: How prevent double booking?
**A**: Pessimistic locking with time expiration. Database constraint ensures only one active lock per seat. Lock expires after 10 minutes.

### Q: How handle intermediate stops?
**A**: Store from_stop_id and to_stop_id. Check for stop order overlap. Calculate fare based on distance between stops.

### Q: How calculate pricing?
**A**: Multi-factor: base price per trip, segment pricing per km, seat multiplier, additional fixed amount.

### Q: Why PostgreSQL?
**A**: ACID compliance, transactions, relational data, constraints, mature ecosystem.

### Q: Scalability?
**A**: Indexing, connection pooling, cron cleanup. Future: Redis cache, load balancing, sharding.

## SQL Queries (Common)

### Check Seat Availability
```sql
SELECT seat_id, status
FROM seats
WHERE bus_id = $1
AND NOT EXISTS (
  SELECT 1 FROM bookings
  WHERE trip_id = $2 AND seat_id = seats.seat_id
  AND from_order <= $to_order AND to_order >= $from_order
)
```

### Create Lock
```sql
INSERT INTO seat_locks (trip_id, seat_id, expires_at)
VALUES ($1, $2, NOW() + INTERVAL '10 minutes')
ON CONFLICT DO NOTHING
```

### Calculate Fare
```sql
SELECT 
  (to_distance - from_distance) * price_per_km * multiplier + additional
FROM route_stops, segment_pricing, trip_seat_pricing
WHERE ...
```

## Tech Stack

- **Backend**: Node.js + Express + PostgreSQL
- **Frontend**: React + React Router + Axios
- **Database**: PostgreSQL with pg driver
- **Scheduling**: node-cron for cleanup

## Key Files

- `server/database/schema.sql` - Database schema
- `server/middleware/seatLock.js` - Locking logic
- `server/services/bookingService.js` - Booking logic
- `client/src/pages/Booking.js` - Booking UI

## Performance Tips

1. **Indexes**: On trip_id, seat_id, dates
2. **Connection Pooling**: Limit concurrent connections
3. **Cron Jobs**: Clean expired locks every 5 min
4. **Transactions**: Use for atomic operations

## Common Issues

| Issue | Solution |
|-------|----------|
| Double booking | Check lock validity before booking |
| Expired locks | Cron job cleanup |
| Slow queries | Add indexes |
| Connection errors | Check pool size, credentials |

---

**Remember**: 
- **Trip** = What users book (Route + Bus + Time)
- **Pessimistic Locking** = Lock before modify
- **Conflict** = Stop order overlap
- **Pricing** = Distance × Rate × Multiplier + Additional

