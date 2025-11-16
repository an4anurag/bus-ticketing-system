/**
 * Tickets API endpoints
 */

const express = require('express');
const router = express.Router();
const ticketService = require('../services/ticketService');

// Generate and download ticket PDF
router.get('/:bookingId/download', async (req, res) => {
  try {
    const { bookingId } = req.params;
    
    const pdfBuffer = await ticketService.generateTicketPDF(bookingId);
    
    // Set headers for PDF download
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=ticket-${bookingId}.pdf`);
    res.setHeader('Content-Length', pdfBuffer.length);
    
    // Send PDF
    res.send(pdfBuffer);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;

