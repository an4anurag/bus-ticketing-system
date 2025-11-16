/**
 * Payment Service
 * Handles payment processing (mock payment gateway)
 */

const { query, getClient } = require('../database/db');
const { v4: uuidv4 } = require('uuid');

/**
 * Process payment for a booking
 * @param {string} bookingId - Booking ID
 * @param {string} paymentMethod - Payment method (card, upi, wallet, etc.)
 * @param {Object} paymentDetails - Payment details (card number, etc.)
 * @returns {Promise<Object>} Payment result
 */
async function processPayment(bookingId, paymentMethod, paymentDetails = {}) {
  const client = await getClient();
  
  try {
    await client.query('BEGIN');
    
    // Get booking details
    const bookingQuery = `
      SELECT 
        b.booking_id,
        b.fare_amount,
        b.payment_status,
        b.booking_status
      FROM bookings b
      WHERE b.booking_id = $1
    `;
    
    const bookingResult = await client.query(bookingQuery, [bookingId]);
    
    if (bookingResult.rows.length === 0) {
      throw new Error('Booking not found');
    }
    
    const booking = bookingResult.rows[0];
    
    // Check if already paid
    if (booking.payment_status === 'completed') {
      throw new Error('Payment already completed for this booking');
    }
    
    // Check if booking is cancelled
    if (booking.booking_status === 'cancelled') {
      throw new Error('Cannot process payment for cancelled booking');
    }
    
    // Simulate payment gateway call (mock)
    const paymentResult = await simulatePaymentGateway({
      amount: parseFloat(booking.fare_amount),
      bookingId,
      paymentMethod,
      ...paymentDetails
    });
    
    // Generate transaction ID
    const transactionId = `TXN${Date.now()}${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
    
    // Create payment record
    const paymentQuery = `
      INSERT INTO payments (
        booking_id,
        amount,
        payment_method,
        payment_status,
        transaction_id,
        payment_gateway_response,
        paid_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING payment_id, transaction_id, payment_status
    `;
    
    const paymentResult_db = await client.query(paymentQuery, [
      bookingId,
      booking.fare_amount,
      paymentMethod,
      paymentResult.status,
      transactionId,
      JSON.stringify(paymentResult),
      paymentResult.status === 'completed' ? new Date() : null
    ]);
    
    // Update booking payment status
    let ticketNumber = null;
    if (paymentResult.status === 'completed') {
      // Generate ticket number
      ticketNumber = generateTicketNumber(bookingId);
      
      await client.query(
        `UPDATE bookings 
         SET payment_status = 'completed',
             booking_status = 'confirmed',
             ticket_number = $1
         WHERE booking_id = $2`,
        [ticketNumber, bookingId]
      );
    } else {
      await client.query(
        `UPDATE bookings 
         SET payment_status = 'failed'
         WHERE booking_id = $1`,
        [bookingId]
      );
    }
    
    await client.query('COMMIT');
    
    return {
      paymentId: paymentResult_db.rows[0].payment_id,
      transactionId: paymentResult_db.rows[0].transaction_id,
      status: paymentResult_db.rows[0].payment_status,
      amount: booking.fare_amount,
      ticketNumber: ticketNumber
    };
    
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Simulate payment processing (Mock Payment System)
 * This is a simple mock payment system - no real payment gateway integration
 * Always succeeds for demonstration purposes
 * You can modify the success rate or add validation logic as needed
 */
async function simulatePaymentGateway(paymentData) {
  // Simulate network delay (1 second)
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  // Mock payment: Always succeeds (100% success rate)
  // You can change this to add failure scenarios for testing
  const success = true; // Set to false to test failure scenarios
  
  if (success) {
    return {
      status: 'completed',
      message: 'Payment successful',
      gatewayResponse: {
        success: true,
        paymentId: `MOCK${Date.now()}`,
        timestamp: new Date().toISOString(),
        note: 'This is a mock payment - no real transaction occurred'
      }
    };
  } else {
    return {
      status: 'failed',
      message: 'Payment failed. Please try again.',
      gatewayResponse: {
        success: false,
        error: 'Payment simulation failed',
        timestamp: new Date().toISOString()
      }
    };
  }
}

/**
 * Generate unique ticket number
 * Format: BT-YYYYMMDD-XXXXX
 */
function generateTicketNumber(bookingId) {
  const date = new Date();
  const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
  const randomStr = Math.random().toString(36).substr(2, 5).toUpperCase();
  return `BT-${dateStr}-${randomStr}`;
}

/**
 * Get payment details for a booking
 * @param {string} bookingId - Booking ID
 */
async function getPaymentDetails(bookingId) {
  const queryText = `
    SELECT 
      p.payment_id,
      p.amount,
      p.payment_method,
      p.payment_status,
      p.transaction_id,
      p.paid_at,
      p.created_at
    FROM payments p
    WHERE p.booking_id = $1
    ORDER BY p.created_at DESC
    LIMIT 1
  `;
  
  const result = await query(queryText, [bookingId]);
  return result.rows[0];
}

module.exports = {
  processPayment,
  getPaymentDetails,
  generateTicketNumber
};

