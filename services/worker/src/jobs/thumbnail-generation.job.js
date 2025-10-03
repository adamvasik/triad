"use strict";
var __runInitializers = (this && this.__runInitializers) || function (thisArg, initializers, value) {
    var useValue = arguments.length > 2;
    for (var i = 0; i < initializers.length; i++) {
        value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
    }
    return useValue ? value : void 0;
};
var __esDecorate = (this && this.__esDecorate) || function (ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
    function accept(f) { if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected"); return f; }
    var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
    var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
    var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
    var _, done = false;
    for (var i = decorators.length - 1; i >= 0; i--) {
        var context = {};
        for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
        for (var p in contextIn.access) context.access[p] = contextIn.access[p];
        context.addInitializer = function (f) { if (done) throw new TypeError("Cannot add initializers after decoration has completed"); extraInitializers.push(accept(f || null)); };
        var result = (0, decorators[i])(kind === "accessor" ? { get: descriptor.get, set: descriptor.set } : descriptor[key], context);
        if (kind === "accessor") {
            if (result === void 0) continue;
            if (result === null || typeof result !== "object") throw new TypeError("Object expected");
            if (_ = accept(result.get)) descriptor.get = _;
            if (_ = accept(result.set)) descriptor.set = _;
            if (_ = accept(result.init)) initializers.unshift(_);
        }
        else if (_ = accept(result)) {
            if (kind === "field") initializers.unshift(_);
            else descriptor[key] = _;
        }
    }
    if (target) Object.defineProperty(target, contextIn.name, descriptor);
    done = true;
};
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
var __setFunctionName = (this && this.__setFunctionName) || function (f, name, prefix) {
    if (typeof name === "symbol") name = name.description ? "[".concat(name.description, "]") : "";
    return Object.defineProperty(f, "name", { configurable: true, value: prefix ? "".concat(prefix, " ", name) : name });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ThumbnailGenerationJob = void 0;
// services/worker/src/jobs/thumbnail-generation.job.ts
var bullmq_1 = require("@nestjs/bullmq");
var client_s3_1 = require("@aws-sdk/client-s3");
var common_1 = require("@nestjs/common");
var THREE = require("three");
var GLTFLoader_1 = require("three/examples/jsm/loaders/GLTFLoader");
var ThumbnailGenerationJob = function () {
    var _classDecorators = [(0, bullmq_1.Processor)('thumbnail-generation')];
    var _classDescriptor;
    var _classExtraInitializers = [];
    var _classThis;
    var _instanceExtraInitializers = [];
    var _generateThumbnail_decorators;
    var ThumbnailGenerationJob = _classThis = /** @class */ (function () {
        function ThumbnailGenerationJob_1() {
            this.logger = (__runInitializers(this, _instanceExtraInitializers), new common_1.Logger(ThumbnailGenerationJob.name));
            this.s3Client = new client_s3_1.S3Client({
                region: process.env.AWS_REGION,
                credentials: {
                    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
                    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
                },
            });
        }
        ThumbnailGenerationJob_1.prototype.generateThumbnail = function (job) {
            return __awaiter(this, void 0, void 0, function () {
                var _a, assetId, configId, fields, scene, camera, renderer, loader, gltf, canvas, dataUrl, buffer, putCommand;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0:
                            _a = job.data, assetId = _a.assetId, configId = _a.configId, fields = _a.fields;
                            this.logger.log("Generating thumbnail for asset ".concat(assetId, ", config ").concat(configId));
                            scene = new THREE.Scene();
                            camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
                            camera.position.set(0, 2, 5);
                            renderer = new THREE.WebGLRenderer({ antialias: true });
                            renderer.setSize(256, 256);
                            loader = new GLTFLoader_1.GLTFLoader();
                            return [4 /*yield*/, loader.loadAsync("s3://".concat(process.env.S3_BUCKET, "/assets/").concat(assetId, "/optimized.glb"))];
                        case 1:
                            gltf = _b.sent();
                            scene.add(gltf.scene);
                            // Apply fields (simplified example)
                            // TODO: Implement binding engine to apply config fields
                            renderer.render(scene, camera);
                            canvas = renderer.domElement;
                            dataUrl = canvas.toDataURL('image/png');
                            buffer = Buffer.from(dataUrl.split(',')[1], 'base64');
                            putCommand = new client_s3_1.PutObjectCommand({
                                Bucket: process.env.S3_BUCKET,
                                Key: "assets/".concat(assetId, "/thumbnail.png"),
                                Body: buffer,
                            });
                            return [4 /*yield*/, this.s3Client.send(putCommand)];
                        case 2:
                            _b.sent();
                            this.logger.log("Thumbnail generated for asset ".concat(assetId));
                            return [2 /*return*/];
                    }
                });
            });
        };
        return ThumbnailGenerationJob_1;
    }());
    __setFunctionName(_classThis, "ThumbnailGenerationJob");
    (function () {
        var _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(null) : void 0;
        _generateThumbnail_decorators = [(0, bullmq_1.Process)('generate-thumbnail')];
        __esDecorate(_classThis, null, _generateThumbnail_decorators, { kind: "method", name: "generateThumbnail", static: false, private: false, access: { has: function (obj) { return "generateThumbnail" in obj; }, get: function (obj) { return obj.generateThumbnail; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        ThumbnailGenerationJob = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return ThumbnailGenerationJob = _classThis;
}();
exports.ThumbnailGenerationJob = ThumbnailGenerationJob;
