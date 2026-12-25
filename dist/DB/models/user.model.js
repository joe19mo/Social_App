"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importStar(require("mongoose"));
const user_enum_1 = require("../../common/enum/user.enum");
const hash_1 = require("../../common/security/hash");
const encryption_1 = require("../../common/security/encryption");
const email_event_1 = require("../../common/events/email.event");
const event_enum_1 = require("../../common/enum/event.enum");
const s3_service_1 = require("../../common/service/s3.service");
const userSchema = new mongoose_1.Schema({
    fName: { type: String, required: true, trim: true, minLength: 2, maxLength: 25 },
    lName: { type: String, required: true, trim: true, minLength: 2, maxLength: 25 },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    password: {
        type: String,
        required: function () {
            return this.provider === user_enum_1.ProviderEnum.google ? false : true;
        }
    },
    age: { type: Number, min: 13, max: 100 },
    phone: { type: String, trim: true },
    address: { type: String, trim: true },
    gender: { type: String, enum: user_enum_1.GenderEnum, default: user_enum_1.GenderEnum.male },
    role: { type: String, enum: user_enum_1.RoleEnum, default: user_enum_1.RoleEnum.user },
    provider: { type: String, enum: user_enum_1.ProviderEnum, default: user_enum_1.ProviderEnum.system },
    confirmed: { type: Boolean, default: false },
    otp: { type: String },
    profileImage: { type: String },
    tempProfileImage: { type: String },
    coverImages: [{ type: String }],
    fcmToken: { type: String },
    friends: [{ type: mongoose_1.Schema.Types.ObjectId, ref: "User" }],
    changeCredentialsAt: { type: Date },
    deletedAt: { type: Date },
    deletedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" },
    restoredAt: { type: Date },
    restoredBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" }
}, {
    timestamps: true,
    strictQuery: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});
userSchema
    .virtual("userName")
    .set(function (value) {
    const [fName, ...rest] = value.trim().split(" ");
    this.set({ fName: fName || "", lName: rest.join(" ") || "" });
})
    .get(function () {
    return `${this.fName} ${this.lName}`;
});
userSchema.pre("validate", function () {
    if (this.fName)
        this.fName = this.fName.trim();
    if (this.lName)
        this.lName = this.lName.trim();
});
userSchema.pre("save", async function (options) {
    this.wasNew = this.isNew;
    const modified = this.modifiedPaths();
    if (modified.includes("password") && this.password) {
        this.password = await (0, hash_1.GenerateHash)(this.password);
    }
    if (modified.includes("phone") && this.phone) {
        this.phone = (0, encryption_1.Encrypt)(this.phone);
    }
    if (modified.includes("otp") && this.otp) {
        this.plainOtp = this.otp;
        this.otp = await (0, hash_1.GenerateHash)(this.otp);
    }
    void options;
});
userSchema.post("save", function (doc, next) {
    const typedDoc = doc;
    if (typedDoc.wasNew && typedDoc.plainOtp) {
        email_event_1.eventEmitter.emit(event_enum_1.EventEnum.confirmEmail, {
            email: typedDoc.email,
            otp: typedDoc.plainOtp
        });
    }
    next();
});
userSchema.pre(["find", "findOne", "findOneAndUpdate", "findOneAndDelete", "updateOne", "updateMany", "deleteOne", "deleteMany", "countDocuments"], { document: false, query: true }, function () {
    const query = this.getQuery();
    const { paranoid, ...rest } = query;
    if (paranoid === false) {
        this.setQuery({ ...rest });
    }
    else if (rest.deletedAt === undefined) {
        this.setQuery({ ...rest, deletedAt: { $exists: false } });
    }
    else {
        this.setQuery({ ...rest });
    }
});
userSchema.post("findOneAndUpdate", async function (doc, next) {
    if (!doc)
        return next();
    const update = this.getUpdate();
    const setObj = update?.$set || update;
    const isFreezing = Boolean(setObj?.deletedAt);
    const isRestoring = Boolean(setObj?.restoredAt);
    const PostModelRef = mongoose_1.default.models.Post;
    const CommentModelRef = mongoose_1.default.models.Comment;
    const NotificationModelRef = mongoose_1.default.models.Notification;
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
                    ? NotificationModelRef.updateMany({ $or: [{ recipient_id: doc._id }, { sender_id: doc._id }] }, freezePayload)
                    : Promise.resolve()
            ]);
        }
        else if (isRestoring) {
            const restorePayload = {
                $set: {
                    restoredAt: doc.restoredAt || new Date(),
                    restoredBy: doc.restoredBy || doc._id
                },
                $unset: { deletedAt: "", deletedBy: "" }
            };
            await Promise.all([
                PostModelRef
                    ? PostModelRef.updateMany({ createdBy: doc._id, paranoid: false, deletedAt: { $exists: true } }, restorePayload)
                    : Promise.resolve(),
                CommentModelRef
                    ? CommentModelRef.updateMany({ createdBy: doc._id, paranoid: false, deletedAt: { $exists: true } }, restorePayload)
                    : Promise.resolve(),
                NotificationModelRef
                    ? NotificationModelRef.updateMany({
                        $or: [{ recipient_id: doc._id }, { sender_id: doc._id }],
                        paranoid: false,
                        deletedAt: { $exists: true }
                    }, restorePayload)
                    : Promise.resolve()
            ]);
        }
    }
    catch (error) {
        console.error("Failed to cascade user soft-delete state:", error);
    }
    next();
});
userSchema.post("findOneAndDelete", async function (doc, next) {
    if (!doc)
        return next();
    const UserModelRef = mongoose_1.default.models.User;
    const PostModelRef = mongoose_1.default.models.Post;
    const CommentModelRef = mongoose_1.default.models.Comment;
    const NotificationModelRef = mongoose_1.default.models.Notification;
    try {
        await Promise.all([
            UserModelRef
                ? UserModelRef.updateMany({ friends: doc._id, paranoid: false }, { $pull: { friends: doc._id } })
                : Promise.resolve(),
            PostModelRef
                ? PostModelRef.deleteMany({ createdBy: doc._id, paranoid: false })
                : Promise.resolve(),
            CommentModelRef
                ? CommentModelRef.deleteMany({ createdBy: doc._id, paranoid: false })
                : Promise.resolve(),
            NotificationModelRef
                ? NotificationModelRef.deleteMany({
                    $or: [{ recipient_id: doc._id }, { sender_id: doc._id }],
                    paranoid: false
                })
                : Promise.resolve(),
            (0, s3_service_1.deleteFolderByPrefix)({ path: `users/${doc._id.toString()}` }).catch(() => undefined)
        ]);
    }
    catch (error) {
        console.error("Failed to cleanup deleted user resources:", error);
    }
    next();
});
userSchema.pre("insertMany", async function (docs) {
    for (const doc of docs) {
        if (doc.password) {
            doc.password = await (0, hash_1.GenerateHash)(doc.password);
        }
    }
});
const UserModel = mongoose_1.default.models.User || mongoose_1.default.model("User", userSchema);
exports.default = UserModel;
