import type { Model, Types } from "mongoose";
import { v4 as uuidv4 } from "uuid";
import NotificationModel, { type INotification } from "../models/notification.model";
import { DBRepository } from "./db.repository";

export class NotificationRepository extends DBRepository<INotification> {
    constructor(protected override readonly model: Model<INotification> = NotificationModel) {
        super(model);
    }

    async countUnseen(recipientId: Types.ObjectId): Promise<number> {
        return this.model.countDocuments({
            recipient_id: recipientId,
            is_seen: false
        });
    }

    async countUnread(recipientId: Types.ObjectId): Promise<number> {
        return this.model.countDocuments({
            recipient_id: recipientId,
            is_read: false
        });
    }

    async markAllSeen(recipientId: Types.ObjectId) {
        return this.model.updateMany(
            {
                recipient_id: recipientId,
                $or: [{ is_seen: false }, { is_read: false }]
            },
            {
                $set: { is_seen: true, is_read: true }
            }
        );
    }

    async createManyAlerts(
        docs: Array<Omit<INotification, "notification_id" | "is_seen" | "is_read" | "created_at">>
    ) {
        if (!docs.length) return [];
        const prepared = docs.map((doc) => ({
            ...doc,
            notification_id: uuidv4(),
            is_seen: false,
            is_read: false,
            created_at: new Date()
        }));
        return this.model.insertMany(prepared);
    }
}
