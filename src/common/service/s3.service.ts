import fs from "node:fs";
import {
    DeleteObjectCommand,
    DeleteObjectsCommand,
    GetObjectCommand,
    ListObjectsV2Command,
    ObjectCannedACL,
    PutObjectCommand,
    S3Client
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { v4 as uuidv4 } from "uuid";
import { envConfig } from "../../config/config.service";
import { Store_Enum } from "../enum/multer.enum";
import { AppError } from "../utils/globalErrorHandling";

export const s3Client = () => {
    return new S3Client({
        region: envConfig.AWS_REGION,
        credentials: {
            accessKeyId: envConfig.AWS_ACCESS_KEY_ID,
            secretAccessKey: envConfig.AWS_SECRET_ACCESS_KEY
        }
    });
};

export const uploadFile = async ({
    storeType = Store_Enum.memory,
    Bucket = envConfig.AWS_BUCKET_NAME,
    ACL = "private",
    path = "general",
    file
}: {
    storeType?: Store_Enum;
    Bucket?: string;
    ACL?: ObjectCannedACL;
    path?: string;
    file: Express.Multer.File;
}): Promise<string> => {
    const Key = `${envConfig.APPLICATION_NAME}/${path}/${uuidv4()}_${file.originalname}`;

    const command = new PutObjectCommand({
        Bucket,
        ACL,
        Key,
        Body: storeType === Store_Enum.memory ? file.buffer : fs.createReadStream(file.path),
        ContentType: file.mimetype
    });

    await s3Client().send(command);

    if (storeType === Store_Enum.disk && file.path && fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
    }

    return Key;
};

export const uploadLargeFile = async ({
    storeType = Store_Enum.memory,
    Bucket = envConfig.AWS_BUCKET_NAME,
    ACL = "private",
    path = "general",
    file
}: {
    storeType?: Store_Enum;
    Bucket?: string;
    ACL?: ObjectCannedACL;
    path?: string;
    file: Express.Multer.File;
}): Promise<string> => {
    const Key = `${envConfig.APPLICATION_NAME}/${path}/${uuidv4()}_${file.originalname}`;

    const upload = new Upload({
        client: s3Client(),
        params: {
            Bucket,
            ACL,
            Key,
            Body: storeType === Store_Enum.memory ? file.buffer : fs.createReadStream(file.path),
            ContentType: file.mimetype
        },
        partSize: 5 * 1024 * 1024
    });

    await upload.done();

    if (storeType === Store_Enum.disk && file.path && fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
    }

    return Key;
};

export const uploadFiles = async ({
    storeType = Store_Enum.memory,
    Bucket = envConfig.AWS_BUCKET_NAME,
    ACL = "private",
    path = "general",
    files,
    useLarge = false
}: {
    storeType?: Store_Enum;
    Bucket?: string;
    ACL?: ObjectCannedACL;
    path?: string;
    files: Express.Multer.File[];
    useLarge?: boolean;
}): Promise<string[]> => {
    if (!files?.length) {
        return [];
    }

    const uploader = useLarge ? uploadLargeFile : uploadFile;
    const urls = await Promise.all(
        files.map((file) =>
            uploader({
                storeType,
                Bucket,
                ACL,
                path,
                file
            })
        )
    );

    return urls;
};

export const createUploadFilePresignedUrl = async ({
    Bucket = envConfig.AWS_BUCKET_NAME,
    path = "general",
    originalname,
    ContentType,
    expiresIn = 120
}: {
    Bucket?: string;
    path?: string;
    originalname: string;
    ContentType: string;
    expiresIn?: number;
}): Promise<{ url: string; Key: string }> => {
    const Key = `${envConfig.APPLICATION_NAME}/${path}/${uuidv4()}_${originalname}`;
    const command = new PutObjectCommand({
        Bucket,
        Key,
        ContentType
    });

    const url = await getSignedUrl(s3Client(), command, { expiresIn });
    return { url, Key };
};

export const getFile = async ({
    Bucket = envConfig.AWS_BUCKET_NAME,
    Key
}: {
    Bucket?: string;
    Key: string;
}) => {
    const command = new GetObjectCommand({
        Bucket,
        Key
    });

    return s3Client().send(command);
};

export const createGetFilePresignedUrl = async ({
    Bucket = envConfig.AWS_BUCKET_NAME,
    Key,
    expiresIn = 120,
    downloadName
}: {
    Bucket?: string;
    Key: string;
    expiresIn?: number;
    downloadName?: string;
}): Promise<string> => {
    const command = new GetObjectCommand({
        Bucket,
        Key,
        ...(downloadName
            ? { ResponseContentDisposition: `attachment; filename="${downloadName}"` }
            : {})
    });

    return getSignedUrl(s3Client(), command, { expiresIn });
};

export const deleteFile = async ({
    Bucket = envConfig.AWS_BUCKET_NAME,
    Key
}: {
    Bucket?: string;
    Key: string;
}) => {
    const command = new DeleteObjectCommand({
        Bucket,
        Key
    });

    return s3Client().send(command);
};

export const deleteFiles = async ({
    Bucket = envConfig.AWS_BUCKET_NAME,
    urls,
    Quiet = false
}: {
    Bucket?: string;
    urls: string[];
    Quiet?: boolean;
}) => {
    if (!urls?.length) return;

    const Objects = urls.map((Key) => ({ Key }));
    const command = new DeleteObjectsCommand({
        Bucket,
        Delete: {
            Objects,
            Quiet
        }
    });

    return s3Client().send(command);
};

export const listFiles = async ({
    Bucket = envConfig.AWS_BUCKET_NAME,
    path
}: {
    Bucket?: string;
    path: string;
}) => {
    const command = new ListObjectsV2Command({
        Bucket,
        Prefix: `${envConfig.APPLICATION_NAME}/${path}`
    });

    const result = await s3Client().send(command);
    if (!result.Contents?.length) {
        throw new AppError("No files found in this path", 404);
    }

    return result;
};

export const deleteFolderByPrefix = async ({
    Bucket = envConfig.AWS_BUCKET_NAME,
    path,
    Quiet = false
}: {
    Bucket?: string;
    path: string;
    Quiet?: boolean;
}) => {
    const fileList = await listFiles({ Bucket, path });
    const urls = (fileList.Contents || [])
        .map((item) => item.Key)
        .filter((key): key is string => Boolean(key));

    if (!urls.length) return;
    return deleteFiles({ Bucket, urls, Quiet });
};

export class S3Service {
    uploadFile = uploadFile;
    uploadLargeFile = uploadLargeFile;
    uploadFiles = uploadFiles;
    createUploadFilePresignedUrl = createUploadFilePresignedUrl;
    getFile = getFile;
    createGetFilePresignedUrl = createGetFilePresignedUrl;
    deleteFile = deleteFile;
    deleteFiles = deleteFiles;
    listFiles = listFiles;
    deleteFolderByPrefix = deleteFolderByPrefix;
}
