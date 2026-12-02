"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendEmail = void 0;
const nodemailer_1 = __importDefault(require("nodemailer"));
const config_service_1 = require("../../config/config.service");
const sendEmail = async (mailOptions) => {
    const transporter = nodemailer_1.default.createTransport({
        service: "gmail",
        auth: {
            user: config_service_1.envConfig.EMAIL_USER,
            pass: config_service_1.envConfig.EMAIL_PASS
        }
    });
    const info = await transporter.sendMail({
        from: `"${config_service_1.envConfig.APPLICATION_NAME}" <${config_service_1.envConfig.EMAIL_USER}>`,
        ...mailOptions
    });
    return info;
};
exports.sendEmail = sendEmail;
