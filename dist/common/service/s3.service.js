"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.S3Service = exports.deleteFolderByPrefix = exports.listFiles = exports.deleteFiles = exports.deleteFile = exports.createGetFilePresignedUrl = exports.getFile = exports.createUploadFilePresignedUrl = exports.uploadFiles = exports.uploadLargeFile = exports.uploadFile = exports.s3Client = void 0;
const node_fs_1 = __importDefault(require("node:fs"));
const client_s3_1 = require("@aws-sdk/client-s3");
const lib_storage_1 = require("@aws-sdk/lib-storage");
const s3_request_presigner_1 = require("@aws-sdk/s3-request-presigner");
const uuid_1 = require("uuid");
const config_service_1 = require("../../config/config.service");
const multer_enum_1 = require("../enum/multer.enum");
const globalErrorHandling_1 = require("../utils/globalErrorHandling");
const s3Client = () => {
    return new client_s3_1.S3Client({
        region: config_service_1.envConfig.AWS_REGION,
        credentials: {
            accessKeyId: config_service_1.envConfig.AWS_ACCESS_KEY_ID,
            secretAccessKey: config_service_1.envConfig.AWS_SECRET_ACCESS_KEY
        }
    });
};
exports.s3Client = s3Client;
const uploadFile = async ({ storeType = multer_enum_1.Store_Enum.memory, Bucket = config_service_1.envConfig.AWS_BUCKET_NAME, ACL = "private", path = "general", file }) => {
    const Key = `${config_service_1.envConfig.APPLICATION_NAME}/${path}/${(0, uuid_1.v4)()}_${file.originalname}`;
    const command = new client_s3_1.PutObjectCommand({
        Bucket,
        ACL,
        Key,
        Body: storeType === multer_enum_1.Store_Enum.memory ? file.buffer : node_fs_1.default.createReadStream(file.path),
        ContentType: file.mimetype
    });
    await (0, exports.s3Client)().send(command);
    if (storeType === multer_enum_1.Store_Enum.disk && file.path && node_fs_1.default.existsSync(file.path)) {
        node_fs_1.default.unlinkSync(file.path);
    }
    return Key;
};
exports.uploadFile = uploadFile;
const uploadLargeFile = async ({ storeType = multer_enum_1.Store_Enum.memory, Bucket = config_service_1.envConfig.AWS_BUCKET_NAME, ACL = "private", path = "general", file }) => {
    const Key = `${config_service_1.envConfig.APPLICATION_NAME}/${path}/${(0, uuid_1.v4)()}_${file.originalname}`;
    const upload = new lib_storage_1.Upload({
        client: (0, exports.s3Client)(),
        params: {
            Bucket,
            ACL,
            Key,
            Body: storeType === multer_enum_1.Store_Enum.memory ? file.buffer : node_fs_1.default.createReadStream(file.path),
            ContentType: file.mimetype
        },
        partSize: 5 * 1024 * 1024
    });
    await upload.done();
    if (storeType === multer_enum_1.Store_Enum.disk && file.path && node_fs_1.default.existsSync(file.path)) {
        node_fs_1.default.unlinkSync(file.path);
    }
    return Key;
};
exports.uploadLargeFile = uploadLargeFile;
const uploadFiles = async ({ storeType = multer_enum_1.Store_Enum.memory, Bucket = config_service_1.envConfig.AWS_BUCKET_NAME, ACL = "private", path = "general", files, useLarge = false }) => {
    if (!files?.length) {
        return [];
    }
    const uploader = useLarge ? exports.uploadLargeFile : exports.uploadFile;
    const urls = await Promise.all(files.map((file) => uploader({
        storeType,
        Bucket,
        ACL,
        path,
        file
    })));
    return urls;
};
exports.uploadFiles = uploadFiles;
const createUploadFilePresignedUrl = async ({ Bucket = config_service_1.envConfig.AWS_BUCKET_NAME, path = "general", originalname, ContentType, expiresIn = 120 }) => {
    const Key = `${config_service_1.envConfig.APPLICATION_NAME}/${path}/${(0, uuid_1.v4)()}_${originalname}`;
    const command = new client_s3_1.PutObjectCommand({
        Bucket,
        Key,
        ContentType
    });
    const url = await (0, s3_request_presigner_1.getSignedUrl)((0, exports.s3Client)(), command, { expiresIn });
    return { url, Key };
};
exports.createUploadFilePresignedUrl = createUploadFilePresignedUrl;
const getFile = async ({ Bucket = config_service_1.envConfig.AWS_BUCKET_NAME, Key }) => {
    const command = new client_s3_1.GetObjectCommand({
        Bucket,
        Key
    });
    return (0, exports.s3Client)().send(command);
};
exports.getFile = getFile;
const createGetFilePresignedUrl = async ({ Bucket = config_service_1.envConfig.AWS_BUCKET_NAME, Key, expiresIn = 120, downloadName }) => {
    const command = new client_s3_1.GetObjectCommand({
        Bucket,
        Key,
        ...(downloadName
            ? { ResponseContentDisposition: `attachment; filename="${downloadName}"` }
            : {})
    });
    return (0, s3_request_presigner_1.getSignedUrl)((0, exports.s3Client)(), command, { expiresIn });
};
exports.createGetFilePresignedUrl = createGetFilePresignedUrl;
const deleteFile = async ({ Bucket = config_service_1.envConfig.AWS_BUCKET_NAME, Key }) => {
    const command = new client_s3_1.DeleteObjectCommand({
        Bucket,
        Key
    });
    return (0, exports.s3Client)().send(command);
};
exports.deleteFile = deleteFile;
const deleteFiles = async ({ Bucket = config_service_1.envConfig.AWS_BUCKET_NAME, urls, Quiet = false }) => {
    if (!urls?.length)
        return;
    const Objects = urls.map((Key) => ({ Key }));
    const command = new client_s3_1.DeleteObjectsCommand({
        Bucket,
        Delete: {
            Objects,
            Quiet
        }
    });
    return (0, exports.s3Client)().send(command);
};
exports.deleteFiles = deleteFiles;
const listFiles = async ({ Bucket = config_service_1.envConfig.AWS_BUCKET_NAME, path }) => {
    const command = new client_s3_1.ListObjectsV2Command({
        Bucket,
        Prefix: `${config_service_1.envConfig.APPLICATION_NAME}/${path}`
    });
    const result = await (0, exports.s3Client)().send(command);
    if (!result.Contents?.length) {
        throw new globalErrorHandling_1.AppError("No files found in this path", 404);
    }
    return result;
};
exports.listFiles = listFiles;
const deleteFolderByPrefix = async ({ Bucket = config_service_1.envConfig.AWS_BUCKET_NAME, path, Quiet = false }) => {
    const fileList = await (0, exports.listFiles)({ Bucket, path });
    const urls = (fileList.Contents || [])
        .map((item) => item.Key)
        .filter((key) => Boolean(key));
    if (!urls.length)
        return;
    return (0, exports.deleteFiles)({ Bucket, urls, Quiet });
};
exports.deleteFolderByPrefix = deleteFolderByPrefix;
class S3Service {
    uploadFile = exports.uploadFile;
    uploadLargeFile = exports.uploadLargeFile;
    uploadFiles = exports.uploadFiles;
    createUploadFilePresignedUrl = exports.createUploadFilePresignedUrl;
    getFile = exports.getFile;
    createGetFilePresignedUrl = exports.createGetFilePresignedUrl;
    deleteFile = exports.deleteFile;
    deleteFiles = exports.deleteFiles;
    listFiles = exports.listFiles;
    deleteFolderByPrefix = exports.deleteFolderByPrefix;
}
exports.S3Service = S3Service;
