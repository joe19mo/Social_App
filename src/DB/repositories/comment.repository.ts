import type { Model } from "mongoose";
import CommentModel, { type IComment } from "../models/comment.model";
import { DBRepository } from "./db.repository";

export class CommentRepository extends DBRepository<IComment> {
    constructor(protected override readonly model: Model<IComment> = CommentModel) {
        super(model);
    }
}
