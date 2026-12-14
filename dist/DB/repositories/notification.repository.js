"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationRepository = void 0;
const uuid_1 = require("uuid");
const notification_model_1 = __importDefault(require("../models/notification.model"));
const db_repository_1 = require("./db.repository");
class NotificationRepository extends db_repository_1.DBRepository {
    model;
    constructor(model = notification_model_1.default) {
        super(model);
        this.model = model;
    }
    async countUnseen(recipientId) {
        return this.model.countDocuments({
            recipient_id: recipientId,
            is_seen: false
        });
    }
    async countUnread(recipientId) {
        return this.model.countDocuments({
            recipient_id: recipientId,
            is_read: false
        });
    }
    async markAllSeen(recipientId) {
        return this.model.updateMany({
            recipient_id: recipientId,
            $or: [{ is_seen: false }, { is_read: false }]
        }, {
            $set: { is_seen: true, is_read: true }
        });
    }
    async createManyAlerts(docs) {
        if (!docs.length)
            return [];
        const prepared = docs.map((doc) => ({
            ...doc,
            notification_id: (0, uuid_1.v4)(),
            is_seen: false,
            is_read: false,
            created_at: new Date()
        }));
        return this.model.insertMany(prepared);
    }
}
exports.NotificationRepository = NotificationRepository;
