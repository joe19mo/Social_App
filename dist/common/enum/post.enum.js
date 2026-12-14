"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OnModelEnum = exports.ActionEnum = exports.AvailabilityEnum = exports.AllowEnum = void 0;
var AllowEnum;
(function (AllowEnum) {
    AllowEnum["allow"] = "allow";
    AllowEnum["deny"] = "deny";
})(AllowEnum || (exports.AllowEnum = AllowEnum = {}));
var AvailabilityEnum;
(function (AvailabilityEnum) {
    AvailabilityEnum["public"] = "public";
    AvailabilityEnum["friends"] = "friends";
    AvailabilityEnum["onlyMe"] = "onlyMe";
})(AvailabilityEnum || (exports.AvailabilityEnum = AvailabilityEnum = {}));
var ActionEnum;
(function (ActionEnum) {
    ActionEnum["like"] = "like";
    ActionEnum["disLike"] = "disLike";
})(ActionEnum || (exports.ActionEnum = ActionEnum = {}));
var OnModelEnum;
(function (OnModelEnum) {
    OnModelEnum["Post"] = "Post";
    OnModelEnum["Comment"] = "Comment";
})(OnModelEnum || (exports.OnModelEnum = OnModelEnum = {}));
