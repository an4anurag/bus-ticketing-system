/**
 * Bookings API endpoints
 */

const express = require('express');
const router = express.Router();
const bookingService = require('../services/bookingService');

// Create a new booking
router.post('/', async (req, res) => {
  try {
    const {
      tripId,
      seatId,
      lockId,
      userId,
      passengerName,
      passengerEmail,
      passengerPhone,
      fromStopId,
      toStopId
    } = req.body;
    
    // Validation
    if (!tripId || !seatId || !lockId || !passengerName || !passengerPhone || !fromStopId || !toStopId) {
      return res.status(400).json({ 
        error: 'Missing required fields: tripId, seatId, lockId, passengerName, passengerPhone, fromStopId, toStopId' 
      });
    }
    
    const booking = await bookingService.createBooking({
      tripId,
      seatId,
      lockId,
      userId: userId || null,
      passengerName,
      passengerEmail: passengerEmail || null,
      passengerPhone,
      fromStopId,
      toStopId
    });
    
    res.status(201).json({
      success: true,
      booking
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Get booking details
router.get('/:bookingId', async (req, res) => {
  try {
    const { bookingId } = req.params;
    
    const booking = await bookingService.getBookingDetails(bookingId);
    
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found' });
    }
    
    res.json(booking);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

