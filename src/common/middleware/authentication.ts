import type { NextFunction, Request, Response } from "express";
import { DecodeTokenAndFetchUser, TokenTypeEnum } from "../security/token";
import { RoleEnum } from "../enum/user.enum";
import { AppError } from "../utils/globalErrorHandling";

export const authentication = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { user, decoded } = await DecodeTokenAndFetchUser(req.headers.authorization, TokenTypeEnum.access);
        req.user = user;
        req.decoded = decoded;
        next();
    } catch (error) {
        next(error);
    }
};

export const authenticationRefresh = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { user, decoded } = await DecodeTokenAndFetchUser(req.headers.authorization, TokenTypeEnum.refresh);
        req.user = user;
        req.decoded = decoded;
        next();
    } catch (error) {
        next(error);
    }
};

export const authorization = (accessRoles: RoleEnum[] = []) => {
    return (req: Request, res: Response, next: NextFunction) => {
        if (!req.user || !accessRoles.includes(req.user.role)) {
            return next(new AppError("Not authorized to access this resource", 403));
        }
        next();
    };
};
