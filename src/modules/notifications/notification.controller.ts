import { Router } from "express";
import NS from "./notification.service";
import { authentication } from "../../common/middleware/authentication";
import { Validation } from "../../common/middleware/validation";
import * as NV from "./notification.validation";

const notificationRouter = Router();

notificationRouter.get("/", authentication, Validation(NV.getNotificationsSchema), NS.getUserNotifications);
notificationRouter.patch("/read-all", authentication, NS.markAllAsRead);
notificationRouter.patch("/:notificationId/read", authentication, Validation(NV.notificationIdSchema), NS.markAsRead);
notificationRouter.delete("/:notificationId", authentication, Validation(NV.notificationIdSchema), NS.deleteNotification);

export default notificationRouter;
