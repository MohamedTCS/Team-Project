import React, { useState } from "react";
import "./ProfileImageUpload.css";

function ProfileImageUpload() {
  const [image, setImage] = useState(null);
  const [error, setError] = useState("");

  const handleImageChange = (e) => {
    const file = e.target.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Image size must be less than 5MB.");
      return;
    }

    const reader = new FileReader();

    reader.onloadend = () => {
      setImage(reader.result);
      setError("");
    };

    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setImage(null);
    setError("");
  };

  return (
    <div className="profile-upload-container">
      <h1>Profile Image</h1>
      <p>Upload and preview your profile picture</p>

      <div className="profile-image-preview">
        {image ? (
          <img src={image} alt="Profile Preview" />
        ) : (
          <div className="profile-image-placeholder">
            <span>?</span>
            <p>No Image Selected</p>
          </div>
        )}
      </div>

      <div className="profile-upload-controls">
        <label
          htmlFor="profile-image-input"
          className="profile-upload-btn"
        >
          Choose Image
        </label>

        <input
          id="profile-image-input"
          type="file"
          accept="image/*"
          onChange={handleImageChange}
        />

        {image && (
          <button
            type="button"
            className="profile-remove-btn"
            onClick={handleRemoveImage}
          >
            Remove Image
          </button>
        )}
      </div>

      {error && (
        <p className="profile-upload-error">{error}</p>
      )}

      <p className="profile-upload-note">
        Supported formats: JPG, PNG, GIF. Maximum size: 5MB.
      </p>
    </div>
  );
}

export default ProfileImageUpload;