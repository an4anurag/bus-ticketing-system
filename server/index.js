/**
 * Bus Booking System - Backend Server
 * Node.js + Express + PostgreSQL
 */

const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
require('dotenv').config();

const { cleanupExpiredLocks } = require('./middleware/seatLock');

// Import routes
const routesRouter = require('./routes/routes');
const tripsRouter = require('./routes/trips');
const seatsRouter = require('./routes/seats');
const bookingsRouter = require('./routes/bookings');
const paymentsRouter = require('./routes/payments');
const ticketsRouter = require('./routes/tickets');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    service: 'Bus Booking System API'
  });
});

// API Routes
app.use('/api/routes', routesRouter);
app.use('/api/trips', tripsRouter);
app.use('/api/seats', seatsRouter);
app.use('/api/bookings', bookingsRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/tickets', ticketsRouter);

// Cleanup expired locks every 5 minutes
cron.schedule('*/5 * * * *', async () => {
  try {
    const result = await cleanupExpiredLocks();
    console.log(`🧹 Cleaned up ${result.cleaned} expired seat locks`);
  } catch (error) {
    console.error('Error cleaning up expired locks:', error);
  }
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚌 Bus Booking System API running on port ${PORT}`);
  console.log(`📅 Environment: ${process.env.NODE_ENV || 'development'}`);
  // console.log(`🔒 Seat lock duration: ${process.env.SEAT_LOCK_DURATION || 10} minutes`);
});

module.exports = app;

