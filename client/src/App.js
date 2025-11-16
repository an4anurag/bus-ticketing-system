import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Header from './components/Header';
import Home from './pages/Home';
import SearchTrips from './pages/SearchTrips';
import Booking from './pages/Booking';
import './App.css';

function App() {
  return (
    <Router>
      <div className="App">
        <Header />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/search/:source/:destination/:date" element={<SearchTrips />} />
          <Route path="/search/:source/:destination/:date/:tripId" element={<Booking />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;

