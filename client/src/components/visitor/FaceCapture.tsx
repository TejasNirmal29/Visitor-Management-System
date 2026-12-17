import Webcam from "react-webcam";
import type * as FaceApi from "@vladmandic/face-api";
import { useEffect, useRef, useState } from "react";
import { compressImageFile } from "@/lib/utils/imageCompressor";
import { Button } from "../ui/button";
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

// iOS may return HEIC/HEIF or omit the MIME type for a camera photo.
// Convert those files to JPEG before sending them to the API.
function convertPhotoToJpeg(file: File): Promise<File> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Photo could not be opened")); };
        image.onload = () => {
            URL.revokeObjectURL(url);
            try {
                const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
                const canvas = document.createElement("canvas");
                canvas.width = Math.round(image.naturalWidth * scale);
                canvas.height = Math.round(image.naturalHeight * scale);
                const context = canvas.getContext("2d");
                if (!context || !canvas.width || !canvas.height) throw new Error("Invalid photo");
                context.drawImage(image, 0, 0, canvas.width, canvas.height);
                canvas.toBlob((blob) => {
                    if (!blob) { reject(new Error("Photo could not be converted")); return; }
                    resolve(new File([blob], `visitor-${Date.now()}.jpg`, { type: "image/jpeg" }));
                }, "image/jpeg", 0.85);
            } catch (error) { reject(error); }
        };
        image.src = url;
    });
}

export default function FaceCapture({
    onComplete,
    centered = false,
    onBack,
    onSkip,
}: Props) {
    const webcamRef = useRef<Webcam>(null);
    const faceApiRef = useRef<typeof FaceApi | null>(null);
    const [modelsLoaded, setModelsLoaded] = useState(false);

    const [faceInside, setFaceInside] = useState(false);

    const [capturedImage, setCapturedImage] = useState<string | null>(null);

    const [capturedFile, setCapturedFile] = useState<File | null>(null);

    const [cameraReady, setCameraReady] = useState(false);
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [modelError, setModelError] = useState<string | null>(null);
    const [guidanceError, setGuidanceError] = useState<string | null>(null);
    const [guidanceStalled, setGuidanceStalled] = useState(false);
    const [manualCapture, setManualCapture] = useState(false);
    const [cameraAttempt, setCameraAttempt] = useState(0);
    const [modelAttempt, setModelAttempt] = useState(0);

    // Load face-api model
    useEffect(() => {
        let cancelled = false;
        const loadModels = async () => {
            try {
                const faceapi = await import("@vladmandic/face-api");
                faceApiRef.current = faceapi;
                await faceapi.nets.tinyFaceDetector.loadFromUri("/models");

                if (!cancelled) setModelsLoaded(true);
            } catch {
                if (!cancelled) setModelError("Photo guidance could not load. Retry, or capture a photo manually.");
            }
        };

        loadModels();
        return () => { cancelled = true; };
    }, [modelAttempt]);

    // Live streams may stay at HAVE_CURRENT_DATA on iOS. Wait for a usable
    // frame, and run one detection at a time so slow devices do not queue work.
    useEffect(() => {
        if (!modelsLoaded || !cameraReady || capturedImage || guidanceError) return;
        let cancelled = false;
        let timer: ReturnType<typeof setTimeout>;
        let emptyDetections = 0;
        // face-api waits for video readyState >= 3. A canvas also works when
        // Safari has a drawable frame but the stream stays at readyState 2.
        const frame = document.createElement("canvas");
        const context = frame.getContext("2d");
        const detect = async () => {
            const video = webcamRef.current?.video;
            if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) {
                if (!cancelled) timer = setTimeout(detect, 500);
                return;
            }
            try {
                if (!context || !faceApiRef.current) throw new Error("Photo guidance unavailable");
                const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
                const width = Math.round(video.videoWidth * scale);
                const height = Math.round(video.videoHeight * scale);
                if (frame.width !== width) frame.width = width;
                if (frame.height !== height) frame.height = height;
                context.drawImage(video, 0, 0, width, height);
                const detection =
                    await faceApiRef.current.detectSingleFace(
                        frame,
                        new faceApiRef.current.TinyFaceDetectorOptions()
                    );

                if (cancelled) return;
                if (!detection) {
                    setFaceInside(false);
                    if (++emptyDetections >= 10) setGuidanceStalled(true);
                } else {
                    emptyDetections = 0;
                    setGuidanceStalled(false);
                    const box = detection.box;
                    const centerX = box.x + box.width / 2;
                    const centerY = box.y + box.height / 2;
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
        setCameraReady(video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0 && video.videoHeight > 0);
    };

    const capture = async () => {
        if (!cameraReady || (!faceInside && !modelError && !guidanceError && !manualCapture)) return;

        try {
            const video = webcamRef.current?.video;
            if (!video?.videoWidth || !video.videoHeight) {
                setCameraError("The camera frame is not ready. Try again or choose a photo file.");
                return;
            }
            const scale = Math.min(1, 1200 / Math.max(video.videoWidth, video.videoHeight));
            const imageSrc = webcamRef.current?.getScreenshot({
                width: Math.max(1, Math.round(video.videoWidth * scale)),
                height: Math.max(1, Math.round(video.videoHeight * scale)),
            });
            if (!imageSrc) {
                setCameraError("The camera frame is not ready. Try again or choose a photo file.");
                return;
            }
            const response = await fetch(imageSrc);

            const blob = await response.blob();

            const file = new File(
                [blob],
                `visitor-${Date.now()}.jpg`,
                {
                    type: "image/jpeg",
                }
            );

            setCapturedImage(imageSrc);

            setCapturedFile(file);

        } catch {
            setCameraError("The photo could not be prepared. Please try again or choose a photo file.");
        }
    };

    const handlePhotoFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const rawFile = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (!rawFile) return;
        let file = rawFile;
        if (!["image/jpeg", "image/png", "image/webp"].includes(rawFile.type)) {
            if (!/\.(heic|heif|jpe?g|png|webp)$/i.test(rawFile.name) && !["image/heic", "image/heif"].includes(rawFile.type)) {
                setCameraError("Choose a JPG, PNG, WebP or HEIC photo.");
                return;
            }
            try { file = await convertPhotoToJpeg(rawFile); }
            catch { setCameraError("This photo could not be opened. Choose a JPG or take another photo."); return; }
        }
        try {
            file = await compressImageFile(file, 1200, 0.85);
        } catch {
            // Keep the original or converted photo if compression fails.
        }
        if (file.size > 5 * 1024 * 1024) {
            setCameraError("Choose a photo smaller than 5 MB.");
            return;
        }
        const reader = new FileReader();
        reader.onerror = () => setCameraError("The selected photo could not be opened. Choose another file.");
        reader.onload = () => {
            if (typeof reader.result !== "string") return;
            setCapturedFile(file);
            setCapturedImage(reader.result);
            setCameraError(null);
        };
        reader.readAsDataURL(file);
    };

    const recapture = () => {
        setCapturedImage(null);
        setCapturedFile(null);
        setFaceInside(false);
        setCameraReady(false);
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
                        className={`
        relative overflow-hidden rounded-3xl bg-black shadow-xl w-full max-w-sm
    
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
                            className="
    h-full
    w-full
    object-cover
"
                            videoConstraints={{
                                facingMode: "user",
                            }}
                            onLoadedData={(event) => updateCameraReady(event.currentTarget)}
                            onCanPlay={(event) => updateCameraReady(event.currentTarget)}
                            onPlaying={(event) => updateCameraReady(event.currentTarget)}
                            onUserMedia={() => setCameraError(null)}
                            onUserMediaError={() => {
                                setCameraReady(false);
                                setCameraError(!window.isSecureContext
                                    ? "Camera access requires HTTPS. Open this page securely or choose a photo file."
                                    : "Camera access was blocked or is unavailable. Allow camera access, try again, or choose a photo file.");
                            }}
                        />

                        {/* Dark overlay */}
                        <div className="absolute inset-0 bg-black/30" />

                        {/* Face guide */}
                        <div
                            className={`
                                absolute left-1/2 top-1/2
                                h-80 md:h-70 w-70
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
                        <div className="absolute bottom-4 left-1/2 -translate-x-1/2">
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
                        {!modelsLoaded && !modelError && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/70">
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
                        <Button type="button" variant="outline" onClick={() => { setCameraError(null); setCameraReady(false); setFaceInside(false); setGuidanceError(null); setGuidanceStalled(false); setManualCapture(false); setCameraAttempt((value) => value + 1); }}>
                            Try camera again
                        </Button>
                        <label className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border bg-white px-4 text-sm font-medium text-foreground hover:bg-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
                            Choose a photo
                            <input type="file" accept="image/*" capture="user" onChange={handlePhotoFile} className="sr-only" aria-label="Choose a visitor photo" />
                        </label>
                    </div>
                    <p className="max-w-md text-xs text-muted-foreground">A visitor photo is required. If the camera is unavailable, choose a clear photo (up to 5 MB after conversion).</p>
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
