/**
 * Trips API endpoints
 */

const express = require('express');
const router = express.Router();
const { query } = require('../database/db');

// Get all trips
router.get('/', async (req, res) => {
  try {
    const { date, routeId } = req.query;
    
    let queryText = `
      SELECT 
        t.trip_id,
        t.departure_date,
        t.departure_time,
        t.estimated_arrival_time,
        t.base_price,
        r.route_name,
        r.source_city,
        r.destination_city,
        b.bus_number,
        b.model,
        b.total_seats,
        b.seat_type,
        (SELECT COUNT(*) FROM seats s WHERE s.bus_id = b.bus_id AND s.is_active = true) as available_seats
      FROM trips t
      JOIN routes r ON r.route_id = t.route_id
      JOIN buses b ON b.bus_id = t.bus_id
      WHERE t.is_active = true
    `;
    
    const params = [];
    
    if (date) {
      params.push(date);
      queryText += ` AND t.departure_date = $${params.length}`;
    }
    
    if (routeId) {
      params.push(routeId);
      queryText += ` AND t.route_id = $${params.length}`;
    }
    
    queryText += ' ORDER BY t.departure_date, t.departure_time';
    
    const result = await query(queryText, params);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get trip by ID with full details
router.get('/:tripId', async (req, res) => {
  try {
    const { tripId } = req.params;
    
    const tripQuery = `
      SELECT 
        t.*,
        r.route_name,
        r.source_city,
        r.destination_city,
        b.bus_number,
        b.model,
        b.total_seats,
        b.seat_type
      FROM trips t
      JOIN routes r ON r.route_id = t.route_id
      JOIN buses b ON b.bus_id = t.bus_id
      WHERE t.trip_id = $1
    `;
    
    const tripResult = await query(tripQuery, [tripId]);
    
    if (tripResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trip not found' });
    }
    
    // Get route stops
    const stopsQuery = `
      SELECT * FROM route_stops 
      WHERE route_id = $1 AND is_active = true 
      ORDER BY stop_order
    `;
    
    const stopsResult = await query(stopsQuery, [tripResult.rows[0].route_id]);
    
    res.json({
      ...tripResult.rows[0],
      stops: stopsResult.rows
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Search trips by source, destination, and date (supports intermediate stops)
router.get('/search/:source/:destination/:date', async (req, res) => {
  try {
    const { source, destination, date } = req.params;
    console.log('Searching trips:', { source, destination, date });
    
    const result = await query(
      `SELECT 
        t.trip_id,
        t.departure_date,
        t.departure_time,
        t.estimated_arrival_time,
        t.base_price,
        r.route_name,
        r.source_city,
        r.destination_city,
        b.bus_number,
        b.model,
        b.total_seats,
        b.seat_type
      FROM trips t
      JOIN routes r ON r.route_id = t.route_id
      JOIN buses b ON b.bus_id = t.bus_id
      WHERE LOWER(r.source_city) = LOWER($1)
        AND LOWER(r.destination_city) = LOWER($2)
        AND t.departure_date = $3
        AND t.is_active = true
      ORDER BY t.departure_time`,
      [source, destination, date]
    );

    console.log(result.rows);
    res.json(result.rows);

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

