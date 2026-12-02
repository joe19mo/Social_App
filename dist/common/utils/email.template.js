"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.emailTemplate = void 0;
const emailTemplate = (otp, title = "Verify Your Email") => {
    return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>${title}</title>
    </head>
    <body style="font-family: Arial, sans-serif; background-color: #f4f4f7; padding: 24px;">
        <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 8px; padding: 32px; text-align: center;">
            <h2 style="color: #1f2937; margin-bottom: 16px;">${title}</h2>
            <p style="color: #4b5563; font-size: 15px;">Use the verification code below to complete your action:</p>
            <div style="margin: 24px 0; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #2563eb; background: #eff6ff; padding: 14px 24px; border-radius: 6px; display: inline-block;">
                ${otp}
            </div>
            <p style="color: #6b7280; font-size: 13px;">This code will expire shortly. If you did not request this, please ignore this email.</p>
        </div>
    </body>
    </html>
    `;
};
exports.emailTemplate = emailTemplate;
