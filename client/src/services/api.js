import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Routes API
export const getRoutes = () => api.get('/routes');
export const getRouteById = (routeId) => api.get(`/routes/${routeId}`);
export const getAllStops = () => api.get('/routes/stops/all');

// Trips API
export const getTrips = (params = {}) => api.get('/trips', { params });
export const getTripById = (tripId) => api.get(`/trips/${tripId}`);
export const searchTrips = (source, destination, date) => 
  api.get(`/trips/search/${source}/${destination}/${date}`);

// Seats API
export const getSeatAvailability = (tripId, fromStopId, toStopId) =>
  api.get(`/seats/availability/${tripId}`, {
    params: { fromStopId, toStopId }
  });

export const lockSeat = (tripId, seatId, userId = null, sessionId = null) =>
  api.post('/seats/lock', { tripId, seatId, userId, sessionId });

export const unlockSeat = (lockId, userId = null, sessionId = null) =>
  api.post('/seats/unlock', { lockId, userId, sessionId });

export const calculateFare = (tripId, seatId, fromStopId, toStopId) =>
  api.post('/seats/calculate-fare', { tripId, seatId, fromStopId, toStopId });

// Bookings API
export const createBooking = (bookingData) => api.post('/bookings', bookingData);
export const getBookingById = (bookingId) => api.get(`/bookings/${bookingId}`);

// Payments API
export const processPayment = (bookingId, paymentMethod, paymentDetails = {}) =>
  api.post('/payments/process', { bookingId, paymentMethod, paymentDetails });

export const getPaymentDetails = (bookingId) =>
  api.get(`/payments/booking/${bookingId}`);

// Tickets API
export const downloadTicket = (bookingId) =>
  api.get(`/tickets/${bookingId}/download`, { responseType: 'blob' });

export default api;

