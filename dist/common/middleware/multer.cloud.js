"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.multer_cloud = void 0;
const node_os_1 = __importDefault(require("node:os"));
const multer_1 = __importDefault(require("multer"));
const uuid_1 = require("uuid");
const multer_enum_1 = require("../enum/multer.enum");
const globalErrorHandling_1 = require("../utils/globalErrorHandling");
const multer_cloud = ({ storeType = multer_enum_1.Store_Enum.memory, customTypes = multer_enum_1.fileValidation.image, maxSize = 5 * 1024 * 1024 } = {}) => {
    const storage = storeType === multer_enum_1.Store_Enum.memory
        ? multer_1.default.memoryStorage()
        : multer_1.default.diskStorage({
            destination: node_os_1.default.tmpdir(),
            filename: (req, file, cb) => {
                cb(null, `${(0, uuid_1.v4)()}_${file.originalname}`);
            }
        });
    const fileFilter = (req, file, cb) => {
        if (!customTypes.includes(file.mimetype)) {
            return cb(new globalErrorHandling_1.AppError(`Invalid file type: ${file.mimetype}`, 400));
        }
        cb(null, true);
    };
    return (0, multer_1.default)({
        storage,
        fileFilter,
        limits: {
            fileSize: maxSize
        }
    });
};
exports.multer_cloud = multer_cloud;
