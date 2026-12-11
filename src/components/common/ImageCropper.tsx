import React, { useState, useCallback, useEffect } from 'react';
import Cropper, { Area } from 'react-easy-crop';
import { RotateCcw, RotateCw, ZoomIn, ZoomOut, RefreshCw } from 'lucide-react';

interface Props {
  image: string;
  aspect: number;
  shape?: 'round' | 'rect';
  onCrop: (base64: string) => void;
  onCancel: () => void;
}

export const ImageCropper = ({ image, aspect, shape, onCrop, onCancel }: Props) => {
  const cropShape = shape || (aspect === 1 ? 'round' : 'rect');

  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [displayImage, setDisplayImage] = useState(image);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // تحديث الصورة المعروضة عند القلب الأفقي/العمودي حتى تتطابق إحداثيات القص 100%
  useEffect(() => {
    let cancelled = false;
    if (!flipH && !flipV) {
      setDisplayImage(image);
      return;
    }

    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.translate(flipH ? img.width : 0, flipV ? img.height : 0);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      ctx.drawImage(img, 0, 0);
      setDisplayImage(canvas.toDataURL('image/png'));
    };
    img.src = image;

    return () => {
      cancelled = true;
    };
  }, [image, flipH, flipV]);

  const onCropComplete = useCallback((_: Area, areaPixels: Area) => {
    setCroppedAreaPixels(areaPixels);
  }, []);

  const handleReset = () => {
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
  };

  const rotateBy90 = (delta: number) => {
    setRotation((prev) => {
      let next = prev + delta;
      if (next > 180) next -= 360;
      if (next < -180) next += 360;
      return next;
    });
  };

  const getCroppedImg = async () => {
    if (isProcessing || !croppedAreaPixels) return;
    setIsProcessing(true);
    try {
      const img = new Image();
      img.src = displayImage;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      const rotRad = (rotation * Math.PI) / 180;
      const bBoxWidth =
        Math.abs(Math.cos(rotRad) * img.width) + Math.abs(Math.sin(rotRad) * img.height);
      const bBoxHeight =
        Math.abs(Math.sin(rotRad) * img.width) + Math.abs(Math.cos(rotRad) * img.height);

      const rotCanvas = document.createElement('canvas');
      rotCanvas.width = Math.max(1, Math.round(bBoxWidth));
      rotCanvas.height = Math.max(1, Math.round(bBoxHeight));
      const rotCtx = rotCanvas.getContext('2d');
      if (!rotCtx) return;

      rotCtx.fillStyle = '#000';
      rotCtx.fillRect(0, 0, rotCanvas.width, rotCanvas.height);
      rotCtx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
      rotCtx.rotate(rotRad);
      rotCtx.translate(-img.width / 2, -img.height / 2);
      rotCtx.drawImage(img, 0, 0);

      const maxDim = cropShape === 'round' ? 800 : 1500;
      const scale = Math.min(1, maxDim / Math.max(croppedAreaPixels.width, croppedAreaPixels.height));
      const outW = Math.max(1, Math.round(croppedAreaPixels.width * scale));
      const outH = Math.max(1, Math.round(croppedAreaPixels.height * scale));

      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) return;

      outCtx.fillStyle = '#000';
      outCtx.fillRect(0, 0, outW, outH);
      outCtx.drawImage(
        rotCanvas,
        croppedAreaPixels.x,
        croppedAreaPixels.y,
        croppedAreaPixels.width,
        croppedAreaPixels.height,
        0,
        0,
        outW,
        outH
      );

      onCrop(outCanvas.toDataURL('image/jpeg', 0.92));
    } catch (e) {
      console.error(e);
    } finally {
      setIsProcessing(false);
    }
  };

  const zoomPercent = ((zoom - 1) / 3) * 100;
  const rotPercent = ((rotation + 180) / 360) * 100;

  return (
    <div className="fixed inset-0 z-[220] bg-black flex flex-col select-none" dir="rtl">
      {/* هيدر X الموحّد: إلغاء | تعديل الصورة | تطبيق */}
      <div className="flex items-center justify-between px-4 h-12 border-b border-white/[0.08] bg-black/95 backdrop-blur-md shrink-0">
        <button
          type="button"
          onClick={onCancel}
          className="text-white text-[13.5px] font-normal hover:opacity-75 transition cursor-pointer min-w-[44px] text-right"
        >
          إلغاء
        </button>
        <span className="text-white font-bold text-[14.5px] truncate">
          {cropShape === 'round' ? 'تعديل الصورة الشخصية' : 'تعديل صورة الغلاف'}
        </span>
        <button
          type="button"
          onClick={getCroppedImg}
          disabled={isProcessing}
          className="text-white font-bold text-[13.5px] hover:opacity-75 transition disabled:opacity-50 cursor-pointer min-w-[44px] text-left"
        >
          {isProcessing ? '...' : 'تطبيق'}
        </button>
      </div>

      {/* منطقة القص التفاعلية (سحب + تكبير بالإصبعين/الماوس + تدوير) */}
      <div className="flex-1 relative bg-black min-h-0">
        <Cropper
          image={displayImage}
          crop={crop}
          zoom={zoom}
          rotation={rotation}
          aspect={aspect}
          cropShape={cropShape}
          showGrid={true}
          minZoom={1}
          maxZoom={4}
          zoomSpeed={0.2}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onRotationChange={setRotation}
          onCropComplete={onCropComplete}
          style={{
            containerStyle: { background: '#000' },
            cropAreaStyle: {
              border: '2px solid rgba(255, 255, 255, 0.9)',
              boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.72)',
            },
          }}
        />
      </div>

      {/* لوحة التحكم السفلية بنمط X */}
      <div className="px-4 pt-3 pb-6 bg-black border-t border-white/[0.08] shrink-0 space-y-3">
        {/* أزرار الاتجاه والقلب وإعادة الضبط */}
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => rotateBy90(-90)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/[0.14] hover:border-white/35 bg-black text-white text-[11.5px] font-medium transition cursor-pointer"
            title="تدوير 90° يسار"
          >
            <RotateCcw size={13} className="text-[#FFC500]" />
            <span>90°-</span>
          </button>

          <button
            type="button"
            onClick={() => rotateBy90(90)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/[0.14] hover:border-white/35 bg-black text-white text-[11.5px] font-medium transition cursor-pointer"
            title="تدوير 90° يمين"
          >
            <RotateCw size={13} className="text-[#FFC500]" />
            <span>90°+</span>
          </button>

          <button
            type="button"
            onClick={() => setFlipH((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11.5px] font-medium transition cursor-pointer ${
              flipH
                ? 'border-[#FFC500] text-[#FFC500] bg-white/[0.06]'
                : 'border-white/[0.14] hover:border-white/35 text-white bg-black'
            }`}
            title="قلب أفقي"
          >
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3v18" />
              <path d="M8 7l-5 5 5 5V7z" />
              <path d="M16 7l5 5-5 5V7z" />
            </svg>
            <span>أفقي</span>
          </button>

          <button
            type="button"
            onClick={() => setFlipV((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11.5px] font-medium transition cursor-pointer ${
              flipV
                ? 'border-[#FFC500] text-[#FFC500] bg-white/[0.06]'
                : 'border-white/[0.14] hover:border-white/35 text-white bg-black'
            }`}
            title="قلب عمودي"
          >
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12h18" />
              <path d="M7 8l5-5 5 5H7z" />
              <path d="M7 16l5 5 5-5H7z" />
            </svg>
            <span>عمودي</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-white/[0.14] hover:border-white/35 bg-black text-[#71767B] hover:text-white text-[11.5px] font-medium transition cursor-pointer"
            title="إعادة ضبط"
          >
            <RefreshCw size={12} />
            <span>ضبط</span>
          </button>
        </div>

        {/* شريط التكبير والتصغير */}
        <div className="flex items-center gap-2.5 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
            className="text-[#71767B] hover:text-white p-1 transition cursor-pointer shrink-0"
            title="تصغير"
          >
            <ZoomOut size={16} />
          </button>
          <input
            type="range"
            min={1}
            max={4}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="flex-1 h-1.5 rounded-full appearance-none cursor-pointer"
            style={{
              background: `linear-gradient(to left, #FFC500 0%, #FFC500 ${zoomPercent}%, #2F3336 ${zoomPercent}%, #2F3336 100%)`,
            }}
          />
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(4, Number((z + 0.15).toFixed(2))))}
            className="text-[#71767B] hover:text-white p-1 transition cursor-pointer shrink-0"
            title="تكبير"
          >
            <ZoomIn size={16} />
          </button>
          <span className="text-[11px] font-mono text-[#FFC500] w-9 text-left tabular-nums shrink-0" dir="ltr">
            {zoom.toFixed(1)}x
          </span>
        </div>

        {/* شريط زاوية التدوير الدقيق */}
        <div className="flex items-center gap-2.5 max-w-md mx-auto">
          <span className="text-[11px] text-[#71767B] shrink-0">الزاوية</span>
          <input
            type="range"
            min={-180}
            max={180}
            step={1}
            value={rotation}
            onChange={(e) => setRotation(Number(e.target.value))}
            className="flex-1 h-1.5 rounded-full appearance-none cursor-pointer"
            style={{
              background: `linear-gradient(to left, #FFC500 0%, #FFC500 ${rotPercent}%, #2F3336 ${rotPercent}%, #2F3336 100%)`,
            }}
          />
          <span className="text-[11px] font-mono text-[#FFC500] w-10 text-left tabular-nums shrink-0" dir="ltr">
            {rotation}°
          </span>
        </div>
      </div>
    </div>
  );
};
