import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { MulterError } from "multer";
import { JsonWebTokenError, TokenExpiredError } from "jsonwebtoken";
import { envConfig } from "../../config/config.service";

export class AppError extends Error {
    constructor(public override message: string, public statusCode: number = 500, public override cause?: unknown) {
        super(message);
    }
}

export const globalErrorHandling = (err: unknown, req: Request, res: Response, next: NextFunction) => {
    void next;

    let statusCode = 500;
    let message = "Something went wrong";
    let cause: unknown;
    let stack: string | undefined;

    if (err instanceof AppError) {
        statusCode = err.statusCode || 500;
        message = err.message;
        cause = err.cause;
        stack = err.stack;
    } else if (err instanceof MulterError) {
        statusCode = 400;
        message = err.code === "LIMIT_FILE_SIZE" ? "Uploaded file exceeds maximum allowed size" : err.message;
        stack = err.stack;
    } else if (err instanceof mongoose.Error.ValidationError) {
        statusCode = 400;
        message = "Database Validation Error";
        cause = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message }));
        stack = err.stack;
    } else if (err instanceof mongoose.Error.CastError) {
        statusCode = 400;
        message = `Invalid value for ${err.path}`;
        stack = err.stack;
    } else if (err instanceof TokenExpiredError) {
        statusCode = 401;
        message = "Token has expired, please login again";
        stack = err.stack;
    } else if (err instanceof JsonWebTokenError) {
        statusCode = 401;
        message = "Invalid authentication token";
        stack = err.stack;
    } else if (err instanceof SyntaxError && "body" in err) {
        statusCode = 400;
        message = "Invalid JSON request body";
        stack = err.stack;
    } else if (typeof err === "object" && err !== null && "code" in err && (err as { code?: number }).code === 11000) {
        statusCode = 409;
        message = "Duplicate field value already exists";
        cause = "keyValue" in err ? (err as { keyValue?: unknown }).keyValue : undefined;
    } else if (err instanceof Error) {
        message = err.message || message;
        stack = err.stack;
    }

    res.status(statusCode).json({
        message,
        statusCode,
        ...(cause !== undefined ? { cause } : {}),
        ...(envConfig.MODE === "DEV" && stack ? { stack } : {})
    });
};
