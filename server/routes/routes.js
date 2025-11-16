/*
 * Routes API endpoints
 */

const express = require('express');
const router = express.Router();
const { query } = require('../database/db');

// Get all routes
router.get('/', async (req, res) => {
  try {
    const result = await query(
      // 'SELECT * FROM routes WHERE is_active = true ORDER BY route_name'
      'SELECT * FROM routes WHERE is_active = true ORDER BY route_id'
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all unique cities (source and destination only from routes table) - MUST be before /:routeId
router.get('/stops/all', async (req, res) => {
  try {
    // Get only source and destination cities from routes table
    const citiesResult = await query(
      `SELECT DISTINCT source_city as city_name FROM routes WHERE is_active = true
       UNION
       SELECT DISTINCT destination_city as city_name FROM routes WHERE is_active = true
       ORDER BY city_name`
    );
    
    res.json({
      stops: citiesResult.rows.map(row => row.city_name)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get route by ID with stops
router.get('/:routeId', async (req, res) => {
  try {
    const { routeId } = req.params;
    
    const routeResult = await query(
      'SELECT * FROM routes WHERE route_id = $1',
      [routeId]
    );
    
    if (routeResult.rows.length === 0) {
      return res.status(404).json({ error: 'Route not found' });
    }
    
    const stopsResult = await query(
      `SELECT * FROM route_stops 
       WHERE route_id = $1 AND is_active = true 
       ORDER BY stop_order`,
      [routeId]
    );
    
    res.json({
      ...routeResult.rows[0],
      stops: stopsResult.rows
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Search routes by source and destination
router.get('/search/:source/:destination', async (req, res) => {
  try {
    const { source, destination } = req.params;
    
    const result = await query(
      `SELECT r.*, 
              (SELECT COUNT(*) FROM route_stops rs WHERE rs.route_id = r.route_id) as stop_count
       FROM routes r
       WHERE LOWER(r.source_city) = LOWER($1) 
         AND LOWER(r.destination_city) = LOWER($2)
         AND r.is_active = true
       ORDER BY r.route_name`,
      [source, destination]
    );
    
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

