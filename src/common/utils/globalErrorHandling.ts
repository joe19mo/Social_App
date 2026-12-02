import type { NextFunction, Request, Response } from "express";
import { envConfig } from "../../config/config.service";

export class AppError extends Error {
    constructor(public override message: string, public statusCode: number = 500, public override cause?: unknown) {
        super(message);
    }
}

export const globalErrorHandling = (err: AppError, req: Request, res: Response, next: NextFunction) => {
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({
        message: err.message || "Something went wrong",
        statusCode,
        ...(err.cause ? { cause: err.cause } : {}),
        ...(envConfig.MODE === "DEV" ? { stack: err.stack } : {})
    });
};
