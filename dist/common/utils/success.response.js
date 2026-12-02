"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.successResponse = void 0;
const successResponse = (fn) => {
    return async (req, res, next) => {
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
        }
        catch (error) {
            next(error);
        }
    };
};
exports.successResponse = successResponse;
