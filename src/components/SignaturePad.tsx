import { Canvas, ImageFormat, Path, Skia, useCanvasRef, type SkPath, type SkPathBuilder } from '@shopify/react-native-skia';
import { Eraser } from 'lucide-react-native';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { PanResponder, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';

import { fonts } from '@/theme';
import { Text } from './ui';

export type SignaturePadHandle = {
  isEmpty: () => boolean;
  clear: () => void;
  /** PNG, base64 (ön ek olmadan). Boşsa null. */
  toBase64: () => Promise<string | null>;
};

const INK = '#14201A';
/** Gerçek imza sayılması için en az bu kadar çizim noktası (yanlışlıkla dokunmayı imza saymaz). */
const MIN_POINTS = 8;

type Props = {
  ref?: Ref<SignaturePadHandle>;
  /** Çizim sırasında kapsayan ScrollView'u kilitlemek için. */
  onDrawingChange?: (drawing: boolean) => void;
  onChange?: (empty: boolean) => void;
  invalid?: boolean;
};

/**
 * Parmak veya kalemle imza alanı. Zemin her temada beyazdır; kâğıt üstü imza gibi görünür
 * ve kaydedilen PNG her ekranda okunur.
 */
export function SignaturePad({ ref, onDrawingChange, onChange, invalid }: Props) {
  const canvasRef = useCanvasRef();
  const [strokes, setStrokes] = useState<SkPath[]>([]);
  const [live, setLive] = useState<SkPath | null>(null);

  // Dokunma işleyicilerinin kullandığı değişken durum (render'da okunmaz).
  const builder = useRef<SkPathBuilder | null>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const points = useRef(0);
  const callbacks = useRef({ onDrawingChange, onChange });
  useEffect(() => {
    callbacks.current = { onDrawingChange, onChange };
  }, [onDrawingChange, onChange]);

  // İşleyiciler ref'leri yalnızca dokunma olaylarında okur; render sırasında okunmaz.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => {
    const start = (e: GestureResponderEvent) => {
      const { locationX: x, locationY: y } = e.nativeEvent;
      const b = Skia.PathBuilder.Make();
      b.moveTo(x, y);
      b.lineTo(x + 0.01, y + 0.01); // tek dokunuş = nokta
      builder.current = b;
      last.current = { x, y };
      points.current += 1;
      callbacks.current.onDrawingChange?.(true);
      setLive(b.build());
    };
    const move = (e: GestureResponderEvent) => {
      const b = builder.current;
      const l = last.current;
      if (!b || !l) return;
      const { locationX: x, locationY: y } = e.nativeEvent;
      b.quadTo(l.x, l.y, (l.x + x) / 2, (l.y + y) / 2); // yumuşak çizgi
      last.current = { x, y };
      points.current += 1;
      setLive(b.build());
    };
    const end = () => {
      const b = builder.current;
      if (b && last.current) {
        b.lineTo(last.current.x, last.current.y);
        const done = b.detach();
        setStrokes((s) => [...s, done]);
      }
      builder.current = null;
      last.current = null;
      setLive(null);
      callbacks.current.onDrawingChange?.(false);
      callbacks.current.onChange?.(points.current < MIN_POINTS);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: start,
      onPanResponderMove: move,
      onPanResponderRelease: end,
      onPanResponderTerminate: end,
    });
  });

  const clear = () => {
    points.current = 0;
    builder.current = null;
    setStrokes([]);
    setLive(null);
    onChange?.(true);
  };

  useImperativeHandle(ref, () => ({
    isEmpty: () => points.current < MIN_POINTS,
    clear,
    toBase64: async () => {
      if (points.current < MIN_POINTS) return null;
      const image = await canvasRef.current?.makeImageSnapshotAsync();
      return image ? image.encodeToBase64(ImageFormat.PNG, 100) : null;
    },
  }));

  const empty = strokes.length === 0 && !live;

  return (
    <View
      style={[styles.pad, { borderColor: invalid ? '#D90429' : '#B9C2BD' }]}
      accessible
      accessibilityLabel="İmza alanı. Parmağınızla imzalayın."
    >
      <View style={StyleSheet.absoluteFill} {...responder.panHandlers}>
        <Canvas ref={canvasRef} style={StyleSheet.absoluteFill}>
          {strokes.map((p, i) => (
            <Path key={i} path={p} style="stroke" strokeWidth={2.8} strokeCap="round" strokeJoin="round" color={INK} />
          ))}
          {live ? <Path path={live} style="stroke" strokeWidth={2.8} strokeCap="round" strokeJoin="round" color={INK} /> : null}
        </Canvas>
      </View>
      <View pointerEvents="none" style={styles.baseline} />
      <Text pointerEvents="none" style={styles.x}>
        ✕
      </Text>
      {empty ? (
        <Text pointerEvents="none" style={styles.hint}>
          Parmağınızla veya kalemle imzalayın
        </Text>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel="İmzayı temizle" onPress={clear} style={styles.clear} hitSlop={6}>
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
