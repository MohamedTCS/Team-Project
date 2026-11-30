import React from "react";
import "./Footer.css";

function Footer() {
  return (
    <footer className="footer">
      <div className="footer-container">

        <div className="footer-section">
          <h3>Academic Portal</h3>
          <p>
            Your academic platform for managing courses,
            grades, attendance, and academic progress.
          </p>
        </div>

        <div className="footer-section">
          <h3>Quick Links</h3>
          <a href="#home">Home</a>
          <a href="#courses">Courses</a>
          <a href="#dashboard">Dashboard</a>
          <a href="#profile">Profile</a>
        </div>

        <div className="footer-section">
          <h3>Contact Us</h3>
          <p>Email: support@academicportal.com</p>
          <p>Phone: +20 100 000 0000</p>
        </div>

      </div>

      <div className="footer-bottom">
        <p>
          © {new Date().getFullYear()} Academic Portal.
          All Rights Reserved.
        </p>
      </div>
    </footer>
  );
}

export default Footer;