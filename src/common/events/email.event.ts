import { EventEmitter } from "node:events";
import type { Types } from "mongoose";
import { EventEnum } from "../enum/event.enum";
import type { NotificationTypeEnum } from "../enum/notification.enum";
import { sendEmail } from "../service/sendEmail";
import { emailTemplate } from "../utils/email.template";
import { sendMulticastNotification, sendNotification } from "../service/notification.service";
import { NotificationRepository } from "../../DB/repositories/notification.repository";

export interface INotificationEventPayload {
    recipient_id?: Types.ObjectId;
    recipient_ids?: Types.ObjectId[];
    sender_id?: Types.ObjectId;
    type?: NotificationTypeEnum;
    target_id?: Types.ObjectId;
    token?: string;
    tokens?: string[];
    title: string;
    body: string;
    data?: Record<string, string>;
}

export const eventEmitter = new EventEmitter();

eventEmitter.on(EventEnum.confirmEmail, async (data: { email: string; otp: string }) => {
    try {
        await sendEmail({
            to: data.email,
            subject: "Confirm Your Email",
            html: emailTemplate(data.otp, "Confirm Your Email")
        });
    } catch (error) {
        console.error("Failed to send confirmEmail:", error);
    }
});

eventEmitter.on(EventEnum.forgetPassword, async (data: { email: string; otp: string }) => {
    try {
        await sendEmail({
            to: data.email,
            subject: "Reset Your Password",
            html: emailTemplate(data.otp, "Reset Your Password")
        });
    } catch (error) {
        console.error("Failed to send forgetPassword email:", error);
    }
});

eventEmitter.on(EventEnum.sendNotification, async (payload: INotificationEventPayload) => {
    try {
        const notificationRepo = new NotificationRepository();

        if (payload.sender_id && payload.type && payload.target_id) {
            if (payload.recipient_ids?.length) {
                const uniqueRecipients = payload.recipient_ids.filter(
                    (rid) => rid.toString() !== payload.sender_id!.toString()
                );
                if (uniqueRecipients.length) {
                    await notificationRepo.createManyAlerts(
                        uniqueRecipients.map((recipient_id) => ({
                            recipient_id,
                            sender_id: payload.sender_id!,
                            type: payload.type!,
                            target_id: payload.target_id!
                        }))
                    );
                }
            } else if (
                payload.recipient_id &&
                payload.recipient_id.toString() !== payload.sender_id.toString()
            ) {
                await notificationRepo.create({
                    recipient_id: payload.recipient_id,
                    sender_id: payload.sender_id,
                    type: payload.type,
                    target_id: payload.target_id
                });
            }
        }

        if (payload.tokens?.length) {
            await sendMulticastNotification({
                tokens: payload.tokens,
                title: payload.title,
                body: payload.body,
                data: payload.data
            });
        } else if (payload.token) {
            await sendNotification({
                token: payload.token,
                title: payload.title,
                body: payload.body,
                data: payload.data
            });
        }
    } catch (error) {
        console.error("Failed to process notification:", error);
    }
});
