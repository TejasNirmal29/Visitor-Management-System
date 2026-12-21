import Webcam from "react-webcam";
import type { FaceDetector } from "@mediapipe/tasks-vision";
import { useEffect, useRef, useState } from "react";
import { Button } from "../ui/button";
import { CAMERA_PREVIEW_ASPECT_RATIO, cameraCoverCrop } from "./cameraCover";
import {
    Camera,
    Check,
    RefreshCcw,
    ArrowLeft,
    Loader2,
    QrCode,
} from "lucide-react";

interface Props {
    isSuperAdmin?: boolean;
    centered?: boolean;
    onComplete: (
        file: File,
        preview: string
    ) => void;

    onBack?: () => void;
    onSkip?: () => void;
}

export default function FaceCapture({
    onComplete,
    centered = false,
    onBack,
    onSkip,
}: Props) {
    const webcamRef = useRef<Webcam>(null);
    const faceDetectorRef = useRef<FaceDetector | null>(null);
    const [modelsLoaded, setModelsLoaded] = useState(false);

    const [faceInside, setFaceInside] = useState(false);

    const [capturedImage, setCapturedImage] = useState<string | null>(null);

    const [capturedFile, setCapturedFile] = useState<File | null>(null);

    const [cameraReady, setCameraReady] = useState(false);
    const [streamAvailable, setStreamAvailable] = useState(false);
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [modelError, setModelError] = useState<string | null>(null);
    const [guidanceError, setGuidanceError] = useState<string | null>(null);
    const [guidanceStalled, setGuidanceStalled] = useState(false);
    const [manualCapture, setManualCapture] = useState(false);
    const [cameraAttempt, setCameraAttempt] = useState(0);
    const [modelAttempt, setModelAttempt] = useState(0);

    // Each capture view owns its detector and releases it when unmounted.
    useEffect(() => {
        let cancelled = false;
        let detector: FaceDetector | null = null;
        const loadModels = async () => {
            try {
                const { FaceDetector, FilesetResolver } = await import("@mediapipe/tasks-vision");
                const assetBase = `${import.meta.env.BASE_URL}mediapipe`;
                const fileset = await FilesetResolver.forVisionTasks(`${assetBase}/wasm`);
                if (cancelled) return;
                detector = await FaceDetector.createFromOptions(fileset, {
                    baseOptions: { modelAssetPath: `${assetBase}/blaze_face_short_range.tflite` },
                    runningMode: "VIDEO",
                    minDetectionConfidence: 0.5,
                });
                if (cancelled) {
                    detector.close();
                    detector = null;
                    return;
                }
                faceDetectorRef.current = detector;
                setModelsLoaded(true);
            } catch {
                if (!cancelled) setModelError("Photo guidance could not load. Retry, or capture a photo manually.");
            }
        };

        loadModels();
        return () => {
            cancelled = true;
            if (faceDetectorRef.current === detector) faceDetectorRef.current = null;
            detector?.close();
        };
    }, [modelAttempt]);

    useEffect(() => {
        if (!cameraReady || modelsLoaded || modelError) return;
        const timer = setTimeout(() => setGuidanceStalled(true), 10000);
        return () => clearTimeout(timer);
    }, [cameraReady, modelsLoaded, modelError]);

    // Live streams may stay at HAVE_CURRENT_DATA on iOS. Wait for a usable
    // frame, and run one detection at a time so slow devices do not queue work.
    useEffect(() => {
        if (!modelsLoaded || !cameraReady || capturedImage || guidanceError) return;
        let cancelled = false;
        let timer: ReturnType<typeof setTimeout>;
        let emptyDetections = 0;
        // A canvas also works when Safari has a drawable frame at readyState 2.
        const frame = document.createElement("canvas");
        const context = frame.getContext("2d");
        const detect = () => {
            const video = webcamRef.current?.video;
            if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) {
                if (!cancelled) timer = setTimeout(detect, 500);
                return;
            }
            try {
                if (!context || !faceDetectorRef.current) throw new Error("Photo guidance unavailable");
                const crop = cameraCoverCrop(video.videoWidth, video.videoHeight);
                const scale = Math.min(1, 640 / Math.max(crop.width, crop.height));
                const width = Math.max(1, Math.round(crop.width * scale));
                const height = Math.max(1, Math.round(crop.height * scale));
                if (frame.width !== width) frame.width = width;
                if (frame.height !== height) frame.height = height;
                context.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
                const detection = faceDetectorRef.current.detectForVideo(frame, performance.now()).detections[0];

                if (cancelled) return;
                if (!detection?.boundingBox) {
                    setFaceInside(false);
                    if (++emptyDetections >= 10) setGuidanceStalled(true);
                } else {
                    emptyDetections = 0;
                    setGuidanceStalled(false);
                    const box = detection.boundingBox;
                    const centerX = box.originX + box.width / 2;
                    const centerY = box.originY + box.height / 2;
                    const inside = centerX > width * 0.25 && centerX < width * 0.75 &&
                        centerY > height * 0.18 && centerY < height * 0.82;
                    setFaceInside(inside);
                }
            } catch {
                if (!cancelled) setGuidanceError("Face guidance is unavailable. Check the preview and capture manually, or retry guidance.");
                return;
            }
            if (!cancelled) timer = setTimeout(detect, 500);
        };
        timer = setTimeout(detect, 500);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [modelsLoaded, cameraReady, capturedImage, guidanceError]);

    const updateCameraReady = (video: HTMLVideoElement) => {
        setCameraReady(!video.paused && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0 && video.videoHeight > 0);
    };

    const startPlayback = () => {
        const video = webcamRef.current?.video;
        if (!video) return;
        video.muted = true;
        video.playsInline = true;
        void video.play().catch(() => {
            setCameraReady(false);
            setCameraError("Tap Start camera to enable the live preview.");
        });
    };

    const capture = async () => {
        if (!cameraReady || (!faceInside && !modelError && !guidanceError && !manualCapture)) return;
        try {
            const video = webcamRef.current?.video;
            if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight || video.paused) {
                setCameraReady(false);
                setCameraError("The live camera is not ready. Start the camera or try again.");
                return;
            }
            const crop = cameraCoverCrop(video.videoWidth, video.videoHeight);
            const scale = Math.min(1, 1200 / Math.max(crop.width, crop.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(crop.width * scale));
            canvas.height = Math.max(1, Math.round(crop.height * scale));
            const context = canvas.getContext("2d");
            if (!context) throw new Error("Canvas unavailable");
            context.translate(canvas.width, 0);
            context.scale(-1, 1);
            context.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
            const blob = await new Promise<Blob>((resolve, reject) => {
                canvas.toBlob((result) => result ? resolve(result) : reject(new Error("Photo encoding failed")), "image/jpeg", 0.9);
            });
            const preview = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Photo preview failed"));
                reader.onerror = () => reject(new Error("Photo preview failed"));
                reader.readAsDataURL(blob);
            });
            setCapturedFile(new File([blob], "visitor-" + Date.now() + ".jpg", { type: "image/jpeg" }));
            setCapturedImage(preview);
            setCameraError(null);
        } catch {
            setCameraError("The live photo could not be captured. Please try the camera again.");
        }
    };

    const recapture = () => {
        setCapturedImage(null);
        setCapturedFile(null);
        setFaceInside(false);
        setCameraReady(false);
        setStreamAvailable(false);
        setCameraError(null);
        setManualCapture(false);
        setGuidanceStalled(false);
    };

    return (
        <div
            className={`
        space-y-5
        ${centered
                    ? "flex h-full flex-col items-center justify-start text-center"
                    : ""
                }
    `}
        >
            {(onBack || onSkip) && (
    <div className={centered ? "w-full flex justify-between items-center px-2 max-w-md mx-auto" : "flex justify-between items-center"}>
        {onBack ? (
            <Button
                type="button"
                variant="outline"
                onClick={onBack}
                className="
                    rounded-full border-gray-300
                    px-4 py-2 text-sm text-gray-700
                    hover:bg-gray-50
                    flex items-center gap-2
                "
            >
                <ArrowLeft className="h-4 w-4" />
                Scan QR
                <QrCode className="h-4 w-4" />
            </Button>
        ) : <div />}
        {onSkip && (
            <Button
                type="button"
                variant="ghost"
                onClick={onSkip}
                className="rounded-full text-xs text-gray-500 hover:text-gray-900"
            >
                Skip photo &rarr;
            </Button>
        )}
    </div>
)}

            {/* Header */}
            <div className={centered ? "text-center" : ""}>
                <h2 className="text-xl font-bold text-gray-900">
                    Capture Visitor Photo
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                    Take a clear photo for the visitor record.
                </p>
            </div>

            {/* Camera / Preview */}
            {!capturedImage ? (
                <div
                    className={`
        space-y-4
        ${centered ? "flex flex-col items-center" : ""}
    `}
                >
                    <div
                        data-testid="camera-preview-frame"
                        style={{ aspectRatio: CAMERA_PREVIEW_ASPECT_RATIO }}
                        className={`
        relative isolate overflow-hidden rounded-3xl bg-black shadow-xl w-full max-w-sm
    
    `}
                    >
                        <Webcam
                            key={cameraAttempt}
                            ref={webcamRef}
                            screenshotFormat="image/jpeg"
                            forceScreenshotSourceSize
                            playsInline
                            muted
                            mirrored
                            className="absolute inset-0 block h-full w-full object-cover object-center"
                            style={{ objectFit: "cover", objectPosition: "center" }}
                            videoConstraints={{
                                facingMode: "user",
                            }}
                            onLoadedData={(event) => updateCameraReady(event.currentTarget)}
                            onCanPlay={(event) => updateCameraReady(event.currentTarget)}
                            onPlaying={(event) => { updateCameraReady(event.currentTarget); setCameraError(null); }}
                            onPause={() => setCameraReady(false)}
                            onUserMedia={() => { setStreamAvailable(true); setCameraError(null); startPlayback(); }}
                            onUserMediaError={() => {
                                setCameraReady(false);
                                setStreamAvailable(false);
                                setCameraError(!window.isSecureContext
                                    ? "Camera access requires HTTPS. Open this page securely."
                                    : "Camera access was blocked or is unavailable. Allow camera access and try again.");
                            }}
                        />

                        {/* Dark overlay */}
                        <div className="pointer-events-none absolute inset-0 z-10 bg-black/30" />

                        {/* Face guide */}
                        <div
                            className={`
                                absolute left-1/2 top-1/2
                                z-10 h-[70%] w-[80%]
                                -translate-x-1/2 -translate-y-1/2
                                rounded-[100px]
                                border-2
                                transition-all duration-300
                                ${faceInside
                                    ? "border-green-500 shadow-[0_0_25px_rgba(34,197,94,0.7)]"
                                    : "border-red-500"
                                }
                            `}
                        />

                        {/* Status badge */}
                        <div className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2">
                            <div
                                className={`
                                    rounded-full px-3 py-1 text-xs font-medium backdrop-blur
                                    ${faceInside
                                        ? "bg-green-500/90 text-white"
                                        : "bg-red-500/90 text-white"
                                    }
                                `}
                            >
                                {modelError || guidanceError || manualCapture ? "Check photo manually" : faceInside
                                    ? "Face aligned"
                                    : "Align face properly"}
                            </div>
                        </div>

                        {/* Loading */}
                        {!cameraReady && !modelsLoaded && !modelError && (
                            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70">
                                <div className="flex items-center gap-2 text-white">
                                    <Loader2 className="h-5 w-5 animate-spin" />
                                    Loading photo capture…
                                </div>
                            </div>
                        )}
                    </div>

                    {(cameraError || modelError || guidanceError) && (
                        <div role="alert" className="w-full max-w-md rounded-lg border border-amber-300 bg-amber-50 p-3 text-left text-sm text-amber-950">
                            <p>{cameraError || modelError || guidanceError}</p>
                            {modelError && <Button type="button" variant="link" className="mt-1 h-auto px-0 text-maroon" onClick={() => { setModelError(null); setModelAttempt((value) => value + 1); }}>Retry photo guidance</Button>}
                            {guidanceError && <Button type="button" variant="link" className="mt-1 h-auto px-0 text-maroon" onClick={() => { setFaceInside(false); setGuidanceError(null); }}>Retry face guidance</Button>}
                        </div>
                    )}

                    {/* Actions */}
                    <div
                        className={`
        flex flex-wrap items-center gap-3
        ${centered ? "justify-center" : ""}
    `}
                    >
                        {/* {onBack && (
                            <Button
                                type="button"
                                variant="outline"
                                onClick={onBack}
                                className="rounded-full w-10 h-10"
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </Button>
                        )} */}

                        <Button
                            type="button"
                            disabled={!cameraReady || (!faceInside && !modelError && !guidanceError && !manualCapture)}
                            onClick={capture}
                            className="
                                rounded-full bg-maroon
                                hover:bg-maroon-dark
                                transition-all duration-200
                                hover:scale-[1.02]
                            "
                        >
                            <Camera className="mr-0.5 h-4 w-4" />
                            Capture
                        </Button>
                        {guidanceStalled && !manualCapture && (
                            <Button type="button" variant="outline" onClick={() => setManualCapture(true)}>
                                Enable manual capture
                            </Button>
                        )}
                        {streamAvailable && !cameraReady && (
                            <Button type="button" variant="outline" onClick={startPlayback}>Start camera</Button>
                        )}
                        <Button type="button" variant="outline" onClick={() => { setCameraError(null); setCameraReady(false); setStreamAvailable(false); setFaceInside(false); setGuidanceError(null); setGuidanceStalled(false); setManualCapture(false); setCameraAttempt((value) => value + 1); }}>
                            Try camera again
                        </Button>
                    </div>
                    <p className="max-w-md text-xs text-muted-foreground">Capture a live photo using the camera.</p>
                </div>
            ) : (
                <div className="space-y-4">
                    <img
                        src={capturedImage}
                        alt="Captured"
                        className="
    w-full max-w-md
    rounded-3xl border shadow-lg
"
                    />

                    <div className={`flex ${centered ? 'justify-center' : 'justify-start'} gap-3`}>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={recapture}
                            className="rounded-lg"
                        >
                            <RefreshCcw className="mr-0.5 h-4 w-4" />
                            Retake photo
                        </Button>

                        <Button
                            type="button"
                            onClick={() => {
                                if (
                                    capturedFile &&
                                    capturedImage
                                ) {
                                    onComplete(
                                        capturedFile,
                                        capturedImage
                                    );
                                }
                            }}
                            className="bg-maroon text-white hover:bg-maroon-dark"
                        >
                            <Check className="mr-0.5 h-4 w-4" />
                            Use this photo
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}
