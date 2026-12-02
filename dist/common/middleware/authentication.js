"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authorization = exports.authenticationRefresh = exports.authentication = void 0;
const token_1 = require("../security/token");
const globalErrorHandling_1 = require("../utils/globalErrorHandling");
const authentication = async (req, res, next) => {
    try {
        const { user, decoded } = await (0, token_1.DecodeTokenAndFetchUser)(req.headers.authorization, token_1.TokenTypeEnum.access);
        req.user = user;
        req.decoded = decoded;
        next();
    }
    catch (error) {
        next(error);
    }
};
exports.authentication = authentication;
const authenticationRefresh = async (req, res, next) => {
    try {
        const { user, decoded } = await (0, token_1.DecodeTokenAndFetchUser)(req.headers.authorization, token_1.TokenTypeEnum.refresh);
        req.user = user;
        req.decoded = decoded;
        next();
    }
    catch (error) {
        next(error);
    }
};
exports.authenticationRefresh = authenticationRefresh;
const authorization = (accessRoles = []) => {
    return (req, res, next) => {
        if (!req.user || !accessRoles.includes(req.user.role)) {
            return next(new globalErrorHandling_1.AppError("Not authorized to access this resource", 403));
        }
        next();
    };
};
exports.authorization = authorization;
