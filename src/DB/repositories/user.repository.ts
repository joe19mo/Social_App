import type { Model } from "mongoose";
import UserModel, { type HUserDocument, type IUser } from "../models/user.model";
import { DBRepository } from "./db.repository";
import { AppError } from "../../common/utils/globalErrorHandling";

export class UserRepository extends DBRepository<IUser> {
    constructor(protected override readonly model: Model<IUser> = UserModel) {
        super(model);
    }

    async createOneUser(data: Partial<IUser>): Promise<HUserDocument> {
        const user = await this.model.create(data as IUser);
        if (!user) {
            throw new AppError("Failed to create user", 500);
        }
        return user;
    }
}
