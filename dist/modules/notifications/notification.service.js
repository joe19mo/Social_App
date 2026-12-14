"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = require("mongoose");
const notification_repository_1 = require("../../DB/repositories/notification.repository");
const success_response_1 = require("../../common/utils/success.response");
const globalErrorHandling_1 = require("../../common/utils/globalErrorHandling");
class NotificationService {
    _notificationRepo = new notification_repository_1.NotificationRepository();
    getUserNotifications = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { page = 1, limit = 10, is_seen, is_read } = req.query;
        const seenFilter = is_seen !== undefined
            ? { is_seen: is_seen === "true" }
            : is_read !== undefined
                ? { is_read: is_read === "true" }
                : {};
        const [{ data, meta }, unseenCount] = await Promise.all([
            this._notificationRepo.paginate({
                page,
                limit,
                search: {
                    recipient_id: req.user._id,
                    ...seenFilter
                },
                options: {
                    sort: { created_at: -1 },
                    populate: [{ path: "sender_id", select: "fName lName userName profileImage" }]
                }
            }),
            this._notificationRepo.countUnseen(req.user._id)
        ]);
        return {
            statusCode: 200,
            meta: {
                ...meta,
                unseenCount,
                unreadCount: unseenCount
            },
            data
        };
    });
    markAsSeen = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { notificationId } = req.params;
        const idFilter = mongoose_1.Types.ObjectId.isValid(notificationId)
            ? { $or: [{ _id: new mongoose_1.Types.ObjectId(notificationId) }, { notification_id: notificationId }] }
            : { notification_id: notificationId };
        const notification = await this._notificationRepo.findOneAndUpdate({
            filter: {
                recipient_id: req.user._id,
                ...idFilter
            },
            update: { is_seen: true, is_read: true },
            options: { new: true }
        });
        if (!notification) {
            throw new globalErrorHandling_1.AppError("Notification not found", 404);
        }
        return {
            message: "Notification marked as seen",
            statusCode: 200,
            data: { notification }
        };
    });
    markAllAsSeen = (0, success_response_1.successResponse)(async (req, res, next) => {
        await this._notificationRepo.markAllSeen(req.user._id);
        return {
            message: "All notifications marked as seen",
            statusCode: 200
        };
    });
    deleteNotification = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { notificationId } = req.params;
        const idFilter = mongoose_1.Types.ObjectId.isValid(notificationId)
            ? { $or: [{ _id: new mongoose_1.Types.ObjectId(notificationId) }, { notification_id: notificationId }] }
            : { notification_id: notificationId };
        const deleted = await this._notificationRepo.findOneAndDelete({
            filter: {
                recipient_id: req.user._id,
                ...idFilter
            }
        });
        if (!deleted) {
            throw new globalErrorHandling_1.AppError("Notification not found", 404);
        }
        return {
            message: "Notification deleted successfully",
            statusCode: 200
        };
    });
    deleteAllNotifications = (0, success_response_1.successResponse)(async (req, res, next) => {
        await this._notificationRepo.deleteMany({
            filter: { recipient_id: req.user._id }
        });
        return {
            message: "All notifications deleted successfully",
            statusCode: 200
        };
    });
}
exports.default = new NotificationService();
