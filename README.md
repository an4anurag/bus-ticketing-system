# 🚌 Bus Booking System

A comprehensive bus booking system built with **PostgreSQL**, **Node.js**, and **React.js**, featuring seat locking, intermediate stop bookings, and dynamic pricing.

## 📋 Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Database Schema](#database-schema)
- [Installation](#installation)
- [API Documentation](#api-documentation)
- [Key Concepts](#key-concepts)
- [Interview Preparation](#interview-preparation)

## ✨ Features

- **Route Management**: Define routes with multiple intermediate stops
- **Trip Scheduling**: Create trips (Route + Bus + Date/Time)
- **Seat Selection**: Visual seat map with real-time availability
- **Intermediate Stop Booking**: Book between any two stops on a route
- **Seat Locking**: Pessimistic locking mechanism (10 min configurable timeout)
- **Dynamic Pricing**: Different prices for different seats and trip segments
- **Seat Types**: Support for both Seating and Sleeper seats
- **Real-time Availability**: Check seat availability based on booking conflicts

## 🛠 Tech Stack

### Backend
- **Node.js** - Runtime environment
- **Express.js** - Web framework
- **PostgreSQL** - Relational database
- **pg** - PostgreSQL client for Node.js
- **node-cron** - Scheduled tasks for cleanup

### Frontend
- **React.js** - UI library
- **React Router** - Routing
- **Axios** - HTTP client
- **React DatePicker** - Date selection

## 🏗 Architecture

```
┌─────────────────┐
│   React Client  │
│   (Port 3000)   │
└────────┬────────┘
         │ HTTP/REST
         │
┌────────▼────────┐
│  Express API    │
│   (Port 5000)   │
└────────┬────────┘
         │
┌────────▼────────┐
│   PostgreSQL    │
│   Database      │
└─────────────────┘
```

### Project Structure

```
bus-booking-system/
├── server/
│   ├── database/
│   │   ├── schema.sql          # Database schema
│   │   ├── seed.sql            # Sample data
│   │   └── db.js               # Database connection
│   ├── middleware/
│   │   └── seatLock.js         # Seat locking logic
│   ├── services/
│   │   └── bookingService.js   # Booking business logic
│   ├── routes/
│   │   ├── routes.js           # Route endpoints
│   │   ├── trips.js            # Trip endpoints
│   │   ├── seats.js            # Seat endpoints
│   │   └── bookings.js         # Booking endpoints
│   ├── migrations/
│   │   └── migrate.js          # Migration script
│   └── index.js                # Server entry point
├── client/
│   ├── src/
│   │   ├── components/         # React components
│   │   ├── pages/              # Page components
│   │   ├── services/           # API services
│   │   └── App.js              # Main app component
│   └── public/                 # Static files
└── README.md
```

## 🗄 Database Schema

### Core Entities

1. **routes** - Defines paths between cities
2. **route_stops** - Intermediate stops along routes
3. **buses** - Physical vehicles
4. **seats** - Individual seats in buses
5. **trips** - Bookable events (Route + Bus + Date/Time)
6. **trip_seat_pricing** - Dynamic pricing for seats
7. **segment_pricing** - Pricing for route segments
8. **seat_locks** - Pessimistic locks for seats
9. **bookings** - Confirmed ticket bookings

### Entity Relationships

```
Route (1) ──→ (N) Route_Stops
Route (1) ──→ (N) Trips
Bus (1) ──→ (N) Seats
Bus (1) ──→ (N) Trips
Trip (1) ──→ (N) Trip_Seat_Pricing
Trip (1) ──→ (N) Seat_Locks
Trip (1) ──→ (N) Bookings
Seat (1) ──→ (N) Trip_Seat_Pricing
Seat (1) ──→ (N) Seat_Locks
Seat (1) ──→ (N) Bookings
```

## 🚀 Installation

### Prerequisites

- Node.js (v14 or higher)
- PostgreSQL (v12 or higher)
- npm or yarn

### Setup Steps

1. **Clone the repository**
   ```bash
   cd "Bus Booking System"
   ```

2. **Install dependencies**
   ```bash
   npm run install-all
   ```

3. **Set up PostgreSQL database**
   ```bash
   # Create database
   createdb bus_booking_db
   
   # Or using psql
   psql -U postgres
   CREATE DATABASE bus_booking_db;
   ```

4. **Configure environment variables**
   ```bash
   cd server
   cp .env.example .env
   # Edit .env with your database credentials
   ```

5. **Run migrations**
   ```bash
   cd server
   npm run migrate
   ```

6. **Start the application**
   ```bash
   # From root directory
   npm run dev
   
   # Or start separately:
   # Terminal 1 - Backend
   cd server && npm run dev
   
   # Terminal 2 - Frontend
   cd client && npm start
   ```

7. **Access the application**
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:5000

## 📡 API Documentation

### Base URL
```
http://localhost:5000/api
```

### Endpoints

#### Routes
- `GET /routes` - Get all routes
- `GET /routes/:routeId` - Get route with stops
- `GET /routes/search/:source/:destination` - Search routes

#### Trips
- `GET /trips` - Get all trips (query: date, routeId)
- `GET /trips/:tripId` - Get trip details
- `GET /trips/search/:source/:destination/:date` - Search trips

#### Seats
- `GET /seats/availability/:tripId?fromStopId=&toStopId=` - Get seat availability
- `POST /seats/lock` - Lock a seat
- `POST /seats/unlock` - Release seat lock
- `POST /seats/calculate-fare` - Calculate fare

#### Bookings
- `POST /bookings` - Create booking
- `GET /bookings/:bookingId` - Get booking details

## 🔑 Key Concepts

### 1. Trip vs Route vs Bus

- **Route**: A path between cities (e.g., Mumbai to Delhi)
- **Bus**: Physical vehicle with seats
- **Trip**: A specific instance of a Bus traveling a Route at a specific Date/Time
  - This is the "Show" equivalent in movie booking systems
  - This is what customers book tickets for

### 2. Pessimistic Locking

**Problem**: Multiple users trying to book the same seat simultaneously

**Solution**: Pessimistic locking with time-based expiration

**Implementation**:
- When a user selects a seat, a lock is created in `seat_locks` table
- Lock expires after configurable duration (default: 10 minutes)
- Only one active lock per seat-trip combination
- Lock is released when booking is confirmed or expires
- Uses PostgreSQL transactions with row-level locking

**Flow**:
```
User selects seat → Lock created → User fills form → Booking created → Lock released
                                      ↓ (if timeout)
                                   Lock expires → Seat available again
```

### 3. Intermediate Stop Booking

**Challenge**: Allow booking between any two stops, not just source-destination

**Solution**:
- Store `from_stop_id` and `to_stop_id` in bookings
- Check for booking conflicts based on stop order
- Calculate fare based on distance between stops

**Conflict Detection**:
A seat is unavailable if there's an existing booking where:
- The existing booking's from_stop is before the new booking's to_stop, AND
- The existing booking's to_stop is after the new booking's from_stop

### 4. Dynamic Pricing

**Components**:
1. **Base Price**: Set per trip
2. **Segment Pricing**: Price per km for different route segments
3. **Seat Pricing**: Multiplier and additional price per seat
4. **Distance-based**: Calculated based on distance between stops

**Formula**:
```
Fare = (Distance × PricePerKm × SeatMultiplier) + AdditionalPrice
```

### 5. Seat Types

- **Seating**: Regular seats
- **Sleeper**: Reclining/bunk seats
- **Mixed**: Bus with both types

Seat type affects pricing and availability display.

## 📚 Interview Preparation

### System Design Questions

#### Q: How does your system prevent double booking?

**A**: We use pessimistic locking with time-based expiration:
1. When a user selects a seat, we create a lock record with expiration time
2. The lock uses database-level constraints (UNIQUE on trip_id, seat_id, is_active)
3. Only one active lock can exist per seat-trip combination
4. Locks expire after 10 minutes (configurable)
5. A cron job cleans up expired locks every 5 minutes
6. Before creating a booking, we verify the lock is still valid

#### Q: How do you handle booking between intermediate stops?

**A**: 
1. Routes have multiple stops with `stop_order` indicating sequence
2. Bookings store `from_stop_id` and `to_stop_id`
3. Availability check considers stop order:
   - A seat is unavailable if an existing booking overlaps with the requested segment
   - Overlap occurs when existing booking's segment intersects with new booking's segment
4. Fare calculation uses distance between selected stops

#### Q: Explain your database schema design.

**A**: 
- **Normalization**: Separated routes, buses, trips, and seats for flexibility
- **Relationships**: Many-to-many relationships handled through junction tables
- **Indexing**: Added indexes on frequently queried columns (trip_id, seat_id, dates)
- **Constraints**: Used CHECK constraints for data integrity (seat types, booking status)
- **Triggers**: Auto-update `updated_at` timestamps

#### Q: How does dynamic pricing work?

**A**:
1. **Base Price**: Set at trip level
2. **Segment Pricing**: Different price per km for different route segments
3. **Seat Pricing**: Multiplier and additional price for premium seats
4. **Distance Calculation**: Based on stop positions in route
5. Final fare = (Distance × AvgPricePerKm × SeatMultiplier) + AdditionalPrice

### Technical Concepts

#### Pessimistic vs Optimistic Locking

**Pessimistic Locking** (Used in this system):
- Locks the resource before modification
- Prevents conflicts proactively
- Better for high-contention scenarios
- Requires lock management and cleanup

**Optimistic Locking**:
- Assumes no conflicts, checks version/timestamp before commit
- Better for low-contention scenarios
- Simpler but requires retry logic

#### Transaction Management

- Used PostgreSQL transactions for atomic operations
- `BEGIN`, `COMMIT`, `ROLLBACK` for consistency
- Row-level locking with `SELECT FOR UPDATE` (implicit in our case)

#### Concurrency Control

- Database-level constraints prevent race conditions
- Transaction isolation ensures consistency
- Time-based locks prevent indefinite holds

### Code Quality & Best Practices

1. **Separation of Concerns**: Routes → Services → Database
2. **Error Handling**: Try-catch blocks with proper error messages
3. **Input Validation**: Validated all user inputs
4. **SQL Injection Prevention**: Used parameterized queries
5. **Connection Pooling**: Used pg Pool for efficient connections
6. **Environment Variables**: Sensitive data in .env files

### Scalability Considerations

1. **Database Indexing**: Indexes on frequently queried columns
2. **Connection Pooling**: Limits concurrent connections
3. **Cron Jobs**: Background cleanup of expired locks
4. **Caching**: Could add Redis for frequently accessed data
5. **Load Balancing**: API can be horizontally scaled
6. **Database Sharding**: Could shard by route or region

### Security Considerations

1. **SQL Injection**: Parameterized queries
2. **Input Validation**: Server-side validation
3. **Session Management**: Session IDs for anonymous users
4. **Rate Limiting**: Should be added for production
5. **Authentication**: Framework ready for JWT (users table exists)

## 🧪 Testing the System

### Sample Test Flow

1. **Search for trips**:
   ```
   GET /api/trips/search/Mumbai/Delhi/2024-12-20
   ```

2. **Get seat availability**:
   ```
   GET /api/seats/availability/{tripId}?fromStopId={stop1}&toStopId={stop2}
   ```

3. **Lock a seat**:
   ```
   POST /api/seats/lock
   {
     "tripId": "...",
     "seatId": "...",
     "sessionId": "user-session-123"
   }
   ```

4. **Calculate fare**:
   ```
   POST /api/seats/calculate-fare
   {
     "tripId": "...",
     "seatId": "...",
     "fromStopId": "...",
     "toStopId": "..."
   }
   ```

5. **Create booking**:
   ```
   POST /api/bookings
   {
     "tripId": "...",
     "seatId": "...",
     "lockId": "...",
     "passengerName": "John Doe",
     "passengerPhone": "1234567890",
     "fromStopId": "...",
     "toStopId": "..."
   }
   ```

## 📝 Notes

- Seat locks expire after 10 minutes (configurable via `SEAT_LOCK_DURATION` env var)
- Expired locks are cleaned up every 5 minutes via cron job
- The system supports both registered users and guest bookings
- All timestamps are stored in UTC

## 🤝 Contributing

This is a learning project. Feel free to extend it with:
- User authentication
- Payment integration
- Email notifications
- Booking cancellation
- Admin dashboard
- Mobile app

## 📄 License

This project is for educational purposes.

