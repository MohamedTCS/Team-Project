import { useState } from "react";
import { apiRequest, resolveAssetUrl } from "../../services/api";
import "./ProfileImageload.css";

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
];

function ProfileImageUpload({ initialImage = null, onImageChange }) {
  const [localImage, setLocalImage] = useState(null);
  const [hasRemoved, setHasRemoved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const displayedImage = hasRemoved
    ? null
    : localImage || resolveAssetUrl(initialImage);

  const handleImageChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setError("");
    setSuccess("");

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError("Please select a valid JPG, PNG, GIF, or WEBP image file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Image size must be less than 5MB.");
      return;
    }

    const formData = new FormData();
    formData.append("image", file);

    setUploading(true);
    try {
      const data = await apiRequest("/api/auth/me/image", {
        method: "POST",
        body: formData,
      });

      const savedPath = data?.user?.profileImage || null;
      setHasRemoved(false);
      setLocalImage(resolveAssetUrl(savedPath));
      setSuccess("Profile image saved successfully.");

      if (onImageChange) {
        onImageChange(savedPath, data?.user);
      }
    } catch (err) {
      setError(err.message || "Failed to upload profile image.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleRemoveImage = async () => {
    setError("");
    setSuccess("");
    setUploading(true);
    try {
      const data = await apiRequest("/api/auth/me/image", {
        method: "DELETE",
      });
      setLocalImage(null);
      setHasRemoved(true);
      setSuccess("Profile image removed successfully.");
      if (onImageChange) {
        onImageChange(null, data?.user);
      }
    } catch (err) {
      setError(err.message || "Failed to remove profile image.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="profile-upload-container">
      <h1>Profile Image</h1>
      <p>Upload and save your profile picture</p>

      <div className="profile-image-preview">
        {displayedImage ? (
          <img src={displayedImage} alt="Profile Preview" />
        ) : (
          <div className="profile-image-placeholder">
            <span>?</span>
            <p>No Image Selected</p>
          </div>
        )}
      </div>

      <div className="profile-upload-controls">
        <label htmlFor="profile-image-input" className="profile-upload-btn">
          {uploading
            ? "Saving..."
            : displayedImage
            ? "Replace Image"
            : "Choose Image"}
        </label>

        <input
          id="profile-image-input"
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp"
          onChange={handleImageChange}
          disabled={uploading}
        />

        {displayedImage && (
          <button
            type="button"
            className="profile-remove-btn"
            onClick={handleRemoveImage}
            disabled={uploading}
          >
            Remove Image
          </button>
        )}
      </div>

      {error && <p className="profile-upload-error">{error}</p>}
      {success && (
        <p style={{ color: "#166534", marginTop: "10px", fontWeight: 500 }}>
          {success}
        </p>
      )}

      <p className="profile-upload-note">
        Supported formats: JPG, PNG, GIF, WEBP. Maximum size: 5MB.
      </p>
    </div>
  );
}

export default ProfileImageUpload;
