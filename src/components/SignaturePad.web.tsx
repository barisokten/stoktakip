import { Eraser } from 'lucide-react-native';
import { useEffect, useImperativeHandle, useRef, useState, type PointerEvent as ReactPointerEvent, type Ref } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { fonts } from '@/theme';
import type { SignaturePadHandle } from './SignaturePad';
import { Text } from './ui';

export type { SignaturePadHandle } from './SignaturePad';

const INK = '#14201A';
const MIN_POINTS = 8;

/** Web sürümü: HTML canvas üzerinde fare/dokunmatik/kalem ile imza. */
export function SignaturePad({
  ref,
  onDrawingChange,
  onChange,
  invalid,
}: {
  ref?: Ref<SignaturePadHandle>;
  onDrawingChange?: (drawing: boolean) => void;
  onChange?: (empty: boolean) => void;
  invalid?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const points = useRef(0);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      el.width = r.width * dpr;
      el.height = r.height * dpr;
      const ctx = el.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = INK;
      points.current = 0;
      setEmpty(true);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pos = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const clear = () => {
    const el = canvas.current;
    el?.getContext('2d')?.clearRect(0, 0, el.width, el.height);
    points.current = 0;
    setEmpty(true);
    onChange?.(true);
  };

  useImperativeHandle(ref, () => ({
    isEmpty: () => points.current < MIN_POINTS,
    clear,
    toBase64: async () =>
      points.current < MIN_POINTS || !canvas.current ? null : canvas.current.toDataURL('image/png').split(',')[1] ?? null,
  }));

  return (
    <View style={[styles.pad, { borderColor: invalid ? '#D90429' : '#B9C2BD' }]}>
      <canvas
        ref={canvas}
        aria-label="İmza alanı"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', cursor: 'crosshair' }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const p = pos(e);
          last.current = p;
          const ctx = e.currentTarget.getContext('2d');
          ctx?.beginPath();
          ctx?.arc(p.x, p.y, 1.3, 0, Math.PI * 2);
          if (ctx) ctx.fillStyle = INK;
          ctx?.fill();
          points.current += 1;
          setEmpty(false);
          onDrawingChange?.(true);
        }}
        onPointerMove={(e) => {
          const l = last.current;
          if (!l) return;
          const p = pos(e);
          const ctx = e.currentTarget.getContext('2d');
          ctx?.beginPath();
          ctx?.moveTo(l.x, l.y);
          ctx?.quadraticCurveTo(l.x, l.y, (l.x + p.x) / 2, (l.y + p.y) / 2);
          ctx?.lineTo(p.x, p.y);
          ctx?.stroke();
          last.current = p;
          points.current += 1;
        }}
        onPointerUp={() => {
          last.current = null;
          onDrawingChange?.(false);
          onChange?.(points.current < MIN_POINTS);
        }}
        onPointerCancel={() => {
          last.current = null;
          onDrawingChange?.(false);
        }}
      />
      <View pointerEvents="none" style={styles.baseline} />
      <Text pointerEvents="none" style={styles.x}>
        ✕
      </Text>
      {empty ? (
        <Text pointerEvents="none" style={styles.hint}>
          Fare, parmak veya kalemle imzalayın
        </Text>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel="İmzayı temizle" onPress={clear} style={styles.clear}>
        <Eraser size={16} color="#3B4A42" />
        <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: '#3B4A42' }}>Temizle</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { height: 180, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1.5, borderStyle: 'dashed', overflow: 'hidden' },
  baseline: { position: 'absolute', left: 20, right: 20, bottom: 42, height: 1.5, backgroundColor: '#D7DDD9' },
  x: { position: 'absolute', left: 20, bottom: 46, fontSize: 20, color: '#B9C2BD' },
  hint: { position: 'absolute', left: 20, bottom: 14, fontSize: 12, color: '#8A958F', fontFamily: fonts.medium },
  clear: {
    position: 'absolute', top: 8, right: 8, minHeight: 40, paddingHorizontal: 12, borderRadius: 10,
    backgroundColor: '#F1F3F2', flexDirection: 'row', alignItems: 'center', gap: 6,
  },
});
