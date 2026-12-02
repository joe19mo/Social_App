import mongoose, { type HydratedDocument, Schema, Types } from "mongoose";
import { GenderEnum, ProviderEnum, RoleEnum } from "../../common/enum/user.enum";
import { GenerateHash } from "../../common/security/hash";
import { Encrypt } from "../../common/security/encryption";
import { eventEmitter } from "../../common/events/email.event";
import { EventEnum } from "../../common/enum/event.enum";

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

userSchema.pre(["find", "findOne", "findOneAndUpdate", "countDocuments"], function () {
    const query = this.getQuery() as Record<string, unknown>;
    const { paranoid, ...rest } = query;
    if (paranoid === false) {
        this.setQuery({ ...rest });
    } else {
        this.setQuery({ ...rest, deletedAt: { $exists: false } });
    }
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
