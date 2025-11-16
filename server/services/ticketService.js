/**
 * Ticket Generation Service
 * Generates PDF tickets for bookings
 */

const PDFDocument = require('pdfkit');
const { query } = require('../database/db');

/**
 * Generate PDF ticket for a booking
 * @param {string} bookingId - Booking ID
 * @returns {Promise<Buffer>} PDF buffer
 */
async function generateTicketPDF(bookingId) {
  // Get booking details
  const bookingQuery = `
    SELECT 
      b.booking_id,
      b.ticket_number,
      b.passenger_name,
      b.passenger_email,
      b.passenger_phone,
      b.booking_date,
      b.booking_time,
      b.fare_amount,
      b.booking_status,
      b.payment_status,
      s.seat_number,
      s.seat_type,
      bus.bus_number,
      bus.model,
      r.route_name,
      r.source_city,
      r.destination_city,
      t.departure_date,
      t.departure_time,
      t.estimated_arrival_time,
      rs1.stop_name as from_stop,
      rs1.distance_from_source_km as from_distance,
      rs2.stop_name as to_stop,
      rs2.distance_from_source_km as to_distance
    FROM bookings b
    JOIN seats s ON s.seat_id = b.seat_id
    JOIN trips t ON t.trip_id = b.trip_id
    JOIN buses bus ON bus.bus_id = t.bus_id
    JOIN routes r ON r.route_id = t.route_id
    JOIN route_stops rs1 ON rs1.stop_id = b.from_stop_id
    JOIN route_stops rs2 ON rs2.stop_id = b.to_stop_id
    WHERE b.booking_id = $1
  `;
  
  const result = await query(bookingQuery, [bookingId]);
  
  if (result.rows.length === 0) {
    throw new Error('Booking not found');
  }
  
  const booking = result.rows[0];
  
  // Check if payment is completed
  if (booking.payment_status !== 'completed') {
    throw new Error('Payment not completed. Cannot generate ticket.');
  }
  
  // Create PDF
  const doc = new PDFDocument({
    size: 'A4',
    margin: 50
  });
  
  // Collect PDF chunks
  const chunks = [];
  doc.on('data', chunk => chunks.push(chunk));
  
  // Header
  doc.fontSize(24)
     .fillColor('#007bff')
     .text('BUS TICKET', { align: 'center' });
  
  doc.moveDown(0.5);
  doc.fontSize(10)
     .fillColor('#666')
     .text('Bus Booking System', { align: 'center' });
  
  doc.moveDown(1);
  
  // Ticket Number
  doc.fontSize(16)
     .fillColor('#000')
     .text(`Ticket Number: ${booking.ticket_number}`, { align: 'center', underline: true });
  
  doc.moveDown(1);
  
  // Draw border
  doc.rect(50, doc.y, 500, 400)
     .stroke();
  
  const startY = doc.y + 20;
  let currentY = startY;
  
  // Passenger Information
  doc.fontSize(14)
     .fillColor('#333')
     .font('Helvetica-Bold')
     .text('PASSENGER INFORMATION', 70, currentY);
  
  currentY += 30;
  doc.font('Helvetica')
     .fontSize(12)
     .fillColor('#000')
     .text(`Name: ${booking.passenger_name}`, 70, currentY);
  
  currentY += 20;
  doc.text(`Phone: ${booking.passenger_phone}`, 70, currentY);
  
  if (booking.passenger_email) {
    currentY += 20;
    doc.text(`Email: ${booking.passenger_email}`, 70, currentY);
  }
  
  currentY += 40;
  
  // Journey Details
  doc.font('Helvetica-Bold')
     .fontSize(14)
     .text('JOURNEY DETAILS', 70, currentY);
  
  currentY += 30;
  doc.font('Helvetica')
     .fontSize(12)
     .text(`Route: ${booking.route_name}`, 70, currentY);
  
  currentY += 20;
  doc.text(`From: ${booking.from_stop}`, 70, currentY);
  
  currentY += 20;
  doc.text(`To: ${booking.to_stop}`, 70, currentY);
  
  currentY += 20;
  doc.text(`Date: ${formatDate(booking.departure_date)}`, 70, currentY);
  
  currentY += 20;
  doc.text(`Departure Time: ${formatTime(booking.departure_time)}`, 70, currentY);
  
  currentY += 20;
  doc.text(`Arrival Time: ${formatTime(booking.estimated_arrival_time)}`, 70, currentY);
  
  currentY += 40;
  
  // Bus & Seat Details
  doc.font('Helvetica-Bold')
     .fontSize(14)
     .text('BUS & SEAT DETAILS', 70, currentY);
  
  currentY += 30;
  doc.font('Helvetica')
     .fontSize(12)
     .text(`Bus Number: ${booking.bus_number}`, 70, currentY);
  
  currentY += 20;
  doc.text(`Model: ${booking.model}`, 70, currentY);
  
  currentY += 20;
  doc.text(`Seat Number: ${booking.seat_number}`, 70, currentY);
  
  currentY += 20;
  doc.text(`Seat Type: ${booking.seat_type.toUpperCase()}`, 70, currentY);
  
  currentY += 40;
  
  // Payment Details
  doc.font('Helvetica-Bold')
     .fontSize(14)
     .text('PAYMENT DETAILS', 70, currentY);
  
  currentY += 30;
  doc.font('Helvetica')
     .fontSize(12)
     .text(`Fare Amount: ₹${parseFloat(booking.fare_amount).toFixed(2)}`, 70, currentY);
  
  currentY += 20;
  doc.text(`Payment Status: ${booking.payment_status.toUpperCase()}`, 70, currentY);
  
  currentY += 20;
  doc.text(`Booking Date: ${formatDate(booking.booking_date)} ${formatTime(booking.booking_time)}`, 70, currentY);
  
  // Footer
  doc.fontSize(10)
     .fillColor('#666')
     .text('Please arrive at the boarding point 15 minutes before departure time.', 
           70, doc.page.height - 100, { width: 480, align: 'left' });
  
  doc.text('This is a computer-generated ticket. No signature required.', 
           70, doc.page.height - 80, { width: 480, align: 'left' });
  
  doc.text(`Booking ID: ${booking.booking_id}`, 
           70, doc.page.height - 60, { width: 480, align: 'left' });
  
  // QR Code placeholder (you can add actual QR code generation here)
  doc.fontSize(8)
     .fillColor('#999')
     .text('QR Code: [Ticket verification code]', 
           70, doc.page.height - 40, { width: 480, align: 'left' });
  
  // Wait for PDF to be generated
  return new Promise((resolve, reject) => {
    doc.on('end', () => {
      const pdfBuffer = Buffer.concat(chunks);
      resolve(pdfBuffer);
    });
    doc.on('error', reject);
    doc.end();
  });
}

/**
 * Format date for display
 */
function formatDate(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', { 
    weekday: 'short', 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric' 
  });
}

/**
 * Format time for display
 */
function formatTime(timeStr) {
  if (!timeStr) return '';
  const [hours, minutes] = timeStr.split(':');
  const hour12 = parseInt(hours) % 12 || 12;
  const ampm = parseInt(hours) >= 12 ? 'PM' : 'AM';
  return `${hour12}:${minutes} ${ampm}`;
}

module.exports = {
  generateTicketPDF
};

