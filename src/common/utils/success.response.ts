import type { NextFunction, Request, Response } from "express";

export interface ISuccessResponseResult<T = unknown> {
    message?: string;
    statusCode?: number;
    data?: T;
    meta?: Record<string, unknown>;
}

export const successResponse = <T = unknown>(
    fn: (req: Request, res: Response, next: NextFunction) => Promise<ISuccessResponseResult<T> | void>
) => {
    return async (req: Request, res: Response, next: NextFunction) => {
        try {
            const result = await fn(req, res, next);
            if (result && !res.headersSent) {
                const { message = "Done", statusCode = 200, data, meta } = result;
                return res.status(statusCode).json({
                    message,
                    statusCode,
                    ...(meta !== undefined ? { meta } : {}),
                    ...(data !== undefined ? { data } : {})
                });
            }
        } catch (error) {
            next(error);
        }
    };
};
