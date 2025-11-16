/**
 * Payments API endpoints
 */

const express = require('express');
const router = express.Router();
const paymentService = require('../services/paymentService');

// Process payment for a booking
router.post('/process', async (req, res) => {
  try {
    const { bookingId, paymentMethod, paymentDetails } = req.body;
    
    if (!bookingId || !paymentMethod) {
      return res.status(400).json({ 
        error: 'bookingId and paymentMethod are required' 
      });
    }
    
    const paymentResult = await paymentService.processPayment(
      bookingId, 
      paymentMethod, 
      paymentDetails || {}
    );
    
    res.json({
      success: true,
      ...paymentResult
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Get payment details for a booking
router.get('/booking/:bookingId', async (req, res) => {
  try {
    const { bookingId } = req.params;
    
    const payment = await paymentService.getPaymentDetails(bookingId);
    
    if (!payment) {
      return res.status(404).json({ error: 'Payment not found' });
    }
    
    res.json(payment);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

