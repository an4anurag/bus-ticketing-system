/**
 * Seat Locking Middleware
 * Implements pessimistic locking for seat reservations
 */

const { query, getClient } = require('../database/db');
const SEAT_LOCK_DURATION = parseInt(process.env.SEAT_LOCK_DURATION || '5'); // minutes (default 5 for payment)

/**
 * Lock a seat for a specific trip
 * Uses pessimistic locking with row-level locking in PostgreSQL
 * @param {string} tripId - Trip ID
 * @param {string} seatId - Seat ID
 * @param {string} userId - User ID (optional)
 * @param {string} sessionId - Session ID for anonymous users
 * @returns {Promise<Object>} Lock information
 */
async function lockSeat(tripId, seatId, userId = null, sessionId = null) {
  const client = await getClient();
  
  try {
    await client.query('BEGIN');
    
    // First, validate that the seat belongs to the bus assigned to this trip
    const validateQuery = `
      SELECT 
        t.trip_id,
        t.bus_id,
        s.seat_id,
        s.bus_id as seat_bus_id
      FROM trips t
      JOIN seats s ON s.seat_id = $2
      WHERE t.trip_id = $1
        AND t.is_active = true
        AND s.is_active = true
        AND t.bus_id = s.bus_id
    `;
    
    const validateResult = await client.query(validateQuery, [tripId, seatId]);
    console.log("validateResult", validateResult.rows);
    
    if (validateResult.rows.length === 0) {
      await client.query('ROLLBACK');
      throw new Error('Seat does not belong to the bus assigned to this trip or trip/seat is inactive');
    }
    
    // Check if seat is already booked for an overlapping segment
    // NOTE: This function doesn't have fromStopId/toStopId, so we can't check overlap here
    // The overlap check will be done in createBooking with the actual segment information
    // For now, we'll just check if there's ANY confirmed booking (this is a basic check)
    // The detailed overlap check happens later in createBooking
    // This is acceptable because lockSeat is called when user clicks "Proceed to Passenger Details"
    // and at that point, the segment is already validated in checkSeatAvailability
    const bookingCheckQuery = `
      SELECT booking_id
      FROM bookings
      WHERE trip_id = $1 
        AND seat_id = $2 
        AND booking_status = 'confirmed'
      LIMIT 1
    `;
    
    const bookingCheckResult = await client.query(bookingCheckQuery, [tripId, seatId]);
    
    // Note: We're not rejecting here for confirmed bookings because:
    // 1. The overlap check happens in createBooking with actual segment info
    // 2. A seat can be booked for non-overlapping segments (e.g., Mumbai->Pune and Pune->Bangalore)
    // 3. checkSeatAvailability already validated the segment before lockSeat is called
    // So we'll let the lock proceed, and createBooking will do the proper overlap check
    // if (bookingCheckResult.rows.length > 0) {
    //   await client.query('ROLLBACK');
    //   throw new Error('Seat is already booked');
    // }
    
    // IMPORTANT: Clean up expired locks FIRST (before checking for active locks)
    // DELETE expired/inactive locks to prevent unique constraint violations
    // The unique constraint is on (trip_id, seat_id, is_active), so we need to delete old inactive locks
    // before creating new active ones to avoid conflicts
    const deleteExpiredResult = await client.query(
      `DELETE FROM seat_locks 
       WHERE trip_id = $1 
         AND seat_id = $2 
         AND (
           (is_active = true AND (expires_at < CURRENT_TIMESTAMP OR locked_at < CURRENT_TIMESTAMP - INTERVAL '${SEAT_LOCK_DURATION + 5} minutes'))
           OR is_active = false
         )
       RETURNING lock_id`,
      [tripId, seatId]
    );
    
    if (deleteExpiredResult.rows.length > 0) {
      console.log(`Deleted ${deleteExpiredResult.rows.length} expired/inactive lock(s) for trip ${tripId}, seat ${seatId}`);
    }
    
    // Now check for ANY active lock (after cleanup)
    // Use SELECT FOR UPDATE to prevent race conditions
    const lockCheckQuery = `
      SELECT 
        lock_id,
        expires_at,
        is_active,
        session_id
      FROM seat_locks
      WHERE trip_id = $1 
        AND seat_id = $2 
        AND is_active = true
      FOR UPDATE
      LIMIT 1
    `;
    
    const lockCheckResult = await client.query(lockCheckQuery, [tripId, seatId]);
    
    if (lockCheckResult.rows.length > 0) {
      const existingLock = lockCheckResult.rows[0];
      
      // Check if lock is expired (shouldn't happen after cleanup, but double-check)
      if (new Date(existingLock.expires_at) <= new Date()) {
        // Delete expired lock instead of just marking inactive
        await client.query(
          'DELETE FROM seat_locks WHERE lock_id = $1',
          [existingLock.lock_id]
        );
      } else {
        // Lock is still valid - check if same session
        const sameSession = (existingLock.session_id === sessionId) || 
                           (existingLock.session_id === null && sessionId === null);
        
        if (!sameSession) {
          await client.query('ROLLBACK');
          throw new Error('Seat is currently locked by another user');
        }
        
        // Same session - update existing lock expiry
        const updateQuery = `
          UPDATE seat_locks
          SET expires_at = CURRENT_TIMESTAMP + INTERVAL '${SEAT_LOCK_DURATION} minutes',
              locked_at = CURRENT_TIMESTAMP
          WHERE lock_id = $1
          RETURNING lock_id, locked_at, expires_at
        `;
        const updateResult = await client.query(updateQuery, [existingLock.lock_id]);
        
        await client.query('COMMIT');
        
        return {
          lockId: updateResult.rows[0].lock_id,
          lockedAt: updateResult.rows[0].locked_at,
          expiresAt: updateResult.rows[0].expires_at,
          durationMinutes: SEAT_LOCK_DURATION
        };
      }
    }
    
    // No active lock exists - create new one
    // Use INSERT ... ON CONFLICT to handle race conditions
    // The unique constraint is on (trip_id, seat_id, is_active)
    // If conflict occurs, update only if same session or expired
    try {
      const lockQuery = `
        INSERT INTO seat_locks (trip_id, seat_id, user_id, session_id, expires_at, is_active)
        VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP + INTERVAL '${SEAT_LOCK_DURATION} minutes', true)
        ON CONFLICT (trip_id, seat_id, is_active) 
        DO UPDATE SET
          expires_at = CURRENT_TIMESTAMP + INTERVAL '${SEAT_LOCK_DURATION} minutes',
          locked_at = CURRENT_TIMESTAMP,
          session_id = EXCLUDED.session_id,
          user_id = EXCLUDED.user_id
        WHERE (seat_locks.session_id = $4 OR (seat_locks.session_id IS NULL AND $4 IS NULL))
           OR seat_locks.expires_at < CURRENT_TIMESTAMP
        RETURNING lock_id, locked_at, expires_at, session_id
      `;
      
      const lockResult = await client.query(lockQuery, [tripId, seatId, userId, sessionId]);
      
      // If no rows returned, the WHERE clause prevented update (different session and not expired)
      if (lockResult.rows.length === 0) {
        // Re-check the lock to see what happened
        const recheckLock = await client.query(
          `SELECT lock_id, session_id, expires_at, is_active, locked_at
           FROM seat_locks 
           WHERE trip_id = $1 AND seat_id = $2 AND is_active = true
           FOR UPDATE`,
          [tripId, seatId]
        );
        
        if (recheckLock.rows.length > 0) {
          const existing = recheckLock.rows[0];
          const sameSession = (existing.session_id === sessionId) || 
                             (existing.session_id === null && sessionId === null);
          const isExpired = new Date(existing.expires_at) <= new Date();
          
          if (!sameSession && !isExpired) {
            await client.query('ROLLBACK');
            throw new Error('Seat is currently locked by another user');
          }
          
          // Either same session or expired - update it
          const updateQuery = `
            UPDATE seat_locks
            SET expires_at = CURRENT_TIMESTAMP + INTERVAL '${SEAT_LOCK_DURATION} minutes',
                locked_at = CURRENT_TIMESTAMP,
                session_id = $3,
                user_id = $4
            WHERE lock_id = $1
            RETURNING lock_id, locked_at, expires_at
          `;
          const updateResult = await client.query(updateQuery, [
            existing.lock_id, 
            sessionId, 
            userId
          ]);
          
          await client.query('COMMIT');
          
          return {
            lockId: updateResult.rows[0].lock_id,
            lockedAt: updateResult.rows[0].locked_at,
            expiresAt: updateResult.rows[0].expires_at,
            durationMinutes: SEAT_LOCK_DURATION
          };
        } else {
          // No lock found - retry insert (shouldn't happen, but handle it)
          const retryInsert = await client.query(
            `INSERT INTO seat_locks (trip_id, seat_id, user_id, session_id, expires_at, is_active)
             VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP + INTERVAL '${SEAT_LOCK_DURATION} minutes', true)
             RETURNING lock_id, locked_at, expires_at`,
            [tripId, seatId, userId, sessionId]
          );
          
          await client.query('COMMIT');
          
          return {
            lockId: retryInsert.rows[0].lock_id,
            lockedAt: retryInsert.rows[0].locked_at,
            expiresAt: retryInsert.rows[0].expires_at,
            durationMinutes: SEAT_LOCK_DURATION
          };
        }
      }
      
      // Successfully inserted or updated
      await client.query('COMMIT');
      
      return {
        lockId: lockResult.rows[0].lock_id,
        lockedAt: lockResult.rows[0].locked_at,
        expiresAt: lockResult.rows[0].expires_at,
        durationMinutes: SEAT_LOCK_DURATION
      };
      
    } catch (insertError) {
      // If it's a unique constraint violation, there's still an active lock
      if (insertError.code === '23505' || insertError.message.includes('unique constraint')) {
        // Re-check and handle
        const conflictCheck = await client.query(
          `SELECT lock_id, session_id, expires_at, is_active
           FROM seat_locks 
           WHERE trip_id = $1 AND seat_id = $2 AND is_active = true
           FOR UPDATE`,
          [tripId, seatId]
        );
        
        if (conflictCheck.rows.length > 0) {
          const existing = conflictCheck.rows[0];
          const sameSession = (existing.session_id === sessionId) || 
                             (existing.session_id === null && sessionId === null);
          const isExpired = new Date(existing.expires_at) <= new Date();
          
          if (!sameSession && !isExpired) {
            await client.query('ROLLBACK');
            throw new Error('Seat is currently locked by another user');
          }
          
          // Update the existing lock
          const updateQuery = `
            UPDATE seat_locks
            SET expires_at = CURRENT_TIMESTAMP + INTERVAL '${SEAT_LOCK_DURATION} minutes',
                locked_at = CURRENT_TIMESTAMP,
                session_id = $3,
                user_id = $4
            WHERE lock_id = $1
            RETURNING lock_id, locked_at, expires_at
          `;
          const updateResult = await client.query(updateQuery, [
            existing.lock_id, 
            sessionId, 
            userId
          ]);
          
          await client.query('COMMIT');
          
          return {
            lockId: updateResult.rows[0].lock_id,
            lockedAt: updateResult.rows[0].locked_at,
            expiresAt: updateResult.rows[0].expires_at,
            durationMinutes: SEAT_LOCK_DURATION
          };
        }
      }
      
      // Re-throw if not a constraint violation
      throw insertError;
    }
    
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Release a seat lock
 * @param {string} lockId - Lock ID
 * @param {string} userId - User ID (optional, for validation)
 * @param {string} sessionId - Session ID (optional, for validation)
 */
async function releaseSeatLock(lockId, userId = null, sessionId = null) {
  // Delete the lock instead of just marking inactive
  // This prevents unique constraint violations when creating new locks
  const queryText = `
    DELETE FROM seat_locks 
    WHERE lock_id = $1 
      AND is_active = true
      AND (user_id = $2 OR session_id = $3 OR ($2 IS NULL AND $3 IS NULL))
    RETURNING lock_id
  `;
  
  const result = await query(queryText, [lockId, userId, sessionId]);
  
  if (result.rows.length === 0) {
    throw new Error('Lock not found or already released');
  }
  
  return { success: true, lockId: result.rows[0].lock_id };
}

/**
 * Extend a seat lock
 * @param {string} lockId - Lock ID
 * @param {number} additionalMinutes - Additional minutes to extend
 */
async function extendSeatLock(lockId, additionalMinutes = 5) {
  const queryText = `
    UPDATE seat_locks 
    SET expires_at = expires_at + INTERVAL '${additionalMinutes} minutes'
    WHERE lock_id = $1 
      AND is_active = true
      AND expires_at > CURRENT_TIMESTAMP
    RETURNING lock_id, expires_at
  `;
  
  const result = await query(queryText, [lockId]);
  
  if (result.rows.length === 0) {
    throw new Error('Lock not found, expired, or already released');
  }
  
  return {
    lockId: result.rows[0].lock_id,
    expiresAt: result.rows[0].expires_at
  };
}

/**
 * Get all active locks for a trip
 * @param {string} tripId - Trip ID
 */
async function getActiveLocksForTrip(tripId) {
  const queryText = `
    SELECT 
      sl.lock_id,
      sl.seat_id,
      sl.user_id,
      sl.session_id,
      sl.locked_at,
      sl.expires_at,
      s.seat_number,
      s.seat_type
    FROM seat_locks sl
    JOIN seats s ON s.seat_id = sl.seat_id
    WHERE sl.trip_id = $1 
      AND sl.is_active = true
      AND sl.expires_at > CURRENT_TIMESTAMP
    ORDER BY s.seat_number
  `;
  
  const result = await query(queryText, [tripId]);
  return result.rows;
}

/**
 * Clean up expired locks (should be run periodically via cron)
 */
async function cleanupExpiredLocks() {
  const queryText = `
    UPDATE seat_locks 
    SET is_active = false 
    WHERE expires_at < CURRENT_TIMESTAMP 
      AND is_active = true
    RETURNING lock_id
  `;
  
  const result = await query(queryText);
  return { cleaned: result.rowCount };
}

module.exports = {
  lockSeat,
  releaseSeatLock,
  extendSeatLock,
  getActiveLocksForTrip,
  cleanupExpiredLocks,
};

