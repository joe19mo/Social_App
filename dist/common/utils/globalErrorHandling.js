"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.globalErrorHandling = exports.AppError = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const multer_1 = require("multer");
const jsonwebtoken_1 = require("jsonwebtoken");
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
    void next;
    let statusCode = 500;
    let message = "Something went wrong";
    let cause;
    let stack;
    if (err instanceof AppError) {
        statusCode = err.statusCode || 500;
        message = err.message;
        cause = err.cause;
        stack = err.stack;
    }
    else if (err instanceof multer_1.MulterError) {
        statusCode = 400;
        message = err.code === "LIMIT_FILE_SIZE" ? "Uploaded file exceeds maximum allowed size" : err.message;
        stack = err.stack;
    }
    else if (err instanceof mongoose_1.default.Error.ValidationError) {
        statusCode = 400;
        message = "Database Validation Error";
        cause = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message }));
        stack = err.stack;
    }
    else if (err instanceof mongoose_1.default.Error.CastError) {
        statusCode = 400;
        message = `Invalid value for ${err.path}`;
        stack = err.stack;
    }
    else if (err instanceof jsonwebtoken_1.TokenExpiredError) {
        statusCode = 401;
        message = "Token has expired, please login again";
        stack = err.stack;
    }
    else if (err instanceof jsonwebtoken_1.JsonWebTokenError) {
        statusCode = 401;
        message = "Invalid authentication token";
        stack = err.stack;
    }
    else if (err instanceof SyntaxError && "body" in err) {
        statusCode = 400;
        message = "Invalid JSON request body";
        stack = err.stack;
    }
    else if (typeof err === "object" && err !== null && "code" in err && err.code === 11000) {
        statusCode = 409;
        message = "Duplicate field value already exists";
        cause = "keyValue" in err ? err.keyValue : undefined;
    }
    else if (err instanceof Error) {
        message = err.message || message;
        stack = err.stack;
    }
    res.status(statusCode).json({
        message,
        statusCode,
        ...(cause !== undefined ? { cause } : {}),
        ...(config_service_1.envConfig.MODE === "DEV" && stack ? { stack } : {})
    });
};
exports.globalErrorHandling = globalErrorHandling;
