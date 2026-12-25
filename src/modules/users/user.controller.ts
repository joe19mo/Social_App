import { Router } from "express";
import US from "./user.service";
import { authentication, authorization } from "../../common/middleware/authentication";
import { Validation } from "../../common/middleware/validation";
import * as UV from "./user.validation";
import { multer_cloud } from "../../common/middleware/multer.cloud";
import { fileValidation, Store_Enum } from "../../common/enum/multer.enum";
import { RoleEnum } from "../../common/enum/user.enum";

const userRouter = Router();

userRouter.get("/profile", authentication, US.getProfile);
userRouter.get("/profile/:userId", authentication, Validation(UV.userIdParamSchema), US.getPublicProfile);
userRouter.patch("/profile", authentication, Validation(UV.updateProfileSchema), US.updateProfile);
userRouter.patch("/friends/:userId", authentication, Validation(UV.userIdParamSchema), US.toggleFriend);
userRouter.patch("/password", authentication, Validation(UV.updatePasswordSchema), US.updatePassword);
userRouter.patch("/fcm-token", authentication, Validation(UV.fcmTokenSchema), US.saveFcmToken);

userRouter.patch(
    "/profile-image",
    authentication,
    multer_cloud({ storeType: Store_Enum.memory, customTypes: fileValidation.image }).single("attachment"),
    Validation(UV.profileImageSchema),
    US.uploadProfileImage
);

userRouter.post(
    "/upload-large",
    authentication,
    multer_cloud({ storeType: Store_Enum.disk, customTypes: [...fileValidation.image, ...fileValidation.video], maxSize: 100 * 1024 * 1024 }).single("attachment"),
    US.uploadLargeMedia
);

userRouter.patch(
    "/profile-image/presigned",
    authentication,
    Validation(UV.presignedUrlSchema),
    US.uploadProfileImagePresigned
);

userRouter.patch(
    "/cover-images",
    authentication,
    multer_cloud({ storeType: Store_Enum.memory, customTypes: fileValidation.image }).array("attachments", 5),
    Validation(UV.coverImagesSchema),
    US.uploadCoverImages
);

userRouter.get("/upload/presigned-url", authentication, US.getFilePresigned);
userRouter.get("/upload/files", authentication, US.getFilesList);
userRouter.get("/upload/*path", US.getFileStream);
userRouter.delete("/upload/file", authentication, US.deleteSingleFile);
userRouter.delete("/upload/files", authentication, Validation(UV.deleteFilesSchema), US.deleteMultipleFiles);
userRouter.delete("/upload/folder", authentication, US.deleteFolder);

userRouter.delete("/freeze/{:userId}", authentication, Validation(UV.freezeAccountSchema), US.freezeAccount);
userRouter.patch("/freeze/{:userId}", authentication, Validation(UV.freezeAccountSchema), US.freezeAccount);
userRouter.patch(
    "/restore/:userId",
    authentication,
    Validation(UV.restoreAccountSchema),
    US.restoreAccount
);
userRouter.delete(
    "/hard-delete/{:userId}",
    authentication,
    Validation(UV.freezeAccountSchema),
    US.hardDeleteAccount
);

export default userRouter;
