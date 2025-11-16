# 🚀 Quick Setup Guide

## Prerequisites

- **Node.js** (v14 or higher) - [Download](https://nodejs.org/)
- **PostgreSQL** (v12 or higher) - [Download](https://www.postgresql.org/download/)
- **npm** (comes with Node.js)

## Step-by-Step Setup

### 1. Install Dependencies

```bash
# From project root
npm run install-all
```

This will install dependencies for:
- Root package.json
- server/package.json
- client/package.json

### 2. Set Up PostgreSQL Database

#### Option A: Using psql (Command Line)

```bash
# # Connect to PostgreSQL
# psql -U postgres

# # Create database
# CREATE DATABASE bus_booking_db;

# # Exit psql
# \qx
```
### 2. Create Database
Open PostgreSQL command line (psql) or pgAdmin and run:
```sql
CREATE DATABASE bus_ticketing; //bus_ticketing_db
```

#### Option B: Using pgAdmin (GUI)

1. Open pgAdmin
2. Right-click on "Databases"
3. Select "Create" → "Database"
4. Name: `bus_booking_db`
5. Click "Save"

### 3. Configure Environment Variables

Create `server/.env` file:

```bash
cd server
cp .env.example .env
```

Edit `server/.env` with your database credentials:

```env
# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=bus_booking_db
DB_USER=postgres
DB_PASSWORD=your_postgres_password

# Server Configuration
PORT=5000
NODE_ENV=development

# JWT Configuration (optional for now)
JWT_SECRET=your_jwt_secret_key_here

# Seat Lock Configuration (in minutes)
SEAT_LOCK_DURATION=10
```

### 4. Run Database Migrations

```bash
cd server
npm run migrate
```

This will:
- Create all database tables
- Set up indexes and constraints
- Insert sample data

### 5. Start the Application

#### Option A: Run Both Together (Recommended)

From project root:
```bash
npm run dev
```

This starts both backend (port 5000) and frontend (port 3000) concurrently.

#### Option B: Run Separately

**Terminal 1 - Backend:**
```bash
cd server
npm run dev
```

**Terminal 2 - Frontend:**
```bash
cd client
npm start
```

### 6. Access the Application

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:5000
- **API Health Check**: http://localhost:5000/health

## Testing the System

### 1. Search for Trips

1. Go to http://localhost:3000
2. Enter:
   - From: `Mumbai`
   - To: `Delhi`
   - Date: Select a future date
3. Click "Search Buses"

### 2. Book a Seat

1. Click "Select Seats" on any trip
2. Select From/To stops
3. Click on an available seat (green)
4. Fill passenger details
5. Confirm booking

### 3. Test API Directly

```bash
# Get all routes
curl http://localhost:5000/api/routes

# Search trips
curl http://localhost:5000/api/trips/search/Mumbai/Delhi/2024-12-20

# Get trip details
curl http://localhost:5000/api/trips/{trip_id}
```

## Troubleshooting

### Database Connection Error

**Error**: `Connection refused` or `password authentication failed`

**Solution**:
1. Check PostgreSQL is running: `pg_isready`
2. Verify credentials in `server/.env`
3. Check PostgreSQL allows local connections (check `pg_hba.conf`)

### Port Already in Use

**Error**: `Port 5000 is already in use`

**Solution**:
1. Change `PORT` in `server/.env`
2. Or kill the process using port 5000:
   ```bash
   # Windows
   netstat -ano | findstr :5000
   taskkill /PID <PID> /F
   
   # Mac/Linux
   lsof -ti:5000 | xargs kill
   ```

### Migration Fails

**Error**: `relation already exists`

**Solution**:
1. Drop and recreate database:
   ```sql
   DROP DATABASE bus_booking_db;
   CREATE DATABASE bus_booking_db;
   ```
2. Run migration again

### Frontend Can't Connect to Backend

**Error**: `Network Error` or `CORS error`

**Solution**:
1. Ensure backend is running on port 5000
2. Check `client/package.json` has `"proxy": "http://localhost:5000"`
3. Restart both frontend and backend

## Sample Data

After migration, you'll have:

- **2 Routes**: Mumbai-Delhi, Bangalore-Chennai
- **3 Buses**: BUS-001 (40 seats), BUS-002 (30 sleeper), BUS-003 (35 mixed)
- **3 Trips**: Sample trips for testing
- **Multiple Stops**: Intermediate stops for each route

## Next Steps

1. **Explore the Code**: Check `DOCUMENTATION.md` for detailed explanations
2. **Read API Docs**: See `README.md` for API endpoints
3. **Customize**: Modify seat lock duration, add more routes, etc.
4. **Extend**: Add features like user authentication, payments, etc.

## Development Tips

- **Hot Reload**: Both frontend and backend support hot reload
- **Database Changes**: Modify `server/database/schema.sql` and re-run migration
- **API Testing**: Use Postman or curl for API testing
- **Logs**: Check console for server logs and errors

## Production Deployment

For production:

1. Set `NODE_ENV=production`
2. Build frontend: `cd client && npm run build`
3. Use process manager (PM2): `pm2 start server/index.js`
4. Set up reverse proxy (Nginx)
5. Use environment-specific database
6. Enable HTTPS
7. Set up monitoring and logging

---

**Need Help?** Check `DOCUMENTATION.md` for detailed explanations of all concepts!

