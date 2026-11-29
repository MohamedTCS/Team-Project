import React, { useState } from "react";
import "./LoadingError.css";

function LoadingError() {
  const [status, setStatus] = useState("idle");

  const simulateLoading = () => {
    setStatus("loading");

    setTimeout(() => {
      const hasError = Math.random() < 0.5;

      if (hasError) {
        setStatus("error");
      } else {
        setStatus("success");
      }
    }, 2000);
  };

  const resetStatus = () => {
    setStatus("idle");
  };

  return (
    <div className="loading-error-container">
      <div className="loading-error-card">
        <h2>Loading & Error Messages</h2>

        <p>
          Click the button to simulate a data loading process.
        </p>

        <button
          onClick={simulateLoading}
          disabled={status === "loading"}
        >
          {status === "loading" ? "Loading..." : "Load Data"}
        </button>

        {status === "loading" && (
          <div className="status-message loading-message">
            <div className="spinner"></div>
            <span>Please wait, loading data...</span>
          </div>
        )}

        {status === "success" && (
          <div className="status-message success-message">
            <strong>Success!</strong>
            <span>Data loaded successfully.</span>
          </div>
        )}

        {status === "error" && (
          <div className="status-message error-message">
            <strong>Error!</strong>
            <span>Something went wrong. Please try again.</span>
          </div>
        )}

        {status !== "idle" && status !== "loading" && (
          <button
            className="retry-button"
            onClick={resetStatus}
          >
            Try Again
          </button>
        )}
      </div>
    </div>
  );
}

export default LoadingError;