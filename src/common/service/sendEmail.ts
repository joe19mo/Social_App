import nodemailer from "nodemailer";
import type Mail from "nodemailer/lib/mailer";
import { envConfig } from "../../config/config.service";

export const sendEmail = async (mailOptions: Mail.Options) => {
    const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: envConfig.EMAIL_USER,
            pass: envConfig.EMAIL_PASS
        }
    });

    const info = await transporter.sendMail({
        from: `"${envConfig.APPLICATION_NAME}" <${envConfig.EMAIL_USER}>`,
        ...mailOptions
    });

    return info;
};
