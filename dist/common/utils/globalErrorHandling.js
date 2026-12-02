"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.globalErrorHandling = exports.AppError = void 0;
const config_service_1 = require("../../config/config.service");
class AppError extends Error {
    message;
    statusCode;
    cause;
    constructor(message, statusCode = 500, cause) {
        super(message);
        this.message = message;
        this.statusCode = statusCode;
        this.cause = cause;
    }
}
exports.AppError = AppError;
const globalErrorHandling = (err, req, res, next) => {
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({
        message: err.message || "Something went wrong",
        statusCode,
        ...(err.cause ? { cause: err.cause } : {}),
        ...(config_service_1.envConfig.MODE === "DEV" ? { stack: err.stack } : {})
    });
};
exports.globalErrorHandling = globalErrorHandling;
