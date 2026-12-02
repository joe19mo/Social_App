"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PostAvailability = void 0;
const post_enum_1 = require("../../common/enum/post.enum");
const PostAvailability = (req) => {
    return [
        { availability: post_enum_1.AvailabilityEnum.public },
        { availability: post_enum_1.AvailabilityEnum.onlyMe, createdBy: req.user._id },
        { availability: post_enum_1.AvailabilityEnum.friends, createdBy: { $in: [...(req.user.friends || []), req.user._id] } },
        { tags: { $in: [req.user._id] } }
    ];
};
exports.PostAvailability = PostAvailability;
