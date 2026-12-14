import type { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { NotificationRepository } from "../../DB/repositories/notification.repository";
import { successResponse } from "../../common/utils/success.response";
import { AppError } from "../../common/utils/globalErrorHandling";

class NotificationService {
    private _notificationRepo = new NotificationRepository();

    getUserNotifications = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { page = 1, limit = 10, is_seen, is_read } = req.query as unknown as {
            page: string;
            limit: string;
            is_seen?: "true" | "false";
            is_read?: "true" | "false";
        };

        const seenFilter =
            is_seen !== undefined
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

    markAsSeen = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { notificationId } = req.params as { notificationId: string };

        const idFilter = Types.ObjectId.isValid(notificationId)
            ? { $or: [{ _id: new Types.ObjectId(notificationId) }, { notification_id: notificationId }] }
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
            throw new AppError("Notification not found", 404);
        }

        return {
            message: "Notification marked as seen",
            statusCode: 200,
            data: { notification }
        };
    });

    markAllAsSeen = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        await this._notificationRepo.markAllSeen(req.user._id);

        return {
            message: "All notifications marked as seen",
            statusCode: 200
        };
    });

    deleteNotification = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { notificationId } = req.params as { notificationId: string };

        const idFilter = Types.ObjectId.isValid(notificationId)
            ? { $or: [{ _id: new Types.ObjectId(notificationId) }, { notification_id: notificationId }] }
            : { notification_id: notificationId };

        const deleted = await this._notificationRepo.findOneAndDelete({
            filter: {
                recipient_id: req.user._id,
                ...idFilter
            }
        });

        if (!deleted) {
            throw new AppError("Notification not found", 404);
        }

        return {
            message: "Notification deleted successfully",
            statusCode: 200
        };
    });

    deleteAllNotifications = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        await this._notificationRepo.deleteMany({
            filter: { recipient_id: req.user._id }
        });

        return {
            message: "All notifications deleted successfully",
            statusCode: 200
        };
    });
}

export default new NotificationService();
