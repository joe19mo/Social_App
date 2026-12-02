import type { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { z, type ZodTypeAny } from "zod";
import { AppError } from "../utils/globalErrorHandling";

type ReqKeyType = "body" | "params" | "query" | "headers" | "file" | "files";
export type SchemaType = Partial<Record<ReqKeyType, ZodTypeAny>>;

export const generalRules = {
    email: z.string().email(),
    password: z.string().min(8).max(64),
    otp: z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
    id: z.string().refine((val) => Types.ObjectId.isValid(val), {
        message: "Invalid ObjectId"
    }),
    file: (mimetypes?: string[]) =>
        z.object({
            fieldname: z.string(),
            originalname: z.string(),
            encoding: z.string(),
            mimetype: mimetypes?.length
                ? z.string().refine((val) => mimetypes.includes(val), { message: "Invalid file mimetype" })
                : z.string(),
            buffer: z.any().optional(),
            path: z.string().optional(),
            size: z.number().positive()
        })
};

export const Validation = (schema: SchemaType) => {
    return (req: Request, res: Response, next: NextFunction) => {
        if (!req.body) {
            req.body = {};
        }

        if (!schema.file && req.file?.fieldname) {
            req.body[req.file.fieldname] = req.file;
        }

        if (!schema.files && Array.isArray(req.files) && req.files.length > 0 && req.files[0]?.fieldname) {
            req.body[req.files[0].fieldname] = req.files;
        }

        const validationErrors: Array<{ key: string; issues: Array<{ path: string; message: string }> }> = [];

        for (const key of Object.keys(schema) as ReqKeyType[]) {
            const currentSchema = schema[key];
            if (!currentSchema) continue;

            const result = currentSchema.safeParse(req[key]);
            if (!result.success) {
                validationErrors.push({
                    key,
                    issues: result.error.issues.map((issue) => ({
                        path: issue.path.join("."),
                        message: issue.message
                    }))
                });
            } else if (key === "body" || key === "params") {
                req[key] = result.data;
            }
        }

        if (validationErrors.length > 0) {
            return next(new AppError("Validation Error", 400, validationErrors));
        }

        next();
    };
};
