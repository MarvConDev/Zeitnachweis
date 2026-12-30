import { useMemo, useState } from 'react';
import {
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../ThemeContext';
import {
  strokesToSvg,
  type SignatureStroke,
} from '../utils/signature';

type Props = {
  visible: boolean;
  onCancel: () => void;
  onSave: (svg: string) => void;
};

export function SignatureDialog({ visible, onCancel, onSave }: Props) {
  const { colors } = useTheme();
  const styles = makeStyles(colors);
  const [strokes, setStrokes] = useState<SignatureStroke[]>([]);
  const [size, setSize] = useState({ width: 1, height: 1 });

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          const point = {
            x: event.nativeEvent.locationX,
            y: event.nativeEvent.locationY,
          };
          setStrokes((prev) => [...prev, [point]]);
        },
        onPanResponderMove: (event) => {
          const point = {
            x: event.nativeEvent.locationX,
            y: event.nativeEvent.locationY,
          };
          setStrokes((prev) => {
            if (prev.length === 0) return [[point]];
            const next = prev.slice(0, -1);
            const last = prev[prev.length - 1] ?? [];
            next.push([...last, point]);
            return next;
          });
        },
      }),
    [],
  );

  function onCanvasLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setSize({ width, height });
  }

  function handleSave() {
    if (strokes.length === 0) {
      onCancel();
      return;
    }
    onSave(strokesToSvg(strokes, size.width, size.height));
    setStrokes([]);
  }

  function handleCancel() {
    setStrokes([]);
    onCancel();
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleCancel}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Unterschrift</Text>
          <Text style={styles.hint}>Mit dem Finger im Feld unterschreiben. Optional.</Text>

          <View style={styles.canvas} onLayout={onCanvasLayout} {...panResponder.panHandlers}>
            <Svg width="100%" height="100%">
              {strokes.map((stroke, index) => {
                if (stroke.length === 1) {
                  return (
                    <Circle
                      key={`dot-${index}`}
                      cx={stroke[0].x}
                      cy={stroke[0].y}
                      r={1.6}
                      fill="#111111"
                    />
                  );
                }
                const d = stroke
                  .map((point, pointIndex) => `${pointIndex === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
                  .join(' ');
                return (
                  <Path
                    key={`stroke-${index}`}
                    d={d}
                    stroke="#111111"
                    strokeWidth={2.4}
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              })}
            </Svg>
          </View>

          <View style={styles.actions}>
            <Pressable style={styles.secondaryBtn} onPress={() => setStrokes([])}>
              <Text style={styles.secondaryBtnText}>Löschen</Text>
            </Pressable>
            <Pressable style={styles.secondaryBtn} onPress={handleCancel}>
              <Text style={styles.secondaryBtnText}>Abbrechen</Text>
            </Pressable>
            <Pressable style={styles.primaryBtn} onPress={handleSave}>
              <Text style={styles.primaryBtnText}>Übernehmen</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function makeStyles(colors: ReturnType<typeof useTheme>['colors']) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(15,20,25,0.55)',
      justifyContent: 'center',
      padding: 18,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.line,
    },
    title: { fontSize: 20, fontWeight: '700', color: colors.ink },
    hint: { color: colors.muted, marginTop: 6, marginBottom: 12, lineHeight: 18 },
    canvas: {
      height: 180,
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: 12,
      backgroundColor: '#FFFFFF',
      overflow: 'hidden',
    },
    actions: { flexDirection: 'row', gap: 8, marginTop: 14 },
    secondaryBtn: {
      flex: 1,
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: 10,
      paddingVertical: 12,
      alignItems: 'center',
    },
    secondaryBtnText: { color: colors.ink, fontWeight: '700', fontSize: 13 },
    primaryBtn: {
      flex: 1.2,
      backgroundColor: colors.accent,
      borderRadius: 10,
      paddingVertical: 12,
      alignItems: 'center',
    },
    primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  });
}
