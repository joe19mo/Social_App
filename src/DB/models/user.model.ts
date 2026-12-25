import mongoose, { type HydratedDocument, Schema, Types } from "mongoose";
import { GenderEnum, ProviderEnum, RoleEnum } from "../../common/enum/user.enum";
import { GenerateHash } from "../../common/security/hash";
import { Encrypt } from "../../common/security/encryption";
import { eventEmitter } from "../../common/events/email.event";
import { EventEnum } from "../../common/enum/event.enum";
import { deleteFolderByPrefix } from "../../common/service/s3.service";

export interface IUser {
    fName: string;
    lName: string;
    userName?: string;
    email: string;
    password: string;
    age?: number;
    phone?: string;
    address?: string;
    gender: GenderEnum;
    role: RoleEnum;
    provider: ProviderEnum;
    confirmed?: boolean;
    otp?: string;
    profileImage?: string;
    tempProfileImage?: string;
    coverImages?: string[];
    fcmToken?: string;
    friends?: Types.ObjectId[];
    changeCredentialsAt?: Date;
    deletedAt?: Date;
    deletedBy?: Types.ObjectId;
    restoredAt?: Date;
    restoredBy?: Types.ObjectId;
}

export type HUserDocument = HydratedDocument<IUser>;

const userSchema = new Schema<IUser>(
    {
        fName: { type: String, required: true, trim: true, minLength: 2, maxLength: 25 },
        lName: { type: String, required: true, trim: true, minLength: 2, maxLength: 25 },
        email: { type: String, required: true, unique: true, trim: true, lowercase: true },
        password: {
            type: String,
            required: function (this: IUser) {
                return this.provider === ProviderEnum.google ? false : true;
            }
        },
        age: { type: Number, min: 13, max: 100 },
        phone: { type: String, trim: true },
        address: { type: String, trim: true },
        gender: { type: String, enum: GenderEnum, default: GenderEnum.male },
        role: { type: String, enum: RoleEnum, default: RoleEnum.user },
        provider: { type: String, enum: ProviderEnum, default: ProviderEnum.system },
        confirmed: { type: Boolean, default: false },
        otp: { type: String },
        profileImage: { type: String },
        tempProfileImage: { type: String },
        coverImages: [{ type: String }],
        fcmToken: { type: String },
        friends: [{ type: Schema.Types.ObjectId, ref: "User" }],
        changeCredentialsAt: { type: Date },
        deletedAt: { type: Date },
        deletedBy: { type: Schema.Types.ObjectId, ref: "User" },
        restoredAt: { type: Date },
        restoredBy: { type: Schema.Types.ObjectId, ref: "User" }
    },
    {
        timestamps: true,
        strictQuery: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true }
    }
);

userSchema
    .virtual("userName")
    .set(function (value: string) {
        const [fName, ...rest] = value.trim().split(" ");
        this.set({ fName: fName || "", lName: rest.join(" ") || "" });
    })
    .get(function () {
        return `${this.fName} ${this.lName}`;
    });

userSchema.pre("validate", function () {
    if (this.fName) this.fName = this.fName.trim();
    if (this.lName) this.lName = this.lName.trim();
});

userSchema.pre("save", async function (this: HUserDocument & { wasNew?: boolean; plainOtp?: string }, options) {
    this.wasNew = this.isNew;
    const modified = this.modifiedPaths();

    if (modified.includes("password") && this.password) {
        this.password = await GenerateHash(this.password);
    }

    if (modified.includes("phone") && this.phone) {
        this.phone = Encrypt(this.phone);
    }

    if (modified.includes("otp") && this.otp) {
        this.plainOtp = this.otp;
        this.otp = await GenerateHash(this.otp);
    }

    void options;
});

userSchema.post("save", function (doc, next) {
    const typedDoc = doc as HUserDocument & { wasNew?: boolean; plainOtp?: string };
    if (typedDoc.wasNew && typedDoc.plainOtp) {
        eventEmitter.emit(EventEnum.confirmEmail, {
            email: typedDoc.email,
            otp: typedDoc.plainOtp
        });
    }
    next();
});

userSchema.pre(
    ["find", "findOne", "findOneAndUpdate", "findOneAndDelete", "updateOne", "updateMany", "deleteOne", "deleteMany", "countDocuments"],
    { document: false, query: true },
    function () {
        const query = this.getQuery() as Record<string, unknown>;
        const { paranoid, ...rest } = query;
        if (paranoid === false) {
            this.setQuery({ ...rest });
        } else if (rest.deletedAt === undefined) {
            this.setQuery({ ...rest, deletedAt: { $exists: false } });
        } else {
            this.setQuery({ ...rest });
        }
    }
);

userSchema.post("findOneAndUpdate", async function (doc: HUserDocument | null, next) {
    if (!doc) return next();

    const update = this.getUpdate() as Record<string, unknown> | null;
    const setObj = (update?.$set as Record<string, unknown> | undefined) || update;
    const isFreezing = Boolean(setObj?.deletedAt);
    const isRestoring = Boolean(setObj?.restoredAt);

    const PostModelRef = mongoose.models.Post;
    const CommentModelRef = mongoose.models.Comment;
    const NotificationModelRef = mongoose.models.Notification;

    try {
        if (isFreezing) {
            const freezePayload = {
                $set: {
                    deletedAt: doc.deletedAt || new Date(),
                    deletedBy: doc.deletedBy || doc._id
                },
                $unset: { restoredAt: "", restoredBy: "" }
            };

            await Promise.all([
                PostModelRef
                    ? PostModelRef.updateMany({ createdBy: doc._id }, freezePayload)
                    : Promise.resolve(),
                CommentModelRef
                    ? CommentModelRef.updateMany({ createdBy: doc._id }, freezePayload)
                    : Promise.resolve(),
                NotificationModelRef
                    ? NotificationModelRef.updateMany(
                          { $or: [{ recipient_id: doc._id }, { sender_id: doc._id }] },
                          freezePayload
                      )
                    : Promise.resolve()
            ]);
        } else if (isRestoring) {
            const restorePayload = {
                $set: {
                    restoredAt: doc.restoredAt || new Date(),
                    restoredBy: doc.restoredBy || doc._id
                },
                $unset: { deletedAt: "", deletedBy: "" }
            };

            await Promise.all([
                PostModelRef
                    ? PostModelRef.updateMany(
                          { createdBy: doc._id, paranoid: false, deletedAt: { $exists: true } } as Record<string, unknown>,
                          restorePayload
                      )
                    : Promise.resolve(),
                CommentModelRef
                    ? CommentModelRef.updateMany(
                          { createdBy: doc._id, paranoid: false, deletedAt: { $exists: true } } as Record<string, unknown>,
                          restorePayload
                      )
                    : Promise.resolve(),
                NotificationModelRef
                    ? NotificationModelRef.updateMany(
                          {
                              $or: [{ recipient_id: doc._id }, { sender_id: doc._id }],
                              paranoid: false,
                              deletedAt: { $exists: true }
                          } as Record<string, unknown>,
                          restorePayload
                      )
                    : Promise.resolve()
            ]);
        }
    } catch (error) {
        console.error("Failed to cascade user soft-delete state:", error);
    }

    next();
});

userSchema.post("findOneAndDelete", async function (doc: HUserDocument | null, next) {
    if (!doc) return next();

    const UserModelRef = mongoose.models.User;
    const PostModelRef = mongoose.models.Post;
    const CommentModelRef = mongoose.models.Comment;
    const NotificationModelRef = mongoose.models.Notification;

    try {
        await Promise.all([
            UserModelRef
                ? UserModelRef.updateMany(
                      { friends: doc._id, paranoid: false } as Record<string, unknown>,
                      { $pull: { friends: doc._id } }
                  )
                : Promise.resolve(),
            PostModelRef
                ? PostModelRef.deleteMany({ createdBy: doc._id, paranoid: false } as Record<string, unknown>)
                : Promise.resolve(),
            CommentModelRef
                ? CommentModelRef.deleteMany({ createdBy: doc._id, paranoid: false } as Record<string, unknown>)
                : Promise.resolve(),
            NotificationModelRef
                ? NotificationModelRef.deleteMany({
                      $or: [{ recipient_id: doc._id }, { sender_id: doc._id }],
                      paranoid: false
                  } as Record<string, unknown>)
                : Promise.resolve(),
            deleteFolderByPrefix({ path: `users/${doc._id.toString()}` }).catch(() => undefined)
        ]);
    } catch (error) {
        console.error("Failed to cleanup deleted user resources:", error);
    }

    next();
});

userSchema.pre("insertMany", async function (docs: IUser[]) {
    for (const doc of docs) {
        if (doc.password) {
            doc.password = await GenerateHash(doc.password);
        }
    }
});

const UserModel = (mongoose.models.User as mongoose.Model<IUser>) || mongoose.model<IUser>("User", userSchema);
export default UserModel;
