import mongoose, { type HydratedDocument, Schema, Types } from "mongoose";
import { v4 as uuidv4 } from "uuid";
import { NotificationTypeEnum } from "../../common/enum/notification.enum";

export interface INotification {
    notification_id: string;
    recipient_id: Types.ObjectId;
    sender_id: Types.ObjectId;
    type: NotificationTypeEnum;
    target_id: Types.ObjectId;
    is_seen: boolean;
    is_read: boolean;
    created_at: Date;
    deletedAt?: Date;
    deletedBy?: Types.ObjectId;
    restoredAt?: Date;
    restoredBy?: Types.ObjectId;
}

export type HNotificationDocument = HydratedDocument<INotification>;

const NotificationScheme = new mongoose.Schema<INotification>(
    {
        notification_id: {
            type: String,
            required: true,
            unique: true,
            default: () => uuidv4()
        },
        recipient_id: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        sender_id: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        type: {
            type: String,
            enum: NotificationTypeEnum,
            required: true
        },
        target_id: {
            type: Schema.Types.ObjectId,
            required: true
        },
        is_seen: {
            type: Boolean,
            default: false
        },
        is_read: {
            type: Boolean,
            default: false
        },
        created_at: {
            type: Date,
            default: Date.now
        },
        deletedAt: { type: Date },
        deletedBy: { type: Schema.Types.ObjectId, ref: "User" },
        restoredAt: { type: Date },
        restoredBy: { type: Schema.Types.ObjectId, ref: "User" }
    },
    {
        timestamps: { createdAt: "created_at", updatedAt: false },
        strictQuery: true
    }
);

NotificationScheme.index({ recipient_id: 1, is_seen: 1, created_at: -1 });
NotificationScheme.index({ recipient_id: 1, is_read: 1, created_at: -1 });

NotificationScheme.pre(
    ["find", "findOne", "findOneAndUpdate", "findOneAndDelete", "updateOne", "updateMany", "deleteOne", "deleteMany", "countDocuments"],
    { document: false, query: true },
    function () {
        const query = this.getQuery() as Record<string, unknown>;
        const { paranoid, ...rest } = query;
        if (paranoid === false) {
            this.setQuery({ ...rest });
        } else if (rest.deletedAt === undefined) {
            this.setQuery({ ...rest, deletedAt: { $exists: false } });
        } else {
            this.setQuery({ ...rest });
        }
    }
);

const NotificationModel =
    (mongoose.models.Notification as mongoose.Model<INotification>) ||
    mongoose.model<INotification>("Notification", NotificationScheme);

export default NotificationModel;
