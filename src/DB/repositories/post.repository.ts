import type { Model } from "mongoose";
import PostModel, { type IPost } from "../models/post.model";
import { DBRepository } from "./db.repository";

export class PostRepository extends DBRepository<IPost> {
    constructor(protected override readonly model: Model<IPost> = PostModel) {
        super(model);
    }
}
