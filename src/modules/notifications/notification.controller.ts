import { Router } from "express";
import NS from "./notification.service";
import { authentication } from "../../common/middleware/authentication";
import { Validation } from "../../common/middleware/validation";
import * as NV from "./notification.validation";

const notificationRouter = Router();

notificationRouter.get("/", authentication, Validation(NV.getNotificationsSchema), NS.getUserNotifications);
notificationRouter.get("/frozen", authentication, NS.getFrozenNotifications);
notificationRouter.get("/archived", authentication, NS.getFrozenNotifications);
notificationRouter.patch("/seen-all", authentication, NS.markAllAsSeen);
notificationRouter.patch("/read-all", authentication, NS.markAllAsSeen);
notificationRouter.patch("/seen", authentication, NS.markAllAsSeen);
notificationRouter.delete("/freeze/:notificationId", authentication, Validation(NV.notificationIdSchema), NS.freezeNotification);
notificationRouter.patch("/freeze/:notificationId", authentication, Validation(NV.notificationIdSchema), NS.freezeNotification);
notificationRouter.patch("/restore/:notificationId", authentication, Validation(NV.notificationIdSchema), NS.restoreNotification);
notificationRouter.patch("/:notificationId/seen", authentication, Validation(NV.notificationIdSchema), NS.markAsSeen);
notificationRouter.patch("/:notificationId/read", authentication, Validation(NV.notificationIdSchema), NS.markAsSeen);
notificationRouter.patch("/:notificationId", authentication, Validation(NV.notificationIdSchema), NS.markAsSeen);
notificationRouter.delete("/:notificationId", authentication, Validation(NV.notificationIdSchema), NS.deleteNotification);
notificationRouter.delete("/", authentication, NS.deleteAllNotifications);

export default notificationRouter;
