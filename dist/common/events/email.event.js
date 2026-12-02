"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.eventEmitter = void 0;
const node_events_1 = require("node:events");
const event_enum_1 = require("../enum/event.enum");
const sendEmail_1 = require("../service/sendEmail");
const email_template_1 = require("../utils/email.template");
const notification_service_1 = require("../service/notification.service");
const notification_repository_1 = require("../../DB/repositories/notification.repository");
exports.eventEmitter = new node_events_1.EventEmitter();
exports.eventEmitter.on(event_enum_1.EventEnum.confirmEmail, async (data) => {
    try {
        await (0, sendEmail_1.sendEmail)({
            to: data.email,
            subject: "Confirm Your Email",
            html: (0, email_template_1.emailTemplate)(data.otp, "Confirm Your Email")
        });
    }
    catch (error) {
        console.error("Failed to send confirmEmail:", error);
    }
});
exports.eventEmitter.on(event_enum_1.EventEnum.forgetPassword, async (data) => {
    try {
        await (0, sendEmail_1.sendEmail)({
            to: data.email,
            subject: "Reset Your Password",
            html: (0, email_template_1.emailTemplate)(data.otp, "Reset Your Password")
        });
    }
    catch (error) {
        console.error("Failed to send forgetPassword email:", error);
    }
});
exports.eventEmitter.on(event_enum_1.EventEnum.sendNotification, async (payload) => {
    try {
        const notificationRepo = new notification_repository_1.NotificationRepository();
        if (payload.sender_id && payload.type && payload.target_id) {
            if (payload.recipient_ids?.length) {
                const uniqueRecipients = payload.recipient_ids.filter((rid) => rid.toString() !== payload.sender_id.toString());
                if (uniqueRecipients.length) {
                    await notificationRepo.createManyAlerts(uniqueRecipients.map((recipient_id) => ({
                        recipient_id,
                        sender_id: payload.sender_id,
                        type: payload.type,
                        target_id: payload.target_id
                    })));
                }
            }
            else if (payload.recipient_id &&
                payload.recipient_id.toString() !== payload.sender_id.toString()) {
                await notificationRepo.create({
                    recipient_id: payload.recipient_id,
                    sender_id: payload.sender_id,
                    type: payload.type,
                    target_id: payload.target_id
                });
            }
        }
        if (payload.tokens?.length) {
            await (0, notification_service_1.sendMulticastNotification)({
                tokens: payload.tokens,
                title: payload.title,
                body: payload.body,
                data: payload.data
            });
        }
        else if (payload.token) {
            await (0, notification_service_1.sendNotification)({
                token: payload.token,
                title: payload.title,
                body: payload.body,
                data: payload.data
            });
        }
    }
    catch (error) {
        console.error("Failed to process notification:", error);
    }
});
