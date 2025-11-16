/**
 * Seats API endpoints
 */

const express = require('express');
const router = express.Router();
const bookingService = require('../services/bookingService');
const seatLockService = require('../middleware/seatLock');

// Get seat availability for a trip between two stops
router.get('/availability/:tripId', async (req, res) => {
  try {
    const { tripId } = req.params;
    const { fromStopId, toStopId } = req.query;
    
    if (!fromStopId || !toStopId) {
      return res.status(400).json({ 
        error: 'fromStopId and toStopId are required' 
      });
    }
    
    const availability = await bookingService.checkSeatAvailability(
      tripId, 
      fromStopId, 
      toStopId
    );
    
    res.json(availability);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Lock a seat
router.post('/lock', async (req, res) => {
  try {
    const { tripId, seatId, userId, sessionId } = req.body;
    console.log(tripId, seatId, userId, sessionId);
    if (!tripId || !seatId) {
      return res.status(400).json({ 
        error: 'tripId and seatId are required' 
      });
    }
    
    const lockInfo = await seatLockService.lockSeat(
      tripId, 
      seatId, 
      userId || null, 
      sessionId || null
    );
    console.log(lockInfo);
    res.json({
      success: true,
      ...lockInfo
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Release a seat lock
router.post('/unlock', async (req, res) => {
  try {
    const { lockId, userId, sessionId } = req.body;
    
    if (!lockId) {
      return res.status(400).json({ error: 'lockId is required' });
    }
    
    const result = await seatLockService.releaseSeatLock(
      lockId, 
      userId || null, 
      sessionId || null
    );
    
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Calculate fare for a booking
router.post('/calculate-fare', async (req, res) => {
  try {
    const { tripId, seatId, fromStopId, toStopId } = req.body;
    
    if (!tripId || !seatId || !fromStopId || !toStopId) {
      return res.status(400).json({ 
        error: 'tripId, seatId, fromStopId, and toStopId are required' 
      });
    }
    
    const fareInfo = await bookingService.calculateFare(
      tripId, 
      seatId, 
      fromStopId, 
      toStopId
    );
    
    res.json(fareInfo);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;

