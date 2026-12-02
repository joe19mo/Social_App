import { EventEmitter } from "node:events";
import { EventEnum } from "../enum/event.enum";
import { sendEmail } from "../service/sendEmail";
import { emailTemplate } from "../utils/email.template";
import { sendMulticastNotification, sendNotification } from "../service/notification.service";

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

eventEmitter.on(
    EventEnum.sendNotification,
    async (payload: { token?: string; tokens?: string[]; title: string; body: string; data?: Record<string, string> }) => {
        try {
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
            console.error("Failed to send notification:", error);
        }
    }
);
