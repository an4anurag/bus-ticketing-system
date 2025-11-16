import React from 'react';
import { Link } from 'react-router-dom';
import './Header.css';

function Header() {
  return (
    <header className="header">
      <div className="container">
        <Link to="/" className="logo">
          🚌 Bus Booking System
        </Link>
        <nav>
          <Link to="/">Home</Link>
        </nav>
      </div>
    </header>
  );
}

export default Header;

