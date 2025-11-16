# 💳 Payment & Ticket Generation Guide

## Overview

The bus booking system now includes complete payment processing and PDF ticket generation functionality.

## Features Added

### 1. Payment Processing
- **Mock Payment System**: Simple payment simulation (no real payment gateway)
- **Always Succeeds**: Payment always completes successfully for demonstration
- **Multiple Payment Methods**: Card, UPI, Wallet (UI only, all use same mock)
- **Payment Status Tracking**: pending, processing, completed, failed
- **Transaction Management**: Stores payment records with transaction IDs

### 2. Ticket Generation
- **PDF Ticket Generation**: Professional ticket format
- **Ticket Number**: Unique ticket number (BT-YYYYMMDD-XXXXX)
- **Download Functionality**: One-click ticket download
- **Complete Information**: All booking details included

## Database Changes

### New Tables

#### `payments` Table
```sql
CREATE TABLE payments (
    payment_id UUID PRIMARY KEY,
    booking_id UUID REFERENCES bookings(booking_id),
    amount DECIMAL(10, 2),
    payment_method VARCHAR(50),
    payment_status VARCHAR(20), -- pending, completed, failed, refunded
    transaction_id VARCHAR(255),
    payment_gateway_response JSONB,
    paid_at TIMESTAMP
);
```

#### Updated `bookings` Table
- Added `payment_status` field
- Added `ticket_number` field (unique)
- Changed default `booking_status` to 'pending' (was 'confirmed')

## API Endpoints

### Payment Endpoints

#### Process Payment
```
POST /api/payments/process
Body: {
  "bookingId": "uuid",
  "paymentMethod": "card|upi|wallet",
  "paymentDetails": {}
}
Response: {
  "success": true,
  "paymentId": "uuid",
  "transactionId": "TXN...",
  "status": "completed|failed",
  "amount": 1500.00,
  "ticketNumber": "BT-20241220-ABC12"
}
```

#### Get Payment Details
```
GET /api/payments/booking/:bookingId
Response: {
  "payment_id": "uuid",
  "amount": 1500.00,
  "payment_method": "card",
  "payment_status": "completed",
  "transaction_id": "TXN...",
  "paid_at": "2024-12-20T10:30:00Z"
}
```

### Ticket Endpoints

#### Download Ticket
```
GET /api/tickets/:bookingId/download
Response: PDF file (application/pdf)
Headers: Content-Disposition: attachment; filename=ticket-{bookingId}.pdf
```

## Booking Flow (Updated)

```
1. User selects seat
   ↓
2. User fills passenger details
   ↓
3. Booking created (status: pending, payment_status: pending)
   ↓
4. Payment page displayed
   ↓
5. User selects payment method
   ↓
6. User clicks "Pay" button
   ↓
7. Payment processed
   ↓
8. If successful:
   - Payment status: completed
   - Booking status: confirmed
   - Ticket number generated
   - Success page with download button
   ↓
9. User downloads ticket (PDF)
```

## Payment Service

### Mock Payment System

The system uses a **simple mock payment system** (no real payment gateway):
- Simulates 1-second processing delay
- **Always succeeds** (100% success rate)
- Returns transaction ID
- Stores payment response
- **No real money is transferred** - this is purely for demonstration

### How It Works

1. User clicks "Pay" button
2. System simulates 1-second delay
3. Payment is marked as "completed"
4. Ticket number is generated
5. User can download ticket

### Customizing Payment Behavior

You can modify `simulatePaymentGateway` in `server/services/paymentService.js`:

**To add failure scenarios:**
```javascript
// Random failure (5% chance)
const success = Math.random() > 0.05;

// Or always fail for testing
const success = false;
```

**To add validation:**
```javascript
// Validate payment amount
if (paymentData.amount < 0) {
  return { status: 'failed', message: 'Invalid amount' };
}

// Validate payment method
if (!['card', 'upi', 'wallet'].includes(paymentData.paymentMethod)) {
  return { status: 'failed', message: 'Invalid payment method' };
}
```

**Note**: This is a mock system. No real payment gateway integration is required or included.

## Ticket Generation

### PDF Format

The ticket includes:
- **Header**: "BUS TICKET" with system name
- **Ticket Number**: Unique identifier
- **Passenger Information**: Name, email, phone
- **Journey Details**: Route, from/to stops, date, times
- **Bus & Seat Details**: Bus number, model, seat number, seat type
- **Payment Details**: Fare amount, payment status, booking date
- **Footer**: Instructions and booking ID

### Customization

To customize the ticket:
1. Edit `server/services/ticketService.js`
2. Modify PDF layout, fonts, colors
3. Add logo/images
4. Add QR code (requires QR code library)

Example QR code:
```javascript
const QRCode = require('qrcode');
const qrCodeDataURL = await QRCode.toDataURL(booking.ticket_number);
doc.image(qrCodeDataURL, 400, 100, { width: 100 });
```

## Frontend Integration

### Payment Page

The payment page (`bookingStep === 'payment'`) shows:
- Payment summary
- Payment method selection (Card, UPI, Wallet)
- Pay button
- Processing spinner
- Error handling

### Success Page

After successful payment:
- Success message
- Booking details
- Ticket number
- Download ticket button
- Book another ticket button

## Testing

### Test Payment Flow

1. Create a booking
2. Navigate to payment page
3. Select payment method
4. Click "Pay" button
5. Wait for processing (1 second)
6. If successful, download ticket

### Test Payment Failure

The mock gateway has 5% failure rate. To test:
- Retry payment multiple times
- Or modify `simulatePaymentGateway` to always fail for testing

### Test Ticket Download

1. Complete payment successfully
2. Click "Download Ticket" button
3. PDF should download with filename: `ticket-{bookingId}.pdf`
4. Open PDF to verify all information is correct

## Error Handling

### Payment Errors
- **Payment Failed**: User can retry payment
- **Booking Not Found**: Error message displayed
- **Already Paid**: Prevents duplicate payments
- **Cancelled Booking**: Cannot process payment

### Ticket Errors
- **Payment Not Completed**: Cannot generate ticket
- **Booking Not Found**: Error message
- **PDF Generation Error**: Server error logged

## Security Considerations

1. **Payment Validation**: Verify booking exists and payment not already completed
2. **Transaction IDs**: Unique transaction IDs prevent duplicates
3. **Payment Status**: Only allow ticket download if payment completed
4. **PDF Security**: Consider adding password protection or watermarking

## Future Enhancements

1. **Email Tickets**: Send ticket PDF via email
2. **SMS Notifications**: Send booking confirmation SMS
3. **Payment Webhooks**: Handle payment gateway callbacks
4. **Refund Processing**: Handle cancellations and refunds
5. **Payment History**: Show user's payment history
6. **Multiple Seats**: Allow booking multiple seats in one transaction
7. **Partial Payments**: Support installment payments
8. **Loyalty Points**: Integrate loyalty program

## Environment Variables

No payment gateway environment variables are needed since this is a mock payment system.

The system works out of the box without any payment gateway configuration.

## Dependencies Added

```json
{
  "pdfkit": "^0.14.0",  // PDF generation
  "uuid": "^9.0.1"      // UUID generation (already had it)
}
```

## Migration Required

After updating the schema, run:
```bash
cd server
npm run migrate
```

This will:
- Create `payments` table
- Add `payment_status` and `ticket_number` to `bookings` table
- Update constraints and indexes

---

**Note**: This is a **mock payment system** - no real payment gateway integration is included. All payments are simulated and always succeed. No real money is transferred. Perfect for development, testing, and demonstration purposes.

