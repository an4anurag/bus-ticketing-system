import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { searchTrips } from '../services/api';
import { encodeTripId } from '../utils/tripIdEncoder';
import './SearchTrips.css';

function SearchTrips() {
  const navigate = useNavigate();
  const location = useLocation();
  const { source: sourceParam, destination: destinationParam, date: dateParam } = useParams();
  
  // Decode URL parameters
  const source = decodeURIComponent(sourceParam || '');
  const destination = decodeURIComponent(destinationParam || '');
  const date = dateParam || '';
  
  const [trips, setTrips] = useState(location.state?.trips || []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadTrips = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await searchTrips(source, destination, date);
      setTrips(response.data);
      if (response.data.length === 0) {
        setError('No trips found for the selected route and date');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to search trips');
    } finally {
      setLoading(false);
    }
  }, [source, destination, date]);

  // Load trips if not in state (e.g., direct URL access)
  useEffect(() => {
    if (trips.length === 0 && source && destination && date) {
      loadTrips();
    }
  }, [source, destination, date, trips.length, loadTrips]);

  const handleSelectTrip = (tripId) => {
    const encodedSource = encodeURIComponent(source);
    const encodedDestination = encodeURIComponent(destination);
    const encodedTripId = encodeTripId(tripId);
    navigate(`/search/${encodedSource}/${encodedDestination}/${date}/${encodedTripId}`);
  };
  // useEffect(() => {
  //   console.log(trips);
  // }, [])

  const formatTime = (timeStr) => {
    if (!timeStr) return '';
    const [hours, minutes] = timeStr.split(':');
    return `${hours}:${minutes}`;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { 
      weekday: 'short', 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
  };

  return (
    <div className="search-trips">
      <div className="container">
        <h1>Available Trips</h1>
        <div className="search-info">
          <p><strong>From:</strong> {source}</p>
          <p><strong>To:</strong> {destination}</p>
          <p><strong>Date:</strong> {formatDate(date)}</p>
        </div>

        {error && <div className="error">{error}</div>}

        {loading ? (
          <div className="loading">Loading trips...</div>
        ) : trips.length === 0 ? (
          <div className="no-trips">
            <p>No trips available for the selected route and date.</p>
          </div>
        ) : (
          <div className="trips-list">
            {trips.map((trip) => (
              console.log(trip),
              <div key={trip.tripId} className="trip-card">
                <div className="trip-info">
                  <div className="trip-time">
                    <div className="departure">
                      <span className="time">{formatTime(trip.departure_time)}</span>
                      <span className="label">Departure</span>
                    </div>
                    <div className="arrow">→</div>
                    <div className="arrival">
                      <span className="time">{formatTime(trip.estimated_arrival_time)}</span>
                      <span className="label">Arrival</span>
                    </div>
                  </div>
                  
                  <div className="trip-details">
                    <p><strong>Bus:</strong> {trip.bus_number} - {trip.model}</p>
                    <p><strong>Seat Type:</strong> {trip.seat_type.charAt(0).toUpperCase() + trip.seat_type.slice(1)}</p>
                    <p><strong>Available Seats:</strong> {trip.available_seats}</p>
                    <p><strong>Base Price:</strong> ₹{trip.base_price}</p>
                  </div>
                </div>
                
                <div className="trip-actions">
                  <button 
                    className="btn btn-primary"
                    onClick={() => handleSelectTrip(trip.trip_id)}
                    disabled={trip.available_seats === 0}
                  >
                    Select Seats
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default SearchTrips;

