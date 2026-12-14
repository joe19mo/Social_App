import { z } from "zod";

export const getNotificationsSchema = {
    query: z.strictObject({
        page: z.string().optional(),
        limit: z.string().optional(),
        is_seen: z.enum(["true", "false"]).optional(),
        is_read: z.enum(["true", "false"]).optional()
    })
};

export const notificationIdSchema = {
    params: z.strictObject({
        notificationId: z.string().min(1)
    })
};
