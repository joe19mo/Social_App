"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EventEnum = exports.NotificationTypeEnum = void 0;
var notification_enum_1 = require("./notification.enum");
Object.defineProperty(exports, "NotificationTypeEnum", { enumerable: true, get: function () { return notification_enum_1.NotificationTypeEnum; } });
var EventEnum;
(function (EventEnum) {
    EventEnum["confirmEmail"] = "confirmEmail";
    EventEnum["forgetPassword"] = "forgetPassword";
    EventEnum["sendNotification"] = "sendNotification";
})(EventEnum || (exports.EventEnum = EventEnum = {}));
