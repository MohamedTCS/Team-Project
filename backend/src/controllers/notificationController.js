import mongoose from "mongoose";
import Notification from "../models/Notification.js";

function formatNotification(doc) {
  return {
    id: doc._id,
    recipient: doc.recipient,
    type: doc.type,
    title: doc.title,
    message: doc.message,
    alert: doc.alert,
    semester: doc.semester,
    createdBy: doc.createdBy && doc.createdBy.fullName
      ? {
          id: doc.createdBy._id,
          fullName: doc.createdBy.fullName,
          email: doc.createdBy.email,
        }
      : doc.createdBy,
    read: doc.read,
    readAt: doc.readAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function getMyNotifications(req, res, next) {
  try {
    const notifications = await Notification.find({ recipient: req.user._id })
      .populate("createdBy", "fullName email")
      .sort({ createdAt: -1 })
      .limit(50);

    const unreadCount = notifications.filter((n) => !n.read).length;

    return res.status(200).json({
      status: "success",
      count: notifications.length,
      unreadCount,
      notifications: notifications.map(formatNotification),
    });
  } catch (error) {
    return next(error);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid notification ID.",
      });
    }

    const updated = await Notification.findOneAndUpdate(
      { _id: id, recipient: req.user._id },
      { $set: { read: true, readAt: new Date() } },
      { new: true }
    ).populate("createdBy", "fullName email");

    if (!updated) {
      return res.status(404).json({
        status: "error",
        message: "Notification not found.",
      });
    }

    return res.status(200).json({
      status: "success",
      notification: formatNotification(updated),
    });
  } catch (error) {
    return next(error);
  }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    await Notification.updateMany(
      { recipient: req.user._id, read: false },
      { $set: { read: true, readAt: new Date() } }
    );

    return res.status(200).json({
      status: "success",
      message: "All notifications marked as read.",
    });
  } catch (error) {
    return next(error);
  }
}
