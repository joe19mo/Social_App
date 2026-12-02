export enum Store_Enum {
    memory = "memory",
    disk = "disk"
}

export const fileValidation = {
    image: ["image/jpeg", "image/png", "image/jpg", "image/webp", "image/gif"],
    video: ["video/mp4", "video/mpeg", "video/webm"],
    audio: ["audio/mpeg", "audio/wav", "audio/ogg"],
    pdf: ["application/pdf"]
};
