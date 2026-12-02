import os from "node:os";
import multer, { type FileFilterCallback } from "multer";
import type { Request } from "express";
import { v4 as uuidv4 } from "uuid";
import { fileValidation, Store_Enum } from "../enum/multer.enum";
import { AppError } from "../utils/globalErrorHandling";

export const multer_cloud = ({
    storeType = Store_Enum.memory,
    customTypes = fileValidation.image,
    maxSize = 5 * 1024 * 1024
}: {
    storeType?: Store_Enum;
    customTypes?: string[];
    maxSize?: number;
} = {}) => {
    const storage =
        storeType === Store_Enum.memory
            ? multer.memoryStorage()
            : multer.diskStorage({
                  destination: os.tmpdir(),
                  filename: (req: Request, file: Express.Multer.File, cb) => {
                      cb(null, `${uuidv4()}_${file.originalname}`);
                  }
              });

    const fileFilter = (req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
        if (!customTypes.includes(file.mimetype)) {
            return cb(new AppError(`Invalid file type: ${file.mimetype}`, 400));
        }
        cb(null, true);
    };

    return multer({
        storage,
        fileFilter,
        limits: {
            fileSize: maxSize
        }
    });
};
