"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Validation = exports.generalRules = void 0;
const mongoose_1 = require("mongoose");
const zod_1 = require("zod");
const globalErrorHandling_1 = require("../utils/globalErrorHandling");
exports.generalRules = {
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(8).max(64),
    otp: zod_1.z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
    id: zod_1.z.string().refine((val) => mongoose_1.Types.ObjectId.isValid(val), {
        message: "Invalid ObjectId"
    }),
    file: (mimetypes) => zod_1.z.object({
        fieldname: zod_1.z.string(),
        originalname: zod_1.z.string(),
        encoding: zod_1.z.string(),
        mimetype: mimetypes?.length
            ? zod_1.z.string().refine((val) => mimetypes.includes(val), { message: "Invalid file mimetype" })
            : zod_1.z.string(),
        buffer: zod_1.z.any().optional(),
        path: zod_1.z.string().optional(),
        size: zod_1.z.number().positive()
    })
};
const Validation = (schema) => {
    return (req, res, next) => {
        if (!req.body) {
            req.body = {};
        }
        if (!schema.file && req.file?.fieldname) {
            req.body[req.file.fieldname] = req.file;
        }
        if (!schema.files && Array.isArray(req.files) && req.files.length > 0 && req.files[0]?.fieldname) {
            req.body[req.files[0].fieldname] = req.files;
        }
        const validationErrors = [];
        for (const key of Object.keys(schema)) {
            const currentSchema = schema[key];
            if (!currentSchema)
                continue;
            const result = currentSchema.safeParse(req[key]);
            if (!result.success) {
                validationErrors.push({
                    key,
                    issues: result.error.issues.map((issue) => ({
                        path: issue.path.join("."),
                        message: issue.message
                    }))
                });
            }
            else if (key === "body" || key === "params") {
                req[key] = result.data;
            }
        }
        if (validationErrors.length > 0) {
            return next(new globalErrorHandling_1.AppError("Validation Error", 400, validationErrors));
        }
        next();
    };
};
exports.Validation = Validation;
