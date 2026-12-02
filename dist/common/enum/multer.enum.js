"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fileValidation = exports.Store_Enum = void 0;
var Store_Enum;
(function (Store_Enum) {
    Store_Enum["memory"] = "memory";
    Store_Enum["disk"] = "disk";
})(Store_Enum || (exports.Store_Enum = Store_Enum = {}));
exports.fileValidation = {
    image: ["image/jpeg", "image/png", "image/jpg", "image/webp", "image/gif"],
    video: ["video/mp4", "video/mpeg", "video/webm"],
    audio: ["audio/mpeg", "audio/wav", "audio/ogg"],
    pdf: ["application/pdf"]
};
