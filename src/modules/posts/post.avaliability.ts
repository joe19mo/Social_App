import type { Request } from "express";
import { AvailabilityEnum } from "../../common/enum/post.enum";

export const PostAvailability = (req: Request) => {
    return [
        { availability: AvailabilityEnum.public },
        { availability: AvailabilityEnum.onlyMe, createdBy: req.user._id },
        { availability: AvailabilityEnum.friends, createdBy: { $in: [...(req.user.friends || []), req.user._id] } },
        { tags: { $in: [req.user._id] } }
    ];
};
