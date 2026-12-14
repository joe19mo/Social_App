"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notificationIdSchema = exports.getNotificationsSchema = void 0;
const zod_1 = require("zod");
exports.getNotificationsSchema = {
    query: zod_1.z.strictObject({
        page: zod_1.z.string().optional(),
        limit: zod_1.z.string().optional(),
        is_seen: zod_1.z.enum(["true", "false"]).optional(),
        is_read: zod_1.z.enum(["true", "false"]).optional()
    })
};
exports.notificationIdSchema = {
    params: zod_1.z.strictObject({
        notificationId: zod_1.z.string().min(1)
    })
};
