/**
 * Booking Service
 * Handles booking logic including intermediate stop bookings and dynamic pricing
 */

const { query, getClient } = require('../database/db');
const { lockSeat, releaseSeatLock } = require('../middleware/seatLock');

/**
 * Calculate fare for a booking between two stops
 * @param {string} tripId - Trip ID
 * @param {string} seatId - Seat ID
 * @param {string} fromStopId - Starting stop ID
 * @param {string} toStopId - Destination stop ID
 * @returns {Promise<Object>} Fare calculation
 */
async function calculateFare(tripId, seatId, fromStopId, toStopId) {
  // Get trip base price
  const tripQuery = `
    SELECT t.base_price, t.route_id
    FROM trips t
    WHERE t.trip_id = $1
  `;
  const tripResult = await query(tripQuery, [tripId]);
  
  if (tripResult.rows.length === 0) {
    throw new Error('Trip not found');
  }
  
  const { base_price: basePrice, route_id: routeId } = tripResult.rows[0];
  
  // Get stop information
  const stopsQuery = `
    SELECT 
      rs1.stop_order as from_order,
      rs1.distance_from_source_km as from_distance,
      rs2.stop_order as to_order,
      rs2.distance_from_source_km as to_distance
    FROM route_stops rs1
    JOIN route_stops rs2 ON rs2.route_id = rs1.route_id
    WHERE rs1.stop_id = $1 AND rs2.stop_id = $2
      AND rs1.route_id = $3
      AND rs2.stop_order > rs1.stop_order
  `;
  
  const stopsResult = await query(stopsQuery, [fromStopId, toStopId, routeId]);
  
  if (stopsResult.rows.length === 0) {
    throw new Error('Invalid stop combination');
  }
  
  const { from_order, from_distance, to_order, to_distance } = stopsResult.rows[0];
  const distance = parseFloat(to_distance) - parseFloat(from_distance);
  
  // Get segment pricing for the route
  const segmentQuery = `
    SELECT price_per_km
    FROM segment_pricing
    WHERE route_id = $1
      AND from_stop_order <= $2
      AND to_stop_order >= $3
    ORDER BY from_stop_order, to_stop_order
  `;
  
  const segmentResult = await query(segmentQuery, [routeId, from_order, to_order]);
  
  // Calculate average price per km (or use default if no segment pricing)
  let pricePerKm = parseFloat(basePrice) / parseFloat(tripResult.rows[0].total_distance_km || 1);
  
  if (segmentResult.rows.length > 0) {
    // Use average of applicable segments
    const totalPricePerKm = segmentResult.rows.reduce((sum, row) => 
      sum + parseFloat(row.price_per_km), 0
    );
    pricePerKm = totalPricePerKm / segmentResult.rows.length;
  }
  
  // Base fare for the distance
  let fare = pricePerKm * distance;
  
  // Get seat-specific pricing multiplier
  const seatPricingQuery = `
    SELECT price_multiplier, additional_price
    FROM trip_seat_pricing
    WHERE trip_id = $1 AND seat_id = $2
  `;
  
  const seatPricingResult = await query(seatPricingQuery, [tripId, seatId]);
  
  if (seatPricingResult.rows.length > 0) {
    const { price_multiplier, additional_price } = seatPricingResult.rows[0];
    fare = (fare * parseFloat(price_multiplier)) + parseFloat(additional_price);
  }
  
  return {
    basePrice: parseFloat(basePrice),
    distance: distance,
    pricePerKm: pricePerKm,
    fare: Math.round(fare * 100) / 100, // Round to 2 decimal places
    fromStopId,
    toStopId
  };
}

/**
 * Check seat availability for a trip between two stops
 * @param {string} tripId - Trip ID
 * @param {string} fromStopId - Starting stop ID
 * @param {string} toStopId - Destination stop ID
 */
async function checkSeatAvailability(tripId, fromStopId, toStopId) {
  // Get all seats for the trip's bus
  const seatsQuery = `
    SELECT 
      s.seat_id,
      s.seat_number,
      s.seat_type,
      s.row_number,
      s.column_number,
      CASE 
        -- Check for any booking (confirmed or pending) that overlaps with requested segment
        WHEN EXISTS (
          SELECT 1 FROM bookings b
          INNER JOIN trips t_booking ON t_booking.trip_id = b.trip_id
          INNER JOIN route_stops rs_booking_from ON rs_booking_from.stop_id = b.from_stop_id 
            AND rs_booking_from.route_id = t_booking.route_id
          INNER JOIN route_stops rs_booking_to ON rs_booking_to.stop_id = b.to_stop_id 
            AND rs_booking_to.route_id = t_booking.route_id
          INNER JOIN trips t_req ON t_req.trip_id = $1
          INNER JOIN route_stops rs_req_from ON rs_req_from.stop_id = $3 
            AND rs_req_from.route_id = t_req.route_id
          INNER JOIN route_stops rs_req_to ON rs_req_to.stop_id = $2 
            AND rs_req_to.route_id = t_req.route_id
          WHERE b.trip_id = $1 
            AND b.seat_id = s.seat_id
            AND b.booking_status IN ('confirmed', 'pending')
            AND (
              -- Booking overlaps with requested segment if they share any common travel segment
              -- Key concept: If booking ends at stop X, passenger gets off at X, so seat is available FROM stop X
              -- So if booking is A->B and request is B->C, they DON'T overlap (seat available at B)
              -- Overlap occurs when: booking_from < request_to AND booking_to > request_from
              -- This means: booking starts before request ends AND booking ends after request starts
              -- Example: Mumbai(1)->Pune(2) vs Pune(2)->Bangalore(3)
              --   1 < 3 ✓ AND 2 > 2 ✗ = NO OVERLAP (correct - seat available at Pune)
              -- Example: Mumbai(1)->Pune(2) vs Mumbai(1)->Bangalore(3)  
              --   1 < 3 ✓ AND 2 > 1 ✓ = OVERLAP (correct - both start at Mumbai)
              -- Example: Mumbai(1)->Bangalore(3) vs Pune(2)->Hubli(4)
              --   1 < 4 ✓ AND 3 > 2 ✓ = OVERLAP (correct - Pune and Bangalore are in both)
              (rs_booking_from.stop_order < rs_req_to.stop_order AND rs_booking_to.stop_order > rs_req_from.stop_order)
            )
        ) THEN 'booked'
        WHEN EXISTS (
          SELECT 1 FROM seat_locks sl
          WHERE sl.trip_id = $1 
            AND sl.seat_id = s.seat_id
            AND sl.is_active = true
            AND sl.expires_at > CURRENT_TIMESTAMP
        ) THEN 'locked'
        ELSE 'available'
      END as status
    FROM seats s
    JOIN trips t ON t.bus_id = s.bus_id
    WHERE t.trip_id = $1
      AND s.is_active = true
    ORDER BY s.seat_type, s.row_number, s.column_number
  `;
  
  const result = await query(seatsQuery, [tripId, toStopId, fromStopId]);
  return result.rows;
}

/**
 * Create a booking
 * @param {Object} bookingData - Booking information
 */
async function createBooking(bookingData) {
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
  } = bookingData;
  
  const client = await getClient();
  
  try {
    await client.query('BEGIN');
    
    // Verify lock is still valid
    const lockCheck = await client.query(
      `SELECT lock_id, expires_at FROM seat_locks 
       WHERE lock_id = $1 AND is_active = true AND expires_at > CURRENT_TIMESTAMP`,
      [lockId]
    );
    
    if (lockCheck.rows.length === 0) {
      throw new Error('Seat lock expired or invalid');
    }
    
    // Check if seat is already booked for an overlapping segment (double-check)
    // Use the exact same logic as checkSeatAvailability to ensure consistency
    // This query structure matches checkSeatAvailability exactly
    // IMPORTANT: We check for overlap where segments share at least one common stop
    // If booking A->B and request B->C, they DON'T overlap (seat available at B)
    const bookingCheck = await client.query(
      `SELECT 
         b.booking_id,
         rs_booking_from.stop_order as booking_from_order,
         rs_booking_to.stop_order as booking_to_order,
         rs_new_from.stop_order as new_from_order,
         rs_new_to.stop_order as new_to_order
       FROM bookings b
       INNER JOIN trips t_booking ON t_booking.trip_id = b.trip_id
       INNER JOIN route_stops rs_booking_from ON rs_booking_from.stop_id = b.from_stop_id 
         AND rs_booking_from.route_id = t_booking.route_id
       INNER JOIN route_stops rs_booking_to ON rs_booking_to.stop_id = b.to_stop_id 
         AND rs_booking_to.route_id = t_booking.route_id
       INNER JOIN trips t_new ON t_new.trip_id = $1
       INNER JOIN route_stops rs_new_from ON rs_new_from.stop_id = $3 
         AND rs_new_from.route_id = t_new.route_id
       INNER JOIN route_stops rs_new_to ON rs_new_to.stop_id = $4 
         AND rs_new_to.route_id = t_new.route_id
       WHERE b.trip_id = $1 
         AND b.seat_id = $2 
         AND b.booking_status IN ('confirmed', 'pending')
         AND t_booking.route_id = t_new.route_id
         AND (
           -- Overlap condition: booking_from < request_to AND booking_to > request_from
           -- This means: existing booking starts before new booking ends 
           -- AND existing booking ends after new booking starts
           -- Key: If booking_to = request_from, they DON'T overlap (seat available at that stop)
           -- Example: Mumbai(1)->Pune(2) vs Pune(2)->Bangalore(3): 1<3 ✓ AND 2>2 ✗ = NO OVERLAP ✓
           (rs_booking_from.stop_order < rs_new_to.stop_order AND rs_booking_to.stop_order > rs_new_from.stop_order)
         )
       LIMIT 1`,
      [tripId, seatId, fromStopId, toStopId]
    );
    
    // Debug logging - log all bookings for this seat to understand what's happening
    if (bookingCheck.rows.length > 0) {
      const overlap = bookingCheck.rows[0];
      console.log('=== OVERLAP DETECTED - DEBUG INFO ===');
      console.log('Booking being checked:', {
        tripId,
        seatId,
        fromStopId,
        toStopId
      });
      console.log('Overlap details:', {
        booking_id: overlap.booking_id,
        booking_from_order: overlap.booking_from_order,
        booking_to_order: overlap.booking_to_order,
        new_from_order: overlap.new_from_order,
        new_to_order: overlap.new_to_order,
        condition1: `${overlap.booking_from_order} < ${overlap.new_to_order} = ${overlap.booking_from_order < overlap.new_to_order}`,
        condition2: `${overlap.booking_to_order} > ${overlap.new_from_order} = ${overlap.booking_to_order > overlap.new_from_order}`,
        should_overlap: (overlap.booking_from_order < overlap.new_to_order) && (overlap.booking_to_order > overlap.new_from_order)
      });
      
      // Let's also query all bookings for this seat to see what's there
      const allBookingsQuery = await client.query(
        `SELECT 
           b.booking_id,
           b.from_stop_id,
           b.to_stop_id,
           b.booking_status,
           rs_from.stop_order as from_order,
           rs_to.stop_order as to_order,
           rs_from.stop_name as from_name,
           rs_to.stop_name as to_name
         FROM bookings b
         INNER JOIN trips t ON t.trip_id = b.trip_id
         INNER JOIN route_stops rs_from ON rs_from.stop_id = b.from_stop_id AND rs_from.route_id = t.route_id
         INNER JOIN route_stops rs_to ON rs_to.stop_id = b.to_stop_id AND rs_to.route_id = t.route_id
         WHERE b.trip_id = $1 AND b.seat_id = $2 AND b.booking_status IN ('confirmed', 'pending')
         ORDER BY rs_from.stop_order`,
        [tripId, seatId]
      );
      console.log('All existing bookings for this seat:', allBookingsQuery.rows);
      console.log('=====================================');
      
      throw new Error('Seat is already booked for an overlapping segment');
    }
    
    // Calculate fare
    const fareInfo = await calculateFare(tripId, seatId, fromStopId, toStopId);
    
    // Create booking (status: pending, payment_status: pending)
    const bookingQuery = `
      INSERT INTO bookings (
        trip_id, seat_id, user_id, passenger_name, passenger_email, 
        passenger_phone, from_stop_id, to_stop_id, booking_date, booking_time, 
        fare_amount, booking_status, payment_status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_DATE, CURRENT_TIME, $9, 'pending', 'pending')
      RETURNING booking_id, booking_date, booking_time, fare_amount, booking_status, payment_status
    `;
    
    const bookingResult = await client.query(bookingQuery, [
      tripId,
      seatId,
      userId,
      passengerName,
      passengerEmail,
      passengerPhone,
      fromStopId,
      toStopId,
      fareInfo.fare
    ]);
    
    // Release the lock by deleting it (not just marking inactive)
    // This prevents unique constraint violations when creating new locks
    await client.query(
      `DELETE FROM seat_locks WHERE lock_id = $1`,
      [lockId]
    );
    
    await client.query('COMMIT');
    
    return {
      bookingId: bookingResult.rows[0].booking_id,
      bookingDate: bookingResult.rows[0].booking_date,
      bookingTime: bookingResult.rows[0].booking_time,
      fareAmount: bookingResult.rows[0].fare_amount,
      bookingStatus: bookingResult.rows[0].booking_status,
      paymentStatus: bookingResult.rows[0].payment_status,
      ...fareInfo
    };
    
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get booking details
 * @param {string} bookingId - Booking ID
 */
async function getBookingDetails(bookingId) {
  const queryText = `
    SELECT 
      b.booking_id,
      b.passenger_name,
      b.passenger_email,
      b.passenger_phone,
      b.booking_date,
      b.booking_time,
      b.fare_amount,
      b.booking_status,
      b.payment_status,
      b.ticket_number,
      s.seat_number,
      s.seat_type,
      bus.bus_number,
      r.route_name,
      r.source_city,
      r.destination_city,
      t.departure_date,
      t.departure_time,
      rs1.stop_name as from_stop,
      rs2.stop_name as to_stop
    FROM bookings b
    JOIN seats s ON s.seat_id = b.seat_id
    JOIN trips t ON t.trip_id = b.trip_id
    JOIN buses bus ON bus.bus_id = t.bus_id
    JOIN routes r ON r.route_id = t.route_id
    JOIN route_stops rs1 ON rs1.stop_id = b.from_stop_id
    JOIN route_stops rs2 ON rs2.stop_id = b.to_stop_id
    WHERE b.booking_id = $1
  `;
  
  const result = await query(queryText, [bookingId]);
  return result.rows[0];
}

module.exports = {
  calculateFare,
  checkSeatAvailability,
  createBooking,
  getBookingDetails,
};

