# 📖 Complete System Documentation

## Table of Contents

1. [System Overview](#system-overview)
2. [Core Concepts Explained](#core-concepts-explained)
3. [Database Design](#database-design)
4. [API Architecture](#api-architecture)
5. [Seat Locking Mechanism](#seat-locking-mechanism)
6. [Booking Flow](#booking-flow)
7. [Pricing Algorithm](#pricing-algorithm)
8. [Frontend Architecture](#frontend-architecture)
9. [Interview Questions & Answers](#interview-questions--answers)

---

## System Overview

### What is this system?

A **Bus Booking System** that allows users to:
- Search for bus trips between cities
- Book seats on specific trips
- Book between intermediate stops (not just source-destination)
- Select preferred seats with real-time availability
- See dynamic pricing based on seat type and route segment

### Key Differentiators

1. **Intermediate Stop Booking**: Unlike simple A-to-B booking, users can book between any two stops on a route
2. **Pessimistic Locking**: Prevents double booking with time-based seat locks
3. **Dynamic Pricing**: Different prices for different seats and route segments
4. **Real-time Availability**: Checks for booking conflicts based on stop overlaps

---

## Core Concepts Explained

### 1. Route vs Trip vs Bus

#### Route
- **Definition**: A predefined path between a source city and destination city
- **Example**: "Mumbai to Delhi"
- **Contains**: Multiple intermediate stops (Pune, Nashik, Indore, Bhopal)
- **Analogy**: Like a "Movie Title" - it defines what journey is available

#### Bus
- **Definition**: Physical vehicle with seats
- **Attributes**: Bus number, model, capacity, seat type (seating/sleeper/mixed)
- **Analogy**: Like a "Screen/Auditorium" - the physical space

#### Trip
- **Definition**: A specific instance of a Bus traveling a Route at a specific Date and Time
- **Example**: "Bus BUS-001 on Route Mumbai-Delhi departing 6:00 AM on Dec 20, 2024"
- **This is what users book tickets for!**
- **Analogy**: Like a "Show" in movie booking - the combination of Route (Movie) + Bus (Screen) + Time

```
Route (Mumbai-Delhi) + Bus (BUS-001) + Date/Time (Dec 20, 6:00 AM) = Trip
```

### 2. Seat Locking (Pessimistic Locking)

#### Problem Statement
When multiple users try to book the same seat simultaneously, we need to prevent:
- Double booking (same seat booked twice)
- Race conditions (two users completing booking at same time)

#### Solution: Pessimistic Locking

**How it works:**
1. User selects a seat → System creates a lock record
2. Lock has expiration time (default: 10 minutes)
3. Only ONE active lock per seat-trip combination (database constraint)
4. Other users see seat as "locked" (yellow)
5. If user completes booking → Lock is released
6. If user abandons → Lock expires automatically

**Database Implementation:**
```sql
CREATE TABLE seat_locks (
    lock_id UUID PRIMARY KEY,
    trip_id UUID NOT NULL,
    seat_id UUID NOT NULL,
    user_id UUID,
    session_id VARCHAR(255),
    locked_at TIMESTAMP,
    expires_at TIMESTAMP NOT NULL,
    is_active BOOLEAN DEFAULT true,
    UNIQUE(trip_id, seat_id, is_active) -- Only one active lock!
);
```

**Why Pessimistic?**
- We "pessimistically" assume conflicts will happen
- We lock the resource BEFORE allowing modification
- Better for high-contention scenarios (popular seats)

**Alternative: Optimistic Locking**
- Assume no conflicts, check version before commit
- If conflict detected, retry
- Better for low-contention scenarios

### 3. Intermediate Stop Booking

#### Challenge
Users should be able to book between ANY two stops, not just source-destination.

**Example:**
- Route: Mumbai → Pune → Nashik → Indore → Bhopal → Delhi
- User can book: Pune to Indore (skipping Mumbai and Delhi)

#### Solution

**Database Design:**
- `bookings` table stores `from_stop_id` and `to_stop_id`
- `route_stops` table has `stop_order` to determine sequence

**Conflict Detection:**
A seat is unavailable if there's an existing booking that overlaps:

```
Existing Booking: Pune (order 2) → Indore (order 4)
New Booking: Nashik (order 3) → Bhopal (order 5)

Overlap? YES! Because:
- New booking starts at order 3 (between existing's 2-4)
- New booking ends at order 5 (after existing's 4)
- They share the segment from order 3 to order 4
```

**SQL Logic:**
```sql
-- Seat is unavailable if:
EXISTS (
  SELECT 1 FROM bookings b
  WHERE b.trip_id = $1 
    AND b.seat_id = $2
    AND b.booking_status = 'confirmed'
    AND (
      -- Existing booking's from_stop is before new booking's to_stop
      (b.from_stop_order <= new_to_order)
      AND
      -- Existing booking's to_stop is after new booking's from_stop
      (b.to_stop_order >= new_from_order)
    )
)
```

### 4. Dynamic Pricing

#### Components

1. **Base Price** (Trip Level)
   - Set per trip
   - Example: ₹1500 for Mumbai-Delhi

2. **Segment Pricing** (Route Level)
   - Different price per km for different segments
   - Example: ₹1.20/km for Mumbai-Pune, ₹1.10/km for Pune-Indore

3. **Seat Pricing** (Trip-Seat Level)
   - Multiplier for premium seats
   - Additional fixed amount
   - Example: Window seats cost 1.5x base price + ₹200

4. **Distance Calculation**
   - Based on `distance_from_source_km` in route_stops
   - Distance = to_distance - from_distance

#### Pricing Formula

```
Step 1: Calculate base fare for distance
  base_fare = distance × average_price_per_km

Step 2: Apply seat multiplier
  seat_fare = base_fare × seat_multiplier

Step 3: Add additional price
  final_fare = seat_fare + additional_price
```

**Example:**
- Distance: 600 km (Pune to Indore)
- Avg Price/km: ₹1.15
- Seat Multiplier: 1.5 (premium seat)
- Additional: ₹200

```
base_fare = 600 × 1.15 = ₹690
seat_fare = 690 × 1.5 = ₹1035
final_fare = 1035 + 200 = ₹1235
```

---

## Database Design

### Entity Relationship Diagram

```
┌──────────┐         ┌──────────────┐
│  Routes  │────────│ Route_Stops  │
└────┬─────┘ 1    N └──────────────┘
     │
     │ 1
     │
     │ N
┌────▼─────┐         ┌──────────────┐
│  Trips   │────────│ Trip_Seat_    │
└────┬─────┘ 1    N │  Pricing      │
     │              └──────────────┘
     │ N
     │
┌────▼─────┐         ┌──────────────┐
│ Bookings │         │ Seat_Locks   │
└────┬─────┘         └──────────────┘
     │
     │ N
     │
┌────▼─────┐
│  Seats   │
└────┬─────┘
     │
     │ N
     │
┌────▼─────┐
│  Buses   │
└──────────┘
```

### Key Tables Explained

#### 1. routes
Stores route information (Mumbai-Delhi, Bangalore-Chennai, etc.)

#### 2. route_stops
Stores intermediate stops with their order and distance from source.

**Important**: `stop_order` determines sequence (1, 2, 3...)

#### 3. buses
Physical vehicles with capacity and seat type.

#### 4. seats
Individual seats in buses. Each seat belongs to one bus.

#### 5. trips
The bookable entity. Combines Route + Bus + Date/Time.

#### 6. trip_seat_pricing
Dynamic pricing per seat per trip. Allows different prices for same seat on different trips.

#### 7. segment_pricing
Pricing for different segments of a route. Allows different rates for different parts of journey.

#### 8. seat_locks
Pessimistic locks. Prevents double booking.

#### 9. bookings
Confirmed tickets. Stores passenger info and journey details.

### Indexes

**Performance Optimization:**
```sql
-- Frequently queried columns
CREATE INDEX idx_trips_departure_date ON trips(departure_date);
CREATE INDEX idx_seat_locks_expires_at ON seat_locks(expires_at) WHERE is_active = true;
CREATE INDEX idx_bookings_trip_id ON bookings(trip_id);
```

### Constraints

**Data Integrity:**
- `UNIQUE(trip_id, seat_id, is_active)` in `seat_locks` - Only one active lock
- `CHECK (seat_type IN ('seating', 'sleeper'))` - Valid seat types
- `CHECK (to_stop_order > from_stop_order)` - Valid stop sequence

---

## API Architecture

### RESTful Design

**Resource-based URLs:**
- `/api/routes` - Routes collection
- `/api/routes/:id` - Specific route
- `/api/trips` - Trips collection
- `/api/trips/:id` - Specific trip
- `/api/bookings` - Create booking (POST)
- `/api/bookings/:id` - Get booking (GET)

### Request/Response Flow

```
Client → Express Router → Service Layer → Database → Response
```

**Example: Create Booking**
```
1. POST /api/bookings
2. Router validates request
3. bookingService.createBooking()
   - Validates lock
   - Calculates fare
   - Creates booking in transaction
   - Releases lock
4. Returns booking details
```

### Error Handling

**Standardized Error Responses:**
```json
{
  "error": "Seat is already booked"
}
```

**HTTP Status Codes:**
- `200` - Success
- `201` - Created
- `400` - Bad Request (validation errors)
- `404` - Not Found
- `500` - Internal Server Error

---

## Seat Locking Mechanism

### Detailed Flow

```
┌─────────┐
│  User   │
│ Selects │
│  Seat   │
└────┬────┘
     │
     ▼
┌─────────────────┐
│  POST /seats/   │
│  lock           │
└────┬────────────┘
     │
     ▼
┌─────────────────────────┐
│  lockSeat() Function    │
│  1. BEGIN TRANSACTION   │
│  2. Check existing lock │
│  3. Check existing      │
│     booking             │
│  4. Clean expired locks │
│  5. Create new lock     │
│  6. COMMIT              │
└────┬────────────────────┘
     │
     ▼
┌─────────────────┐
│  Lock Created   │
│  expires_at =   │
│  now + 10 min   │
└────┬────────────┘
     │
     ▼
┌─────────────────┐
│  User Fills    │
│  Form          │
└────┬────────────┘
     │
     ▼
┌─────────────────┐
│  POST /bookings │
└────┬────────────┘
     │
     ▼
┌─────────────────────────┐
│  createBooking()        │
│  1. Verify lock valid  │
│  2. Check double booking│
│  3. Calculate fare      │
│  4. Create booking      │
│  5. Release lock        │
└────┬────────────────────┘
     │
     ▼
┌─────────────────┐
│  Booking        │
│  Confirmed      │
└─────────────────┘
```

### Lock Expiration

**Automatic Cleanup:**
- Cron job runs every 5 minutes
- Updates expired locks: `is_active = false`
- Prevents database bloat

**Manual Release:**
- When booking is confirmed
- When user explicitly unlocks (if implemented)

### Race Condition Prevention

**Database-Level:**
```sql
UNIQUE(trip_id, seat_id, is_active)
```
- PostgreSQL prevents two active locks for same seat
- Transaction ensures atomicity

**Application-Level:**
- Check lock validity before booking
- Double-check seat availability
- Use transactions for consistency

---

## Booking Flow

### Complete User Journey

```
1. User searches for trips
   └─> GET /api/trips/search/Mumbai/Delhi/2024-12-20

2. User selects a trip
   └─> Navigate to booking page

3. User selects from/to stops
   └─> GET /api/seats/availability/{tripId}?fromStopId=X&toStopId=Y

4. User clicks on a seat
   └─> POST /api/seats/lock
   └─> POST /api/seats/calculate-fare
   └─> Seat turns yellow (locked)

5. User fills passenger details
   └─> Form validation

6. User confirms booking
   └─> POST /api/bookings
   └─> Lock released
   └─> Booking confirmed
```

### State Management

**Frontend States:**
- `selectedSeat` - Currently selected seat
- `lockInfo` - Lock details (ID, expiration)
- `fare` - Calculated fare
- `bookingStep` - 'select' | 'passenger' | 'confirm'

**Backend States:**
- Seat status: 'available' | 'locked' | 'booked'
- Lock status: `is_active = true/false`
- Booking status: 'confirmed' | 'cancelled' | 'completed'

---

## Pricing Algorithm

### Step-by-Step Calculation

**Input:**
- `tripId`: Trip identifier
- `seatId`: Seat identifier
- `fromStopId`: Starting stop
- `toStopId`: Destination stop

**Process:**

```javascript
1. Get trip base price and route
   └─> SELECT base_price, route_id FROM trips WHERE trip_id = $1

2. Get stop information
   └─> SELECT stop_order, distance_from_source_km
       FROM route_stops
       WHERE stop_id IN ($fromStopId, $toStopId)

3. Calculate distance
   └─> distance = to_distance - from_distance

4. Get segment pricing (if available)
   └─> SELECT price_per_km FROM segment_pricing
       WHERE route_id = $routeId
       AND from_stop_order <= $to_order
       AND to_stop_order >= $from_order

5. Calculate base fare
   └─> If segment pricing exists:
         base_fare = distance × average(segment_prices)
       Else:
         base_fare = distance × (base_price / total_route_distance)

6. Get seat-specific pricing
   └─> SELECT price_multiplier, additional_price
       FROM trip_seat_pricing
       WHERE trip_id = $tripId AND seat_id = $seatId

7. Apply seat pricing
   └─> final_fare = (base_fare × multiplier) + additional_price

8. Return fare
```

### Example Calculation

**Scenario:**
- Trip: Mumbai-Delhi, Base Price: ₹1500, Total Distance: 1400 km
- Booking: Pune (150 km) to Indore (600 km)
- Distance: 600 - 150 = 450 km
- Seat: Premium (multiplier: 1.5, additional: ₹200)

**Calculation:**
```
1. Base price per km = 1500 / 1400 = ₹1.07/km
2. Base fare = 450 × 1.07 = ₹481.50
3. Seat fare = 481.50 × 1.5 = ₹722.25
4. Final fare = 722.25 + 200 = ₹922.25
```

---

## Frontend Architecture

### Component Hierarchy

```
App
├── Header
└── Routes
    ├── Home (Search Form)
    ├── SearchTrips (Trip List)
    └── Booking
        ├── Trip Summary
        ├── Stop Selection
        ├── Seat Map
        ├── Fare Display
        └── Passenger Form
```

### State Management

**Local State (React Hooks):**
- `useState` for component state
- `useEffect` for side effects
- `useParams` for route parameters
- `useLocation` for navigation state

**API Calls:**
- Centralized in `services/api.js`
- Uses Axios for HTTP requests
- Error handling in components

### User Experience Flow

1. **Search Page**
   - Simple form: From, To, Date
   - Date picker for date selection
   - Validation before search

2. **Trip List Page**
   - Display available trips
   - Show departure/arrival times
   - Show bus details and pricing
   - "Select Seats" button

3. **Booking Page**
   - **Step 1: Select Stops**
     - Dropdown for from/to stops
     - Auto-updates seat availability
   
   - **Step 2: Select Seat**
     - Visual seat map
     - Color-coded availability
     - Lock feedback
     - Fare calculation
   
   - **Step 3: Passenger Details**
     - Form validation
     - Fare summary
     - Confirm booking
   
   - **Step 4: Confirmation**
     - Success message
     - Booking ID
     - Option to book another

---

## Interview Questions & Answers

### System Design Questions

#### Q1: How does your system handle concurrent bookings?

**Answer:**
We use **pessimistic locking** with time-based expiration:

1. **Lock Creation**: When a user selects a seat, we create a lock record with expiration time (10 minutes)
2. **Database Constraint**: `UNIQUE(trip_id, seat_id, is_active)` ensures only one active lock per seat
3. **Transaction Isolation**: PostgreSQL transactions ensure atomicity
4. **Lock Validation**: Before creating booking, we verify the lock is still valid
5. **Automatic Cleanup**: Cron job removes expired locks every 5 minutes

**Why Pessimistic?**
- High contention scenario (popular seats)
- Better to prevent conflicts than handle them
- Time-based expiration prevents indefinite locks

#### Q2: Explain your database schema design choices.

**Answer:**

**Normalization:**
- Separated routes, buses, trips, and seats for flexibility
- Allows same bus to run multiple routes
- Allows same route to have multiple trips

**Relationships:**
- Many-to-many handled through junction tables (trip_seat_pricing)
- Foreign keys ensure referential integrity

**Indexing:**
- Indexes on frequently queried columns:
  - `trips.departure_date` - For date-based searches
  - `seat_locks.expires_at` - For cleanup queries
  - `bookings.trip_id` - For availability checks

**Constraints:**
- CHECK constraints for data validation (seat types, status values)
- UNIQUE constraints prevent duplicate locks
- Foreign keys maintain referential integrity

#### Q3: How do you calculate pricing for intermediate stop bookings?

**Answer:**

**Components:**
1. **Distance Calculation**: Based on `distance_from_source_km` in route_stops
2. **Segment Pricing**: Different price per km for different route segments
3. **Seat Pricing**: Multiplier and additional price for premium seats

**Algorithm:**
```
1. Get distance between stops
2. Get applicable segment pricing (if exists)
3. Calculate base fare = distance × price_per_km
4. Apply seat multiplier: base_fare × multiplier
5. Add additional price: final_fare = seat_fare + additional
```

**Example:**
- Booking: Pune (150 km) to Indore (600 km) = 450 km
- Price/km: ₹1.15
- Seat multiplier: 1.5
- Additional: ₹200
- Fare = (450 × 1.15 × 1.5) + 200 = ₹976.25

#### Q4: How do you prevent double booking for intermediate stops?

**Answer:**

**Conflict Detection Logic:**
A seat is unavailable if an existing booking's segment overlaps with the new booking's segment.

**Overlap Condition:**
```
Existing: from_order=2, to_order=4
New: from_order=3, to_order=5

Overlap? YES, because:
- New starts (3) is between existing's range (2-4)
- New ends (5) is after existing's end (4)
- They share segment from order 3 to 4
```

**SQL Implementation:**
```sql
WHERE (
  existing.from_order <= new.to_order
  AND
  existing.to_order >= new.from_order
)
```

This ensures no two bookings can use the same seat for overlapping journey segments.

#### Q5: What are the scalability considerations?

**Answer:**

**Current Design:**
1. **Database Indexing**: Indexes on frequently queried columns
2. **Connection Pooling**: pg Pool limits concurrent connections
3. **Cron Jobs**: Background cleanup prevents database bloat

**Future Improvements:**
1. **Caching**: Redis for frequently accessed data (routes, trips)
2. **Load Balancing**: Multiple API instances behind load balancer
3. **Database Sharding**: Shard by route or region
4. **Read Replicas**: Separate read/write databases
5. **Message Queue**: For async operations (emails, notifications)
6. **CDN**: For static frontend assets

**Bottlenecks:**
- Seat availability queries (can be cached)
- Lock cleanup (already optimized with cron)
- Booking creation (transaction overhead, but necessary)

### Technical Questions

#### Q6: Why did you choose PostgreSQL over NoSQL?

**Answer:**

**Reasons:**
1. **ACID Compliance**: Critical for financial transactions (bookings)
2. **Relational Data**: Complex relationships (routes, stops, trips)
3. **Constraints**: Foreign keys, CHECK constraints ensure data integrity
4. **Transactions**: Multi-step operations (lock → book → release) need transactions
5. **Mature Ecosystem**: Better tooling and support

**When NoSQL would be better:**
- High write volume with simple structure
- Horizontal scaling requirements
- Flexible schema needs

#### Q7: Explain the transaction flow for booking creation.

**Answer:**

```javascript
BEGIN TRANSACTION
  // 1. Verify lock is still valid
  SELECT lock_id FROM seat_locks
  WHERE lock_id = $lockId
    AND is_active = true
    AND expires_at > NOW()
  
  // 2. Double-check seat availability
  SELECT booking_id FROM bookings
  WHERE trip_id = $tripId
    AND seat_id = $seatId
    AND booking_status = 'confirmed'
  
  // 3. Calculate fare (read-only, no transaction needed)
  // ... fare calculation ...
  
  // 4. Create booking
  INSERT INTO bookings (...)
  VALUES (...)
  
  // 5. Release lock
  UPDATE seat_locks
  SET is_active = false
  WHERE lock_id = $lockId

COMMIT
```

**Why Transaction?**
- Ensures atomicity: Either all steps succeed or none
- Prevents partial state (booking without lock release)
- Maintains consistency

#### Q8: How would you handle payment integration?

**Answer:**

**Design:**
1. **Payment Gateway**: Integrate with Razorpay/Stripe
2. **Payment States**: 'pending' | 'completed' | 'failed' | 'refunded'
3. **Booking States**: Link booking status to payment
4. **Idempotency**: Use unique payment IDs to prevent duplicate charges

**Flow:**
```
1. User confirms booking
2. Create booking with status='pending'
3. Redirect to payment gateway
4. Payment webhook updates booking status
5. If payment fails, release lock and cancel booking
```

**Database Changes:**
- Add `payment_id`, `payment_status` to bookings table
- Add `payments` table for payment history

---

## Summary

This system demonstrates:

✅ **Database Design**: Normalized schema with proper relationships  
✅ **Concurrency Control**: Pessimistic locking for seat reservations  
✅ **Complex Business Logic**: Intermediate stop booking with conflict detection  
✅ **Dynamic Pricing**: Multi-factor pricing algorithm  
✅ **RESTful API**: Clean API design with proper error handling  
✅ **Modern Frontend**: React with good UX flow  
✅ **Production Considerations**: Indexing, connection pooling, cleanup jobs  

**Key Learnings:**
- How to prevent race conditions in booking systems
- How to handle complex pricing calculations
- How to design for intermediate stop bookings
- How to balance user experience with system constraints

---

**For Interview:**
- Focus on explaining the **why** behind design decisions
- Be ready to discuss trade-offs (pessimistic vs optimistic locking)
- Understand the complete flow from user action to database
- Be prepared to discuss scalability improvements

